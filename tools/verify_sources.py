#!/usr/bin/env python3
"""Re-check every card against its source. Standard library only.

    python3 tools/verify_sources.py --cedict cedict_1_0_ts_utf-8_mdbg.txt   # Mandarin deck, offline
    python3 tools/verify_sources.py --nom                                  # Nôm deck, queries nomfoundation.org

Mandarin: the glyph/traditional/pinyin triple and the example word must be a
CC-CEDICT entry (download: https://www.mdbg.net/chinese/dictionary?page=cc-cedict).
Nôm: the Foundation's Nôm Lookup Tool must list the card's glyph under the
card's reading, the card's entry page must show that reading, and no
distractor may be another reading the tool gives for the glyph.
"""
import argparse
import html
import json
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
TONES = {"a": "āáǎàa", "e": "ēéěèe", "i": "īíǐìi", "o": "ōóǒòo", "u": "ūúǔùu", "ü": "ǖǘǚǜü"}


def mark(syllable):
    """shan1 -> shān, nu:3 -> nǚ, ren5 -> ren"""
    m = re.fullmatch(r"([a-zü:]+)([1-5])", syllable.lower().replace("u:", "ü"))
    if not m:
        return syllable
    body, tone = m.group(1), int(m.group(2))
    for v in ("a", "e"):
        if v in body:
            return body.replace(v, TONES[v][tone - 1], 1)
    if "ou" in body:
        return body.replace("o", TONES["o"][tone - 1], 1)
    for i in range(len(body) - 1, -1, -1):
        if body[i] in TONES:
            return body[:i] + TONES[body[i]][tone - 1] + body[i + 1:]
    return body


def check_mandarin(cedict_path):
    entries = set()
    for line in open(cedict_path, encoding="utf-8"):
        m = re.match(r"(\S+) (\S+) \[([^\]]*)\] /", line)
        if m:
            trad, simp, pinyin = m.groups()
            entries.add((simp, trad, "".join(mark(s) for s in pinyin.split())))
    by_simp = {}
    for simp, trad, py in entries:
        by_simp.setdefault(simp, set()).add(py)
    deck = json.loads((ROOT / "data/tieng-trung.json").read_text(encoding="utf-8"))
    bad = 0
    for c in deck["cards"]:
        trad = c.get("traditional", c["glyph"])
        if (c["glyph"], trad, c["reading"]) not in entries:
            bad += 1
            print(f"FAIL {c['id']}: {c['glyph']} {trad} {c['reading']} is not a CC-CEDICT entry")
        ex = c["example"]
        if ex["reading"] not in by_simp.get(ex["text"], ()):
            bad += 1
            print(f"FAIL {c['id']}: example {ex['text']} {ex['reading']} is not a CC-CEDICT entry")
        if c["glyph"] not in ex["text"]:
            bad += 1
            print(f"FAIL {c['id']}: example does not contain the glyph")
    print(f"tieng-trung: {len(deck['cards'])} cards checked against CC-CEDICT, {bad} problems")
    return bad


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    time.sleep(0.3)
    return urllib.request.urlopen(req, timeout=30).read().decode("utf-8")


def lookup(term):
    q = urllib.parse.urlencode({"uiLang": "vn", "input_type": "rqn_or_hn", "inputText": term, "GO": "GO"})
    page = get("https://www.nomfoundation.org/nom-tools/Nom-Lookup-Tool/Nom-Lookup-Tool?" + q)
    rows = []
    for tr in re.findall(r"<tr>(.*?)</tr>", page, flags=re.S):
        tds = re.findall(r"<td[^>]*>(.*?)</td>", tr, flags=re.S)
        if len(tds) == 5:
            rows.append([html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in tds])
    return rows


def check_nom():
    deck = json.loads((ROOT / "data/chu-nom.json").read_text(encoding="utf-8"))
    bad = 0
    for c in deck["cards"]:
        g, reading = c["glyph"], c["reading"]
        by_reading = [r for r in lookup(reading) if r[1] == g and r[0] == reading]
        readings = {r[0] for r in lookup(g) if r[1] == g}
        detail = html.unescape(re.sub(r"<[^>]+>", " ", get(c["source"]["url"])))
        problems = []
        if not by_reading:
            problems.append("tool does not list the glyph under this reading")
        elif c["source"].get("ref") not in {r[3] for r in by_reading}:
            problems.append(f"source.ref should be one of {sorted({r[3] for r in by_reading})}")
        if reading not in readings:
            problems.append("glyph search does not return this reading")
        if g not in detail or not re.search(rf"Tiếng Việt\s+{re.escape(reading)}\b", detail):
            problems.append("entry page does not show glyph and reading")
        clash = [d for d in c["distractors"] if d in readings or any(d == w for r in readings for w in r.split())]
        if clash:
            problems.append(f"distractor is another reading of the glyph: {clash}")
        bad += len(problems)
        context = by_reading[0][2] if by_reading else "-"
        print(f"{'FAIL' if problems else 'ok  '} {c['id']}: {g} U+{ord(g):X} {reading} | tool context: {context} | all readings: {', '.join(sorted(readings))}" + ("".join(f"\n     {p}" for p in problems)))
    print(f"chu-nom: {len(deck['cards'])} cards checked against the Nôm Lookup Tool, {bad} problems")
    return bad


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--cedict")
    ap.add_argument("--nom", action="store_true")
    a = ap.parse_args()
    if not a.cedict and not a.nom:
        ap.error("give --cedict PATH and/or --nom")
    total = (check_mandarin(a.cedict) if a.cedict else 0) + (check_nom() if a.nom else 0)
    sys.exit(1 if total else 0)
