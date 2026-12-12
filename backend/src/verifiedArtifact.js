"use strict";

// Pure read-model for the Verified Artifact Loop. It never reads/writes files
// and never persists a verdict/status: Judge history remains the only
// competitive completion truth. Legacy meta fields are compatibility inputs.

const crypto = require("crypto");

const ACTIVITY_KINDS = new Set([
  "competitive-problem",
  "algorithm-module",
  "exercise",
  "contest-item",
]);

const ORIGINS = new Set([
  "imported",
  "ocr",
  "user-authored",
  "ai-generated",
  "derived",
]);

const FAILURE_VERDICTS = new Set(["WA", "CE", "RE", "TLE"]);

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value == null ? "" : value)).digest("hex");
}

function normalizeMetadata(meta = {}) {
  const legacySource = clean(meta.source);
  const activityKind = ACTIVITY_KINDS.has(meta.activityKind)
    ? meta.activityKind
    : "competitive-problem";
  const origin = ORIGINS.has(meta.origin)
    ? meta.origin
    : legacySource ? "imported" : "user-authored";

  return {
    activityKind,
    // Legacy `source` often names a course/series rather than a publisher.
    // Keep it as collection and use the honest local fallback for provider.
    provider: clean(meta.provider) || "local",
    collection: clean(meta.collection) || legacySource,
    origin,
  };
}

