#!/usr/bin/env node
// Structural checks for both decks. Run: node tools/validate.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { optionsFor, answerId } from "../js/quiz.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(fileURLToPath(new URL(p, root)), "utf8");
const DECKS = { "tieng-trung": "data/tieng-trung.json", "chu-nom": "data/chu-nom.json" };
const coverage = JSON.parse(read("fonts/coverage.json"));
const HAN = /\p{Script=Han}/gu;
const LANGS = ["vi", "en"];
const norm = (s) => s.normalize("NFC").trim().toLowerCase();

const errors = [];
const seenIds = new Map();

for (const [deckId, path] of Object.entries(DECKS)) {
  const raw = read(path);
  if (raw.includes("�")) errors.push(`${path}: contains U+FFFD (broken encoding)`);
  if (raw !== raw.normalize("NFC")) errors.push(`${path}: not NFC-normalized`);
  const deck = JSON.parse(raw);
  const covered = new Set(coverage[deckId].codepoints);
  const fail = (card, msg) => errors.push(`${deckId}/${card.id ?? "?"}: ${msg}`);
  if (deck.meta.deck !== deckId) errors.push(`${path}: meta.deck mismatch`);

  for (const card of deck.cards) {
    if (!/^[a-z0-9-]+$/.test(card.id ?? "")) fail(card, "bad id");
    if (seenIds.has(card.id)) fail(card, `duplicate id (also in ${seenIds.get(card.id)})`);
    seenIds.set(card.id, deckId);

    const glyph = Array.from(card.glyph ?? "");
    if (glyph.length !== 1 || !card.glyph.match(HAN)) fail(card, "glyph must be one Han code point");
    if (!card.reading?.trim()) fail(card, "missing reading");
    if (!card.example?.text) fail(card, "missing example.text");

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
      if (!t.note.includes(card.example.text)) where("note must contain example.text");
      if (deckId === "tieng-trung" && !t.note.includes(card.example.reading)) where("note must show the example's pinyin");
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
      if (!card.example.reading) fail(card, "example needs a reading");
      if (card.traditional && Array.from(card.traditional).length !== 1) fail(card, "traditional must be one code point");
      const exTrad = card.example.traditional;
      if (exTrad && Array.from(exTrad).length !== Array.from(card.example.text).length) fail(card, "example.traditional must match example.text character for character");
      // The headword must map to the same traditional form inside the example word.
      const at = Array.from(card.example.text).indexOf(card.glyph);
      if (at < 0) fail(card, "example does not contain the glyph");
      else if (Array.from(exTrad ?? card.example.text)[at] !== (card.traditional ?? card.glyph)) fail(card, "traditional headword and traditional example disagree");
    }
    if (url && deckId === "chu-nom") {
      if (url.hostname !== "www.nomfoundation.org" || parseInt(url.searchParams.get("codepoint"), 16) !== cp) fail(card, "Foundation link does not point at this glyph");
      if (key !== `U+${cp.toString(16).toUpperCase()}`) fail(card, "source.key should be the glyph's U+ code point");
    }

    // Every Han character shipped with the card must be in the bundled font subset.
    const text = JSON.stringify(card);
    for (const ch of new Set(text.match(HAN) ?? [])) {
      if (!covered.has(ch.codePointAt(0).toString(16).toUpperCase())) fail(card, `font subset lacks ${ch}`);
    }
    // Round-trip: surrogate pairs must survive JSON and URL handling.
    if (url && deckId === "tieng-trung" && decodeURIComponent(new URL(url.href).search).slice(-card.glyph.length) !== card.glyph) fail(card, "glyph lost in URL encoding");
  }
  console.log(`${deckId}: ${deck.cards.length} cards`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("OK: unique ids, four distinct choices and one keyed answer in each language, source locator and font coverage on every card");
