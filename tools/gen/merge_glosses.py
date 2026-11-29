#!/usr/bin/env python3
"""Collect the gloss batches into tools/gen/zh-glosses.jsonl (keyed by character).

    python3 tools/gen/merge_glosses.py

Reads tools/gen/work/zh-kept.jsonl and tools/gen/work/batches/zh-out-*.jsonl.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
WORK = ROOT / "tools/gen/work"

rows = {}
for line in open(WORK / "zh-kept.jsonl", encoding="utf-8"):
    r = json.loads(line)
    rows[r["n"]] = r
out, bad, seen = [], 0, set()
for path in sorted((WORK / "batches").glob("zh-out-*.jsonl")):
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if not line:
            continue
        try:
            g = json.loads(line)
            r = rows[g["n"]]
        except (ValueError, KeyError):
            bad += 1
            continue
        if g["n"] in seen:
            continue
        seen.add(g["n"])
        item = {"c": r["c"], "py": r["py"]}
        if g.get("skip"):
            item["skip"] = g["skip"]
        else:
            item.update(en=g.get("en"), vi=g.get("vi"), kind=g.get("kind", "other"))
            if r.get("w"):
                item.update(w=r["w"], wen=g.get("wen"), wvi=g.get("wvi"))
        out.append((g["n"], item))
out.sort(key=lambda x: x[0])
with open(ROOT / "tools/gen/zh-glosses.jsonl", "w", encoding="utf-8") as f:
    for _, item in out:
        f.write(json.dumps(item, ensure_ascii=False) + "\n")
print(f"{len(out)} glosses merged, {sum('skip' in i for _, i in out)} marked skip, {bad} unreadable lines")
