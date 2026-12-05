"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { statementHash } = require("../src/trustLayer");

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
  const reviewed = await store.addTest(id, { input: "3 4\n", expected: "7\n", generatedBy: "ai" });
  await store.trustTest(id, reviewed.id, { method: "user-reviewed", contentHash: reviewed.oracle.contentHash });
  const before = (await store.listTests(id)).map(({ oracle }) => oracle);
  assert.equal(before[0].state, "trusted");
  assert.equal(before[0].method, "statement-sample");
  assert.ok(before[0].contentHash);
  assert.ok(before[0].statementHash);
  assert.equal(before[1].state, "candidate");
  assert.equal(before[2].method, "user-reviewed");

  await store.setFile(id, "statementVi", statement.replace("# Sum", "# Tổng").replace("\n3\n", "\n9\n"));
  assert.equal(await store.getFile(id, "statement"), statement);
  assert.deepEqual((await store.listTests(id)).map(({ oracle }) => oracle), before);

  await store.setFile(id, "statement", statement.replace("\n3\n", "\n4\n"));
  const after = (await store.listTests(id)).map(({ oracle }) => oracle);
  assert.equal(after[0].state, "candidate");
  assert.equal(after[0].contentHash, before[0].contentHash);
  assert.deepEqual(after[1], before[1]);
  assert.deepEqual(after[2], before[2]);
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
  const { id, statementRevision } = await store.createProblem({ title: "Synthetic concurrent translation", statement });
  const params = { id };
  const oldVariant = statement.replace("# Sum", "# Tổng");
  const replacement = "# Different synthetic source";
  const changed = await dispatch(router, "/:id/statement", "put", { params, body: { statement: replacement, expectedStatementHash: statementHash(statement), expectedStatementRevision: statementRevision } });
  assert.equal(changed.status, 200);

  const late = await dispatch(router, "/:id/statementVi", "put", {
    params, body: { statementVi: oldVariant, expectedStatementHash: statementHash(statement), expectedStatementRevision: statementRevision, expectedVariantHash: statementHash("") }
  });
  assert.equal(await store.getFile(id, "statement"), replacement);
  assert.equal(await store.getFile(id, "statementVi"), "");
  assert.equal(late.status, 409);

  const fresh = await dispatch(router, "/:id/statementVi", "put", {
    params, body: { statementVi: "# Nguồn mới", expectedStatementHash: statementHash(replacement), expectedStatementRevision: changed.data.statementRevision, expectedVariantHash: statementHash("") }
  });
  assert.equal(fresh.status, 200);
  assert.equal(await store.getFile(id, "statementVi"), "# Nguồn mới");

  await store.setFile(id, "statement", statement);
  const afterRestore = await dispatch(router, "/:id/statementVi", "put", {
    params, body: { statementVi: oldVariant, expectedStatementHash: statementHash(statement), expectedStatementRevision: statementRevision, expectedVariantHash: statementHash("") }
  });
  assert.equal(afterRestore.status, 409);
  assert.equal(await store.getFile(id, "statementVi"), "");
});

test("statement routes require preconditions and reject stale concurrent variants", async () => {
  const router = require("../src/routes/files");
  const { id, statementRevision } = await store.createProblem({ title: "Synthetic conflict", statement });
  const params = { id };
  assert.equal((await dispatch(router, "/:id/statement", "put", { params, body: { statement: "stale" } })).status, 428);
  assert.equal((await dispatch(router, "/:id/statementVi", "put", { params, body: { statementVi: "stale" } })).status, 428);
  const body = { expectedStatementHash: statementHash(statement), expectedStatementRevision: statementRevision, expectedVariantHash: statementHash("") };
  assert.equal((await dispatch(router, "/:id/statement", "put", { params, body: { statement: "stale", expectedStatementHash: statementHash(statement) } })).status, 428);
  assert.equal((await dispatch(router, "/:id/statementVi", "put", { params, body: { ...body, statementVi: "first" } })).status, 200);
  assert.equal((await dispatch(router, "/:id/statementVi", "put", { params, body: { ...body, statementVi: "second" } })).status, 409);
  assert.equal(await store.getFile(id, "statementVi"), "first");
});

test("test generation does not reuse another provider or metadata input", async (t) => {
  const ai = require("../src/ai");
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return { ok: true, text: async () => JSON.stringify({ choices: [{ message: { content: JSON.stringify({ tests: [], notes: [] }) } }] }) };
  });
  const common = { statement: "Synthetic cache isolation 2026-12-05", code: "// fixture" };
  const settings = { apiKey: "synthetic", model: "synthetic", baseUrl: "https://one.invalid" };
  await ai.generateTests({ ...common, settings, meta: { title: "one" } });
  await ai.generateTests({ ...common, settings, meta: { title: "two" } });
  await ai.generateTests({ ...common, settings: { ...settings, baseUrl: "https://two.invalid" }, meta: { title: "two" } });
  assert.equal(requests.length, 3);
  assert.match(requests[1].body.messages[1].content, /Title: two/);
  assert.match(requests[2].url, /^https:\/\/two\.invalid/);
});

