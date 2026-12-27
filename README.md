# Học mặt chữ

A single-page character quiz for Vietnamese-speaking beginners: see one character, pick its
meaning from four options, then learn how to read it. Two decks, **Tiếng Trung** (modern
Mandarin) and **Chữ Nôm**, each with:

- a **starter level** of 20 cards, written and checked by hand against the sources;
- **generated levels** of up to 300 cards (9,070 Mandarin characters in 31 levels,
  1,186 Nôm characters in 4 levels), built by the scripts in `tools/gen/` and
  **not reviewed card by card**. Every generated card says so in its note.

Controls under the deck selector: **VN / EN** switches the interface, options and notes between
Vietnamese (default) and English; the **level** menu picks a level, whose data and font load on
demand; **Giản thể / Phồn thể / Cả hai** shows the Mandarin deck in simplified (default),
traditional, or both scripts. Choices are remembered in `localStorage` and can be changed
mid-question without losing progress.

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
| `data/tieng-trung.json`, `data/chu-nom.json` | The two hand-checked starter levels |
| `data/index.json`, `data/levels/` | Level list and the generated levels |
| `fonts/`, `fonts/levels/` | One font subset per level, licenses, `coverage.json` |
| `tools/` | Validation, logic tests, source re-verification, font rebuild |
| `tools/gen/` | Generators for the numbered levels |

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
node tools/test-app.mjs
```

```bash
python3 tools/verify_sources.py --cedict path/to/cedict_1_0_ts_utf-8_mdbg.txt --nom
```

If a card adds a new Han character, rebuild the font subsets (see `tools/build_fonts.py`).

## Generated levels

The numbered levels are rebuilt from downloaded sources (none are kept in the repository):

```bash
python3 tools/gen/zh_candidates.py --cedict cedict.txt --jieba dict.txt --out tools/gen/work/zh-candidates.jsonl
```

```bash
python3 tools/gen/nom_candidates.py --kaikki kaikki.org-dictionary-Vietnamese.jsonl --unihan Unihan_Readings.txt --freq vi_50k.txt --font NomNaTong-Regular.ttf --out tools/gen/work/nom-candidates.jsonl
```

```bash
python3 tools/gen/build_levels.py
```

Then rebuild the fonts with `tools/build_fonts.py` and run the checks above.

- **Mandarin.** One card per single-character CC-CEDICT headword that has a real definition
  and is covered by Noto Serif SC. The reading and example word are the ones the most frequent
  CC-CEDICT words use (frequencies from jieba's `dict.txt`), and characters are ordered by
  frequency. The short English gloss and its Vietnamese translation were written by a language
  model from the CC-CEDICT definitions (`tools/gen/TRANSLATE.md` is the brief,
  `tools/gen/zh-glosses.jsonl` the result) and are unreviewed. Characters whose only sense is
  vulgar are left out.
- **Chữ Nôm.** One card per character that English Wiktionary gives as the chữ Nôm form of a
  one-syllable word, kept only when Unicode's Unihan database (`kVietnamese`) lists the same
  reading for that character. In Vietnamese the learner picks the word the character writes;
  in English, its gloss. Ordered by word frequency (FrequencyWords `vi_50k`).
- **Wrong options** are drawn from other cards of the same level with a seeded shuffle. An
  option is rejected if its gloss appears in the target's definitions, shares a content word
  with the answer, or is another known reading of the glyph. This filters obvious overlaps but
  cannot guarantee that no wrong option is a near-synonym.

### Quality estimate

A second language-model pass (not a human review) audited 300 randomly sampled generated
cards on 2026-11-30:

| Deck | Sample | Wrong gloss or unfair options | Any problem, including minor ones |
| --- | --- | --- | --- |
| Mandarin | 200 | 3 (1.5%) | 14 (7.0%) |
| Chữ Nôm | 100 | 4 (4.0%) | 14 (14.0%) |

Typical problems: a Nôm gloss taken from a different word with the same spelling, a Vietnamese
gloss that is broader than the English one, and a wrong option that is a near-synonym of the
answer.

## Sources and reuse terms

**Tiếng Trung, all levels.** Simplified and traditional forms and pinyin come from
[CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) (release 2026-11-29),
© CC-CEDICT contributors, published by MDBG under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Adaptations: numbered pinyin
converted to tone marks; Vietnamese and English meanings, distractors and notes translated and written for
this project from the English definitions (by hand for the starter level, by machine for the
generated levels). `data/tieng-trung.json` and `data/levels/tieng-trung-*.json` are
redistributed under CC BY-SA 4.0. Ordering uses jieba word frequencies (MIT).

**Chữ Nôm, starter level.** Each glyph–reading pair was checked against the
[Nôm Lookup Tool](https://www.nomfoundation.org/nom-tools/Nom-Lookup-Tool?uiLang=vn) of the
Vietnamese Nôm Preservation Foundation (www.nomfoundation.org); every card links to the
Foundation's entry page for its character. Materials on the Foundation's site are
© The Vietnamese Nôm Preservation Foundation, all rights reserved, and its
[terms](https://www.nomfoundation.org/About-the-Foundation/Terms-of-use?uiLang=en) allow
non-commercial use with copyright notice and a link back. Meanings, distractors, examples and
notes are original to this project; examples are modern quốc ngữ phrases, not historical
quotations.

**Chữ Nôm, generated levels.** Glyph–word pairs and English glosses come from
[English Wiktionary](https://en.wiktionary.org/) © Wiktionary contributors, CC BY-SA 4.0, read
through the [Kaikki.org](https://kaikki.org/dictionary/Vietnamese/) extract; readings are
cross-checked against the Unicode Unihan database (`kVietnamese`, Unicode License v3); order
uses [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0). These
levels do not use the Nôm Foundation's data. `data/levels/chu-nom-*.json` are redistributed
under CC BY-SA 4.0.

**Fonts.** See `fonts/README.md` (Noto Serif SC, SIL OFL 1.1; Nom Na Tong, MIT).
