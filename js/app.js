import { ROUND_SIZE, optionsFor, answerId, pickCards, prepareRound, answer, advance, score, missed } from "./quiz.js";

const DECKS = [
  { id: "tieng-trung", file: "../data/tieng-trung.json" },
  { id: "chu-nom", file: "../data/chu-nom.json" },
];

const app = document.getElementById("app");
const progressEl = document.getElementById("progress");
const liveEl = document.getElementById("live");
const deckButtons = Array.from(document.querySelectorAll("[data-deck]"));
const sourcesDialog = document.getElementById("sources");

/** Per-deck session state: { meta, cards, byId, options, seen, round } */
const state = { current: "tieng-trung", decks: {} };

const HAN_RUN = /(\p{Script=Han}+)/u;
const ICON = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  cross: "M6.5 6.5l11 11M17.5 6.5l-11 11",
};

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "on") for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICON[name]);
  svg.append(path);
  return svg;
}

/** Han characters always render in the bundled deck font, whatever text surrounds them. */
function han(text, lang, cls = "han") {
  return h("span", { class: cls, lang }, text);
}

function rich(text, lang) {
  return text.split(HAN_RUN).map((part, i) => (i % 2 ? han(part, lang) : part));
}

function deck() {
  return state.decks[state.current];
}

// A double-click fires two click events; only the first one counts.
function once(fn) {
  return (event) => {
    if (event.detail > 1) return;
    fn(event);
  };
}

function startRound(d, cards, kind) {
  d.round = prepareRound(cards, { kind });
}

function newRound(d) {
  startRound(d, pickCards(d.cards, d.seen, ROUND_SIZE), "new");
}

function announce(text) {
  liveEl.textContent = "";
  // Let the empty state land first so repeated messages are still announced.
  requestAnimationFrame(() => {
    liveEl.textContent = text;
  });
}

function render({ focus } = {}) {
  const d = deck();
  for (const b of deckButtons) b.setAttribute("aria-pressed", String(b.dataset.deck === state.current));
  document.documentElement.dataset.deck = state.current;
  if (!d) return;
  const view = d.round.done ? resultsView(d) : questionView(d);
  app.replaceChildren(view);
  if (focus) {
    const target = app.querySelector(focus);
    if (target) target.focus({ preventScroll: true });
  }
}

function questionView(d) {
  const { round } = d;
  const total = round.questions.length;
  const q = round.questions[round.index];
  const card = d.byId.get(q.cardId);
  const given = round.answers[round.index];
  const lang = d.meta.lang;
  progressEl.textContent = `Câu ${round.index + 1}/${total}`;

  const options = q.optionIds.map((id) => {
    const opt = d.options.get(id);
    const isAnswer = id === answerId(card);
    const isChosen = given && given.optionId === id;
    let cls = "option";
    let tag = null;
    if (given) {
      if (isAnswer) {
        cls += " is-correct";
        tag = h("span", { class: "tag" }, icon("check"), isChosen ? "Bạn chọn đúng" : "Đáp án đúng");
      } else if (isChosen) {
        cls += " is-wrong";
        tag = h("span", { class: "tag" }, icon("cross"), "Bạn chọn");
      } else {
        cls += " is-muted";
      }
    }
    return h(
      "button",
      {
        type: "button",
        class: cls,
        "data-option": id,
        "aria-disabled": given ? "true" : null,
        on: { click: once(() => choose(id)) },
      },
      h("span", { class: "option-text" }, opt.text),
      tag
    );
  });

  return h(
    "section",
    { class: "card", "aria-labelledby": "prompt" },
    round.kind === "retry" ? h("p", { class: "round-tag" }, "Ôn lại chữ sai") : null,
    h("div", { class: "glyph-area" }, han(card.glyph, lang, "glyph")),
    h("h2", { id: "prompt", class: "prompt", tabindex: "-1" }, "Chữ này có nghĩa là gì?"),
    h("div", { class: "options", role: "group", "aria-labelledby": "prompt" }, options),
    given ? feedbackView(d, card, given, round.index === total - 1) : null
  );
}

function feedbackView(d, card, given, isLast) {
  const lang = d.meta.lang;
  const chosen = d.options.get(given.optionId);
  const verdict = given.correct
    ? h("p", { class: "verdict is-right" }, icon("check"), h("span", {}, "Đúng rồi!"))
    : h("p", { class: "verdict is-wrong" }, icon("cross"), h("span", {}, `Chưa đúng. Bạn chọn “${chosen.text}”, đáp án là “${card.meaning}”.`));

  const facts = [
    h("div", {}, h("dt", {}, d.meta.readingLabel), h("dd", { class: "reading" }, card.reading)),
    card.traditional && card.traditional !== card.glyph
      ? h("div", {}, h("dt", {}, "Phồn thể"), h("dd", {}, han(card.traditional, "zh-Hant")))
      : null,
    h("div", {}, h("dt", {}, "Nghĩa"), h("dd", {}, card.meaning)),
  ];

  return h(
    "div",
    { class: "feedback", "data-focus": "feedback" },
    verdict,
    h("div", { class: "answer" }, han(card.glyph, lang, "answer-glyph"), h("dl", { class: "facts" }, facts)),
    h("p", { class: "note" }, rich(card.note, lang)),
    h(
      "p",
      { class: "lookup" },
      h("a", { href: new URL(card.source.url).href, target: "_blank", rel: "noopener noreferrer" }, "Tra từ điển"),
      h("span", { class: "lookup-key" }, " · mục tra: ", ...rich(card.source.key, lang))
    ),
    h("button", { type: "button", class: "primary", "data-action": "next", on: { click: once(next) } }, isLast ? "Xem kết quả" : "Câu tiếp")
  );
}

