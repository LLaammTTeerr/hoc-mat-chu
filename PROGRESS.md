# Progress

## Done (2026-11-30)
- Quiz page built: `index.html`, `css/style.css`, `js/quiz.js`, `js/app.js`.
- Decks authored and verified: 20 Mandarin cards (CC-CEDICT release 2026-11-29), 20 Chữ Nôm cards
  (Nôm Lookup Tool, checked 2026-11-30).
- Font subsets bundled with licenses (`fonts/`), coverage recorded in `fonts/coverage.json`.
- Checks passing: `node tools/validate.mjs`, `node tools/test-quiz.mjs`,
  `python3 tools/verify_sources.py --cedict … --nom`.
- Browser playthrough of both decks at 360 px, served from a subdirectory.
- Language switcher (VN/EN) and Mandarin script switcher (giản thể / phồn thể / cả hai): English
  text and traditional example forms added to the decks, fonts rebuilt, checks and browser
  pass re-run.

- Deck expansion: 9,070 generated Mandarin cards in 31 levels (all CC-CEDICT single characters
  with a definition and font coverage; 55 dropped for failed gloss checks, 12 as vulgar, 2 for
  lack of fair wrong options, 49 for no glyph in Noto Serif SC) and 1,186 generated Chữ Nôm
  cards in 4 levels (Wiktionary via Kaikki, confirmed by Unihan kVietnamese). Level selector,
  `data/index.json`, on-demand level data and per-level fonts. Validator, logic tests and
  browser pass re-run on all 37 level files.

## Running
- Nothing.

## Next
- The expansion is merged to `main` and live at https://hannom.lamter.cc (HTTPS enforced),
  deployed 2026-11-30. Later changes: work on `feat/hoc-mat-chu` or a new branch, ask before
  merging to `main`.
- Source downloads (CC-CEDICT, jieba dict, Unihan, Kaikki, vi_50k, fonts) were in the session
  scratchpad and are not in the repo; README lists where to get them.
- Possible follow-ups: review the machine-written glosses level by level; add Wiktionary-only
  Nôm readings (about 2,800 more pairs, single-source).
