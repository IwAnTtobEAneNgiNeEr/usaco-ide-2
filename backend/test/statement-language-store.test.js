"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

// Adapted from PR #17 (cb391716). These fixtures use the store directly.
const statement = "# Sum\n\nSample Input\n```\n1 2\n```\n\nSample Output\n```\n3\n```";
let root;
let store;

test.before(async () => {
  root = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), "b2-statement-store-"));
  process.env.USACO_IDE_USER_DATA_DIR = root;
  assert.equal(require("../src/config").USER_DATA_ROOT, root);
  store = require("../src/problemStore");
});

test.after(async () => {
  if (root) await fs.rm(root, { recursive: true, force: true });
});

for (const language of ["en", "vi"]) {
  test(`source language ${language} survives create, touch and duplicate`, async () => {
    const { id } = await store.createProblem({ title: `Synthetic ${language}`, statement, statementSourceLanguage: language });
    assert.equal((await store.readMeta(id)).statementSourceLanguage, language, "language after creation");

    await store.setFile(id, "statementEn", "English variant");
    await store.setFile(id, "statementVi", "Bản tiếng Việt");
    await store.touch(id, { force: true });
    assert.equal((await store.readMeta(id)).statementSourceLanguage, language, "language after touch");

    const copy = await store.duplicateProblem(id);
    assert.equal(copy.statementSourceLanguage, language);
    assert.equal(await store.getFile(copy.id, "statement"), statement);
    assert.equal(await store.getFile(copy.id, "statementEn"), "English variant");
    assert.equal(await store.getFile(copy.id, "statementVi"), "Bản tiếng Việt");
  });
}

test("a language patch survives a fresh metadata read and unrelated update", async () => {
  const { id } = await store.createProblem({ title: "Synthetic language patch" });
  const patched = await store.updateProblem(id, { statementSourceLanguage: "vi" });
  assert.equal(patched.statementSourceLanguage, "vi");
  assert.equal((await store.readMeta(id)).statementSourceLanguage, "vi", "language read back from disk");

  await store.updateProblem(id, { title: "Renamed synthetic problem" });
  const reopened = await store.readMeta(id);
  assert.equal(reopened.title, "Renamed synthetic problem");
  assert.equal(reopened.statementSourceLanguage, "vi");
});

test("invalid language patches preserve the stored language; empty clears it", async () => {
  const { id } = await store.createProblem({ title: "Synthetic invalid language" });
  await store.updateProblem(id, { statementSourceLanguage: "en" });
  for (const invalid of ["fr", null, { invalid: true }]) {
    const meta = await store.updateProblem(id, { statementSourceLanguage: invalid });
    assert.equal(meta.statementSourceLanguage, "en");
  }
  assert.equal((await store.readMeta(id)).statementSourceLanguage, "en");

  await store.updateProblem(id, { statementSourceLanguage: "" });
  assert.equal((await store.readMeta(id)).statementSourceLanguage, "");
});

test("legacy metadata without a language remains readable without rewriting it", async () => {
  const { id } = await store.createProblem({ title: "Synthetic legacy", statement });
  const metaFile = path.join(root, "workspace", "problems", id, "meta.json");
  const raw = JSON.parse(await fs.readFile(metaFile, "utf8"));
  delete raw.statementSourceLanguage;
  const legacy = JSON.stringify(raw);
  await fs.writeFile(metaFile, legacy);

  const reopened = await store.readMeta(id);
  assert.equal(reopened.title, "Synthetic legacy");
  assert.equal(reopened.statementSourceLanguage, "");
  assert.equal(await store.getFile(id, "statement"), statement);
  assert.equal(await fs.readFile(metaFile, "utf8"), legacy);
});

test("variant writes preserve sample receipts and canonical edits invalidate them", async () => {
  const { id } = await store.createProblem({ title: "Synthetic sample trust", origin: "imported", statement });
  await store.addTest(id, { input: "1 2\n", expected: "3\n", generatedBy: "ai" });
  await store.addTest(id, { input: "1 2\n", expected: "9\n", generatedBy: "ai" });
  const before = (await store.listTests(id)).map(({ oracle }) => oracle);
  assert.equal(before[0].state, "trusted");
  assert.equal(before[0].method, "statement-sample");
  assert.ok(before[0].contentHash);
  assert.ok(before[0].statementHash);
  assert.equal(before[1].state, "candidate");

  await store.setFile(id, "statementVi", statement.replace("# Sum", "# Tổng").replace("\n3\n", "\n9\n"));
  assert.equal(await store.getFile(id, "statement"), statement);
  assert.deepEqual((await store.listTests(id)).map(({ oracle }) => oracle), before);

  await store.setFile(id, "statement", statement.replace("\n3\n", "\n4\n"));
  const after = (await store.listTests(id)).map(({ oracle }) => oracle);
  assert.equal(after[0].state, "candidate");
  assert.equal(after[0].contentHash, before[0].contentHash);
  assert.deepEqual(after[1], before[1]);
});