function resultsView(d) {
  const { round } = d;
  const total = round.questions.length;
  const right = score(round);
  const misses = missed(round);
  const lang = d.meta.lang;
  progressEl.textContent = "Kết quả";

  const actions = [];
  if (misses.length) {
    actions.push(h("button", { type: "button", class: "primary", "data-action": "retry", on: { click: once(retry) } }, `Ôn lại ${misses.length} chữ sai`));
  }
  actions.push(
    h("button", { type: "button", class: misses.length ? "secondary" : "primary", "data-action": "new", on: { click: once(fresh) } }, "Làm lượt mới")
  );

  return h(
    "section",
    { class: "card results", "aria-labelledby": "result-title" },
    h("h2", { id: "result-title", class: "result-title", tabindex: "-1" }, `Đúng ${right}/${total}`),
    misses.length
      ? [
          h("p", { class: "result-lead" }, "Các chữ bạn trả lời chưa đúng:"),
          h(
            "ul",
            { class: "missed" },
            misses.map((m) => {
              const card = d.byId.get(m.cardId);
              return h(
                "li",
                {},
                han(card.glyph, lang, "missed-glyph"),
                h(
                  "div",
                  { class: "missed-text" },
                  h("p", { class: "missed-wrong" }, icon("cross"), h("span", {}, "Bạn chọn: ", h("strong", {}, d.options.get(m.optionId).text))),
                  h("p", { class: "missed-right" }, icon("check"), h("span", {}, "Đáp án: ", h("strong", {}, card.meaning), ` (${card.reading})`))
                )
              );
            })
          ),
        ]
      : h("p", { class: "result-lead" }, `Bạn đã trả lời đúng cả ${total} câu.`),
    h("div", { class: "actions" }, actions)
  );
}

function choose(optionId) {
  const d = deck();
  if (!answer(d.round, optionId)) return;
  const q = d.round.questions[d.round.index];
  const card = d.byId.get(q.cardId);
  const given = d.round.answers[d.round.index];
  render({ focus: `[data-option="${CSS.escape(optionId)}"]` });
  const panel = app.querySelector(".feedback");
  if (panel) {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }
  const verdict = given.correct
    ? "Đúng rồi."
    : `Chưa đúng. Bạn chọn “${d.options.get(given.optionId).text}”, đáp án là “${card.meaning}”.`;
  announce(`${verdict} ${d.meta.readingLabel}: ${card.reading}. Nghĩa: ${card.meaning}. ${card.note}`);
}

function next() {
  const d = deck();
  if (!advance(d.round)) return;
  render({ focus: d.round.done ? "#result-title" : "#prompt" });
  window.scrollTo({ top: 0 });
  if (d.round.done) {
    const total = d.round.questions.length;
    announce(`Kết quả: đúng ${score(d.round)}/${total}.`);
  }
}

function retry() {
  const d = deck();
  const cards = missed(d.round).map((m) => d.byId.get(m.cardId));
  if (!d.round.done || !cards.length) return;
  startRound(d, cards, "retry");
  render({ focus: "#prompt" });
  window.scrollTo({ top: 0 });
}

function fresh() {
  const d = deck();
  if (!d.round.done) return;
  newRound(d);
  render({ focus: "#prompt" });
  window.scrollTo({ top: 0 });
}

function switchDeck(id) {
  if (id === state.current || !state.decks[id]) return;
  state.current = id;
  render();
}

async function loadDeck({ id, file }) {
  const res = await fetch(new URL(file, import.meta.url));
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`);
  const data = await res.json();
  const d = { meta: data.meta, cards: data.cards, byId: new Map(), options: new Map(), seen: new Set(), round: null };
  for (const card of data.cards) {
    d.byId.set(card.id, card);
    for (const opt of optionsFor(card)) d.options.set(opt.id, opt);
  }
  newRound(d);
  state.decks[id] = d;
}

async function init() {
  for (const b of deckButtons) b.addEventListener("click", () => switchDeck(b.dataset.deck));
  document.getElementById("open-sources").addEventListener("click", () => sourcesDialog.showModal());
  try {
    await Promise.all(DECKS.map(loadDeck));
    render();
  } catch (err) {
    console.error(err);
    progressEl.textContent = "";
    app.replaceChildren(
      h(
        "section",
        { class: "card" },
        h("p", { class: "load-error", role: "alert" }, "Không tải được bộ thẻ. Hãy mở trang qua một máy chủ HTTP (ví dụ: python3 -m http.server) rồi tải lại.")
      )
    );
  }
}

init();
