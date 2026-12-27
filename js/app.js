import { ROUND_SIZE, optionsFor, answerId, pickCards, prepareRound, answer, advance, score, missed } from "./quiz.js";
import { STR, LANGS, SCRIPTS } from "./i18n.js";

const SITE = new URL("../", import.meta.url);
const SCRIPT_DECK = "tieng-trung";
const STARTER = "starter";

const app = document.getElementById("app");
const progressEl = document.getElementById("progress");
const liveEl = document.getElementById("live");
const deckButtons = Array.from(document.querySelectorAll("button[data-deck]"));
const scriptGroup = document.getElementById("scripts");
const scriptButtons = Array.from(document.querySelectorAll("[data-script]"));
const langButtons = Array.from(document.querySelectorAll("[data-lang-choice]"));
const levelSelect = document.getElementById("level");
const sourcesDialog = document.getElementById("sources");

/**
 * index:  data/index.json (decks and their levels)
 * level:  chosen level id per deck
 * decks:  loaded levels, keyed "<deck>/<level>": { meta, cards, byId, options, seen, round, fontFamily }
 */
const state = {
  current: "tieng-trung",
  lang: pref("hmc.lang", LANGS),
  script: pref("hmc.script", SCRIPTS),
  index: null,
  level: {},
  decks: {},
  loading: null,
};

const HAN_RUN = /(\p{Script=Han}+)/u;
const ICON = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  cross: "M6.5 6.5l11 11M17.5 6.5l-11 11",
};

// Preferences are a convenience only: the page works when storage is blocked.
function pref(key, allowed) {
  try {
    const v = localStorage.getItem(key);
    if (allowed.includes(v)) return v;
  } catch {}
  return allowed[0];
}