test("replacing the canonical source retires the previous translation and analysis", async () => {
  const { id } = await store.createProblem({ title: "Synthetic derived statement data", statement, statementSourceLanguage: "en" });
  const priorAnalysis = { summary: "Analysis of the sum statement" };
  await store.setFile(id, "statementVi", statement.replace("# Sum", "# Tổng"));
  await store.updateProblem(id, { analysis: priorAnalysis });
  assert.deepEqual((await store.readMeta(id)).analysis, priorAnalysis);

  const replacement = statement.replace("# Sum", "# Product").replace("\n3\n", "\n2\n");
  await store.setFile(id, "statement", replacement);

  assert.equal(await store.getFile(id, "statement"), replacement);
  assert.equal(await store.getFile(id, "statementVi"), "");
  assert.equal((await store.readMeta(id)).analysis, null);
});

// Exercise the real router handlers with in-memory requests and responses.
function dispatch(router, routePath, method, { params = {}, body }) {
  const route = router.stack.find(({ route }) => route?.path === routePath && route.methods[method]).route;
  return new Promise((resolve, reject) => {
    const req = { method: method.toUpperCase(), params, body };
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(data) { resolve({ status: this.statusCode, data }); }
    };
    route.dispatch(req, res, (error) => {
      if (error?.status) resolve({ status: error.status });
      else reject(error || new Error(`No response for ${req.method} ${routePath}`));
    });
  });
}

test("a late variant write from another tab cannot attach to a replaced source", async () => {
  const router = require("../src/routes/files");
  const { statementHash } = require("../src/trustLayer");
  const { id } = await store.createProblem({ title: "Synthetic concurrent translation", statement });
  const params = { id };
  const oldVariant = statement.replace("# Sum", "# Tổng");
  const replacement = "# Different synthetic source";
  const changed = await dispatch(router, "/:id/statement", "put", { params, body: { statement: replacement } });
  assert.equal(changed.status, 200);

  // Proposed precondition on the existing endpoint. The current handler
  // ignores it and accepts this late result for the original source.
  const late = await dispatch(router, "/:id/statementVi", "put", {
    params, body: { statementVi: oldVariant, expectedStatementHash: statementHash(statement) }
  });
  assert.equal(await store.getFile(id, "statement"), replacement);
  assert.equal(await store.getFile(id, "statementVi"), "");
  assert.equal(late.status, 409);
});

test("AI process cannot persist analysis or metadata after its source has been replaced", async (t) => {
  const router = require("../src/routes/ai");
  const ai = require("../src/ai");
  const settingsStore = require("../src/settingsStore");
  const verifyTests = require("../src/verifyTests");
  const { id } = await store.createProblem({ title: "Synthetic delayed analysis", statement });
  let finishAnalysis;
  let startAnalysis;
  const started = new Promise((resolve) => { startAnalysis = resolve; });
  const delayed = new Promise((resolve) => { finishAnalysis = resolve; });
  t.mock.method(settingsStore, "getAiSettings", async () => ({ apiKey: "synthetic-fixture" }));
  t.mock.method(settingsStore, "getSettings", async () => ({}));
  t.mock.method(ai, "analyzeStatement", ({ statement: input }) => {
    startAnalysis(input);
    return delayed;
  });
  t.mock.method(ai, "generateTests", async () => ({ tests: [], notes: [] }));
  t.mock.method(verifyTests, "verifyWithReference", async () => ({}));

  const pending = dispatch(router, "/process", "post", {
    body: { problemId: id, statement, code: "// fixture", regen: true }
  });
  try {
    const input = await Promise.race([started, pending.then(() => assert.fail("AI process finished before analysis started"))]);
    assert.equal(input, statement);
    await store.setFile(id, "statement", "# Different synthetic source");
  } finally {
    finishAnalysis({ summary: "Old analysis", source: "Old source", difficulty: "easy", tags: ["old-topic"] });
    await pending;
  }

  const { analysis, source, difficulty, tags, topic } = await store.readMeta(id);
  assert.deepEqual({ analysis, source, difficulty, tags, topic }, {
    analysis: null, source: "", difficulty: "unrated", tags: [], topic: ""
  });
  assert.equal(await store.getFile(id, "aicache"), "");
});
