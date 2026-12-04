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
