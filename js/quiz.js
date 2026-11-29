// Pure quiz logic: no DOM, so it can be tested with Node (tools/test-quiz.mjs).

export const ROUND_SIZE = 10;

export function shuffle(items, rng = Math.random) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Stable option IDs: "<cardId>/ok" is the keyed answer, "/d1".."/d3" the distractors. */
export function answerId(card) {
  return `${card.id}/ok`;
}

/** Option IDs do not depend on the language, so a round survives a language switch. */
export function optionsFor(card, lang = "vi") {
  const t = card[lang];
  return [
    { id: answerId(card), text: t.meaning },
    ...t.distractors.map((text, i) => ({ id: `${card.id}/d${i + 1}`, text })),
  ];
}

/**
 * Pick up to `size` distinct cards, preferring ones not yet seen this session.
 * `seen` (a Set of card IDs) is updated in place.
 */
export function pickCards(cards, seen, size = ROUND_SIZE, rng = Math.random) {
  const fresh = shuffle(cards.filter((c) => !seen.has(c.id)), rng);
  const old = shuffle(cards.filter((c) => seen.has(c.id)), rng);
  const picked = fresh.concat(old).slice(0, size);
  if (fresh.length <= size) seen.clear();
  for (const c of picked) seen.add(c.id);
  return picked;
}

/** Question and option order are shuffled here, once, and never again. */
export function prepareRound(cards, { kind = "new", rng = Math.random } = {}) {
  const questions = shuffle(cards, rng).map((card) => ({
    cardId: card.id,
    optionIds: shuffle(optionsFor(card), rng).map((o) => o.id),
  }));
  return { kind, questions, answers: questions.map(() => null), index: 0, done: false };
}

/** Record the first answer for the current question. Returns false if ignored. */
export function answer(round, optionId) {
  if (round.done) return false;
  const q = round.questions[round.index];
  if (!q || round.answers[round.index] !== null) return false;
  if (!q.optionIds.includes(optionId)) return false;
  round.answers[round.index] = { optionId, correct: optionId === `${q.cardId}/ok` };
  return true;
}

/** Move on after the current question has been answered. Returns false if ignored. */
export function advance(round) {
  if (round.done || round.answers[round.index] === null) return false;
  if (round.index < round.questions.length - 1) round.index += 1;
  else round.done = true;
  return true;
}

export function score(round) {
  return round.answers.filter((a) => a && a.correct).length;
}

/** Missed questions in the order they were asked. */
export function missed(round) {
  return round.questions
    .map((q, i) => ({ cardId: q.cardId, optionId: round.answers[i] && round.answers[i].optionId, correct: !!(round.answers[i] && round.answers[i].correct) }))
    .filter((m) => !m.correct)
    .map(({ cardId, optionId }) => ({ cardId, optionId }));
}
