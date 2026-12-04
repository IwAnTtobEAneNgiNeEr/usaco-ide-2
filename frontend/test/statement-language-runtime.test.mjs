import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { initEditor } from "../src/editor.js";
import { initLanguage } from "../src/i18n.js";
import { initStatement } from "../src/statement.js";

// Adapted from PR #17 (cb391716). Run today's controllers against fake DOM and HTTP boundaries.
const samples = "\n\nSample Input\n```\n1 2\n```\n\nSample Output\n```\n3\n```";
const english = "# Sum\nGiven two integers, print their sum." + samples;
const vietnamese = "# Tổng\nCho hai số nguyên, hãy in tổng của chúng." + samples;

function element() {
  const listeners = new Map();
  return {
    value: "",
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
  ocr = () => ({ markdown: "Ghi chú từ ảnh." })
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
    "codeEditor", "btnSave", "btnEditMeta", "ioInput", "ioExpected", "ioNotes"]) {
    el[key] = element();
  }

  replaceGlobals(t, {
    document: {
      ...element(), body: {}, documentElement: { dataset: {} },
      getElementById: (id) => id === "statement-language-mode" ? mode : null
    },
    localStorage: { getItem: () => uiLanguage },
    MutationObserver: class { observe() {} },
    FileReader: class {
      readAsDataURL() {
        this.result = "data:image/png;base64,AA==";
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

  t.mock.method(globalThis, "fetch", async (url, { method, body }) => {
    const data = body === undefined ? undefined : JSON.parse(body);
    requests.push({ url, data });
    const reply = (value) => ({ ok: true, text: async () => JSON.stringify(value) });
    if (method === "POST" && url === "/api/ai/translate-statement") return reply(await translate(data, disk));
    if (method === "POST" && url === "/api/ai/ocr") return reply(await ocr(data));
    if (method === "POST" && url === "/api/ai/process") return reply({ samples: [], tests: [] });

    const match = /^\/api\/problems\/([^/]+)(?:\/(statement|statementEn|statementVi))?$/.exec(url);
    if (method === "PUT" && match && problems.has(match[1])) {
      const [, id, kind] = match;
      writes.push({ id, kind, data });
      Object.assign(problems.get(id), data);
      return reply({ ok: true });
    }
    unexpected.push({ method, url });
    throw new Error(`Unexpected mocked request ${method} ${url}`);
  });
  t.after(() => assert.deepEqual(unexpected, []));

  const app = {
    state: { settings: {} }, el,
    toast: (message, type) => toasts.push({ message, type }),
    setView() {}, getEditorValue: () => "// Synthetic editor text"
  };
  initLanguage(app);
  initEditor(app);
  initStatement(app);

  // Re-create the statement inputs supplied by the workspace response on open.
  function open(id = originalId) {
    const saved = problems.get(id);
    app.state.currentId = id;
    app.setStatementVariants({ ...saved, sourceLanguage: saved.statementSourceLanguage });
    app.state.activeStatementLanguage = app.state.statementVariants.sourceLanguage;
    field.value = saved.statement;
    app.state.savedStatement = field.value;
  }
  open();

  return {
    app, disk, other, el, field, open, requests, toasts, writes,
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

for (const [label, result] of [
  ["null response", null],
  ["missing statement", {}],
  ["empty statement", { statement: "" }],
  ["blank statement", { statement: "   " }],
  ["non-string statement", { statement: {} }],
  ["changed fenced input", { statement: vietnamese.replace("1 2", "5 6") }],
  ["missing fenced output", { statement: vietnamese.split("\n\nSample Output")[0] }],
  ["reordered fenced samples", { statement: vietnamese.replace(/```\n1 2\n```([\s\S]+)```\n3\n```/, "```\n3\n```$1```\n1 2\n```") }]
]) {
  test(`invalid translation with ${label} leaves the source readable`, async (t) => {
    const { app, disk, field, toasts, writes } = harness(t, { translate: () => result });
    await app.applyStatementLanguage();
    assert.equal(field.value, english);
    assert.equal(app.state.activeStatementLanguage, "en");
    assert.equal(disk.statement, english);
    assert.equal(disk.statementVi, "");
    assert.deepEqual(writes, []);
    assert.ok(toasts.some(({ type }) => type === "err"));
  });
}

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
