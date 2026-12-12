"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const problemStore = require("../src/problemStore");
const judgeState = require("../src/judgeState");
const { inputContext } = require("../src/applicationProjectStore");

test("problem origin requires a current verified full Judge attempt", async (t) => {
  const originals = {
    problemExists: problemStore.problemExists,
    getFile: problemStore.getFile,
    capture: judgeState.capture,
    contract: judgeState.contract,
  };
  t.after(() => {
    Object.assign(problemStore, {
      problemExists: originals.problemExists,
      getFile: originals.getFile,
    });
    judgeState.capture = originals.capture;
    judgeState.contract = originals.contract;
  });
  problemStore.problemExists = async () => true;
  problemStore.getFile = async () => "Statement";
  const captured = { meta: { title: "Synthetic", lastVerdict: "AC" }, code: "int main() {}", statement:"Statement",
    judgeFingerprint: "synthetic-fingerprint" };
  judgeState.capture = async () => captured;

  for (const derivedStatus of ["stale", "historically-accepted", "unverified", "needs-work"]) {
    judgeState.contract = async (_, options) => {
      assert.equal(options.context, captured);
      return { derivedStatus, currentVerdict: null };
    };
    await assert.rejects(inputContext({ problemId: "synthetic" }), { status: 409 });
  }
  judgeState.contract = async () => ({ derivedStatus: "verified", currentVerdict: "AC",
    currentAttempt: { id: "synthetic-attempt" }, judgeFingerprint: "synthetic-fingerprint",
    evidence: { runId: "synthetic-attempt", judgeFingerprint: "synthetic-fingerprint", href: "/synthetic" } });
  const result = await inputContext({ problemId: "synthetic" });
  assert.equal(result.origin.problemId, "synthetic");
  assert.equal(result.code, "int main() {}");
  assert.equal((await inputContext({ problemId: "synthetic", code: "" })).code, "int main() {}");
  await assert.rejects(inputContext({ problemId: "synthetic", code: "changed" }), { status: 409 });
  await assert.rejects(inputContext({ problemId: "synthetic", statement: "unrelated" }), { status: 409 });
});

test("direct input does not require a Judge attempt", async () => {
  const result = await inputContext({ input: "Synthetic problem", code: "int main() {}" });
  assert.equal(result.origin.type, "direct-input");
});
