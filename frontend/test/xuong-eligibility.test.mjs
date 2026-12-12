import test from "node:test";
import assert from "node:assert/strict";
import { chipsFor, currentJudgeAccepted } from "../src/features/verdict-rail.js";

test("Workshop action requires current full Judge acceptance", (t) => {
  const previous = globalThis.document;
  globalThis.document = { getElementById: () => null };
  t.after(() => { globalThis.document = previous; });
  const truth = { derivedStatus: "verified", currentVerdict: "AC" };
  let opened = 0;
  const app = {
    state: { currentId: "synthetic", dirty: false, meta: { truth },
      lastJudge: { truth, completion: { verified: true } } },
    openXuongPathways: () => { opened += 1; },
  };
  const action = (payload) => chipsFor(app, payload).find((chip) => chip.label === "Phát triển lời giải");
  const live = { kind: "judge", verdict: "AC" };
  const saved = { ...live, historical: true };
  assert.ok(action(live));
  assert.ok(action(saved));
  const originalAction = action(live);
  app.state.dirty = true;
  assert.equal(action(live), undefined);
  assert.equal(action(saved), undefined);
  originalAction.run();
  assert.equal(opened, 0);
  app.state.dirty = false;
  app.state.lastJudge.completion.verified = false;
  assert.equal(action(live), undefined);
  for (const derivedStatus of ["stale", "historically-accepted", "unverified", "needs-work"]) {
    app.state.meta.truth = { derivedStatus, currentVerdict: null };
    assert.equal(action(saved), undefined);
    assert.equal(currentJudgeAccepted(app.state.meta.truth), false);
  }
  assert.equal(currentJudgeAccepted({ derivedStatus: "verified", currentVerdict: "WA" }), false);
});
