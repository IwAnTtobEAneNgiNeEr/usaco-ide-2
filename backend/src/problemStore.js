"use strict";

const path = require("path");
const fs = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const { PROBLEMS_DIR, DEFAULT_CHECKER_TEMPLATE, FILE_KINDS, LIMITS } = require("./config");
const store = require("./fileStore");
const settingsStore = require("./settingsStore");
const verifiedArtifact = require("./verifiedArtifact");
const oracleTrust = require("./oracleTrust");
const testPaths = require("./testPaths");
const { statementHash } = require("./trustLayer");

// Per-problem write lock — every mutation below is a read-modify-write over
// meta.json / tests/meta.json / history.json; two concurrent ones (autosave
// `touch` racing a judge's `recordRun`, or two `addTest`s picking the same
// next id) silently lose the first writer's update. Statement-related reads
// also take the lock so they cannot observe an unfinished transaction.
function withLock(id, fn) {
  if (!store.isSafeId(id)) throw Object.assign(new Error("Invalid problem id."), { status: 400 });
  return store.withLock(`problem:${id}`, async () => {
    await recoverStatementWrite(id);
    return fn();
  });
}

// ---------------------------------------------------------------------------
// Meta helpers
// ---------------------------------------------------------------------------

function nowIso() {
  return new Date().toISOString();
}

function defaultMeta(id, overrides = {}) {
  const ts = nowIso();
  return {
    id,
    title: overrides.title || id,
    source: overrides.source || "",
    provider: typeof overrides.provider === "string" ? overrides.provider : "local",
    collection: typeof overrides.collection === "string" ? overrides.collection : (overrides.source || ""),
    origin: typeof overrides.origin === "string" ? overrides.origin : "user-authored",
    activityKind: typeof overrides.activityKind === "string" ? overrides.activityKind : "competitive-problem",
    derivedFrom: overrides.derivedFrom && typeof overrides.derivedFrom === "object" ? overrides.derivedFrom : null,
    track: typeof overrides.track === "string" ? overrides.track : "",
    concept: typeof overrides.concept === "string" ? overrides.concept : "",
    statementSourceLanguage: ["en", "vi"].includes(overrides.statementSourceLanguage) ? overrides.statementSourceLanguage : "",
    statementRevision: typeof overrides.statementRevision === "string" ? overrides.statementRevision : "",
    topic: overrides.topic || "",
    difficulty: overrides.difficulty || "unrated",
    rating: overrides.rating == null ? null : overrides.rating,
    cfRating: overrides.cfRating == null ? null : overrides.cfRating,
    status: overrides.status || "learning",
    tags: Array.isArray(overrides.tags) ? overrides.tags : [],
    fileName: typeof overrides.fileName === "string" ? overrides.fileName : "",
    usacoMode: Boolean(overrides.usacoMode),
    usesChecker: Boolean(overrides.usesChecker), // special judge (checker.cpp) instead of plain compare
    timeLimitMs: Number(overrides.timeLimitMs) > 0 ? Math.round(Number(overrides.timeLimitMs)) : 0, // per-problem TLE; 0 = use global Settings

    analysis: overrides.analysis && typeof overrides.analysis === "object" ? overrides.analysis : null,
    // AC Defense (viva): { passed, score, passedAt } — set when the student
    // successfully defends their accepted solution to the AI examiner.
    defense: overrides.defense && typeof overrides.defense === "object" ? overrides.defense : null,
    // Đấu Trường (Arena) match state — see arena/match.js. Null until the
    // first judge verdict on this problem opens an attempt cycle.
    match: overrides.match && typeof overrides.match === "object" ? overrides.match : null,
    lastVerdict: overrides.lastVerdict || null,
    // Ấn (arena/seal.js) Tinh Luyện tier requires a clean AC — zero hints asked.
    hintsUsed: Number(overrides.hintsUsed) > 0 ? Math.floor(Number(overrides.hintsUsed)) : 0,
    // Stress Lab: cumulative seeds this problem's solution has ever been
    // fuzzed against (routes/lab.js's /stress endpoint), across every run —
    // lets the UI show "đã chịu tổng N seeds" instead of a second run looking
    // like a no-op replay of the first.
    stressSeedsRan: Number(overrides.stressSeedsRan) > 0 ? Math.floor(Number(overrides.stressSeedsRan)) : 0,
    reviewCount: Number(overrides.reviewCount) > 0 ? Math.floor(Number(overrides.reviewCount)) : 0,
    lastReviewedAt: typeof overrides.lastReviewedAt === "string" ? overrides.lastReviewedAt : "",
    testNames: overrides.testNames && typeof overrides.testNames === "object" ? overrides.testNames : {},
    history: Array.isArray(overrides.history) ? overrides.history : [],
    createdAt: overrides.createdAt || ts,
    updatedAt: overrides.updatedAt || ts
  };
}

