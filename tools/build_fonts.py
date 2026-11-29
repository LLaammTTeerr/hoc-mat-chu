#!/usr/bin/env python3
"""Rebuild the bundled font subsets after editing or regenerating the decks.

    pip install fonttools brotli
    python3 tools/build_fonts.py --noto NotoSerifSC-Regular.otf --nomnatong NomNaTong-Regular.ttf

Sources (not kept in this repository):
  Noto Serif SC  https://github.com/notofonts/noto-cjk  (Serif/SubsetOTF/SC, SIL OFL 1.1)
  Nom Na Tong    https://github.com/nomfoundation/font/releases  (MIT)

One subset is built per level listed in data/index.json, holding exactly the Han
characters found in that level's file. The script fails if a source font lacks
any of them, then writes fonts/coverage.json from the cmap of the files it
produced (tools/validate.mjs checks every level against it).
"""
import argparse
import json
import pathlib
import sys
import unicodedata

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE = {"tieng-trung": "noto", "chu-nom": "nomnatong"}


def han_chars(text):
    return sorted({c for c in text if unicodedata.name(c, "").startswith("CJK ")})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--noto", required=True)
    ap.add_argument("--nomnatong", required=True)
    args = ap.parse_args()
    index = json.loads((ROOT / "data/index.json").read_text(encoding="utf-8"))
    cmaps = {}
    coverage = {}
    total = 0
    for deck in index["decks"]:
        src = getattr(args, SOURCE[deck["id"]])
        if src not in cmaps:
            cmaps[src] = TTFont(src, lazy=True).getBestCmap()
        for level in deck["levels"]:
            chars = han_chars((ROOT / level["file"]).read_text(encoding="utf-8"))
            missing = [c for c in chars if ord(c) not in cmaps[src]]
            if missing:
                sys.exit(f"{level['file']}: {src} lacks {' '.join(f'{c} U+{ord(c):X}' for c in missing)}")
            opts = subset.Options()
            opts.flavor = "woff2"
            opts.hinting = False
            opts.desubroutinize = True
            opts.layout_features = []
            opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
            font = subset.load_font(src, opts)
            sub = subset.Subsetter(opts)
            sub.populate(unicodes=[ord(c) for c in chars])
            sub.subset(font)
            out = ROOT / level["font"]
            out.parent.mkdir(parents=True, exist_ok=True)
            subset.save_font(font, str(out), opts)
            built = TTFont(str(out)).getBestCmap()
            lost = [c for c in chars if ord(c) not in built]
            if lost:
                sys.exit(f"{level['file']}: subset lost {' '.join(lost)}")
            coverage[level["file"]] = {"font": level["font"], "codepoints": [f"{ord(c):X}" for c in chars]}
            total += out.stat().st_size
            print(f"{level['file']}: {len(chars)} characters -> {level['font']} ({out.stat().st_size} bytes)")
    (ROOT / "fonts/coverage.json").write_text(json.dumps(coverage) + "\n", encoding="utf-8")
    print(f"{len(coverage)} subsets, {total} bytes in total")


if __name__ == "__main__":
    main()
