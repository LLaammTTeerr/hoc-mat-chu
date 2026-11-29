#!/usr/bin/env python3
"""Rebuild the bundled font subsets after editing the decks.

    pip install fonttools brotli
    python3 tools/build_fonts.py --noto NotoSerifSC-Regular.otf --nomnatong NomNaTong-Regular.ttf

Sources (not kept in this repository):
  Noto Serif SC  https://github.com/notofonts/noto-cjk  (Serif/SubsetOTF/SC, SIL OFL 1.1)
  Nom Na Tong    https://github.com/nomfoundation/font/releases  (MIT)

Each subset holds exactly the Han characters found in its deck file. The script
fails if a source font lacks any of them, then writes fonts/coverage.json from
the cmap of the files it produced (tools/validate.mjs checks decks against it).
"""
import argparse
import json
import pathlib
import sys
import unicodedata

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
DECKS = {
    "tieng-trung": ("data/tieng-trung.json", "fonts/hmc-zh.woff2", "noto"),
    "chu-nom": ("data/chu-nom.json", "fonts/hmc-nom.woff2", "nomnatong"),
}


def han_chars(text):
    return sorted({c for c in text if unicodedata.name(c, "").startswith("CJK ")})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--noto", required=True)
    ap.add_argument("--nomnatong", required=True)
    args = ap.parse_args()
    coverage = {}
    for deck, (data_path, out_path, source) in DECKS.items():
        chars = han_chars((ROOT / data_path).read_text(encoding="utf-8"))
        src = getattr(args, source)
        cmap = TTFont(src, lazy=True).getBestCmap()
        missing = [c for c in chars if ord(c) not in cmap]
        if missing:
            sys.exit(f"{deck}: {src} lacks {' '.join(f'{c} U+{ord(c):X}' for c in missing)}")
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
        out = ROOT / out_path
        subset.save_font(font, str(out), opts)
        built = TTFont(str(out)).getBestCmap()
        lost = [c for c in chars if ord(c) not in built]
        if lost:
            sys.exit(f"{deck}: subset lost {' '.join(lost)}")
        coverage[deck] = {"font": out_path, "codepoints": [f"{ord(c):X}" for c in chars]}
        print(f"{deck}: {len(chars)} characters -> {out_path} ({out.stat().st_size} bytes)")
    (ROOT / "fonts/coverage.json").write_text(json.dumps(coverage, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
