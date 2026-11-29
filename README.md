# Học mặt chữ

A single-page character quiz for Vietnamese-speaking beginners: see one character, pick its
meaning from four options, then learn how to read it. Two decks: **Tiếng Trung**
(modern Mandarin, 20 cards) and **Chữ Nôm** (20 cards).

Two switchers sit under the deck selector: **VN / EN** changes the interface, options and notes
between Vietnamese (default) and English; **Giản thể / Phồn thể / Cả hai** shows the Mandarin
deck in simplified (default), traditional, or both scripts. Both choices are remembered in
`localStorage` and can be changed mid-question without losing progress.

Plain HTML, CSS and JavaScript modules; no build step, no network needed once served.

## Run

```bash
python3 -m http.server 4173
```

Open http://localhost:4173/. Any static server works, including under a subdirectory
(GitHub Pages): every URL in the page is relative.

## Deployment

Live at https://hannom.lamter.cc/ (GitHub Pages, repository `LLaammTTeerr/hoc-mat-chu`).
Every push to `main` runs `.github/workflows/pages.yml`: it checks the decks and the quiz
logic, then publishes `index.html`, `css/`, `js/`, `data/` and `fonts/`. The custom domain is
set in the repository's Pages settings; DNS is a `CNAME` record `hannom` →
`llaammtteerr.github.io`.

## Layout

| Path | What |
| --- | --- |
| `index.html`, `css/style.css` | Page shell, sources dialog, styles |
| `js/quiz.js` | Round logic (shuffle once, grade by option ID, retry) — no DOM |
| `js/app.js` | Rendering and events |
| `js/i18n.js` | Interface strings (Vietnamese, English) |
| `data/tieng-trung.json`, `data/chu-nom.json` | The two decks |
| `fonts/` | Font subsets covering every deck character, licenses, `coverage.json` |
| `tools/` | Validation, logic tests, source re-verification, font rebuild |

## Editing a deck

Each card has `id`, `glyph`, `reading`, an `example`, `source` (`url` + `key`), and one text
block per language, `vi` and `en`, each with `meaning`, three `distractors` and a one- or
two-sentence `note` containing the example. Mandarin cards add `traditional` and
`example.traditional` when they differ from the simplified forms; notes are written in
simplified and converted for display, so a note may only use characters from the headword and
the example word. Option IDs are derived and language-independent: `<id>/ok` is the answer,
`<id>/d1..d3` the distractors.

After editing:

```bash
node tools/validate.mjs
```

```bash
node tools/test-quiz.mjs
```

```bash
python3 tools/verify_sources.py --cedict path/to/cedict_1_0_ts_utf-8_mdbg.txt --nom
```

If a card adds a new Han character, rebuild the font subsets (see `tools/build_fonts.py`).

## Sources and reuse terms

**Tiếng Trung deck.** Simplified and traditional forms and pinyin come from
[CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) (release 2026-11-29),
© CC-CEDICT contributors, published by MDBG under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Adaptations: numbered pinyin
converted to tone marks; Vietnamese and English meanings, distractors and notes translated and written for
this project from the English definitions. `data/tieng-trung.json` is redistributed under
CC BY-SA 4.0.

**Chữ Nôm deck.** Each glyph–reading pair was checked against the
[Nôm Lookup Tool](https://www.nomfoundation.org/nom-tools/Nom-Lookup-Tool?uiLang=vn) of the
Vietnamese Nôm Preservation Foundation (www.nomfoundation.org); every card links to the
Foundation's entry page for its character. Materials on the Foundation's site are
© The Vietnamese Nôm Preservation Foundation, all rights reserved, and its
[terms](https://www.nomfoundation.org/About-the-Foundation/Terms-of-use?uiLang=en) allow
non-commercial use with copyright notice and a link back. Meanings, distractors, examples and
notes are original to this project; examples are modern quốc ngữ phrases, not historical
quotations.

**Fonts.** See `fonts/README.md` (Noto Serif SC, SIL OFL 1.1; Nom Na Tong, MIT).
