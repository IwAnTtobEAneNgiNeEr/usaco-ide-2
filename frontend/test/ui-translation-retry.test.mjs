import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/api.js?v=2.2";
import { initLanguage } from "../src/i18n.js";

function setup(t, { hasKey = true } = {}) {
  const saved = { document: globalThis.document, localStorage: globalThis.localStorage, NodeFilter: globalThis.NodeFilter, MutationObserver: globalThis.MutationObserver, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, aiTranslateUi: api.aiTranslateUi };
  t.after(() => { Object.assign(globalThis, { document: saved.document, localStorage: saved.localStorage, NodeFilter: saved.NodeFilter, MutationObserver: saved.MutationObserver, setTimeout: saved.setTimeout, clearTimeout: saved.clearTimeout }); api.aiTranslateUi = saved.aiTranslateUi; });
  const fragment = { nodeValue: "Đây là văn bản giao diện", isConnected: true, parentElement: { closest: () => null } };
  const timers = new Map();
  let next = 0;
  let observer;
  globalThis.setTimeout = (fn, delay) => { const id = ++next; timers.set(id, { fn, delay }); return id; };
  globalThis.clearTimeout = (id) => timers.delete(id);
  globalThis.localStorage = { getItem: () => "en", setItem: () => {} };
  globalThis.NodeFilter = { SHOW_TEXT: 4 };
  globalThis.MutationObserver = class { constructor(callback) { observer = callback; } observe() {} };
  globalThis.document = {
    documentElement: { dataset: {} }, body: {}, querySelectorAll: () => [],
    createTreeWalker: () => { let read = false; return { nextNode: () => read ? null : (read = true, fragment) }; },
    getElementById: () => null, dispatchEvent: () => {},
  };
  globalThis.CustomEvent ||= class {};
  const toasts = [];
  const field = { value: "" };
  const app = { state: { aiSettings: hasKey === null ? null : { hasKey } }, el: { ioStatement: field, statementStatus: { textContent: "" } }, toast: (message, type) => toasts.push({ message, type }) };
  initLanguage(app);
  return { app, field, fragment, timers, toasts, mutate: () => observer(), async tick() { const item = timers.entries().next().value; if (!item) return false; timers.delete(item[0]); item[1].fn(); for (let i = 0; i < 8; i++) await Promise.resolve(); return true; } };
}

test("fresh missing-key startup and locale changes issue no automatic provider requests", async (t) => {
  const ui = setup(t, { hasKey: false });
  let calls = 0;
  api.aiTranslateUi = async () => { calls++; throw Object.assign(new Error("missing key"), { data: { code: "NO_KEY" } }); };
  ui.app.refreshUiTranslations();
  await ui.app.setUiLanguage("en");
  for (let i = 0; i < 8; i++) { ui.mutate(); await ui.tick(); }
  assert.equal(calls, 0);
  assert.equal(document.documentElement.lang, "en");
  assert.equal(ui.fragment.nodeValue, "Đây là văn bản giao diện");
  assert.equal(ui.timers.size, 0);
});

test("unknown capability keeps curated locale available without a provider request", async (t) => {
  const ui = setup(t, { hasKey: null });
  let calls = 0;
  api.aiTranslateUi = async () => { calls++; return { translations: ["unexpected"] }; };
  ui.fragment.nodeValue = "Lưu";
  await ui.app.setUiLanguage("en");
  ui.mutate();
  await ui.tick();
  assert.equal(ui.fragment.nodeValue, "Save");
  assert.equal(calls, 0);
});

test("curated dynamic copy returns to its original Vietnamese after EN to VI", async (t) => {
  const ui = setup(t, { hasKey: false });
  ui.fragment.nodeValue = "Lưu";
  await ui.app.setUiLanguage("en");
  await ui.tick();
  assert.equal(ui.fragment.nodeValue, "Save");
  await ui.app.setUiLanguage("vi");
  await ui.tick();
  assert.equal(ui.fragment.nodeValue, "Lưu");
});