function metaPath(id) {
  return path.join(store.problemDir(id), "meta.json");
}

async function readRawMeta(id) {
  const target = metaPath(id);
  return await plainPath(target) ? store.readJson(target, null) : null;
}

async function readMetaUnlocked(id) {
  const raw = await readRawMeta(id);
  if (!raw) return defaultMeta(id);
  // Heal missing fields so old/partial data never crashes the app.
  return defaultMeta(id, raw);
}

async function writeMetaUnlocked(id, meta) {
  await plainPath(metaPath(id));
  await store.writeJson(metaPath(id), meta);
  return meta;
}

async function readMeta(id) {
  return withLock(id, () => readMetaUnlocked(id));
}

async function writeMeta(id, meta) {
  return withLock(id, () => writeMetaUnlocked(id, meta));
}

// A lightweight summary used by the problem list (no heavy file reads).
async function toSummary(meta) {
  const artifact = await require("./judgeState").contract(meta.id);
  return {
    id: meta.id,
    title: meta.title,
    source: meta.source,
    provider: meta.provider,
    collection: meta.collection,
    origin: meta.origin,
    activityKind: meta.activityKind,
    derivedFrom: meta.derivedFrom,
    track: meta.track,
    concept: meta.concept,
    provenance: { provider: meta.provider, collection: meta.collection, origin: meta.origin, activityKind: meta.activityKind, derivedFrom: meta.derivedFrom },
    derivedStatus: artifact.derivedStatus,
    currentVerdict: artifact.currentVerdict,
    truth: artifact,
    rating: meta.rating == null ? null : meta.rating,
    cfRating: meta.cfRating == null ? (meta.analysis && meta.analysis.cfRating != null ? meta.analysis.cfRating : null) : meta.cfRating,
    topic: meta.topic,
    difficulty: meta.difficulty,
    status: meta.status,
    tags: meta.tags,
    lastVerdict: meta.lastVerdict,
    updatedAt: meta.updatedAt,
    createdAt: meta.createdAt
  };
}

// ---------------------------------------------------------------------------
// Problem CRUD
// ---------------------------------------------------------------------------

