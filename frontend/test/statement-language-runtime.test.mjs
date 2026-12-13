import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setImmediate } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import { api } from "../src/api.js?v=3.0";
import { initEditor, renderMeta, setEditorFiles } from "../src/editor.js";
import { initLanguage } from "../src/i18n.js";
import { initStatement } from "../src/statement.js";

// Adapted from PR #17 (cb391716). Run today's controllers against fake DOM and HTTP boundaries.
const samples = "\n\nSample Input\n```\n1 2\n```\n\nSample Output\n```\n3\n```";
const english = "# Sum\nGiven two integers, print their sum." + samples;
const vietnamese = "# Tổng\nCho hai số nguyên, hãy in tổng của chúng." + samples;
const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function element() {
  const listeners = new Map();
  return {
    // HTML textarea.value exposes LF even when set from CRLF files.
    get value() { return this.rawValue ?? ""; },
    set value(value) { this.rawValue = value.replace(/\r\n?/g, "\n"); },
    innerHTML: "",
    textContent: "",
    classList: { add() {}, remove() {}, toggle() {} },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    emit(type, event = {}) {
      return Promise.all((listeners.get(type) ?? []).map((listener) => listener(event)));
    },
    dispatchEvent(event) {
      void this.emit(event.type, event);
    }
  };
}

function replaceGlobals(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else delete globalThis[name];
    });
  }
}

