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
    for (const f of ["reading", "meaning", "note"]) if (!card[f]?.trim()) fail(card, `missing ${f}`);

    if (!Array.isArray(card.distractors) || card.distractors.length !== 3) fail(card, "needs three distractors");
    else {
      const opts = optionsFor(card);
      if (new Set(opts.map((o) => norm(o.text))).size !== 4) fail(card, "four choices are not distinct");
      if (new Set(opts.map((o) => o.id)).size !== 4) fail(card, "option ids are not distinct");
      if (opts.filter((o) => o.id === answerId(card)).length !== 1) fail(card, "needs exactly one keyed answer");
      if (opts.some((o) => !o.text.trim() || o.text.match(HAN))) fail(card, "empty or non-Vietnamese choice");
      const words = opts.map((o) => o.text.trim().split(/\s+/).length);
      if (Math.max(...words) - Math.min(...words) > 1) fail(card, "choice lengths differ by more than one word");
      if (deckId === "chu-nom" && card.distractors.some((d) => norm(d) === norm(card.reading))) fail(card, "a distractor equals the reading");
    }

    const sentences = card.note?.split(/(?<=[.!?])\s+/).filter(Boolean).length ?? 0;
    if (sentences < 1 || sentences > 2) fail(card, `note has ${sentences} sentences (want 1-2)`);
    if (!card.example?.text || !card.note?.includes(card.example.text)) fail(card, "note must contain example.text");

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
      if (!card.example.reading || !card.example.meaning) fail(card, "example needs reading and meaning");
      if (!card.note.includes(card.example.reading)) fail(card, "note must show the example's pinyin");
      if (card.traditional && Array.from(card.traditional).length !== 1) fail(card, "traditional must be one code point");
    }
    if (url && deckId === "chu-nom") {
      if (url.hostname !== "www.nomfoundation.org" || parseInt(url.searchParams.get("codepoint"), 16) !== cp) fail(card, "Foundation link does not point at this glyph");
      if (key !== `U+${cp.toString(16).toUpperCase()}`) fail(card, "source.key should be the glyph's U+ code point");
      if (!card.note.includes(`“${card.reading}”`)) fail(card, "note must state the reading");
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
console.log("OK: unique ids, four distinct choices, one keyed answer, source locator and font coverage on every card");