async function listProblems() {
  const ids = await store.listSubdirs(PROBLEMS_DIR);
  const metas = await Promise.all(ids.map((id) => readMeta(id)));
  return (await Promise.all(metas.map(toSummary)))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

async function problemExists(id) {
  return store.pathExists(store.problemDir(id));
}

async function scaffold(id, meta, files = {}) {
  const dir = store.problemDir(id);
  await store.ensureDir(path.join(dir, "tests"));
  await store.writeText(path.join(dir, FILE_KINDS.code), files.code != null ? files.code : await settingsStore.getCodeTemplate());
  await store.writeText(path.join(dir, FILE_KINDS.input), files.input != null ? files.input : "");
  await store.writeText(path.join(dir, FILE_KINDS.expected), files.expected != null ? files.expected : "");
  await store.writeText(path.join(dir, FILE_KINDS.notes), files.notes != null ? files.notes : `# ${meta.title}\n`);
  await store.writeText(path.join(dir, FILE_KINDS.statement), files.statement != null ? files.statement : "");
  await store.writeText(path.join(dir, FILE_KINDS.statementEn), files.statementEn != null ? files.statementEn : "");
  await store.writeText(path.join(dir, FILE_KINDS.statementVi), files.statementVi != null ? files.statementVi : "");
  await writeMeta(id, meta);
}

async function createProblem(input = {}) {
  const baseSlug = store.slugify(input.id || input.title || "problem");
  const id = await store.uniqueId(baseSlug);
  const meta = defaultMeta(id, { ...input, title: input.title || baseSlug, statementRevision: randomUUID() });
  await scaffold(id, meta, {
    code: input.code,
    input: input.input,
    expected: input.expected,
    notes: input.notes,
    statement: input.statement
  });
  // Seed initial test cases if provided (one meta write, not one per test).
  if (Array.isArray(input.tests) && input.tests.length) {
    await addTests(id, input.tests.map(t => input.origin === "ai-generated" ? { ...t, generatedBy: "ai" } : t));
  }
  return readMeta(id);
}

const META_PATCHABLE = ["title", "source", "provider", "collection", "origin", "activityKind", "derivedFrom", "track", "concept", "topic", "difficulty", "status", "tags", "lastVerdict", "fileName", "usacoMode", "usesChecker", "timeLimitMs", "analysis", "defense", "match", "reviewCount", "lastReviewedAt", "hintsUsed", "stressSeedsRan", "rating", "cfRating", "statementSourceLanguage"];

async function updateProblem(id, patch = {}) {
  return withLock(id, async () => {
    const meta = await readMetaUnlocked(id);
    const previousLanguage = meta.statementSourceLanguage;
    for (const key of META_PATCHABLE) {
      if (key === "statementSourceLanguage" && !["", "en", "vi"].includes(patch[key])) continue;
      if (key in patch) meta[key] = patch[key];
    }
    if (meta.statementSourceLanguage !== previousLanguage) meta.statementRevision = randomUUID();
    meta.updatedAt = nowIso();
    await writeMetaUnlocked(id, meta);
    // Enabling the special judge drops the starter checker.cpp into the problem
    // folder (if absent) so there is a real file to open and specialize.
    if (patch.usesChecker) {
      const checkerFile = path.join(store.problemDir(id), FILE_KINDS.checker);
      if (!(await store.pathExists(checkerFile))) {
        await store.writeText(checkerFile, DEFAULT_CHECKER_TEMPLATE);
      }
    }
    return meta;
  });
}

/** Atomic +1 under the SAME per-problem lock as every other mutation — a hint
 *  request never races another one into losing a count. */
async function incrementHintsUsed(id) {
  return withLock(id, async () => {
    const meta = await readMetaUnlocked(id);
    meta.hintsUsed = (Number(meta.hintsUsed) || 0) + 1;
    meta.updatedAt = nowIso();
    await writeMetaUnlocked(id, meta);
    return meta.hintsUsed;
  });
}

/** Atomic +count, same locking discipline as incrementHintsUsed — a Stress
 *  Lab run adds however many seeds it actually attempted. */
async function incrementStressSeedsRan(id, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  return withLock(id, async () => {
    const meta = await readMetaUnlocked(id);
    meta.stressSeedsRan = (Number(meta.stressSeedsRan) || 0) + n;
    meta.updatedAt = nowIso();
    await writeMetaUnlocked(id, meta);
    return meta.stressSeedsRan;
  });
}

async function deleteProblem(id) {
  await withLock(id, () => store.removeDir(store.problemDir(id)));
}

async function duplicateProblem(id) {
  const { problem: meta, statement, statementEn, statementVi, tests } = await statementWorkspace(id);
  const baseSlug = await store.uniqueId(store.slugify(meta.id + "-copy"));
  const newMeta = defaultMeta(baseSlug, {
    ...meta,
    id: baseSlug,
    title: meta.title + " (copy)",
    history: [],
    lastVerdict: null,
    statementRevision: randomUUID(),
    createdAt: nowIso(),
    updatedAt: nowIso()
  });
  const srcDir = store.problemDir(id);
  await scaffold(baseSlug, newMeta, {
    code: await store.readText(path.join(srcDir, FILE_KINDS.code), await settingsStore.getCodeTemplate()),
    input: await store.readText(path.join(srcDir, FILE_KINDS.input), ""),
    expected: await store.readText(path.join(srcDir, FILE_KINDS.expected), ""),
    notes: await store.readText(path.join(srcDir, FILE_KINDS.notes), ""),
    statement, statementEn, statementVi
  });
  // Copy tests across, preserving names/reasons.
  await addTests(baseSlug, tests.map((t) => ({
    input: t.input, expected: t.expected, name: t.name, reason: t.reason, generatedBy: t.generatedBy
  })));
  return readMeta(baseSlug);
}

// ---------------------------------------------------------------------------
// Single-file accessors (code / input / expected / notes)
// ---------------------------------------------------------------------------

function fileKindToName(kind) {
  return FILE_KINDS[kind];
}

async function getFileUnlocked(id, kind) {
  const name = fileKindToName(kind);
  if (!name) throw new Error(`Unknown file kind: ${kind}`);
  const raw = await store.readText(path.join(store.problemDir(id), name), null);
  if (raw != null) return raw;
  // code falls back to the user's template (data/template.cpp, else the built-in
  // starter); checker falls back to the documented starter so a freshly-enabled
  // SPJ is immediately runnable (token-tolerant compare) instead of an empty file.
  if (kind === "code") return settingsStore.getCodeTemplate();
  if (kind === "checker") return DEFAULT_CHECKER_TEMPLATE;
  return "";
}

async function getFile(id, kind) {
  if (statementKinds.has(kind)) return withLock(id, () => readStatementFile(id, kind));
  return getFileUnlocked(id, kind);
}

async function setFile(id, kind, content) {
  const text = content == null ? "" : String(content);
  if (kind === "statement") {
    await replaceStatement(id, text);
    return true;
  }
  if (kind === "statementEn" || kind === "statementVi") return saveStatementVariant(id, kind, text);
  if (kind === "aicache") return withLock(id, async () => {
    const target = statementPath(id, kind);
    await plainPath(target);
    await atomicWrite(target, text);
    await touchUnlocked(id);
    return true;
  });
  const name = fileKindToName(kind);
  if (!name) throw new Error(`Unknown file kind: ${kind}`);
  return withLock(id, async () => {
    await store.writeText(path.join(store.problemDir(id), name), content);
    await touchUnlocked(id);
    return true;
  });
}

const statementKinds = new Set(["statement", "statementEn", "statementVi", "aicache"]);
const transactionFiles = new Set(["meta.json", ...Array.from(statementKinds, (kind) => FILE_KINDS[kind])]);
const journalName = "statement-write.json";

async function plainPath(target, directory = false) {
  try {
    const info = await fs.lstat(target);
    if (directory ? !info.isDirectory() : !info.isFile()) {
      throw Object.assign(new Error("Unsupported problem storage path."), { status: 400 });
    }
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

function statementPath(id, kind) {
  return path.join(store.problemDir(id), FILE_KINDS[kind]);
}

async function readStatementFile(id, kind) {
  const target = statementPath(id, kind);
  return await plainPath(target) ? store.readText(target, "") : "";
}

async function atomicWrite(target, data) {
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, data, { flag: "wx" });
    await fs.rename(temporary, target);
  } finally {
    await fs.unlink(temporary).catch(() => {});
  }
}

// The undo journal stores original bytes (including absent files). Its removal
// commits the write. An interrupted or rejected write is rolled back before
// the next locked read or mutation, even in a new process.
async function recoverStatementWrite(id) {
  const dir = store.problemDir(id);
  for (const parent of [path.dirname(path.dirname(PROBLEMS_DIR)), path.dirname(PROBLEMS_DIR), PROBLEMS_DIR, dir]) {
    if (!(await plainPath(parent, true))) return;
  }
  const journal = path.join(dir, journalName);
  if (!(await plainPath(journal))) return;
  const entry = await store.readJson(journal);
  if (entry?.version !== 1 || !Array.isArray(entry.before) || !entry.before.length) {
    throw new Error("Invalid statement recovery journal.");
  }
  const before = new Map();
  for (const item of entry.before) {
    if (!Array.isArray(item) || item.length !== 2) throw new Error("Invalid statement recovery entry.");
    const [name, bytes] = item;
    if (!transactionFiles.has(name) || before.has(name) || (bytes !== null && typeof bytes !== "string")) {
      throw new Error("Invalid statement recovery entry.");
    }
    const original = bytes === null ? null : Buffer.from(bytes, "base64");
    if (original && original.toString("base64") !== bytes) throw new Error("Invalid statement recovery bytes.");
    before.set(name, original);
  }
  for (const [name, original] of before) {
    const target = path.join(dir, name);
    const exists = await plainPath(target);
    if (original === null) {
      if (exists) await fs.unlink(target);
    } else if (!exists || !original.equals(await fs.readFile(target))) {
      await atomicWrite(target, original);
    }
  }
  await fs.unlink(journal);
}

async function writeStatementTransaction(id, changes) {
  const dir = store.problemDir(id);
  const journal = path.join(dir, journalName);
  const before = [];
  const writes = [];
  for (const [name, text] of Object.entries(changes)) {
    const target = path.join(dir, name);
    const original = (await plainPath(target)) ? await fs.readFile(target) : null;
    const next = text === null ? null : Buffer.from(text);
    if (next ? original?.equals(next) : original === null) continue;
    before.push([name, original?.toString("base64") ?? null]);
    writes.push([target, next]);
  }
  if (!writes.length) return;
  await atomicWrite(journal, JSON.stringify({ version: 1, before }));
  try {
    for (const [target, next] of writes) {
      if (next === null) await fs.unlink(target);
      else await atomicWrite(target, next);
    }
    await fs.unlink(journal);
  } catch (error) {
    // If rollback itself fails, keep the journal so the next access retries it.
    await recoverStatementWrite(id);
    throw error;
  }
}

function statementConflict() {
  return Object.assign(new Error("The statement changed. Reload the problem and try again."), { status: 409 });
}

async function checkStatementPrecondition(id, { expectedStatementHash, expectedStatementRevision }, current) {
  if (expectedStatementRevision !== undefined) {
    const meta = await readRawMeta(id);
    if ((meta?.statementRevision || "") !== expectedStatementRevision) throw statementConflict();
  }
  if (expectedStatementHash !== undefined) {
    const statement = current ?? await readStatementFile(id, "statement");
    if (statementHash(statement) !== expectedStatementHash) throw statementConflict();
  }
}

async function replaceStatement(id, statement, { sourceLanguage, ...precondition } = {}) {
  if (sourceLanguage !== undefined && !["", "en", "vi"].includes(sourceLanguage)) {
    throw Object.assign(new Error("Invalid statement source language."), { status: 400 });
  }
  return withLock(id, async () => {
    const current = await readStatementFile(id, "statement");
    await checkStatementPrecondition(id, precondition, current);
    const meta = (await readRawMeta(id)) ?? {};
    const previousLanguage = meta.statementSourceLanguage || "";
    const language = sourceLanguage ?? previousLanguage;
    const changed = current !== statement;
    if (!changed && language === previousLanguage) return { statementRevision: meta.statementRevision || "" };
    const statementRevision = randomUUID();
    const nextMeta = { ...meta, statementRevision, statementSourceLanguage: language, updatedAt: nowIso() };
    if (changed) nextMeta.analysis = null;
    await writeStatementTransaction(id, {
      [FILE_KINDS.statement]: statement,
      [FILE_KINDS.statementEn]: language === "en" ? statement : "",
      [FILE_KINDS.statementVi]: language === "vi" ? statement : "",
      "meta.json": JSON.stringify(nextMeta, null, 2),
      [FILE_KINDS.aicache]: null
    });
    return { statementRevision };
  });
}

async function saveStatementVariant(id, kind, text, precondition = {}) {
  if (kind !== "statementEn" && kind !== "statementVi") throw new Error("Invalid statement variant.");
  return withLock(id, async () => {
    await checkStatementPrecondition(id, precondition);
    if (precondition.expectedVariantHash !== undefined &&
        statementHash(await readStatementFile(id, kind)) !== precondition.expectedVariantHash) throw statementConflict();
    const target = statementPath(id, kind);
    await plainPath(target);
    await atomicWrite(target, text);
    await touchUnlocked(id);
    return true;
  });
}

// Judge needs all inputs under one problem lock. Calling public, locking
// readers from an already locked capture would deadlock the lock queue.
async function readJudgeSnapshotUnlocked(id) {
  const [meta, code, tests, input, expected, statement] = await Promise.all([
    readMetaUnlocked(id), getFileUnlocked(id, "code"), listTestsUnlocked(id),
    getFileUnlocked(id, "input"), getFileUnlocked(id, "expected"), readStatementFile(id, "statement")
  ]);
  const checker = meta.usesChecker ? await getFileUnlocked(id, "checker") : null;
  return { meta, code, tests, input, expected, checker, statement };
}

async function judgeSnapshot(id, { submittedCode } = {}) {
  return withLock(id, async () => {
    if (submittedCode !== undefined) {
      await store.writeText(path.join(store.problemDir(id), FILE_KINDS.code), submittedCode);
      await touchUnlocked(id);
    }
    return readJudgeSnapshotUnlocked(id);
  });
}

async function withJudgeSnapshot(id, action) {
  return withLock(id, async () => action(await readJudgeSnapshotUnlocked(id)));
}

async function statementWorkspace(id) {
  return withLock(id, async () => {
    const [problem, statement, statementEn, statementVi] = await Promise.all([
      readMetaUnlocked(id), ...["statement", "statementEn", "statementVi"].map((kind) => readStatementFile(id, kind))
    ]);
    const tests = await listTestsUnlocked(id, { problem, statement });
    return { problem, statement, statementEn, statementVi, tests };
  });
}

async function statementProcessingSnapshot(id, { readCache = false } = {}) {
  return withLock(id, async () => {
    const [meta, statement, cache] = await Promise.all([
      readMetaUnlocked(id), readStatementFile(id, "statement"), readCache ? readStatementFile(id, "aicache") : ""
    ]);
    return { meta, statement, cache };
  });
}

async function saveStatementAnalysis(id, { statement, revision, analysis, cache }) {
  return withLock(id, async () => {
    const meta = await readRawMeta(id);
    if (!meta || (meta.statementRevision || "") !== revision || await readStatementFile(id, "statement") !== statement) {
      throw statementConflict();
    }
    if (!analysis) {
      if (cache === null) await writeStatementTransaction(id, { [FILE_KINDS.aicache]: null });
      return;
    }
    const next = { ...meta, analysis, updatedAt: nowIso() };
    if (analysis.source && !meta.source) next.source = analysis.source;
    if (analysis.difficulty && (!meta.difficulty || meta.difficulty === "unrated")) next.difficulty = analysis.difficulty;
    if (analysis.tags?.length && !meta.tags?.length) next.tags = analysis.tags;
    if (analysis.tags?.[0] && !meta.topic) next.topic = analysis.tags[0];
    await writeStatementTransaction(id, {
      "meta.json": JSON.stringify(next, null, 2),
      ...(cache !== undefined ? { [FILE_KINDS.aicache]: cache } : {})
    });
  });
}

// Bump updatedAt, but THROTTLED: autosave calls setFile (→ touch) on every
// debounced keystroke; rewriting the whole meta.json that often is pure disk
// churn. We persist at most once per TOUCH_MIN_MS per problem (recordRun and
// updateProblem still write meta immediately, so verdicts/edits are never lost).
const TOUCH_MIN_MS = 10000;
const lastTouch = new Map();

// Raw body — callers already inside withLock (addTests/updateTest/…) use this;
// the public `touch` wraps it in the lock.
async function touchUnlocked(id, { force = false } = {}) {
  const now = Date.now();
  if (!force && now - (lastTouch.get(id) || 0) < TOUCH_MIN_MS) return;
  lastTouch.set(id, now);
  const meta = await readMetaUnlocked(id);
  meta.updatedAt = nowIso();
  await writeMetaUnlocked(id, meta);
}

async function touch(id, opts) {
  return withLock(id, () => touchUnlocked(id, opts));
}

// ---------------------------------------------------------------------------
// Test cases  (tests/NN.in + tests/NN.out)
// ---------------------------------------------------------------------------

function testsDir(id) {
  return path.join(store.problemDir(id), "tests");
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function inPath(id, testId) {
  return testPaths.paths(id, testId).input;
}

function outPath(id, testId) {
  return testPaths.paths(id, testId).expected;
}

async function listTestIds(id) {
  await testPaths.rejectSuiteLinks(id);
  const files = await store.listFiles(testsDir(id));
  const ids = files
    .filter((name) => name.endsWith(".in"))
    .map((name) => name.slice(0, -3));
  ids.forEach(testPaths.assertTestId); // Reject unsupported on-disk ids; never silently shrink the suite.
  const safeIds = ids;
  safeIds.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return safeIds;
}

// Per-test metadata lives in tests/meta.json: { tests: [{id,name,reason,generatedBy,createdAt}] }.
function testsMetaPath(id) {
  return path.join(testsDir(id), "meta.json");
}

async function readTestsMeta(id) {
  await testPaths.rejectSuiteLinks(id);
  const raw = await store.readJson(testsMetaPath(id), null);
  const map = {};
  if (raw && Array.isArray(raw.tests)) {
    for (const t of raw.tests) {
      if (t && t.id) map[t.id] = t;
    }
  }
  return map;
}

async function writeTestsMeta(id, map) {
  const tests = Object.keys(map)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((tid) => map[tid]);
  await store.writeJson(testsMetaPath(id), { tests });
}

// Resolve a display name, preferring tests/meta.json, then legacy meta.testNames.
// `provenance`/`statementHash` (trustLayer.js's evidence labels) are optional —
// absent on tests added before this field existed, and on anything that never
// passed one in (manual "+ Add test" clicks stay "user-provided" by convention).
async function testInfo(id, testId, testsMeta, problemMeta) {
  const entry = testsMeta[testId];
  const legacyName = problemMeta && problemMeta.testNames && problemMeta.testNames[testId];
  return {
    name: (entry && entry.name) || legacyName || `Test ${testId}`,
    reason: (entry && entry.reason) || "",
    generatedBy: (entry && entry.generatedBy) || "manual",
    category: (entry && entry.category) || "",
    provenance: (entry && entry.provenance) || "",
    statementHash: (entry && entry.statementHash) || ""
  };
}

async function listTestsUnlocked(id, { problem, statement } = {}) {
  const [problemMeta, testsMeta, ids, source] = await Promise.all([
    problem ?? readMetaUnlocked(id), readTestsMeta(id), listTestIds(id), statement ?? readStatementFile(id, "statement")
  ]);
  return Promise.all(ids.map(async (testId) => {
    await testPaths.rejectLinks(id, testId);
    const [info, input, expected] = await Promise.all([
      testInfo(id, testId, testsMeta, problemMeta),
      store.readText(inPath(id, testId), ""),
      store.readText(outPath(id, testId), "")
    ]);
    const test = {
      id: testId, name: info.name, reason: info.reason, generatedBy: info.generatedBy,
      category: info.category, provenance: info.provenance, statementHash: info.statementHash, input, expected
    };
    test.oracle = oracleTrust.read(test, testsMeta[testId] && testsMeta[testId].oracle, source);
    return test;
  }));
}

async function listTests(id) {
  return withLock(id, () => listTestsUnlocked(id));
}

async function writeTestFiles(id, testId, input, expected) {
  await testPaths.rejectLinks(id, testId);
  await store.writeText(inPath(id, testId), input != null ? input : "");
  await store.writeText(outPath(id, testId), expected != null ? expected : "");
}

function maxNumericId(ids) {
  let max = 0;
  for (const tid of ids) {
    const n = parseInt(tid, 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max;
}

// Add many tests in ONE pass: ids assigned once, tests/meta.json written once.
// Per-item validation (size / capacity) skips the offender instead of failing
// the batch. Returns { added, skipped: [{ name, reason }] }.
async function addTests(id, items = []) {
  const list = Array.isArray(items) ? items : [];
  return withLock(id, async () => {
    const ids = await listTestIds(id);
    const testsMeta = await readTestsMeta(id);
    const statement = await readStatementFile(id, "statement");
    const problemMeta = await readMetaUnlocked(id);
    let next = maxNumericId(ids) + 1;
    let count = ids.length;
    const added = [];
    const skipped = [];
    for (const item of list) {
      const t = item && typeof item === "object" ? item : {};
      const name = t.name != null ? String(t.name) : "";
      const input = t.input != null ? String(t.input) : "";
      const expected = t.expected != null ? String(t.expected) : t.output != null ? String(t.output) : "";
      if (count >= LIMITS.maxTests) {
        skipped.push({ name, reason: `limit of ${LIMITS.maxTests} tests reached` });
        continue;
      }
      if (Buffer.byteLength(input, "utf8") > LIMITS.maxInputBytes || Buffer.byteLength(expected, "utf8") > LIMITS.maxInputBytes) {
        skipped.push({ name, reason: `larger than ${Math.round(LIMITS.maxInputBytes / 1024 / 1024)}MB` });
        continue;
      }
      const testId = pad(next++);
      count += 1;
      await writeTestFiles(id, testId, input, expected);
      testsMeta[testId] = {
        id: testId,
        name: name || `Test ${testId}`,
        reason: t.reason ? String(t.reason) : "",
        generatedBy: t.generatedBy === "ai" ? "ai" : "manual",
        ...(t.category ? { category: String(t.category) } : {}),
        createdAt: nowIso(),
        oracle: oracleTrust.initial({ input, expected, generatedBy: t.generatedBy }, statement, problemMeta.origin),
        // Optional trustLayer.js evidence labels — omitted (not just falsy) when
        // the caller doesn't pass them, so old records stay byte-identical.
        ...(t.provenance ? { provenance: String(t.provenance) } : {}),
        ...(t.statementHash ? { statementHash: String(t.statementHash) } : {})
      };
      added.push({ ...testsMeta[testId], input, expected });
    }
    if (added.length) {
      await writeTestsMeta(id, testsMeta);
      await touchUnlocked(id);
    }
    return { added, skipped };
  });
}

async function addTest(id, test = {}) {
  const { added, skipped } = await addTests(id, [test]);
  if (!added.length) {
    throw new Error(skipped[0] ? `Test case rejected: ${skipped[0].reason}.` : "Test case rejected.");
  }
  return added[0];
}

async function updateTest(id, testId, patch = {}) {
  testPaths.assertTestId(testId);
  return withLock(id, async () => {
    await testPaths.rejectLinks(id, testId);
    const ids = await listTestIds(id);
    if (!ids.includes(testId)) throw new Error("Test case not found.");
    const currentIn = await store.readText(inPath(id, testId), "");
    const currentOut = await store.readText(outPath(id, testId), "");
    const nextIn = patch.input != null ? patch.input : currentIn;
    const nextOut = patch.expected != null ? patch.expected : patch.output != null ? patch.output : currentOut;
    await writeTestFiles(id, testId, nextIn, nextOut);

    const testsMeta = await readTestsMeta(id);
    const entry = testsMeta[testId] || { id: testId, name: `Test ${testId}`, reason: "", generatedBy: "manual", createdAt: nowIso() };
    if (patch.name != null) entry.name = String(patch.name);
    if (patch.reason != null) entry.reason = String(patch.reason);
    if (patch.input != null || patch.expected != null || patch.output != null) {
      const edited = { input: nextIn, expected: nextOut, generatedBy: entry.generatedBy };
      entry.oracle = entry.generatedBy === "ai" ? oracleTrust.candidate(edited, "Edited AI candidate requires review") : oracleTrust.receipt(edited, "user-provided");
    }
    testsMeta[testId] = entry;
    await writeTestsMeta(id, testsMeta);
    await touchUnlocked(id);
    return { id: testId, name: entry.name, reason: entry.reason, generatedBy: entry.generatedBy, input: nextIn, expected: nextOut, oracle: entry.oracle };
  });
}

async function deleteTest(id, testId) {
  testPaths.assertTestId(testId);
  return withLock(id, async () => {
    await testPaths.rejectLinks(id, testId);
    if (!(await listTestIds(id)).includes(testId)) throw Object.assign(new Error("Test case not found."), { status: 404 });
    await store.removeFile(inPath(id, testId));
    await store.removeFile(outPath(id, testId));
    const testsMeta = await readTestsMeta(id);
    delete testsMeta[testId];
    await writeTestsMeta(id, testsMeta);
    await touchUnlocked(id);
  });
}

async function trustTest(id, testId, { method, contentHash } = {}) {
  testPaths.assertTestId(testId);
  if (method !== "user-reviewed" || typeof contentHash !== "string") throw Object.assign(new Error("Explicit user review and current content hash required."), { status: 400 });
  return withLock(id, async () => {
    const test = (await listTestsUnlocked(id)).find(t => t.id === testId);
    if (!test) throw Object.assign(new Error("Test case not found."), { status: 404 });
    if (contentHash !== oracleTrust.contentHash(test)) throw Object.assign(new Error("Test changed since review; reload and review again."), { status: 409 });
    const metadata = await readTestsMeta(id);
    metadata[testId] = { ...metadata[testId], oracle: oracleTrust.receipt(test, "user-reviewed") };
    await writeTestsMeta(id, metadata); await touchUnlocked(id);
    return { ...test, oracle: metadata[testId].oracle };
  });
}

// ---------------------------------------------------------------------------
// History + verdict bookkeeping
// ---------------------------------------------------------------------------

function historyPath(id) {
  return path.join(store.problemDir(id), "history.json");
}

async function listHistory(id, { meta: capturedMeta } = {}) {
  const raw = await store.readJson(historyPath(id), null);
  const legacy = raw && Array.isArray(raw.entries) ? raw.entries : [];
  const saved = await require("./evidenceStore").listAttempts(id);
  const byId = new Map(legacy.map((entry, index) => [entry.id || `legacy-${index}`, entry]));
  for (const doc of saved) {
    byId.set(doc.run.id, { ...doc.run, cancelled: Boolean(doc.cancelled), code: doc.codeSnapshot.code, stdout: doc.test?.actual || "", stderr: doc.compile.ok ? doc.test?.stderr || "" : doc.compile.stderr, compile: doc.compile, results: doc.results || [], inputSnapshot: doc.inputSnapshot || null, judgeFingerprint: doc.judgeFingerprint || null, scope: doc.scope || (doc.run.type === "judge" ? "full" : "scratch"), legacy: doc.version < 2 });
  }
  const meta = capturedMeta || await readMeta(id);
  for (const entry of meta.history || []) {
    if (![...byId.values()].some(h => entry.id ? h.id === entry.id : h.at === entry.at && h.type === entry.type)) byId.set(entry.id || `legacy-index-${entry.at}`, { ...entry, legacy: true });
  }
  return [...byId.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)) || (b.sequence || 0) - (a.sequence || 0));
}

// Snapshot stdout/stderr are display-only (the timeline view); a program that
// prints near the 1MB output cap would otherwise grow history.json by ~30MB
// and every run rewrites that whole file. Code is NOT capped — "Restore code"
// must give back exactly what was judged.
const SNAPSHOT_TEXT_CAP = 64 * 1024;

function capSnapshotText(value) {
  const s = typeof value === "string" ? value : "";
  if (s.length <= SNAPSHOT_TEXT_CAP) return s;
  return s.slice(0, SNAPSHOT_TEXT_CAP) + `\n… (cắt bớt — ${s.length - SNAPSHOT_TEXT_CAP} ký tự nữa)`;
}

async function recordRun(id, entry) {
  return withLock(id, async () => {
    const at = entry.at || nowIso();
    const meta = await readMetaUnlocked(id);

    // Lightweight index kept in meta.json (used for list/lastVerdict/quick timeline).
    const record = {
      id: entry.id ? String(entry.id) : require("./evidenceStore").createRunId(),
      at,
      type: entry.type || "run",
      verdict: entry.verdict || null,
      timeMs: Math.round(entry.timeMs || 0),
      passed: entry.passed != null ? entry.passed : null,
      total: entry.total != null ? entry.total : null,
      error: entry.error || null
    };
    // Compatibility callers with only a code/output snapshot get immutable v1
    // evidence. Never rewrite or truncate a historical history.json document.
    if (entry.snapshot) {
      const stderr = capSnapshotText(entry.snapshot.stderr);
      await require("./evidenceStore").saveRunEvidence(id, {
        record, code: typeof entry.snapshot.code === "string" ? entry.snapshot.code : "",
        result: { compileOk: entry.verdict !== "CE", compile: { stderr: entry.verdict === "CE" ? stderr : "" }, results: [] },
        fallbackTest: { actual: capSnapshotText(entry.snapshot.stdout), stderr }
      });
    }
    meta.history.unshift(record);
    if (meta.history.length > LIMITS.historyLimit) meta.history = meta.history.slice(0, LIMITS.historyLimit);
    if (entry.verdict) meta.lastVerdict = entry.verdict;
    meta.updatedAt = at;
    await writeMetaUnlocked(id, meta);

    return record;
  });
}

module.exports = {
  defaultMeta,
  readMeta,
  writeMeta,
  listProblems,
  problemExists,
  createProblem,
  updateProblem,
  incrementHintsUsed,
  incrementStressSeedsRan,
  deleteProblem,
  duplicateProblem,
  getFile,
  setFile,
  replaceStatement,
  saveStatementVariant,
  statementWorkspace,
  judgeSnapshot,
  withJudgeSnapshot,
  statementProcessingSnapshot,
  saveStatementAnalysis,
  touch,
  listTests,
  addTest,
  addTests,
  updateTest,
  deleteTest,
  trustTest,
  recordRun,
  listHistory
};
