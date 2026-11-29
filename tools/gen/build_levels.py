#!/usr/bin/env python3
"""Step 2: turn candidates (+ glosses) into level files and data/index.json.

    python3 tools/gen/build_levels.py            # both decks
    python3 tools/gen/build_levels.py --only nom

Inputs:  tools/gen/work/zh-kept.jsonl, tools/gen/zh-glosses.jsonl,
         tools/gen/work/nom-candidates.jsonl, data/tieng-trung.json
Outputs: data/levels/<deck>-NN.json, data/index.json

Wrong options are drawn from other cards of the same level (same part of speech
where possible) with a per-card seeded shuffle, so rebuilding is reproducible.
An option is rejected when its gloss appears in the target character's
definitions (or the other way round), shares a content word with the answer,
or - for chữ Nôm - is another known reading of the glyph.
"""
import argparse
import collections
import json
import pathlib
import random
import re
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
WORK = ROOT / "tools/gen/work"
LEVEL_SIZE = 300
STOP = {"to", "a", "an", "the", "of", "kind", "be", "or", "and", "in", "on", "for", "one", "sth", "sb", "one's", "with", "as", "at", "by", "from", "up", "out", "type", "name", "particle", "word"}
HAN = re.compile(r"[⺀-⿟㐀-鿿豈-﫿\U00020000-\U0003FFFF]")


def norm(s):
    return unicodedata.normalize("NFC", s).strip().lower()


def words(s):
    return [w for w in re.split(r"[^\w']+", norm(s)) if w]


def content(s):
    return {w for w in words(s) if w not in STOP}


def phrase_in(phrase, text):
    p = re.sub(r"^to ", "", norm(phrase))
    return bool(p) and re.search(r"(?<![\w])" + re.escape(p) + r"(?![\w])", norm(text)) is not None


def ok_gloss(s, limit=4):
    return bool(s) and not HAN.search(s) and '"' not in s and "“" not in s and len(s.split()) <= limit and len(s) <= 40 and not re.search(r"[.!?;]", s)


def pick_distractors(card, pools, clash):
    """Three other cards whose glosses make a fair, evenly sized set of options."""
    rng = random.Random(card["id"])
    chosen = []
    for pool in pools:
        cands = [c for c in pool if c is not card]
        rng.shuffle(cands)
        for cand in cands:
            if len(chosen) == 3:
                break
            group = [card] + chosen + [cand]
            if any(len({norm(c[lang]) for c in group}) != len(group) for lang in ("en", "vi")):
                continue
            if any(max(n) - min(n) > 1 for n in ([len(c[lang].split()) for c in group] for lang in ("en", "vi"))):
                continue
            if clash(card, cand) or any(clash(prev, cand) for prev in chosen):
                continue
            chosen.append(cand)
        if len(chosen) == 3:
            break
    return chosen if len(chosen) == 3 else None


def write_level(deck, n, meta, cards):
    path = ROOT / f"data/levels/{deck}-{n:02d}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps({"meta": meta, "cards": cards}, ensure_ascii=False, indent=1)
    text = re.sub(r"\[\n\s+(\"[^\"\n]*\"),\n\s+(\"[^\"\n]*\"),\n\s+(\"[^\"\n]*\")\n\s+\]", r"[\1, \2, \3]", text)
    path.write_text(text + "\n", encoding="utf-8")
    return str(path.relative_to(ROOT))


# ---------------------------------------------------------------- Mandarin