test("reused text nodes adopt new renderer text and still round-trip locale", async (t) => {
  const ui = setup(t, { hasKey: false });
  ui.fragment.nodeValue = "Lưu";
  await ui.app.setUiLanguage("en");
  await ui.tick();
  assert.equal(ui.fragment.nodeValue, "Save");
  ui.fragment.nodeValue = "Xóa";
  ui.mutate();
  await ui.tick();
  assert.equal(ui.fragment.nodeValue, "Clear");
  await ui.app.setUiLanguage("vi");
  await ui.tick();
  assert.equal(ui.fragment.nodeValue, "Xóa");
});

test("a late translation cannot overwrite updated renderer text", async (t) => {
  const ui = setup(t);
  let finish;
  api.aiTranslateUi = () => new Promise(resolve => { finish = resolve; });
  ui.app.refreshUiTranslations();
  await ui.tick();
  assert.equal(typeof finish, "function");
  ui.fragment.nodeValue = "Đây là nội dung mới";
  finish({ translations: ["Stale translated interface"] });
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.equal(ui.fragment.nodeValue, "Đây là nội dung mới");
});

test("a burst of DOM mutations batches local scans when capability is missing", async (t) => {
  const ui = setup(t, { hasKey: false });
  let scans = 0;
  const walker = document.createTreeWalker;
  document.createTreeWalker = (...args) => { scans++; return walker(...args); };
  for (let i = 0; i < 50; i++) ui.mutate();
  assert.equal(scans, 0, "no synchronous full-DOM scans per mutation");
  await ui.tick();
  assert.equal(scans, 1, "burst produces a single deferred scan");
});

test("missing key skips automatic statement translation, then a saved capability permits retry", async (t) => {
  const ui = setup(t, { hasKey: false });
  const oldTranslate = api.aiTranslateStatement, oldSave = api.saveStatementVi;
  t.after(() => { api.aiTranslateStatement = oldTranslate; api.saveStatementVi = oldSave; });
  let calls = 0, saves = 0;
  api.aiTranslateStatement = async () => { calls++; return { statement: "# Tổng hợp" }; };
  api.saveStatementVi = async () => { saves++; return { ok: true }; };
  ui.app.state.currentId = "synthetic";
  ui.app.setStatementVariants({ statement: "# Sum", sourceLanguage: "en", statementRevision: "synthetic" });
  ui.app.state.activeStatementLanguage = "en";
  ui.field.value = ui.app.state.savedStatement = "# Sum";
  await ui.app.setUiLanguage("vi");
  await ui.app.applyStatementLanguage();
  assert.equal(calls, 0);
  assert.equal(saves, 0);
  assert.equal(ui.field.value, "# Sum");
  ui.app.state.aiSettings = { hasKey: true };
  ui.app.refreshUiTranslations();
  await ui.app.applyStatementLanguage();
  assert.equal(calls, 1);
  assert.equal(saves, 1);
  assert.equal(ui.field.value, "# Tổng hợp");
});

