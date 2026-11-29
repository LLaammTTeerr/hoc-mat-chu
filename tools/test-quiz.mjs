#!/usr/bin/env node
// Logic tests for js/quiz.js. Run: node tools/test-quiz.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ROUND_SIZE, optionsFor, answerId, pickCards, prepareRound, answer, advance, score, missed } from "../js/quiz.js";

const load = (p) => JSON.parse(readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8")).cards;
const wrongId = (q) => q.optionIds.find((id) => !id.endsWith("/ok"));
const play = (round, wrongAt = []) => {
  round.questions.forEach((q, i) => {
    assert.ok(answer(round, wrongAt.includes(i) ? wrongId(q) : `${q.cardId}/ok`));
    assert.ok(advance(round));
  });
};

const index = JSON.parse(readFileSync(fileURLToPath(new URL("../data/index.json", import.meta.url)), "utf8"));
const files = index.decks.flatMap((d) => d.levels.map((l) => `../${l.file}`));
for (const file of files) {
  const cards = load(file);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const seen = new Set();

  // A round has up to ten distinct cards, each with its four options.
  const round = prepareRound(pickCards(cards, seen, ROUND_SIZE));
  assert.equal(round.questions.length, Math.min(ROUND_SIZE, cards.length));
  assert.equal(new Set(round.questions.map((q) => q.cardId)).size, round.questions.length);
  for (const q of round.questions) {
    assert.deepEqual([...q.optionIds].sort(), optionsFor(byId.get(q.cardId)).map((o) => o.id).sort());
    assert.equal(q.optionIds.filter((id) => id === answerId(byId.get(q.cardId))).length, 1);
  }

  // Order is fixed once prepared.
  const order = JSON.stringify(round.questions);

  // A second answer (double-click) is ignored and cannot change the score.
  const q0 = round.questions[0];
  assert.equal(advance(round), false, "cannot skip an unanswered question");
  assert.equal(answer(round, wrongId(q0)), true);
  assert.equal(answer(round, `${q0.cardId}/ok`), false);
  assert.equal(answer(round, wrongId(q0)), false);
  assert.equal(score(round), 0);
  assert.equal(answer(round, "nope/ok"), false);
  assert.ok(advance(round));
  for (let i = 1; i < round.questions.length; i++) {
    const q = round.questions[i];
    assert.ok(answer(round, `${q.cardId}/ok`));
    assert.equal(answer(round, `${q.cardId}/ok`), false);
    assert.ok(advance(round));
  }
  assert.equal(round.done, true);
  assert.equal(advance(round), false);
  assert.equal(JSON.stringify(round.questions), order);
  assert.equal(score(round), round.questions.length - 1);

  // One mistake -> the retry round has exactly that one question.
  const m = missed(round);
  assert.deepEqual(m, [{ cardId: q0.cardId, optionId: wrongId(q0) }]);
  const retry = prepareRound(m.map((x) => byId.get(x.cardId)), { kind: "retry" });
  assert.equal(retry.questions.length, 1);
  assert.equal(retry.questions[0].cardId, q0.cardId);
  play(retry);
  assert.equal(score(retry), 1);
  assert.equal(missed(retry).length, 0);

  // Three mistakes -> three retry questions.
  const r3 = prepareRound(pickCards(cards, seen, ROUND_SIZE));
  play(r3, [1, 4, 7]);
  assert.equal(score(r3), r3.questions.length - 3);
  assert.equal(missed(r3).length, 3);

  // Perfect run.
  const perfect = prepareRound(pickCards(cards, seen, ROUND_SIZE));
  play(perfect);
  assert.equal(score(perfect), perfect.questions.length);
  assert.equal(missed(perfect).length, 0);

  // Consecutive new rounds cover the whole deck before repeating.
  const s = new Set();
  const a = pickCards(cards, s, ROUND_SIZE).map((c) => c.id);
  const b = pickCards(cards, s, ROUND_SIZE).map((c) => c.id);
  if (cards.length >= 2 * ROUND_SIZE) assert.equal(new Set([...a, ...b]).size, 2 * ROUND_SIZE);
}
console.log(`OK: quiz logic on ${files.length} level files`);
