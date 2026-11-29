#!/usr/bin/env python3
"""Step 1 of the generated Mandarin deck: one candidate per simplified character in CC-CEDICT.

    python3 tools/gen/zh_candidates.py --cedict cedict.txt --jieba dict.txt --out tools/gen/work/zh-candidates.jsonl

For every single-character headword with a real definition it picks
  * the reading (and traditional form) that the most frequent CC-CEDICT words use,
  * an example word: the most frequent two-character CC-CEDICT word with that reading,
and ranks the characters by frequency. Frequencies come from jieba's dict.txt
(MIT, https://github.com/fxsjy/jieba); it only decides order and choice, nothing
from it is copied into the decks.
"""
import argparse
import collections
import json
import pathlib

from common import is_han, marked, read_cedict, real_senses, toneless

BAD_WORD = ("variant of", "see ", "abbr. for", "(old)", "(archaic)", "(dialect)", "(literary)", "(slang)", "(vulgar)", "(Tw)", "(Cant.)", "(Internet slang)", "(coll.)", "erhua variant", "surname ")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cedict", required=True)
    ap.add_argument("--jieba", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    word_freq = {}
    for line in open(a.jieba, encoding="utf-8"):
        parts = line.split()
        if len(parts) >= 2 and parts[1].isdigit():
            word_freq[parts[0]] = int(parts[1])
    char_freq = collections.Counter()
    for w, f in word_freq.items():
        for ch in w:
            char_freq[ch] += f

    singles = collections.defaultdict(list)  # simp -> [(trad, pinyin, senses)]
    words = collections.defaultdict(list)  # simp char -> [(i, trad, simp, syllables, senses)]
    productivity = collections.Counter()
    for trad, simp, pinyin, senses in read_cedict(a.cedict):
        if len(simp) == 1:
            if is_han(simp) and pinyin[:1].islower():
                singles[simp].append((trad, pinyin, senses))
            continue
        syl = pinyin.split()
        if len(syl) != len(simp) or len(trad) != len(simp) or not all(is_han(c) for c in simp):
            continue
        for i, ch in enumerate(simp):
            productivity[ch] += 1
            if len(simp) <= 4:
                words[ch].append((i, trad, simp, syl, senses))

    out = []
    for simp, entries in singles.items():
        entries = [(t, p, real_senses(s)) for t, p, s in entries]
        entries = [e for e in entries if e[2]]
        if not entries:
            continue

        def score(entry):
            trad, pinyin, _ = entry
            total = 0
            for i, wt, ws, syl, _ in words[simp]:
                if wt[i] == trad and toneless(syl[i]) == toneless(pinyin) and (syl[i][-1] in (pinyin[-1], "5")):
                    total += word_freq.get(ws, 0) + 1
            return total

        entries.sort(key=lambda e: (-score(e), -len(e[2])))
        trad, pinyin, senses = entries[0]

        best = None
        for size in (2, 3):
            cands = []
            for i, wt, ws, syl, wsenses in words[simp]:
                if len(ws) != size or wt[i] != trad or toneless(syl[i]) != toneless(pinyin) or syl[i][-1] not in (pinyin[-1], "5"):
                    continue
                if any(not s[:1].islower() for s in syl) or ws[0] == ws[1]:
                    continue
                first = wsenses[0]
                if any(b in first for b in BAD_WORD) or not real_senses(wsenses):
                    continue
                cands.append((word_freq.get(ws, 0), -len(first), ws, wt, " ".join(syl), real_senses(wsenses)))
            if cands:
                cands.sort(reverse=True)
                if cands[0][0] > 0 or size == 3:
                    best = cands[0]
                    break
                best = best or cands[0]
        row = {
            "c": simp,
            "t": trad,
            "py": marked(pinyin),
            "defs": "; ".join(senses)[:220],
            "freq": char_freq.get(simp, 0),
            "prod": productivity.get(simp, 0),
            "others": sorted({marked(p) for _, p, _ in entries[1:]} - {marked(pinyin)}),
            "alldefs": " / ".join("; ".join(s) for _, _, s in entries)[:600],
        }
        if best:
            row.update({"w": best[2], "wt": best[3], "wpy": marked(best[4]), "wdefs": "; ".join(best[5])[:140], "wfreq": best[0]})
        out.append(row)

    out.sort(key=lambda r: (-r["freq"], -r["prod"], r["c"]))
    for n, r in enumerate(out, 1):
        r["n"] = n
    path = pathlib.Path(a.out)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        for r in out:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    with_word = sum("w" in r for r in out)
    print(f"{len(out)} characters, {with_word} with an example word, {sum(r['freq'] > 0 for r in out)} with a frequency")


if __name__ == "__main__":
    main()
