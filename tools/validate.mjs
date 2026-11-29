#!/usr/bin/env node
// Structural checks for every level listed in data/index.json. Run: node tools/validate.mjs
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { optionsFor, answerId } from "../js/quiz.js";

const root = new URL("../", import.meta.url);
const pathOf = (p) => fileURLToPath(new URL(p, root));
const read = (p) => readFileSync(pathOf(p), "utf8");
const index = JSON.parse(read("data/index.json"));
const coverage = JSON.parse(read("fonts/coverage.json"));
const HAN = /\p{Script=Han}/gu;
const LANGS = ["vi", "en"];
const norm = (s) => s.normalize("NFC").trim().toLowerCase();

const errors = [];
const seenIds = new Map();
let total = 0;

for (const deckEntry of index.decks) {
  const deckId = deckEntry.id;
  let deckTotal = 0;
  for (const level of deckEntry.levels) {
    const path = level.file;
    const raw = read(path);
    if (raw.includes("�")) errors.push(`${path}: contains U+FFFD (broken encoding)`);
    if (raw !== raw.normalize("NFC")) errors.push(`${path}: not NFC-normalized`);
    const deck = JSON.parse(raw);
    const generated = deck.meta.generated === true;
    if (deck.meta.deck !== deckId) errors.push(`${path}: meta.deck mismatch`);
    if (generated !== (level.id !== "starter")) errors.push(`${path}: only non-starter levels may be generated`);
    if (generated && !(deck.meta.notice?.vi && deck.meta.notice?.en)) errors.push(`${path}: generated level needs a notice`);
    if (level.count !== deck.cards.length) errors.push(`${path}: index says ${level.count} cards, file has ${deck.cards.length}`);
    if (!existsSync(pathOf(level.font))) errors.push(`${path}: font ${level.font} is missing`);
    const covered = new Set(coverage[path]?.codepoints ?? []);
    if (!coverage[path]) errors.push(`${path}: no entry in fonts/coverage.json`);
    const fail = (card, msg) => errors.push(`${path} ${card.id ?? "?"}: ${msg}`);

    for (const card of deck.cards) {
      if (!/^[a-z0-9-]+$/.test(card.id ?? "")) fail(card, "bad id");
      if (seenIds.has(card.id)) fail(card, `duplicate id (also in ${seenIds.get(card.id)})`);
      seenIds.set(card.id, path);

      const glyph = Array.from(card.glyph ?? "");
      if (glyph.length !== 1 || !card.glyph.match(HAN)) fail(card, "glyph must be one Han code point");
      if (!card.reading?.trim()) fail(card, "missing reading");
      // Hand-checked cards always carry an example; generated ones only when a suitable word exists.
      const needsExample = !generated || card.checked;
      if (needsExample && !card.example?.text) fail(card, "missing example.text");

      // Han characters allowed in notes: the headword and the example word (script switching relies on it).
      const known = new Set([...Array.from(card.glyph ?? ""), ...Array.from(card.example?.text ?? "")]);

      for (const lang of LANGS) {
        const t = card[lang];
        const where = (msg) => fail(card, `${lang}: ${msg}`);
        if (!t?.meaning?.trim() || !t?.note?.trim()) { where("missing meaning or note"); continue; }
        if (!Array.isArray(t.distractors) || t.distractors.length !== 3) { where("needs three distractors"); continue; }
        const opts = optionsFor(card, lang);
        if (new Set(opts.map((o) => norm(o.text))).size !== 4) where("four choices are not distinct");
        if (new Set(opts.map((o) => o.id)).size !== 4) where("option ids are not distinct");
        if (opts.filter((o) => o.id === answerId(card)).length !== 1) where("needs exactly one keyed answer");
        if (opts.some((o) => !o.text.trim() || o.text.match(HAN))) where("empty choice or Han characters in a choice");
        const words = opts.map((o) => o.text.trim().split(/\s+/).length);
        if (Math.max(...words) - Math.min(...words) > 1) where("choice lengths differ by more than one word");
        if (deckId === "chu-nom" && t.distractors.some((d) => norm(d) === norm(card.reading))) where("a distractor equals the reading");

        const sentences = t.note.split(/(?<=[.!?])\s+/).filter(Boolean).length;
        if (sentences < 1 || sentences > 2) where(`note has ${sentences} sentences (want 1-2)`);
        if (card.example?.text && !t.note.includes(card.example.text)) where("note must contain example.text");
        if (deckId === "tieng-trung" && card.example && !t.note.includes(card.example.reading)) where("note must show the example's pinyin");
        if (deckId === "chu-nom" && !t.note.includes(`“${card.reading}”`)) where("note must state the reading");
        for (const ch of t.note.match(HAN) ?? []) if (!known.has(ch)) where(`note uses ${ch}, which is not in the headword or example`);
      }

      // Source locator: URL plus lookup key, and the URL must point at this glyph.
      const key = card.source?.key ?? "";
      let url;
      try { url = new URL(card.source?.url); } catch { fail(card, "source.url is not a URL"); }
      if (!key.trim()) fail(card, "missing source.key");
      if (url && url.protocol !== "https:") fail(card, "source.url must be https");
      const cp = card.glyph ? card.glyph.codePointAt(0) : 0;
      if (url && deckId === "tieng-trung") {
        if (url.hostname !== "www.mdbg.net" || url.searchParams.get("wdqb") !== card.glyph) fail(card, "MDBG link does not query this glyph");
        if (key !== card.glyph) fail(card, "source.key should be the glyph");
        if (card.traditional && Array.from(card.traditional).length !== 1) fail(card, "traditional must be one code point");
        if (card.example) {
          if (!card.example.reading) fail(card, "example needs a reading");
          const exTrad = card.example.traditional;
          if (exTrad && Array.from(exTrad).length !== Array.from(card.example.text).length) fail(card, "example.traditional must match example.text character for character");
          // The headword must map to the same traditional form inside the example word.
          const at = Array.from(card.example.text).indexOf(card.glyph);
          if (at < 0) fail(card, "example does not contain the glyph");
          else if (Array.from(exTrad ?? card.example.text)[at] !== (card.traditional ?? card.glyph)) fail(card, "traditional headword and traditional example disagree");
        }
      }
      if (url && deckId === "chu-nom" && !generated) {
        if (url.hostname !== "www.nomfoundation.org" || parseInt(url.searchParams.get("codepoint"), 16) !== cp) fail(card, "Foundation link does not point at this glyph");
        if (key !== `U+${cp.toString(16).toUpperCase()}`) fail(card, "source.key should be the glyph's U+ code point");
      }
      if (url && deckId === "chu-nom" && generated) {
        // Non-BMP glyphs must survive URL encoding and decoding.
        if (url.hostname !== "en.wiktionary.org" || decodeURIComponent(new URL(url.href).pathname) !== `/wiki/${card.glyph}`) fail(card, "Wiktionary link does not point at this glyph");
        if (key !== card.glyph) fail(card, "source.key should be the glyph");
      }

      // Every Han character shipped with the card must be in the level's font subset.
      for (const ch of new Set(JSON.stringify(card).match(HAN) ?? [])) {
        if (!covered.has(ch.codePointAt(0).toString(16).toUpperCase())) fail(card, `font subset lacks ${ch}`);
      }
      if (url && deckId === "tieng-trung" && decodeURIComponent(new URL(url.href).search).slice(-card.glyph.length) !== card.glyph) fail(card, "glyph lost in URL encoding");
    }
    deckTotal += deck.cards.length;
  }
  total += deckTotal;
  const starter = deckEntry.levels.find((l) => l.id === "starter");
  console.log(`${deckId}: ${starter.count} hand-checked starter cards + ${deckTotal - starter.count} generated cards in ${deckEntry.levels.length - 1} levels`);
}

if (errors.length) {
  console.error(errors.slice(0, 40).join("\n"));
  if (errors.length > 40) console.error(`… and ${errors.length - 40} more`);
  process.exit(1);
}
console.log(`OK (${total} cards): unique ids, four distinct choices and one keyed answer in each language, source locator and font coverage on every card`);
