#!/usr/bin/env python3
"""Step 1 of the generated Chữ Nôm deck: glyph -> Vietnamese word -> English gloss.

    python3 tools/gen/nom_candidates.py --kaikki kaikki.org-dictionary-Vietnamese.jsonl \
        --unihan Unihan_Readings.txt --freq vi_50k.txt --font NomNaTong-Regular.ttf \
        --out tools/gen/work/nom-candidates.jsonl

Sources:
  * English Wiktionary, via the Kaikki.org machine-readable extract (CC BY-SA 4.0):
    single-character entries glossed "chữ Nôm form of <word> (“<gloss>”)".
  * Unicode Unihan database, kVietnamese field (Unicode License v3): independent
    list of quốc ngữ readings per character.
  * FrequencyWords vi_50k (CC BY-SA 4.0): only used to order words by frequency.

A card is kept only when Wiktionary gives the glyph as a chữ Nôm form of a
one-syllable word AND Unihan lists that word as a reading of the glyph.
"""
import argparse
import collections
import json
import pathlib
import re
import unicodedata

from common import is_han

FORM = re.compile(r"^chữ Nôm form of (.+?)(?: \(“(.+)”\))?\.?$")
HAN_FORM = re.compile(r"^chữ Hán form of (.+?)(?: \(“(.+)”\))?\.?$")


def short_gloss(text):
    """First short sense of a Wiktionary gloss, or None."""
    text = re.sub(r"\([^)]*\)", "", text or "")
    for part in re.split(r"[;,]", text):
        part = part.strip(" .:").strip()
        if not part or re.search(r"[⺀-\U0003FFFF“”\"]", part):
            continue
        if len(part.split()) <= 4 and len(part) <= 28:
            return part[0].lower() + part[1:] if not part[:2].isupper() else part
    return None


def main():
    ap = argparse.ArgumentParser()
    for name in ("kaikki", "unihan", "freq", "out"):
        ap.add_argument("--" + name, required=True)
    ap.add_argument("--font")
    a = ap.parse_args()

    freq = {}
    for i, line in enumerate(open(a.freq, encoding="utf-8")):
        parts = line.split()
        if len(parts) == 2:
            freq[unicodedata.normalize("NFC", parts[0])] = int(parts[1])

    unihan = collections.defaultdict(set)
    for line in open(a.unihan, encoding="utf-8"):
        if "\tkVietnamese\t" in line:
            cp, _, val = line.rstrip("\n").split("\t")
            unihan[chr(int(cp[2:], 16))].update(unicodedata.normalize("NFC", v) for v in val.split())

    lemma_gloss = {}
    glyphs = collections.defaultdict(lambda: {"pairs": [], "readings": set(), "glosses": set()})
    for line in open(a.kaikki, encoding="utf-8"):
        e = json.loads(line)
        word = unicodedata.normalize("NFC", e.get("word", ""))
        senses = e.get("senses", [])
        if len(word) == 1 and is_han(word):
            g = glyphs[word]
            for s in senses:
                for r in s.get("related", []):
                    if any(t.endswith("reading") for t in r.get("tags", [])):
                        g["readings"].add(unicodedata.normalize("NFC", r["word"]))
                gloss = (s.get("glosses") or [""])[0]
                m = FORM.match(gloss)
                if m:
                    for w in re.split(r",\s*", m.group(1)):
                        w = unicodedata.normalize("NFC", w.strip())
                        g["pairs"].append((w, m.group(2), e.get("pos")))
                        g["readings"].add(w)
                    if m.group(2):
                        g["glosses"].add(m.group(2))
                m = HAN_FORM.match(gloss)
                if m:
                    g["readings"].update(unicodedata.normalize("NFC", w.strip()) for w in re.split(r",\s*", m.group(1)))
                    if m.group(2):
                        g["glosses"].add(m.group(2))
        elif " " not in word and word not in lemma_gloss and e.get("pos") in ("noun", "verb", "adj", "adv", "num", "pron", "classifier", "prep", "conj", "particle", "det"):
            for s in senses:
                gloss = (s.get("glosses") or [""])[0]
                if gloss and "form of" not in gloss and "spelling of" not in gloss and "Alternative" not in gloss:
                    lemma_gloss[word] = (gloss, e.get("pos"))
                    break

    cmap = None
    if a.font:
        from fontTools.ttLib import TTFont
        cmap = TTFont(a.font, lazy=True).getBestCmap()

    stats = collections.Counter()
    rows = []
    for glyph, g in glyphs.items():
        best = None
        for word, gloss, pos in g["pairs"]:
            stats["pairs"] += 1
            if " " in word or not word.islower():
                stats["multi-syllable or name"] += 1
                continue
            if word not in unihan.get(glyph, ()):
                stats["reading not in Unihan"] += 1
                continue
            lemma = lemma_gloss.get(word)
            en = short_gloss(gloss) or (short_gloss(lemma[0]) if lemma else None)
            if not en:
                stats["no short gloss"] += 1
                continue
            cand = (freq.get(word, 0), word, en, (lemma[1] if lemma else pos) or pos)
            if best is None or cand > best:
                best = cand
        if not best:
            continue
        if cmap is not None and ord(glyph) not in cmap:
            stats["glyph not in font"] += 1
            continue
        f, word, en, pos = best
        rows.append({
            "c": glyph,
            "word": word,
            "en": en,
            "kind": pos if pos in ("noun", "verb", "adj", "adv", "num") else "other",
            "freq": f,
            "readings": sorted((g["readings"] | unihan.get(glyph, set())) - {word}),
            "glosses": sorted(g["glosses"]),
        })

    # Most frequent words first; several glyphs for one word stay together.
    rows.sort(key=lambda r: (-r["freq"], r["word"], r["c"]))
    for n, r in enumerate(rows, 1):
        r["n"] = n
    path = pathlib.Path(a.out)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"{len(rows)} glyphs, {len({r['word'] for r in rows})} distinct words, {sum(ord(r['c']) > 0xFFFF for r in rows)} outside the BMP")
    print(dict(stats))


if __name__ == "__main__":
    main()
