#!/usr/bin/env node
// Loading test for js/app.js, run against a minimal stand-in for the DOM. Run: node tools/test-app.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

class El {
  constructor(tag, dataset = {}) {
    Object.assign(this, { tag, dataset, attrs: {}, children: [], on: {}, className: "", nodeType: 1, style: { setProperty() {}, removeProperty() {} } });
  }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  fire(type) { for (const fn of this.on[type] || []) fn({ detail: 1 }); }
  all(cls) {
    const own = this.className.split(" ").includes(cls) ? [this] : [];
    return own.concat(this.children.flatMap((c) => (c instanceof El ? c.all(cls) : [])));
  }
  querySelector() { return null; }
}

const ids = Object.fromEntries(["app", "progress", "live", "scripts", "level", "sources", "open-sources"].map((id) => [id, new El("div")]));
const decks = ["tieng-trung", "chu-nom"].map((deck) => new El("button", { deck }));
globalThis.document = {
  documentElement: new El("html"),
  fonts: { add() {} },
  getElementById: (id) => ids[id],
  querySelectorAll: (selector) => (selector === "button[data-deck]" ? decks : []),
  createElement: (tag) => new El(tag),
  createElementNS: (_, tag) => new El(tag),
  createTextNode: (text) => ({ nodeType: 3, text }),
};
globalThis.FontFace = class { async load() {} };
globalThis.requestAnimationFrame = (fn) => fn();
globalThis.CSS = { escape: (s) => s };
Object.defineProperty(globalThis, "localStorage", { value: { getItem: () => null, setItem() {} } });

// Requests for `held` wait until the test releases them.
const held = "data/levels/tieng-trung-01.json";
const waiting = [];
globalThis.fetch = async (url) => {
  if (url.pathname.endsWith(held)) await new Promise((release) => waiting.push(release));
  return { ok: true, json: async () => JSON.parse(readFileSync(url, "utf8")) };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

await import("../js/app.js");
await settle();

// Ask for a level, switch decks and back while it is still loading, so it is requested twice.
const [mandarin, nom] = decks;
ids.level.value = "01";
ids.level.fire("change");
nom.fire("click");
await settle();
mandarin.fire("click");
await settle();
for (const release of waiting.splice(0)) {
  release();
  await settle();
}

const [option] = ids.app.children[0].all("option");
assert.ok(option, "the level should be on screen");
option.fire("click");
assert.equal(ids.app.children[0].all("feedback").length, 1, "answering the question on screen should show feedback");
console.log("OK: a level requested twice while loading still accepts answers");