test("AI cache isolates mutation, provider and explicit regeneration", async (t) => {
  const ai = require("../src/ai");
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return { ok: true, text: async () => JSON.stringify({ choices: [{ message: { content: JSON.stringify({ tests: [{ input: "1", expected: "2" }], notes: [], tomTat: `analysis-${calls}` }) } }] }) };
  });
  const settings = { apiKey: "synthetic", model: "synthetic", baseUrl: "https://one.invalid" };
  const args = { settings, statement: "Synthetic mutable cache 2026-12-05", code: "// fixture", meta: { origin: "imported" } };
  const first = await ai.generateTests(args);
  first.tests[0].input = "mutated";
  assert.equal((await ai.generateTests(args)).tests[0].input, "1");
  assert.equal(calls, 1);
  await ai.generateTests({ ...args, bypassCache: true });
  assert.equal(calls, 2);
  await ai.analyzeStatement({ settings, statement: args.statement });
  await ai.analyzeStatement({ settings: { ...settings, baseUrl: "https://two.invalid" }, statement: args.statement });
  assert.equal(calls, 4);
  await ai.analyzeStatement({ settings, statement: args.statement, bypassCache: true });
  assert.equal(calls, 5);
});

test("rejected and interrupted replacements recover the exact previous files before retry", async (t) => {
  const router = require("../src/routes/files");
  const canonical = statement.replaceAll("\n", "\r\n");
  const { id, statementRevision } = await store.createProblem({ title: "Synthetic recovery", statement: canonical, statementSourceLanguage: "en" });
  await store.setFile(id, "statementEn", canonical);
  await store.setFile(id, "statementVi", "# Bản dịch cũ");
  await store.setFile(id, "aicache", "{\"legacy\":true}");
  await store.updateProblem(id, { analysis: { summary: "Original analysis" } });
  const dir = path.join(root, "workspace", "problems", id);
  const files = ["statement.md", "statement.en.md", "statement.vi.md", "meta.json", "aicache.json"];
  const snapshot = () => Promise.all(files.map((name) => fs.readFile(path.join(dir, name))));
  const original = await snapshot();
  const params = { id };
  const replacement = "# Đề mới";
  const body = { statement: replacement, statementSourceLanguage: "vi", expectedStatementHash: statementHash(canonical), expectedStatementRevision: statementRevision };
  const canonicalPath = path.join(dir, files[0]);
  const metaPath = path.join(dir, "meta.json");
  const journalPath = path.join(dir, "statement-write.json");
  const rename = fs.rename;
  let writesToSource = 0;
  let interruptedRollback = false;
  t.mock.method(fs, "rename", async (from, to) => {
    if (to === canonicalPath) {
      writesToSource += 1;
      if (writesToSource === 2 && interruptedRollback) throw new Error("Synthetic interrupted rollback");
    }
    if (to === metaPath) throw new Error("Synthetic metadata commit failure");
    return rename(from, to);
  });

  await assert.rejects(dispatch(router, "/:id/statement", "put", { params, body }), /metadata commit failure/);
  assert.deepEqual(await snapshot(), original);
  await assert.rejects(fs.stat(journalPath), { code: "ENOENT" });

  writesToSource = 0;
  interruptedRollback = true;
  await assert.rejects(dispatch(router, "/:id/statement", "put", { params, body }), /interrupted rollback/);
  assert.equal(await fs.readFile(canonicalPath, "utf8"), replacement, "failure left a partially applied write");
  assert.equal(JSON.parse(await fs.readFile(journalPath, "utf8")).version, 1);
  fs.rename.mock.restore();

  assert.equal(await store.getFile(id, "statementVi"), "# Bản dịch cũ", "the first locked reader recovers the journal");
  assert.deepEqual(await snapshot(), original);
  await assert.rejects(fs.stat(journalPath), { code: "ENOENT" });

  const saved = await dispatch(router, "/:id/statement", "put", { params, body });
  assert.equal(saved.status, 200);
  const workspace = await store.statementWorkspace(id);
  assert.equal(workspace.statement, replacement);
  assert.equal(workspace.problem.statementSourceLanguage, "vi");
  assert.equal(workspace.problem.analysis, null);
  assert.equal(workspace.statementEn, "");
  assert.equal(workspace.statementVi, replacement);
  assert.equal(await store.getFile(id, "aicache"), "");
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
  let result;
  try {
    const input = await Promise.race([started, pending.then(() => assert.fail("AI process finished before analysis started"))]);
    assert.equal(input, statement);
    await store.setFile(id, "statement", "# Different synthetic source");
  } finally {
    finishAnalysis({ summary: "Old analysis", source: "Old source", difficulty: "easy", tags: ["old-topic"] });
    result = await pending;
  }
  assert.equal(result.status, 409);

  const { analysis, source, difficulty, tags, topic } = await store.readMeta(id);
  assert.deepEqual({ analysis, source, difficulty, tags, topic }, {
    analysis: null, source: "", difficulty: "unrated", tags: [], topic: ""
  });
  assert.equal(await store.getFile(id, "aicache"), "");
});

