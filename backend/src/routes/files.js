"use strict";

const express = require("express");
const problemStore = require("../problemStore");
const judgeState = require("../judgeState"), testPaths = require("../testPaths");
const { asyncHandler, requireProblem } = require("./_util");

const router = express.Router();

// Build a GET/PUT pair for a single text file kind.
function bindFileKind(kind, save = async (id, content) => { await problemStore.setFile(id, kind, content); }) {
  router.get(`/:id/${kind}`, requireProblem, asyncHandler(async (req, res) => {
    res.json({ [kind]: await problemStore.getFile(req.problemId, kind) });
  }));
  router.put(`/:id/${kind}`, requireProblem, asyncHandler(async (req, res) => {
    const body = req.body || {};
    if (kind.startsWith("statement") && typeof body[kind] !== "string") {
      return res.status(400).json({ error: "Statement content must be a string." });
    }
    if (kind.startsWith("statement") && (typeof body.expectedStatementHash !== "string" ||
        typeof body.expectedStatementRevision !== "string" ||
        (kind !== "statement" && typeof body.expectedVariantHash !== "string"))) {
      return res.status(428).json({ error: "Reload the problem before saving the statement." });
    }
    const content = typeof body[kind] === "string" ? body[kind] : "";
    const details = await save(req.problemId, content, body);
    res.json({ ok: true, ...details });
  }));
}

bindFileKind("code");
bindFileKind("input");
bindFileKind("expected");
bindFileKind("notes");
bindFileKind("statement", (id, content, { statementSourceLanguage, expectedStatementHash, expectedStatementRevision }) =>
  problemStore.replaceStatement(id, content, { sourceLanguage: statementSourceLanguage, expectedStatementHash, expectedStatementRevision }));
for (const kind of ["statementEn", "statementVi"]) {
  bindFileKind(kind, async (id, content, { expectedStatementHash, expectedStatementRevision, expectedVariantHash }) => {
    await problemStore.saveStatementVariant(id, kind, content, { expectedStatementHash, expectedStatementRevision, expectedVariantHash });
  });
}
bindFileKind("mistakes");
bindFileKind("checker"); // special judge source (SPJ) — used when meta.usesChecker

// GET /api/problems/:id/workspace — everything the editor needs to open a
// problem in ONE round trip (meta + all single files + tests). The per-file
// GETs above stay for targeted refreshes.
router.get("/:id/workspace", requireProblem, asyncHandler(async (req, res) => {
  const id = req.problemId;
  const [workspace, code, input, expected, notes] = await Promise.all([
    problemStore.statementWorkspace(id),
    problemStore.getFile(id, "code"),
    problemStore.getFile(id, "input"),
    problemStore.getFile(id, "expected"),
    problemStore.getFile(id, "notes")
  ]);
  const truth = await judgeState.contract(id);
  res.json({ ...workspace, problem: { ...workspace.problem, truth }, truth, code, input, expected, notes });
}));

// ---- Test cases ----------------------------------------------------------

// GET /api/problems/:id/tests
router.get("/:id/tests", requireProblem, asyncHandler(async (req, res) => {
  res.json({ tests: await problemStore.listTests(req.problemId) });
}));

// POST /api/problems/:id/tests
router.post("/:id/tests", requireProblem, asyncHandler(async (req, res) => {
  const test = await problemStore.addTest(req.problemId, req.body || {});
  res.status(201).json({ test });
}));

// POST /api/problems/:id/tests/bulk — add many tests in one write (the .in/.out
// folder import). Oversized/over-limit items are skipped, not fatal.
router.post("/:id/tests/bulk", requireProblem, asyncHandler(async (req, res) => {
  const items = req.body && Array.isArray(req.body.tests) ? req.body.tests : [];
  if (!items.length) return res.status(400).json({ error: "No tests in payload." });
  const { added, skipped } = await problemStore.addTests(req.problemId, items);
  res.status(201).json({ added, skipped });
}));

// PUT /api/problems/:id/tests/:testId
router.put("/:id/tests/:testId", testPaths.middleware, requireProblem, asyncHandler(async (req, res) => {
  const test = await problemStore.updateTest(req.problemId, req.params.testId, req.body || {});
  res.json({ test });
}));

// DELETE /api/problems/:id/tests/:testId
router.delete("/:id/tests/:testId", testPaths.middleware, requireProblem, asyncHandler(async (req, res) => {
  await problemStore.deleteTest(req.problemId, req.params.testId);
  res.json({ ok: true });
}));

// GET /api/problems/:id/history — detailed run snapshots (code + stdout/stderr)
router.post("/:id/tests/:testId/trust", testPaths.middleware, requireProblem, asyncHandler(async (req, res) => {
  res.json({ test: await problemStore.trustTest(req.problemId, req.params.testId, req.body || {}) });
}));
router.get("/:id/attempts", requireProblem, asyncHandler(async (req, res) => {
  res.json({ attempts: await require("../evidenceStore").listAttempts(req.problemId) });
}));
router.get("/:id/history", requireProblem, asyncHandler(async (req, res) => {
  res.json({ history: await problemStore.listHistory(req.problemId) });
}));

module.exports = router;