function savePref(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "on") for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const child of children.flat(Infinity)) {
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

function key(deckId = state.current) {
  return `${deckId}/${state.level[deckId] || STARTER}`;
}

function deck() {
  return state.decks[key()];
}

function levels(deckId = state.current) {
  const entry = state.index && state.index.decks.find((d) => d.id === deckId);
  return entry ? entry.levels : [];
}

function S() {
  return STR[state.lang];
}

/** The card's text in the interface language. */
function T(card) {
  return card[state.lang];
}

function optionText(d, id) {
  return d.options.get(id)[state.lang];
}

function usesScripts() {
  return state.current === SCRIPT_DECK;
}

/**
 * The forms of the headword to show for the chosen script:
 * one form, or simplified + traditional when "both" is chosen and they differ.
 */
function glyphForms(d, card) {
  const simp = { text: card.glyph, kind: "simp", lang: d.meta.lang };
  if (!usesScripts() || !card.traditional || card.traditional === card.glyph) return [simp];
  const trad = { text: card.traditional, kind: "trad", lang: "zh-Hant" };
  if (state.script === "trad") return [trad];
  return state.script === "both" ? [simp, trad] : [simp];
}

/** Simplified -> traditional for the characters a card uses (headword and example word). */
function tradMap(card) {
  const map = new Map();
  if (card.traditional) map.set(card.glyph, card.traditional);
  if (card.example) {
    const simp = Array.from(card.example.text);
    const trad = Array.from(card.example.traditional || card.example.text);
    simp.forEach((ch, i) => map.set(ch, trad[i]));
  }
  return map;
}

/** A note with its Han runs set in the deck font and in the chosen script. */
function rich(d, card, text) {
  const lang = d.meta.lang;
  const map = usesScripts() && state.script !== "simp" ? tradMap(card) : null;
  return text.split(HAN_RUN).map((part, i) => {
    if (i % 2 === 0) return part;
    if (!map) return han(part, lang);
    const trad = Array.from(part, (ch) => map.get(ch) || ch).join("");
    if (state.script === "trad") return han(trad, "zh-Hant");
    return trad === part ? han(part, lang) : [han(part, lang), "/", han(trad, "zh-Hant")];
  });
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

function renderChrome() {
  const s = S();
  document.documentElement.lang = state.lang;
  document.documentElement.dataset.deck = state.current;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = s[el.dataset.i18n];
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", s[el.dataset.i18nLabel]);
  for (const b of deckButtons) {
    b.textContent = s.deck[b.dataset.deck];
    b.setAttribute("aria-pressed", String(b.dataset.deck === state.current));
  }
  for (const b of scriptButtons) {
    b.textContent = s.script[b.dataset.script];
    b.setAttribute("aria-pressed", String(b.dataset.script === state.script));
  }
  for (const b of langButtons) b.setAttribute("aria-pressed", String(b.dataset.langChoice === state.lang));
  scriptGroup.hidden = !usesScripts();

  const chosen = state.level[state.current] || STARTER;
  levelSelect.replaceChildren(
    ...levels().map((lv) => {
      const label = lv.id === STARTER ? s.levelStarter(lv.count) : s.level(Number(lv.id), lv.from, lv.to);
      return h("option", { value: lv.id, selected: lv.id === chosen }, label);
    })
  );
  levelSelect.value = chosen;
  levelSelect.hidden = levels().length < 2;

  // Generated levels bring their own font subset; starter levels use the one declared in CSS.
  const d = deck();
  if (d && d.fontFamily) document.documentElement.style.setProperty("--han-font", `"${d.fontFamily}"`);
  else document.documentElement.style.removeProperty("--han-font");
}

function render({ focus } = {}) {
  renderChrome();
  const d = deck();
  if (!d) {
    progressEl.textContent = "";
    app.replaceChildren(h("section", { class: "card", "aria-busy": "true" }, h("p", { class: "loading" }, S().loading)));
    return;
  }
  const view = d.round.done ? resultsView(d) : questionView(d);
  app.replaceChildren(view);
  if (focus) {
    const target = app.querySelector(focus);
    if (target) target.focus({ preventScroll: true });
  }
}

function questionView(d) {
  const s = S();
  const { round } = d;
  const total = round.questions.length;
  const q = round.questions[round.index];
  const card = d.byId.get(q.cardId);
  const given = round.answers[round.index];
  progressEl.textContent = s.progress(round.index + 1, total);

  const options = q.optionIds.map((id) => {
    const isAnswer = id === answerId(card);
    const isChosen = given && given.optionId === id;
    let cls = "option";
    let tag = null;
    if (given) {
      if (isAnswer) {
        cls += " is-correct";
        tag = h("span", { class: "tag" }, icon("check"), isChosen ? s.tagChosenRight : s.tagAnswer);
      } else if (isChosen) {
        cls += " is-wrong";
        tag = h("span", { class: "tag" }, icon("cross"), s.tagChosen);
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
      h("span", { class: "option-text" }, optionText(d, id)),
      tag
    );
  });

  const forms = glyphForms(d, card);
  const glyphs = forms.map((f) =>
    h("figure", { class: "glyph-fig" }, han(f.text, f.lang, "glyph"), forms.length > 1 ? h("figcaption", {}, s.caption[f.kind]) : null)
  );

  return h(
    "section",
    { class: "card", "aria-labelledby": "prompt" },
    round.kind === "retry" ? h("p", { class: "round-tag" }, s.retryTag) : null,
    h("div", { class: forms.length > 1 ? "glyph-area is-pair" : "glyph-area" }, glyphs),
    h("h2", { id: "prompt", class: "prompt", tabindex: "-1" }, (d.meta.prompt && d.meta.prompt[state.lang]) || s.prompt),
    h("div", { class: "options", role: "group", "aria-labelledby": "prompt" }, options),
    given ? feedbackView(d, card, given, round.index === total - 1) : null
  );
}

function feedbackView(d, card, given, isLast) {
  const s = S();
  const t = T(card);
  const verdict = given.correct
    ? h("p", { class: "verdict is-right" }, icon("check"), h("span", {}, s.right))
    : h("p", { class: "verdict is-wrong" }, icon("cross"), h("span", {}, s.wrong(optionText(d, given.optionId), t.meaning)));

  // In single-script modes, name the other form when the two differ.
  let other = null;
  if (usesScripts() && card.traditional && card.traditional !== card.glyph && state.script !== "both") {
    other =
      state.script === "simp"
        ? h("div", {}, h("dt", {}, s.script.trad), h("dd", {}, han(card.traditional, "zh-Hant")))
        : h("div", {}, h("dt", {}, s.script.simp), h("dd", {}, han(card.glyph, d.meta.lang)));
  }
  const facts = [
    h("div", {}, h("dt", {}, d.meta.readingLabel[state.lang]), h("dd", { class: "reading" }, card.reading)),
    other,
    h("div", {}, h("dt", {}, s.meaning), h("dd", {}, t.meaning)),
  ];
  const forms = glyphForms(d, card);

  return h(
    "div",
    { class: "feedback" },
    verdict,
    h(
      "div",
      { class: "answer" },
      h("span", { class: forms.length > 1 ? "answer-glyph is-pair" : "answer-glyph" }, forms.map((f) => han(f.text, f.lang))),
      h("dl", { class: "facts" }, facts)
    ),
    h("p", { class: "note" }, rich(d, card, t.note)),
    d.meta.notice && !card.checked ? h("p", { class: "notice" }, d.meta.notice[state.lang]) : null,
    h(
      "p",
      { class: "lookup" },
      h("a", { href: new URL(card.source.url).href, target: "_blank", rel: "noopener noreferrer" }, s.lookup),
      h("span", { class: "lookup-key" }, s.lookupKey, card.source.key.split(HAN_RUN).map((part, i) => (i % 2 ? han(part, d.meta.lang) : part)))
    ),
    h("button", { type: "button", class: "primary", "data-action": "next", on: { click: once(next) } }, isLast ? s.seeResults : s.next)
  );
}

function resultsView(d) {
  const s = S();
  const { round } = d;
  const total = round.questions.length;
  const right = score(round);
  const misses = missed(round);
  progressEl.textContent = s.results;

  const actions = [];
  if (misses.length) {
    actions.push(h("button", { type: "button", class: "primary", "data-action": "retry", on: { click: once(retry) } }, s.retry(misses.length)));
  }
  actions.push(
    h("button", { type: "button", class: misses.length ? "secondary" : "primary", "data-action": "new", on: { click: once(fresh) } }, s.newRound)
  );

  return h(
    "section",
    { class: "card results", "aria-labelledby": "result-title" },
    h("h2", { id: "result-title", class: "result-title", tabindex: "-1" }, s.score(right, total)),
    misses.length
      ? [
          h("p", { class: "result-lead" }, s.missedLead),
          h(
            "ul",
            { class: "missed" },
            misses.map((m) => {
              const card = d.byId.get(m.cardId);
              return h(
                "li",
                {},
                h("span", { class: "missed-glyph" }, glyphForms(d, card).map((f) => han(f.text, f.lang))),
                h(
                  "div",
                  { class: "missed-text" },
                  h("p", { class: "missed-wrong" }, icon("cross"), h("span", {}, s.youChose, h("strong", {}, optionText(d, m.optionId)))),
                  h("p", { class: "missed-right" }, icon("check"), h("span", {}, s.answer, h("strong", {}, T(card).meaning), ` (${card.reading})`))
                )
              );
            })
          ),
        ]
      : h("p", { class: "result-lead" }, s.perfect(total)),
    h("div", { class: "actions" }, actions)
  );
}

function choose(optionId) {
  const d = deck();
  if (!answer(d.round, optionId)) return;
  const s = S();
  const q = d.round.questions[d.round.index];
  const card = d.byId.get(q.cardId);
  const t = T(card);
  const given = d.round.answers[d.round.index];
  render({ focus: `[data-option="${CSS.escape(optionId)}"]` });
  const panel = app.querySelector(".feedback");
  if (panel) {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }
  const verdict = given.correct ? s.right : s.wrong(optionText(d, given.optionId), t.meaning);
  announce(`${verdict} ${d.meta.readingLabel[state.lang]}: ${card.reading}. ${s.meaning}: ${t.meaning}. ${t.note}`);
}

function next() {
  const d = deck();
  if (!advance(d.round)) return;
  render({ focus: d.round.done ? "#result-title" : "#prompt" });
  window.scrollTo({ top: 0 });
  if (d.round.done) announce(S().resultSpoken(score(d.round), d.round.questions.length));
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

async function show(deckId, levelId) {
  const want = `${deckId}/${levelId}`;
  state.current = deckId;
  state.level[deckId] = levelId;
  savePref(`hmc.level.${deckId}`, levelId);
  if (!state.decks[want]) {
    state.loading = want;
    render();
    try {
      await loadLevel(deckId, levelId);
    } catch (err) {
      console.error(err);
      if (state.loading === want && levelId !== STARTER) {
        announce(S().loadError);
        return show(deckId, STARTER);
      }
      throw err;
    }
    if (state.loading !== want) return; // the learner moved on while this was loading
  }
  state.loading = null;
  render();
}

function switchDeck(id) {
  if (id === state.current) return;
  show(id, state.level[id] || STARTER);
}

function setLevel(levelId) {
  if (levelId === (state.level[state.current] || STARTER)) return;
  show(state.current, levelId);
}

function setScript(script) {
  if (script === state.script) return;
  state.script = script;
  savePref("hmc.script", script);
  render();
}

function setLang(lang) {
  if (lang === state.lang) return;
  state.lang = lang;
  savePref("hmc.lang", lang);
  render();
}

async function loadLevel(deckId, levelId) {
  const entry = levels(deckId).find((lv) => lv.id === levelId);
  if (!entry) throw new Error(`unknown level ${deckId}/${levelId}`);
  const res = await fetch(new URL(entry.file, SITE));
  if (!res.ok) throw new Error(`${entry.file}: HTTP ${res.status}`);
  const data = await res.json();
  const d = { meta: data.meta, cards: data.cards, byId: new Map(), options: new Map(), seen: new Set(), round: null, fontFamily: null };
  for (const card of data.cards) {
    d.byId.set(card.id, card);
    for (const lang of LANGS) {
      for (const opt of optionsFor(card, lang)) {
        if (!d.options.has(opt.id)) d.options.set(opt.id, {});
        d.options.get(opt.id)[lang] = opt.text;
      }
    }
  }
  if (levelId !== STARTER) {
    // A missing font must not block the quiz: the starter font and system fonts remain as fallbacks.
    try {
      const family = `HMC ${deckId} ${levelId}`;
      const face = new FontFace(family, `url("${new URL(entry.font, SITE).href}") format("woff2")`, { display: "block" });
      await face.load();
      document.fonts.add(face);
      d.fontFamily = family;
    } catch (err) {
      console.error(err);
    }
  }
  newRound(d);
  // A level asked for twice while loading keeps the first copy: it is the one on screen.
  state.decks[`${deckId}/${levelId}`] ||= d;
}

async function init() {
  for (const b of deckButtons) b.addEventListener("click", () => switchDeck(b.dataset.deck));
  for (const b of scriptButtons) b.addEventListener("click", () => setScript(b.dataset.script));
  for (const b of langButtons) b.addEventListener("click", () => setLang(b.dataset.langChoice));
  levelSelect.addEventListener("change", () => setLevel(levelSelect.value));
  document.getElementById("open-sources").addEventListener("click", () => sourcesDialog.showModal());
  renderChrome();
  try {
    const res = await fetch(new URL("data/index.json", SITE));
    if (!res.ok) throw new Error(`index: HTTP ${res.status}`);
    state.index = await res.json();
    for (const d of state.index.decks) state.level[d.id] = pref(`hmc.level.${d.id}`, d.levels.map((lv) => lv.id));
    await show(state.current, state.level[state.current]);
  } catch (err) {
    console.error(err);
    progressEl.textContent = "";
    app.replaceChildren(h("section", { class: "card" }, h("p", { class: "load-error", role: "alert" }, S().loadError)));
  }
}

init();