test("AI processing avoids stale disk cache and preserves metadata edited during analysis", async (t) => {
  const router = require("../src/routes/ai");
  const ai = require("../src/ai");
  const settingsStore = require("../src/settingsStore");
  const verifyTests = require("../src/verifyTests");
  const canonical = statement.replaceAll("\n", "\r\n");
  const { id } = await store.createProblem({ title: "Synthetic exact cache", statement: canonical });
  const analysis = { summary: "Analysis", source: "AI suggestion", difficulty: "medium", tags: ["suggested-topic"] };
  t.mock.method(settingsStore, "getAiSettings", async () => ({ apiKey: "synthetic-fixture" }));
  t.mock.method(settingsStore, "getSettings", async () => ({}));
  const analyze = t.mock.method(ai, "analyzeStatement", async () => {
    await store.updateProblem(id, { source: "Manual source", tags: ["manual-tag"] });
    return analysis;
  });
  const generateTests = t.mock.method(ai, "generateTests", async () => ({ tests: [], notes: [] }));
  t.mock.method(verifyTests, "verifyWithReference", async () => ({}));
  const process = (text, options = {}) => dispatch(router, "/process", "post", {
    body: { problemId: id, statement: text, code: "// fixture", ...options }
  });

  assert.equal((await process(canonical)).status, 200);
  const meta = await store.readMeta(id);
  assert.equal(meta.source, "Manual source");
  assert.deepEqual(meta.tags, ["manual-tag"]);
  assert.deepEqual(meta.analysis, analysis);
  assert.equal(await store.getFile(id, "aicache"), "");

  await store.setFile(id, "statement", canonical);
  assert.equal((await process(canonical)).data.cached, undefined);
  assert.equal(analyze.mock.callCount(), 2);
  assert.equal((await process(statement, { requireCurrentStatement: true })).status, 409);
  assert.equal(analyze.mock.callCount(), 2);
  assert.equal((await process(statement)).data.cached, undefined, "ad hoc analysis remains available without persistence");
  assert.equal(analyze.mock.callCount(), 3);
  assert.equal(await store.getFile(id, "aicache"), "");

  await store.setFile(id, "statement", statement);
  generateTests.mock.mockImplementationOnce(async () => { throw new Error("Synthetic test generation failure"); });
  const partial = await process(statement);
  assert.equal(partial.status, 200);
  assert.deepEqual(partial.data.analysis, analysis);
  assert.equal(partial.data.testsError, "Synthetic test generation failure");
  assert.deepEqual((await store.readMeta(id)).analysis, analysis);
  assert.equal(await store.getFile(id, "aicache"), "");
});

test("judge capture completes with the problem's metadata and trusted tests", async (t) => {
  const code = "int main() { return 0; }\n";
  const { id } = await store.createProblem({ title: "Synthetic judge capture", code });
  const { id: testId, input, expected } = await store.addTest(id, { input: "1 2\n", expected: "3\n" });

  const compilerIdentity = require("../src/compilerIdentity");
  const compiler = { command: "synthetic-compiler", available: true, digest: "synthetic-toolchain" };
  t.mock.method(compilerIdentity, "getCompilerIdentity", async () => compiler);

  // The files router may have loaded judgeState already. Reload it so its
  // destructured compiler identity function captures the mock for this test.
  const judgeStatePath = require.resolve("../src/judgeState");
  const cachedJudgeState = require.cache[judgeStatePath];
  delete require.cache[judgeStatePath];
  let timer;
  try {
    const { capture } = require(judgeStatePath);
    const timeoutMs = 2_000;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`judgeState.capture did not complete within ${timeoutMs} ms`)), timeoutMs);
    });
    const snapshot = await Promise.race([capture(id), deadline]);

    assert.equal(snapshot.meta.id, id);
    assert.equal(snapshot.code, code);
    assert.deepEqual(snapshot.tests.map(({ id, input, expected }) => ({ id, input, expected })), [
      { id: testId, input, expected }
    ]);
    assert.equal(snapshot.inputs.compiler.digest, compiler.digest);
  } finally {
    clearTimeout(timer);
    if (cachedJudgeState) require.cache[judgeStatePath] = cachedJudgeState;
    else delete require.cache[judgeStatePath];
  }
});

test("a problem without a special checker does not read a legacy checker path", async () => {
  const { id } = await store.createProblem({ title: "Synthetic unused checker", usesChecker: false });
  const checkerPath = path.join(root, "workspace", "problems", id, require("../src/config").FILE_KINDS.checker);
  await fs.mkdir(checkerPath);
  const snapshot = await store.judgeSnapshot(id);
  assert.equal(snapshot.meta.usesChecker, false);
  assert.equal(snapshot.checker, null);
});