function entryTime(entry) {
  const value = entry && (entry.at || entry.timestamp);
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isJudgeEntry(entry) {
  if (!entry || typeof entry !== "object") return false;
  if (entry.type === "run") return false;
  // History before `type` existed represented full submissions. Preserve it.
  return entry.type === "judge" || !entry.type;
}

function judgeHistory(history) {
  return (Array.isArray(history) ? history : [])
    .filter(isJudgeEntry)
    .slice()
    .sort((a, b) => entryTime(b) - entryTime(a) || (b.sequence || 0) - (a.sequence || 0));
}

function hasJudgeAcceptance(history) {
  return judgeHistory(history).some((entry) => entry.verdict === "AC");
}

function hasHistoricalAcceptance(meta = {}) {
  const history = Array.isArray(meta.history) ? meta.history : [];
  if (hasJudgeAcceptance(history)) return true;
  if (meta.status === "solved") return true;
  if (meta.match && meta.match.state === "closed" && meta.match.outcome === "ac") return true;
  // Very old metas may only have lastVerdict. Keep that compatibility signal,
  // but never promote an explicitly typed exploratory Run AC.
  const latest = history.slice().sort((a, b) => entryTime(b) - entryTime(a))[0];
  return meta.lastVerdict === "AC" && (!latest || latest.type !== "run");
}

function deriveStatus({ history, detailedHistory, currentFingerprint, fingerprintVerifiable = true } = {}) {
  const all = Array.isArray(history) ? history : [];
  const judges = judgeHistory(all);
  if (!judges.length) return all.length ? "in-progress" : "unverified";

  const matching = judges.find(entry => currentFingerprint && entry.judgeFingerprint === currentFingerprint);
  if (matching && fingerprintVerifiable) return matching.verdict === "AC" ? "verified" : "needs-work";
  if (judges.some(entry => entry.judgeFingerprint)) return "stale";
  return judges[0].verdict === "AC" ? "historically-accepted" : "needs-work";
}

function moduleActionForConcept(concept) {
  const normalized = clean(concept).toLowerCase().replace(/[_\s]+/g, "-");
  if (normalized === "dijkstra") return { id: "create-weighted-graph-router", label: "Create WeightedGraphRouter" };
  if (normalized === "prefix-sum" || normalized === "prefixsum") return { id: "create-range-sum-module", label: "Create RangeSum" };
  return { id: "create-grid-pathfinder", label: "Tạo GridPathfinder" };
}

function nextAction({ operation = "summary", verdict, derivedStatus, intent = "competitive", evidence = null, concept = "" } = {}) {
  const evidenceRef = evidence || null;

  if (operation === "run") {
    if (verdict === "CE") {
      return { id: "open-compiler-output", state: "feedback", label: "Mở lỗi biên dịch", reason: "Run bị CE; sửa compiler error trước khi Verify lại.", evidence: evidenceRef };
    }
    if (FAILURE_VERDICTS.has(verdict)) {
      return { id: "inspect-run-evidence", state: "feedback", label: "Xem run đang lỗi", reason: `Run ${verdict} là evidence khám phá, không phải completion.`, evidence: evidenceRef };
    }
    return { id: "judge-full-suite", state: "verify", label: "Judge toàn bộ test", reason: "Run chỉ kiểm tra input hiện tại và không tạo completion.", evidence: evidenceRef };
  }

  // Current revision takes precedence over any historical verdict.
  if (derivedStatus === "stale" || derivedStatus === "historically-accepted") {
    return { id: "judge-full-suite", state: "verify", label: "Judge lại đầu vào hiện tại", reason: derivedStatus === "stale" ? "Code, tests hoặc cấu hình chấm đã thay đổi; evidence cũ không xác nhận revision này." : "AC lịch sử thiếu fingerprint đầy đủ; cần Judge mới." };
  }

  if (verdict === "CE") {
    return { id: "open-compiler-output", state: "feedback", label: "Mở lỗi biên dịch", reason: "Full Judge chưa chạy được vì CE.", evidence: evidenceRef };
  }
  if (["WA", "RE", "TLE"].includes(verdict)) {
    return { id: "return-to-work", state: "feedback", label: "Sửa từ evidence", reason: `Judge ${verdict}; quay lại Work với đúng run/test đang fail.`, evidence: evidenceRef };
  }
  if (verdict === "AC") {
    if (intent === "derive-module") {
      if (!evidenceRef) {
        return { id: "judge-full-suite", state: "verify", label: "Tạo evidence mới", reason: "AC cũ chưa có evidence link; Judge lại để bind derivedFrom vào đúng run/snapshot." };
      }
      const moduleAction = moduleActionForConcept(concept);
      return { ...moduleAction, state: "evolve", reason: "Judge AC matches the current snapshot; create a separate derived module without overwriting the solution.", evidence: evidenceRef };
    }
    return { id: "continue-plan", state: "evolve", label: "Tiếp tục kế hoạch", reason: "Judge AC đã verify solution; AC lịch sử không tự trở thành fresh/rated progress.", evidence: evidenceRef };
  }

  if (derivedStatus === "needs-work") {
    return { id: "return-to-work", state: "work", label: "Tiếp tục sửa code", reason: "Full Judge gần nhất chưa AC.", evidence: evidenceRef };
  }
  return { id: "open-work", state: "work", label: "Mở Work", reason: "Artifact chưa có full Judge AC cho code hiện tại." };
}

function buildContract({ meta = {}, history, detailedHistory, currentFingerprint, fingerprintVerifiable = true, acceptanceValid = true, evidence = null, intent = "competitive", candidateCount = 0 } = {}) {
  const effectiveHistory = Array.isArray(history) ? history : Array.isArray(meta.history) ? meta.history : [];
  let derivedStatus = deriveStatus({ history: effectiveHistory, detailedHistory, currentFingerprint, fingerprintVerifiable });
  if (derivedStatus === "verified" && !acceptanceValid) derivedStatus = "stale";
  const ordered = judgeHistory(effectiveHistory);
  const matching = ordered.find(entry => currentFingerprint && entry.judgeFingerprint === currentFingerprint);
  const latestJudge = matching || ordered[0] || null;
  const normalized = normalizeMetadata(meta);
  const concept = clean(meta.concept) || clean(meta.topic) || (Array.isArray(meta.tags) ? clean(meta.tags[0]) : "");

  return {
    version: 2,
    id: meta.id || "",
    title: meta.title || meta.id || "",
    ...normalized,
    concept,
    difficulty: meta.difficulty || "unrated",
    derivedStatus,
    judgeFingerprint: currentFingerprint || null,
    fingerprintVerifiable,
    currentVerdict: matching && fingerprintVerifiable && (matching.verdict !== "AC" || acceptanceValid) ? matching.verdict : null,
    currentAttempt: matching ? { id: matching.id, at: matching.at, verdict: matching.verdict, judgeFingerprint: matching.judgeFingerprint } : null,
    candidateCount,
    evidence,
    derivedFrom: meta.derivedFrom && typeof meta.derivedFrom === "object" ? meta.derivedFrom : null,
    nextAction: nextAction({
      operation: latestJudge ? "judge" : "summary",
      verdict: latestJudge && latestJudge.verdict,
      derivedStatus,
      intent,
      evidence,
      concept,
    }),
    freshness: {
      freshWin: false,
      ratedProgress: false,
      reason: "Historical/read-model responses never manufacture a fresh attempt.",
    },
    compatibility: {
      legacySource: clean(meta.source),
      legacyStatus: clean(meta.status),
    },
  };
}

module.exports = {
  ACTIVITY_KINDS,
  ORIGINS,
  FAILURE_VERDICTS,
  sha256,
  normalizeMetadata,
  isJudgeEntry,
  judgeHistory,
  hasJudgeAcceptance,
  hasHistoricalAcceptance,
  deriveStatus,
  nextAction,
  moduleActionForConcept,
  buildContract,
};
