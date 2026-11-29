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

## Running
- Nothing.

## Next
- All work is committed on branch `feat/hoc-mat-chu` (no remote, nothing pushed; `main` has no commits yet).
- Optional: more cards per deck (verified alternates: 𩯀 tóc, 㙁 muối, 𩚵 cơm, 𩄲 mây; 风, 云, 鸡, 猪, 海, 河, 石, 耳).