def build_zh():
    starter = {c["glyph"]: c for c in json.loads((ROOT / "data/tieng-trung.json").read_text(encoding="utf-8"))["cards"]}
    gloss = {}
    for line in open(ROOT / "tools/gen/zh-glosses.jsonl", encoding="utf-8"):
        g = json.loads(line)
        gloss[g["c"]] = g
    rows = [json.loads(l) for l in open(WORK / "zh-kept.jsonl", encoding="utf-8")]
    dropped = collections.Counter()
    items = []
    for r in rows:
        c = r["c"]
        item = {"id": f"zh-u{ord(c):x}", "row": r}
        if c in starter:
            s = starter[c]
            item.update(en=s["en"]["meaning"], vi=s["vi"]["meaning"], kind="noun", hand=s)
        else:
            g = gloss.get(c)
            if not g:
                dropped["no gloss yet"] += 1
                continue
            if g.get("skip"):
                dropped["skipped as vulgar"] += 1
                continue
            if not ok_gloss(g.get("en")) or not ok_gloss(g.get("vi")):
                dropped["gloss failed checks"] += 1
                continue
            item.update(en=g["en"].strip(), vi=g["vi"].strip(), kind=g.get("kind", "other"))
            if r.get("w") and ok_gloss(g.get("wen"), 6) and ok_gloss(g.get("wvi"), 7):
                item["ex"] = (g["wen"].strip(), g["wvi"].strip())
        items.append(item)

    def clash(a, b):
        return (
            phrase_in(b["en"], a["row"]["alldefs"])
            or phrase_in(a["en"], b["row"]["alldefs"])
            or bool(content(a["en"]) & content(b["en"]))
            or phrase_in(b["vi"], a["vi"])
            or phrase_in(a["vi"], b["vi"])
        )

    levels = []
    chunks = [items[i:i + LEVEL_SIZE] for i in range(0, len(items), LEVEL_SIZE)]
    start = 1
    for n, chunk in enumerate(chunks, 1):
        by_kind = collections.defaultdict(list)
        for it in chunk:
            by_kind[it["kind"]].append(it)
        cards = []
        for it in chunk:
            r = it["row"]
            c = r["c"]
            if "hand" in it:
                s = it["hand"]
                card = {k: s[k] for k in ("glyph", "traditional", "reading", "example", "vi", "en", "source") if k in s}
                cards.append({"id": it["id"], "checked": True, **card})
                continue
            neighbours = [x for ch in chunks[max(0, n - 2):n + 1] for x in ch]
            ds = pick_distractors(it, [by_kind[it["kind"]], chunk, neighbours], clash)
            if not ds:
                dropped["no fair wrong options"] += 1
                continue
            card = {"id": it["id"], "glyph": c}
            if r["t"] != c:
                card["traditional"] = r["t"]
            card["reading"] = r["py"]
            vi_note = f"{c} đọc là {r['py']}, nghĩa là “{it['vi']}”."
            en_note = f"{c} is read {r['py']} and means “{it['en']}”."
            if "ex" in it:
                ex = {"text": r["w"]}
                if r["wt"] != r["w"]:
                    ex["traditional"] = r["wt"]
                ex["reading"] = r["wpy"]
                card["example"] = ex
                vi_note += f" Ví dụ: {r['w']} ({r['wpy']}) nghĩa là “{it['ex'][1]}”."
                en_note += f" Example: {r['w']} ({r['wpy']}) means “{it['ex'][0]}”."
            elif r["others"]:
                vi_note += f" Chữ này còn có âm đọc khác: {', '.join(r['others'][:3])}."
                en_note += f" It also has other readings: {', '.join(r['others'][:3])}."
            card["vi"] = {"meaning": it["vi"], "distractors": [d["vi"] for d in ds], "note": vi_note}
            card["en"] = {"meaning": it["en"], "distractors": [d["en"] for d in ds], "note": en_note}
            card["source"] = {"url": f"https://www.mdbg.net/chinese/dictionary?wdqb={c}", "key": c}
            cards.append(card)
        end = start + len(cards) - 1
        meta = {
            "deck": "tieng-trung",
            "level": n,
            "generated": True,
            "lang": "zh-Hans",
            "readingLabel": {"vi": "Pinyin", "en": "Pinyin"},
            "notice": {
                "vi": "Thẻ tạo tự động từ CC-CEDICT; nghĩa rút gọn và bản dịch tiếng Việt do máy viết, chưa được hiệu đính.",
                "en": "Generated automatically from CC-CEDICT; the short glosses and Vietnamese translations are machine-written and unreviewed.",
            },
            "source": {"name": "CC-CEDICT", "publisher": "MDBG", "release": "2026-11-29", "url": "https://www.mdbg.net/chinese/dictionary?page=cc-cedict", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"},
            "attribution": "Characters, traditional forms, pinyin and example words come from CC-CEDICT © CC-CEDICT contributors, published by MDBG under CC BY-SA 4.0. Order and choice of reading and example use word frequencies from jieba (MIT).",
            "changes": "Adaptations by Học mặt chữ: numbered pinyin converted to tone marks; one reading, one short English gloss and one example word selected per character; Vietnamese glosses machine-translated; wrong options drawn automatically from other cards. Cards marked checked are the hand-checked starter cards. This file is redistributed under CC BY-SA 4.0.",
        }
        levels.append({"id": f"{n:02d}", "file": write_level("tieng-trung", n, meta, cards), "font": f"fonts/levels/tieng-trung-{n:02d}.woff2", "count": len(cards), "from": start, "to": end})
        start = end + 1
    print(f"tieng-trung: {start - 1} cards in {len(levels)} levels; dropped {dict(dropped)}")
    return levels


# ---------------------------------------------------------------- Chữ Nôm

def build_nom():
    rows = [json.loads(l) for l in open(WORK / "nom-candidates.jsonl", encoding="utf-8")]
    dropped = collections.Counter()
    items = []
    for r in rows:
        if not ok_gloss(r["en"]):
            dropped["gloss failed checks"] += 1
            continue
        readings = sorted({norm(re.sub(r"[^\w]", "", x)) for x in r["readings"] if x[:1].islower()} - {"", r["word"]})
        items.append({"id": f"nom-u{ord(r['c']):x}", "row": r, "en": r["en"], "vi": r["word"], "kind": r["kind"], "readings": readings, "glosses": " / ".join(r["glosses"])})

    def clash(a, b):
        return (
            b["vi"] in a["readings"]
            or a["vi"] in b["readings"]
            or phrase_in(b["en"], a["glosses"])
            or phrase_in(a["en"], b["glosses"])
            or bool(content(a["en"]) & content(b["en"]))
        )

    levels = []
    chunks = [items[i:i + LEVEL_SIZE] for i in range(0, len(items), LEVEL_SIZE)]
    start = 1
    for n, chunk in enumerate(chunks, 1):
        by_kind = collections.defaultdict(list)
        for it in chunk:
            by_kind[it["kind"]].append(it)
        cards = []
        for it in chunk:
            c, word = it["row"]["c"], it["vi"]
            ds = pick_distractors(it, [by_kind[it["kind"]], chunk, items], clash)
            if not ds:
                dropped["no fair wrong options"] += 1
                continue
            vi_note = f"Chữ này ghi từ “{word}”, tiếng Anh là “{it['en']}”."
            en_note = f"This character writes the Vietnamese word “{word}”, meaning “{it['en']}”."
            if it["readings"]:
                vi_note += f" Chữ còn có âm đọc khác: {', '.join(it['readings'][:4])}."
                en_note += f" It also has other readings: {', '.join(it['readings'][:4])}."
            cards.append({
                "id": it["id"],
                "glyph": c,
                "reading": word,
                "vi": {"meaning": word, "distractors": [d["vi"] for d in ds], "note": vi_note},
                "en": {"meaning": it["en"], "distractors": [d["en"] for d in ds], "note": en_note},
                "source": {"url": f"https://en.wiktionary.org/wiki/{c}#Vietnamese", "key": c},
            })
        end = start + len(cards) - 1
        meta = {
            "deck": "chu-nom",
            "level": n,
            "generated": True,
            "lang": "vi-Hani",
            "readingLabel": {"vi": "Âm Nôm", "en": "Nôm reading"},
            "prompt": {"vi": "Chữ này ghi từ nào?"},
            "notice": {
                "vi": "Thẻ tạo tự động từ Wiktionary, đối chiếu âm đọc với dữ liệu Unihan của Unicode; chưa được hiệu đính.",
                "en": "Generated automatically from Wiktionary, with readings cross-checked against Unicode's Unihan data; unreviewed.",
            },
            "source": {"name": "English Wiktionary (via the Kaikki.org extract)", "url": "https://kaikki.org/dictionary/Vietnamese/", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"},
            "attribution": "Glyph–word pairs and English glosses come from English Wiktionary © Wiktionary contributors (CC BY-SA 4.0), read through the Kaikki.org machine-readable extract. Each reading is also listed for its character in the Unicode Unihan database (kVietnamese; Unicode License v3). Order uses word frequencies from FrequencyWords (CC BY-SA 4.0).",
            "changes": "Adaptations by Học mặt chữ: one word and one shortened gloss selected per character; notes written from templates; wrong options drawn automatically from other cards. This file is redistributed under CC BY-SA 4.0.",
        }
        levels.append({"id": f"{n:02d}", "file": write_level("chu-nom", n, meta, cards), "font": f"fonts/levels/chu-nom-{n:02d}.woff2", "count": len(cards), "from": start, "to": end})
        start = end + 1
    print(f"chu-nom: {start - 1} cards in {len(levels)} levels; dropped {dict(dropped)}")
    return levels


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["zh", "nom"])
    a = ap.parse_args()
    index_path = ROOT / "data/index.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {"decks": []}
    old = {d["id"]: d for d in index["decks"]}
    decks = []
    for deck, key, starter_file, starter_font, build in (
        ("tieng-trung", "zh", "data/tieng-trung.json", "fonts/hmc-zh.woff2", build_zh),
        ("chu-nom", "nom", "data/chu-nom.json", "fonts/hmc-nom.woff2", build_nom),
    ):
        count = len(json.loads((ROOT / starter_file).read_text(encoding="utf-8"))["cards"])
        levels = [{"id": "starter", "file": starter_file, "font": starter_font, "count": count}]
        if a.only and a.only != key:
            levels = old.get(deck, {"levels": levels})["levels"]
        else:
            for stale in (ROOT / "data/levels").glob(f"{deck}-*.json"):
                stale.unlink()
            levels += build()
        decks.append({"id": deck, "levels": levels})
    index_path.write_text(json.dumps({"decks": decks}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