test("saving a newly configured AI key retries translation without restart", async (t) => {
  const ui = setup(t, { hasKey: false });
  const old = { getAiSettings: api.getAiSettings, getTemplate: api.getTemplate, saveAiSettings: api.saveAiSettings };
  t.after(() => Object.assign(api, old));
  api.getAiSettings = async () => ({ ai: { hasKey: false, baseUrl: "https://synthetic.invalid", model: "synthetic" } });
  api.getTemplate = async () => ({ template: "", custom: false });
  let savedPatch;
  api.saveAiSettings = async patch => { savedPatch = patch; return { ai: { hasKey: true, baseUrl: patch.baseUrl, model: patch.model } }; };
  let calls = 0;
  api.aiTranslateUi = async () => { calls++; return { translations: ["Translated after saving"] }; };

  const nodes = new Map();
  const getNode = id => {
    if (!nodes.has(id)) nodes.set(id, { value: "", style: {}, addEventListener(type, handler) { this[type] = handler; }, setAttribute() {} });
    return nodes.get(id);
  };
  const fragmentWalker = document.createTreeWalker;
  document.createTreeWalker = host => host === document.body ? fragmentWalker(host) : { nextNode: () => null };
  document.getElementById = getNode;
  document.addEventListener = () => {};
  document.documentElement.style = { setProperty() {} };
  ui.app.state.settings = {};
  ui.app.el.settingsForm = { innerHTML: "" };
  const { initSettings } = await import("../src/settings.js?b3-fixture");
  await initSettings(ui.app);
  await ui.tick();
  assert.equal(calls, 0, "missing-key initialization never calls the provider");
  getNode("set-ai-base").value = "https://synthetic.invalid";
  getNode("set-ai-model").value = "synthetic";
  getNode("set-ai-key").value = "synthetic-key";
  await getNode("btn-save-ai").click();
  assert.equal(savedPatch.apiKey, "synthetic-key");
  for (let i = 0; i < 4; i++) await ui.tick();
  assert.equal(calls, 1);
  assert.equal(ui.fragment.nodeValue, "Translated after saving");
});

test("malformed provider results have bounded retries despite repeated DOM mutations and can recover", async (t) => {
  const ui = setup(t);
  let calls = 0;
  api.aiTranslateUi = async () => { calls++; return {}; };
  await ui.app.setUiLanguage("en");
  const delays = [];
  for (let i = 0; i < 10; i++) {
    ui.mutate();
    if (ui.timers.size) delays.push(ui.timers.values().next().value.delay);
    await ui.tick();
  }
  assert.equal(calls, 3);
  assert.deepEqual(delays, [180, 500, 1000]);
  assert.equal(ui.timers.size, 0);
  api.aiTranslateUi = async () => ({ translations: ["A translated interface fragment"] });
  ui.app.refreshUiTranslations();
  await ui.tick();
  assert.equal(ui.fragment.nodeValue, "A translated interface fragment");
});

test("429 and 5xx stop after three attempts, while missing key stops immediately", async (t) => {
  const ui = setup(t);
  for (const [code, expected] of [["RATE_LIMIT", 3], ["SERVER_ERROR", 3], ["NO_KEY", 1]]) {
    let calls = 0;
    api.aiTranslateUi = async () => { calls++; throw Object.assign(new Error("synthetic provider error"), { data: { code } }); };
    ui.app.refreshUiTranslations();
    for (let i = 0; i < 6; i++) { ui.mutate(); await ui.tick(); }
    assert.equal(calls, expected, code);
    assert.equal(ui.timers.size, 0);
    if (code !== "NO_KEY") assert.ok(ui.toasts.some(({ type }) => type === "err"), `${code} remains visible`);
  }
});

test("a non-superseded cancelled translation remains visible and is not retried", async (t) => {
  const ui = setup(t);
  let calls = 0;
  api.aiTranslateUi = async () => { calls++; throw Object.assign(new Error("Synthetic cancellation"), { aborted: true }); };
  ui.app.refreshUiTranslations();
  for (let i = 0; i < 6; i++) await ui.tick();
  assert.equal(calls, 1);
  assert.ok(ui.toasts.some(({ type }) => type === "err"));
  assert.equal(ui.timers.size, 0);
});

test("changing settings aborts the old request and permits a new translation", async (t) => {
  const ui = setup(t);
  let aborted = false;
  api.aiTranslateUi = (_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => { aborted = true; reject(new Error("aborted")); }, { once: true });
  });
  ui.app.refreshUiTranslations();
  await ui.tick();
  api.aiTranslateUi = async () => ({ translations: ["Fresh translated interface"] });
  ui.app.refreshUiTranslations();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  await ui.tick();
  assert.equal(aborted, true);
  assert.equal(ui.fragment.nodeValue, "Fresh translated interface");
});