function harness(t, {
  saved = {},
  uiLanguage = "vi",
  translate = ({ targetLanguage }) => ({ statement: targetLanguage === "vi" ? vietnamese : english }),
  ocr = () => ({ markdown: "Ghi chú từ ảnh." }),
  readImage = () => "data:image/png;base64,AA==",
  clipboardRead,
  beforeWrite = () => {},
  beforeWorkspace = () => {},
  createProblem
} = {}) {
  const originalId = "synthetic";
  const disk = { statement: english, statementEn: "", statementVi: "", ...saved };
  const other = { statement: "# Another problem", statementEn: "", statementVi: "", statementSourceLanguage: "en" };
  const problems = new Map([[originalId, disk], ["other", other]]);
  const writes = [];
  const requests = [];
  const unexpected = [];
  const timers = new Map();
  const toasts = [];
  const mode = element();
  const field = element();
  const el = { ioStatement: field };
  for (const key of ["statementStatus", "analysisCard", "examplesCard", "genTestsCard", "btnSaveStatement",
    "btnClearStatement", "btnUploadImage", "btnPasteImage", "imageFile", "btnAnalyze", "btnAiGenStatement",
    "codeEditor", "btnSave", "btnEditMeta", "ioInput", "ioExpected", "ioNotes", "editorShell", "editorEmpty",
    "currentTitle", "metaTitle", "metaChips", "dirtyDot", "codeHighlightCode", "codeHighlight", "codeGutter",
    "btnRun", "btnJudge", "outputVerdict", "rcRuntime", "rcSummary", "outputStdout", "outputStderr", "outputDiff"]) {
    el[key] = element();
  }

  const document = {
    ...element(), body: {}, documentElement: { dataset: {} },
    getElementById: (id) => id === "statement-language-mode" ? mode : null
  };
  const localStorage = { getItem: () => uiLanguage, setItem() {} };
  replaceGlobals(t, {
    document, localStorage,
    MutationObserver: class { observe() {} },
    FileReader: class {
      async readAsDataURL(file) {
        this.result = await readImage(file);
        this.onload();
      }
    },
    confirm: () => true,
    setTimeout(callback, delay) {
      const id = Symbol();
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {}
  });
  if (clipboardRead) replaceGlobals(t, { navigator: { clipboard: { read: clipboardRead } } });

  t.mock.method(globalThis, "fetch", async (url, { method, body }) => {
    const data = body === undefined ? undefined : JSON.parse(body);
    requests.push({ url, data });
    const reply = (value) => ({ ok: true, text: async () => JSON.stringify(value) });
    if (method === "POST" && url === "/api/ai/translate-statement") return reply(await translate(data, disk));
    if (method === "POST" && url === "/api/ai/ocr") return reply(await ocr(data));
    if (method === "POST" && url === "/api/ai/process") return reply({ samples: [], tests: [] });
    if (method === "POST" && url === "/api/problems" && createProblem) return reply(await createProblem(data));

    const workspace = /^\/api\/problems\/([^/]+)\/workspace$/.exec(url);
    if (method === "GET" && workspace && problems.has(workspace[1])) {
      const id = workspace[1];
      const snapshot = { ...problems.get(id) };
      await beforeWorkspace(id);
      return reply({ ...snapshot, problem: {
        id, title: id, statementSourceLanguage: snapshot.statementSourceLanguage, statementRevision: snapshot.statementRevision
      }, tests: [] });
    }

    const file = /^\/api\/problems\/([^/]+)\/(code|input|expected|notes)$/.exec(url);
    if (method === "PUT" && file && problems.has(file[1])) {
      const [, id, kind] = file;
      try {
        await beforeWrite({ id, kind, data });
      } catch (error) {
        return { ok: false, status: 503, text: async () => JSON.stringify({ error: error.message }) };
      }
      problems.get(id)[kind] = data[kind];
      return reply({ ok: true });
    }

    const match = /^\/api\/problems\/([^/]+)(?:\/(statement|statementEn|statementVi))?$/.exec(url);
    if (method === "PUT" && match && problems.has(match[1])) {
      const [, id, kind] = match;
      const write = { id, kind, data };
      await beforeWrite(write);
      const problem = problems.get(id);
      const { expectedStatementHash, expectedStatementRevision, expectedVariantHash, ...patch } = data;
      const currentHash = createHash("sha256").update(problem.statement).digest("hex");
      const variantHash = kind !== "statement" ? createHash("sha256").update(problem[kind] || "").digest("hex") : undefined;
      if ((expectedStatementHash !== undefined && expectedStatementHash !== currentHash)
        || (expectedStatementRevision !== undefined && expectedStatementRevision !== problem.statementRevision)
        || (expectedVariantHash !== undefined && expectedVariantHash !== variantHash)) {
        return { ok: false, status: 409, text: async () => JSON.stringify({ error: "Statement changed." }) };
      }
      writes.push(write);
      if (kind === "statement" && "statementSourceLanguage" in patch) {
        patch.statementEn = patch.statementSourceLanguage === "en" ? patch.statement : "";
        patch.statementVi = patch.statementSourceLanguage === "vi" ? patch.statement : "";
        patch.statementRevision = `revision-${writes.length}`;
      }
      Object.assign(problem, patch);
      return reply({ ok: true, statementRevision: patch.statementRevision });
    }
    unexpected.push({ method, url });
    throw new Error(`Unexpected mocked request ${method} ${url}`);
  });
  t.after(() => assert.deepEqual(unexpected, []));

  const app = {
    state: { settings: {}, aiSettings: { hasKey: true } }, el,
    toast: (message, type) => toasts.push({ message, type }),
    setView() {}, setSaveState() {}, getEditorValue: () => "// Synthetic editor text"
  };
  initLanguage(app);
  initEditor(app);
  initStatement(app);

  function mountLifecycle() {
    // Load main's problem lifecycle with the real editor and statement controllers.
    // The layout, history and test renderers are outside these interactions.
    const noop = () => {};
    const start = main.indexOf("// ---------------- Problem lifecycle");
    const end = main.indexOf("app.reloadTests =", start);
    assert.ok(start >= 0 && end > start);
    runInNewContext(main.slice(start, end), {
      app, api, localStorage, renderMeta, setEditorFiles,
      renderProblems: noop, setLayoutMode: noop, getSavedLayoutMode: noop,
      renderTests: noop, renderHistory: noop, loadProblemView: noop
    }, { filename: "main.js" });
  }

  // Re-create the statement inputs supplied by the workspace response on open.
  function open(id = originalId) {
    const saved = problems.get(id);
    app.state.currentId = id;
    app.setStatementVariants({ ...saved, sourceLanguage: saved.statementSourceLanguage });
    app.state.activeStatementLanguage = app.state.statementVariants.sourceLanguage;
    setEditorFiles(app, saved);
  }
  open();

  return {
    app, disk, document, other, el, field, mountLifecycle, open, requests, toasts, writes,
    async showSource() {
      mode.value = "source";
      await mode.emit("change");
    },
    async autosave() {
      const timer = [...timers].find(([, entry]) => entry.delay === 700);
      assert.ok(timer, "the editor queued a statement autosave");
      const [id, { callback }] = timer;
      timers.delete(id);
      await callback();
    }
  };
}

test("switching and reopening a problem preserves code, scratch input and notes before autosave", async t => {
  const { app, disk, other, el, mountLifecycle } = harness(t);
  mountLifecycle();
  el.codeEditor.value = "// Working on the first problem";
  el.ioInput.value = "12 8";
  el.ioExpected.value = "20";
  el.ioNotes.value = "Check zero and negative inputs";
  await app.loadProblem("other");
  assert.equal(app.state.currentId, "other");
  assert.equal(other.code, undefined);
  assert.equal(disk.code, "// Working on the first problem");
  assert.equal(disk.input, "12 8");
  assert.equal(disk.expected, "20");
  assert.equal(disk.notes, "Check zero and negative inputs");
  await app.loadProblem("synthetic");
  assert.equal(el.codeEditor.value, disk.code);
  assert.equal(el.ioNotes.value, disk.notes);
});

test("failed draft write keeps the original problem open and can be retried", async t => {
  let fail = true;
  const { app, disk, el, mountLifecycle } = harness(t, {
    beforeWrite({ kind }) {
      if (kind === "input" && fail) throw new Error("Temporary write failure");
    }
  });
  mountLifecycle();
  el.ioInput.value = "10 1";
  await app.loadProblem("other");
  assert.equal(app.state.currentId, "synthetic");
  assert.equal(el.ioInput.value, "10 1");
  assert.equal(app.state.savedInput, "");
  assert.equal(disk.input, undefined);
  fail = false;
  await app.loadProblem("other");
  assert.equal(app.state.currentId, "other");
  assert.equal(disk.input, "10 1");
});

for (const [source, translation, language, kind] of [
  [english, vietnamese, "vi", "statementVi"],
  [vietnamese, english, "en", "statementEn"]
]) {
  test(`translation to ${language} keeps the canonical statement across reopen and source selection`, async (t) => {
    const { app, disk, field, open, requests, showSource, writes } = harness(t, {
      saved: { statement: source, ...(language === "en" ? { statementSourceLanguage: "vi" } : {}) },
      uiLanguage: language
    });
    await app.applyStatementLanguage();
    assert.equal(field.value, translation);
    assert.equal(disk.statement, source, "language selection must preserve statement.md");
    assert.equal(disk[kind], translation);
    assert.ok(writes.every((write) => write.kind !== "statement"));

    open();
    await app.applyStatementLanguage();
    assert.equal(field.value, translation);
    assert.equal(requests.filter(({ url }) => url === "/api/ai/translate-statement").length, 1);
    await showSource();
    assert.equal(field.value, source);
    assert.equal(disk.statement, source);
  });
}

test("switching to source saves an unsaved translation edit in its variant", async (t) => {
  const { app, disk, field, showSource } = harness(t, { saved: { statementVi: vietnamese } });
  await app.applyStatementLanguage();
  const edited = vietnamese + "\nGhi chú đã sửa.";
  field.value = edited;

  await showSource();
  assert.equal(field.value, english);
  assert.equal(disk.statement, english);
  assert.equal(disk.statementVi, edited);
});

for (const action of ["Save", "editor autosave", "Clear", "OCR import"]) {
  test(`${action} while viewing a translation affects only the active variant`, async (t) => {
    const { app, autosave, disk, el, field, requests, writes } = harness(t, { saved: { statementVi: vietnamese } });
    await app.applyStatementLanguage();
    // Isolate the action under test from the language-switch write on the base.
    disk.statement = english;
    writes.length = 0;
    let expected = vietnamese + "\nGhi chú đã sửa.";

    if (action === "Clear") {
      expected = "";
      await el.btnClearStatement.emit("click");
    } else if (action === "OCR import") {
      expected = vietnamese + "\n\n---\n\nGhi chú từ ảnh.";
      el.imageFile.files = [{ name: "synthetic.png", type: "image/png" }];
      await el.imageFile.emit("change");
      assert.ok(requests.some(({ url }) => url === "/api/ai/ocr"));
    } else {
      field.value = expected;
      if (action === "Save") await el.btnSaveStatement.emit("click");
      else {
        await field.emit("input");
        await autosave();
      }
    }

    assert.equal(disk.statement, english);
    assert.equal(disk.statementVi, expected);
    assert.equal(field.value, expected);
    assert.equal(app.state.savedStatement, expected);
    assert.ok(writes.every((write) => write.kind !== "statement"));
  });
}

test("saving a source edit updates canonical bytes and invalidates the old translation", async (t) => {
  const { app, disk, el, field, open } = harness(t, { saved: { statementEn: english, statementVi: vietnamese } });
  const edited = english.replace("\n3\n", "\n4\n");
  field.value = edited;
  await el.btnSaveStatement.emit("click");
  assert.equal(disk.statement, edited);
  assert.equal(disk.statementEn, edited);
  assert.equal(disk.statementVi, "");
  open();
  assert.equal(field.value, edited);
  assert.equal(app.state.activeStatementLanguage, "en");
});

test("clearing the source also clears its old translation", async (t) => {
  const { app, disk, el, field } = harness(t, { saved: { statementEn: english, statementVi: vietnamese } });
  await el.btnClearStatement.emit("click");
  assert.equal(disk.statement, "");
  assert.equal(disk.statementEn, "");
  assert.equal(disk.statementVi, "");
  assert.equal(field.value, "");
  assert.equal(app.state.savedStatement, "");
});

test("saving the first Vietnamese source records its language", async (t) => {
  const { disk, el, field } = harness(t, { saved: { statement: "" } });
  field.value = vietnamese;
  await el.btnSaveStatement.emit("click");
  assert.equal(disk.statement, vietnamese);
  assert.equal(disk.statementSourceLanguage, "vi");
  assert.equal(disk.statementVi, vietnamese);
});

test("Home and Xưởng's shared clear path preserves a draft before its autosave fires", async (t) => {
  const { app, disk, field, mountLifecycle } = harness(t, { uiLanguage: "en" });
  mountLifecycle();
  const draft = english + "\nDraft before leaving the editor.";
  field.value = draft;
  await field.emit("input");

  await app.clearEditor();
  assert.equal(app.state.currentId, null);
  await app.loadProblem("synthetic");

  assert.equal(disk.statement, draft);
  assert.equal(field.value, draft);
});

test("typing while a workspace response is delayed preserves the outgoing draft", async (t) => {
  const started = deferred();
  const release = deferred();
  const { app, disk, field, mountLifecycle } = harness(t, {
    uiLanguage: "en",
    beforeWorkspace(id) {
      if (id !== "other") return;
      started.resolve();
      return release.promise;
    }
  });
  mountLifecycle();
  const pending = app.loadProblem("other");
  await started.promise;
  const draft = english + "\nTyped while opening another problem.";
  field.value = draft;
  await field.emit("input");
  release.resolve();
  await pending;

  assert.equal(app.state.currentId, "other");
  assert.equal(field.value, "# Another problem");
  assert.equal(disk.statement, draft);
});

test("Save without edits preserves the canonical CRLF bytes used by sample receipts", async (t) => {
  const source = english.replaceAll("\n", "\r\n");
  const { app, disk, el, field, mountLifecycle, writes } = harness(t, {
    saved: { statement: source, statementEn: source, statementVi: vietnamese }, uiLanguage: "en"
  });
  mountLifecycle();
  await app.loadProblem("synthetic");
  assert.equal(field.value, english, "the textarea exposes LF regardless of the source bytes");
  assert.equal(app.hasUnsavedStatement(), false);

  await el.btnSaveStatement.emit("click");

  assert.equal(disk.statement, source);
  assert.equal(disk.statementVi, vietnamese);
  assert.deepEqual(writes, []);
});

test("a rejected source replacement preserves the last saved source and its variants", async (t) => {
  const edited = english + "\nNew source that cannot be saved.";
  const { disk, el, field, requests, toasts } = harness(t, {
    saved: { statementEn: english, statementVi: vietnamese, statementSourceLanguage: "en" },
    beforeWrite({ kind, data }) {
      if (kind === "statement" && data.statement === edited) throw new Error("Synthetic source write failure");
    }
  });
  field.value = edited;
  await el.btnSaveStatement.emit("click");

  assert.ok(toasts.some(({ type }) => type === "err"));
  assert.equal(field.value, edited, "the rejected edit remains available to retry");
  assert.deepEqual(disk, {
    statement: english, statementEn: english, statementVi: vietnamese, statementSourceLanguage: "en"
  });
  assert.deepEqual(requests, [{ url: "/api/problems/synthetic/statement", data: {
    statement: edited,
    statementSourceLanguage: "en",
    expectedStatementHash: createHash("sha256").update(english).digest("hex")
  } }]);
});

for (const [label, replacement] of [["a new source", "# A new problem statement"], ["restored source bytes", english]]) {
  test(`a translation from this tab cannot attach to ${label} after another tab saves`, async (t) => {
    const started = deferred();
    const translated = deferred();
    const { app, disk, requests, toasts, writes } = harness(t, {
      saved: { statementRevision: "original" },
      translate() { started.resolve(); return translated.promise; }
    });
    const pending = app.applyStatementLanguage();
    await started.promise;
    disk.statement = replacement;
    disk.statementRevision = "replacement";
    translated.resolve({ statement: vietnamese });
    await pending;

    const request = requests.find(({ url }) => url.endsWith("/statementVi"));
    assert.equal(request?.data.expectedStatementHash, createHash("sha256").update(english).digest("hex"));
    assert.equal(request?.data.expectedStatementRevision, "original");
    assert.equal(disk.statementVi, "");
    assert.deepEqual(writes, []);
    assert.ok(toasts.some(({ type }) => type === "err"));
  });
}

test("whole-statement paste persists the new source before translation starts", async (t) => {
  let sourceOnRequest;
  const { app, disk, field, toasts } = harness(t, {
    saved: { statement: "# Old statement", statementVi: "# Bản dịch cũ" },
    translate(_data, saved) {
      sourceOnRequest = { ...saved };
      throw new Error("Synthetic provider failure");
    }
  });
  field.selectionStart = 0;
  field.selectionEnd = field.value.length;

  assert.equal(await app.handleStatementTextPaste(english), true);
  assert.equal(sourceOnRequest?.statement, english);
  assert.equal(sourceOnRequest.statementEn, english);
  assert.equal(sourceOnRequest.statementSourceLanguage, "en");
  assert.equal(sourceOnRequest.statementVi, "");
  assert.equal(disk.statement, english);
  assert.equal(field.value, english);
  assert.ok(toasts.some(({ type }) => type === "err"));
});

for (const [label, result, source = english] of [
  ["null response", null],
  ["missing statement", {}],
  ["empty statement", { statement: "" }],
  ["blank statement", { statement: "   " }],
  ["non-string statement", { statement: {} }],
  ["changed fenced input", { statement: vietnamese.replace("1 2", "5 6") }],
  ["missing fenced output", { statement: vietnamese.split("\n\nSample Output")[0] }],
  ["reordered fenced samples", { statement: vietnamese.replace(/```\n1 2\n```([\s\S]+)```\n3\n```/, "```\n3\n```$1```\n1 2\n```") }],
  ["changed blockquote fence", { statement: vietnamese + "\n\n> ```\n> 9\n> ```" }, english + "\n\n> ```\n> 3\n> ```"],
  ["missing nested blockquote fence", { statement: vietnamese }, english + "\n\n> > ```\n> > 3\n> > ```"],
  ["changed list-indented fence", { statement: vietnamese + "\n\n- Example:\n    ```\n    9\n    ```" }, english + "\n\n- Example:\n    ```\n    3\n    ```"]
]) {
  test(`invalid translation with ${label} leaves the source readable`, async (t) => {
    const { app, disk, field, toasts, writes } = harness(t, { saved: { statement: source }, translate: () => result });
    await app.applyStatementLanguage();
    assert.equal(field.value, source);
    assert.equal(app.state.activeStatementLanguage, "en");
    assert.equal(disk.statement, source);
    assert.equal(disk.statementVi, "");
    assert.deepEqual(writes, []);
    assert.ok(toasts.some(({ type }) => type === "err"));
  });
}

test("translation accepts an unchanged fenced example indented inside a list", async (t) => {
  const block = "\n\n- Example:\n    ```\n    3\n    ```";
  const ui = harness(t, { saved: { statement: english + block }, translate: () => ({ statement: vietnamese + block }) });
  await ui.app.applyStatementLanguage();
  assert.equal(ui.field.value, vietnamese + block);
  assert.equal(ui.disk.statementVi, vietnamese + block);
});

const image = { name: "synthetic.png", type: "image/png" };
const imagePaste = () => ({ clipboardData: { items: [image] }, preventDefault() {} });

for (const [action, begin] of [
  ["file upload", ({ el }) => { el.imageFile.files = [image]; return el.imageFile.emit("change"); }],
  ["statement paste", ({ field }) => field.emit("paste", imagePaste())],
  ["global paste", ({ document }) => document.emit("paste", imagePaste())],
  ["image drop", ({ field }) => field.emit("drop", { dataTransfer: { files: [image] }, preventDefault() {} })]
]) {
  test(`OCR ${action} cannot apply to a problem opened while the file is being read`, async (t) => {
    const started = deferred();
    const release = deferred();
    const ui = harness(t, { readImage() { started.resolve(); return release.promise; } });
    const pending = begin(ui);
    await started.promise;
    ui.open("other");
    release.resolve("data:image/png;base64,AA==");
    await pending;

    assert.equal(ui.other.statement, "# Another problem");
    assert.equal(ui.field.value, "# Another problem");
    assert.deepEqual(ui.writes.filter(({ id }) => id === "other"), []);
  });
}

test("the Paste image button keeps its original target while waiting for the clipboard", async (t) => {
  const started = deferred();
  const release = deferred();
  const ui = harness(t, { clipboardRead() { started.resolve(); return release.promise; } });
  const pending = ui.el.btnPasteImage.emit("click");
  await started.promise;
  ui.open("other");
  release.resolve([{ types: [image.type], getType: async () => image }]);
  await pending;

  assert.equal(ui.other.statement, "# Another problem");
  assert.equal(ui.field.value, "# Another problem");
  assert.deepEqual(ui.writes.filter(({ id }) => id === "other"), []);
});

test("OCR is discarded after an edit and undo while its request is pending", async (t) => {
  const started = deferred();
  const release = deferred();
  const ui = harness(t, { ocr() { started.resolve(); return release.promise; } });
  ui.el.imageFile.files = [image];
  const pending = ui.el.imageFile.emit("change");
  await started.promise;
  const original = ui.field.value;
  ui.field.value = original + "\nLearner edit";
  await ui.field.emit("input");
  ui.field.value = original;
  await ui.field.emit("input");
  release.resolve({ markdown: "Late OCR result" });
  await pending;
  assert.equal(ui.field.value, original);
  assert.equal(ui.disk.statement, original);
  assert.deepEqual(ui.writes, []);
});

test("OCR started with no problem is discarded if the learner edits the created problem during load", async (t) => {
  const started = deferred();
  const release = deferred();
  const ui = harness(t, { createProblem: () => ({ problem: { id: "synthetic" } }) });
  ui.app.state.currentId = null;
  ui.app.refreshProblems = async () => {};
  ui.app.loadProblem = async () => {
    ui.open("synthetic");
    ui.field.value = "Learner typed while load was pending";
    await ui.field.emit("input");
    started.resolve();
    await release.promise;
  };
  ui.el.imageFile.files = [image];
  const pending = ui.el.imageFile.emit("change");
  await started.promise;
  release.resolve();
  await pending;
  assert.equal(ui.field.value, "Learner typed while load was pending");
  assert.equal(ui.requests.filter(({ url }) => url === "/api/ai/ocr").length, 0);
  assert.deepEqual(ui.writes, []);
});

test("OCR cannot supersede a learner's pending navigation when no problem is open", async (t) => {
  const started = deferred();
  const release = deferred();
  const ui = harness(t, {
    createProblem: () => ({ problem: { id: "synthetic" } }),
    async beforeWorkspace(id) {
      if (id === "other") { started.resolve(); await release.promise; }
    }
  });
  ui.mountLifecycle();
  ui.app.refreshProblems = async () => {};
  ui.app.state.currentId = null;
  const navigating = ui.app.loadProblem("other");
  await started.promise;
  ui.el.imageFile.files = [image];
  await ui.el.imageFile.emit("change");
  release.resolve();
  await navigating;
  assert.equal(ui.app.state.currentId, "other");
  assert.equal(ui.field.value, ui.other.statement);
  assert.equal(ui.requests.filter(({ url }) => url === "/api/ai/ocr").length, 0);
});

test("OCR is discarded after switching language away and back", async (t) => {
  const started = deferred();
  const release = deferred();
  const ui = harness(t, { saved: { statementVi: vietnamese }, ocr() { started.resolve(); return release.promise; } });
  ui.el.imageFile.files = [image];
  const pending = ui.el.imageFile.emit("change");
  await started.promise;
  await ui.app.applyStatementLanguage();
  assert.equal(ui.field.value, vietnamese);
  await ui.showSource();
  assert.equal(ui.field.value, english);
  release.resolve({ markdown: "Late OCR result" });
  await pending;
  assert.equal(ui.field.value, english);
  assert.equal(ui.disk.statement, english);
  assert.deepEqual(ui.writes, []);
});

test("translation is discarded after an edit and undo while its request is pending", async (t) => {
  const started = deferred();
  const release = deferred();
  const ui = harness(t, { translate() { started.resolve(); return release.promise; } });
  const pending = ui.app.applyStatementLanguage();
  await started.promise;
  const original = ui.field.value;
  ui.field.value = original + "\nLearner edit";
  await ui.field.emit("input");
  ui.field.value = original;
  await ui.field.emit("input");
  release.resolve({ statement: vietnamese });
  await pending;
  assert.equal(ui.field.value, original);
  assert.equal(ui.disk.statementVi, "");
  assert.deepEqual(ui.writes, []);
});

for (const event of ["opening another problem", "typing an edit", "selecting source mode"]) {
  test(`late statement translation is discarded after ${event}`, async (t) => {
    let finish;
    const { app, disk, other, field, open, showSource, writes } = harness(t, {
      translate: () => new Promise((resolve) => { finish = resolve; })
    });
    const pending = app.applyStatementLanguage();
    await setImmediate();
    assert.equal(typeof finish, "function", "translation request started before the UI changed");
    if (event === "opening another problem") open("other");
    else if (event === "typing an edit") field.value += "\nUnsaved edit";
    else await showSource();
    const expected = field.value;
    writes.length = 0;

    finish({ statement: vietnamese });
    await pending;
    assert.equal(field.value, expected);
    assert.equal(disk.statement, english);
    assert.equal(disk.statementVi, "");
    assert.equal(other.statement, "# Another problem");
    assert.deepEqual(writes, []);
  });
}

test("analysis uses canonical text while keeping the translation visible", async (t) => {
  const { app, disk, el, field, requests, writes } = harness(t, { saved: { statementVi: vietnamese } });
  await app.applyStatementLanguage();
  disk.statement = english;
  writes.length = 0;

  await el.btnAnalyze.emit("click");
  // The click launches the pipeline without returning its promise. Mocked HTTP settles in this turn.
  await setImmediate();
  assert.equal(requests.find(({ url }) => url === "/api/ai/process")?.data.statement, english);
  assert.equal(disk.statement, english);
  assert.equal(field.value, vietnamese);
  assert.equal(app.state.savedStatement, field.value);
  assert.ok(writes.every((write) => write.kind !== "statement"));
});

test("translation conflict keeps the displayed draft and reports the conflict", async (t) => {
  let ui;
  ui = harness(t, { beforeWrite({ kind }) {
    if (kind === "statementVi") ui.disk.statementVi = "Bản dịch của tab khác";
  } });
  const original = ui.field.value;
  await ui.app.applyStatementLanguage();
  assert.equal(ui.field.value, original);
  assert.equal(ui.disk.statementVi, "Bản dịch của tab khác");
  assert.ok(ui.toasts.some(({ type }) => type === "err"));
});
