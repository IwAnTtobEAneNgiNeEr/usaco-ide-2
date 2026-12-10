"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const problemStore = require("../src/problemStore");
const judgeState = require("../src/judgeState");
const { inputContext } = require("../src/applicationProjectStore");

test("problem origin requires a current verified full Judge attempt", async (t) => {
  const originals = {
    problemExists: problemStore.problemExists,
    readMeta: problemStore.readMeta,
    getFile: problemStore.getFile,
    contract: judgeState.contract,
  };
  t.after(() => {
    Object.assign(problemStore, {
      problemExists: originals.problemExists,
      readMeta: originals.readMeta,
      getFile: originals.getFile,
    });
    judgeState.contract = originals.contract;
  });
  problemStore.problemExists = async () => true;
  problemStore.readMeta = async () => ({ title: "Synthetic", lastVerdict: "AC" });
  problemStore.getFile = async (_, name) => name === "code" ? "int main() {}" : "Statement";

  for (const derivedStatus of ["stale", "historically-accepted", "unverified", "needs-work"]) {
    judgeState.contract = async () => ({ derivedStatus, currentVerdict: null });
    await assert.rejects(inputContext({ problemId: "synthetic" }), { status: 409 });
  }
  judgeState.contract = async () => ({ derivedStatus: "verified", currentVerdict: "AC",
    currentAttempt: { id: "synthetic-attempt" }, judgeFingerprint: "synthetic-fingerprint" });
  const result = await inputContext({ problemId: "synthetic" });
  assert.equal(result.origin.problemId, "synthetic");
  assert.equal(result.code, "int main() {}");
});

test("direct input does not require a Judge attempt", async () => {
  const result = await inputContext({ input: "Synthetic problem", code: "int main() {}" });
  assert.equal(result.origin.type, "direct-input");
});
