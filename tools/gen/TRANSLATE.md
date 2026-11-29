# Gloss batch instructions

You are writing short quiz glosses for Chinese characters, in English and Vietnamese.
Work only from the input file and your own knowledge of Chinese and Vietnamese. No web lookups.

## Input

A JSONL file, one character per line:

- `n` — row number (copy it to the output unchanged)
- `c` — simplified Chinese character
- `py` — its Mandarin reading
- `defs` — CC-CEDICT English definitions for that reading
- `w`, `wpy`, `wdefs` — optional example word, its pinyin and its CC-CEDICT definitions

## Output

A JSONL file with exactly one line per input line, same order:

```
{"n": 123, "en": "mountain", "vi": "núi", "kind": "noun", "wen": "mountain road", "wvi": "đường núi"}
```

- `en` — the main sense of the character **for this reading**, as a short English gloss.
  Pick the most basic, common modern sense (usually CC-CEDICT's first, but use judgment).
  One sense only: 1–3 words (4 at most), lowercase, no parentheses, commas or semicolons.
  Verbs start with "to " (`to wash`).
- `vi` — the **same sense** as a natural Vietnamese gloss, 1–3 words (4 at most), lowercase.
  Use the everyday Vietnamese word, not a Hán-Việt transliteration: 山 → `núi`, not `sơn`;
  水 → `nước`. Bare verbs (`rửa`), nouns without classifier (`chó`, not `con chó`).
- `kind` — part of speech of the gloss: `noun`, `verb`, `adj`, `adv`, `num`, `func`
  (particles, prepositions, conjunctions, pronouns, measure words) or `other`.
- `wen`, `wvi` — only when the input line has `w`: short English and Vietnamese glosses of the
  example word (1–4 words each), same style. Leave both out when there is no `w`.
  If the example word is vulgar, offensive, or a proper name, write `"wen": null, "wvi": null`.

Special cases:

- Grammatical words: describe the function, e.g. `"en": "question particle", "vi": "trợ từ nghi vấn", "kind": "func"`.
- A specific plant, animal, mineral, tool, place type etc. with no common Vietnamese name:
  use a category gloss in both languages, e.g. `"en": "a kind of fish", "vi": "một loài cá"`.
  The two glosses must say the same thing.
- A character whose only sense is vulgar, sexual or a slur: write `{"n": 123, "skip": "vulgar"}`.
- Never put Chinese characters, pinyin or double quotes inside a gloss.
- Never skip or merge lines. The output must have as many lines as the input.

## How to work

1. Read the input file.
2. Go through it in chunks of about 100 lines. Append each finished chunk to the output file
   with Bash (`cat >> OUTPUT <<'EOF' … EOF`) so no single write is huge. Start by making sure
   the output file does not already exist (delete it if it does).
3. When done, check with a short Python one-liner that the output has the same number of
   lines as the input, every line parses as JSON, and the `n` values match the input in order.
   Fix anything that is off.
4. Do not edit any other file. Reply with one line: `batch NN: X lines, Y skipped`.
