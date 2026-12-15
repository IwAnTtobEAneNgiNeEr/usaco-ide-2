"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const { assess, childEnv } = require("../publication-status.cjs");
const candidate = "a".repeat(40), number = 23, head = "codex/rebuild/b3", baseSha = "b".repeat(40);
function fixture() {
  const repo = { id: 1277308316, full_name: "IwAnTtobEAneNgiNeEr/usaco-ide-2" };
  const pr = { number, state: "open", draft: true, head: { repo, ref: head, sha: candidate }, base: { repo, ref: "rebuild/integration", sha: baseSha } };
  const workflow = { id: 300404074, path: ".github/workflows/ci.yml", state: "active" };
  const run = { id: 42, run_attempt: 1, workflow_id: workflow.id, path: workflow.path, event: "pull_request", repository: repo, head_repository: repo,
    head_sha: candidate, head_branch: head, run_started_at: "2026-12-07T10:00:00Z", status: "completed", conclusion: "success", pull_requests: [{ number,
      head: { ref: head, sha: candidate, repo: { id: repo.id } }, base: { ref: "rebuild/integration", sha: baseSha, repo: { id: repo.id } } }] };
  return { host: "github.com", user: { login: "IwAnTtobEAneNgiNeEr" }, candidate, number, head, pr, workflow,
    runs: { total_count: 1, workflow_runs: [run] }, jobsRunId: run.id, jobsAttempt: run.run_attempt, jobs: { total_count: 1, jobs: [{ id: 12, run_id: run.id, run_attempt: run.run_attempt, head_sha: candidate, name: "static", status: "completed", conclusion: "success" }] } };
}
test("observes only CI for exact draft PR, workflow, head and base", () => {
  assert.equal(assess(fixture()).status, "OBSERVED");
  for (const mutate of [
    x => { x.host = "evil.example"; }, x => { x.user.login = "not-owner"; },
    x => { x.pr.head.sha = "c".repeat(40); }, x => { x.pr.head.ref = "main"; },
    x => { x.pr.base.ref = "main"; }, x => { x.pr.draft = false; },
    x => { x.pr.head.repo = { id: 2, full_name: "fork/repo" }; },
    x => { x.workflow.path = ".github/workflows/other.yml"; }, x => { x.workflow.id++; },
    x => { x.runs.workflow_runs[0].workflow_id++; }, x => { x.runs.workflow_runs[0].event = "push"; },
    x => { x.runs.workflow_runs[0].repository = { full_name: "fork/repo" }; },
    x => { x.runs.workflow_runs[0].pull_requests[0].base.sha = "c".repeat(40); },
    x => { x.runs.workflow_runs[0].pull_requests[0].number = 24; },
    x => { x.jobs.jobs[0].name = "other"; }, x => { x.jobs.jobs[0].run_id++; }
  ]) { const x = fixture(); mutate(x); assert.equal(assess(x).status, "BLOCKED"); }
});
test("newer failed, cancelled or pending run cannot hide behind older success", () => {
  for (const [status, conclusion] of [["completed", "failure"], ["completed", "cancelled"], ["in_progress", null]]) {
    const x = fixture(), newer = structuredClone(x.runs.workflow_runs[0]); newer.id++; newer.run_started_at = "2026-12-07T11:00:00Z"; newer.status = status; newer.conclusion = conclusion;
    x.runs.workflow_runs.push(newer); x.runs.total_count++; assert.equal(assess(x).status, "BLOCKED");
  }
});
test("refuses invalid identity and incomplete or oversized inventories", () => {
  for (const mutate of [x => { x.candidate = "a".repeat(39); }, x => { x.head = "codex/rebuild/../main"; },
    x => { x.number = 0; }, x => { x.runs.total_count = 101; }, x => { x.runs.total_count = 2; },
    x => { x.jobs.total_count = 101; }, x => { x.jobs.total_count = 2; }, x => { x.jobs.jobs[0].id = null; }]) {
    const x = fixture(); mutate(x); assert.equal(assess(x).status, "BLOCKED");
  }
});
test("blocks when PR head, base, workflow or latest run changes during polling", () => {
  for (const mutate of [
    x => { x.prAfter = structuredClone(x.pr); x.prAfter.head.sha = "d".repeat(40); },
    x => { x.prAfter = structuredClone(x.pr); x.prAfter.base.sha = "e".repeat(40); },
    x => { x.workflowAfter = structuredClone(x.workflow); x.workflowAfter.id++; },
    x => { x.runsAfter = structuredClone(x.runs); x.runsAfter.workflow_runs[0].run_attempt++; },
    x => { x.runsAfter = structuredClone(x.runs); x.runsAfter.workflow_runs[0].conclusion = "failure"; }
  ]) { const x = fixture(); mutate(x); assert.equal(assess(x).status, "BLOCKED"); }
});
test("does not inherit GitHub host or token overrides", () => {
  const env = childEnv({ PATH: "system", GH_HOST: "evil.example", GH_TOKEN: "secret", GITHUB_TOKEN: "secret", GH_CONFIG_DIR: "x" });
  assert.deepEqual(env, { PATH: "system", GH_PROMPT_DISABLED: "1", GH_PAGER: "cat" });
});

test("an older run id retried later defeats a newer id success", () => {
  const x = fixture(), rerun = structuredClone(x.runs.workflow_runs[0]);
  rerun.id = 3; rerun.run_attempt = 2; rerun.run_started_at = "2026-12-07T12:00:00Z"; rerun.conclusion = "failure";
  x.runs.workflow_runs.push(rerun); x.runs.total_count++;
  assert.equal(assess(x).status, "BLOCKED");
});
test("refuses wrong job attempt and ambiguous or invalid run timestamps", () => {
  for (const mutate of [
    x => { x.jobs.jobs[0].run_attempt = 2; }, x => { x.jobsAttempt = 2; }, x => { x.jobsRunId = 3; },
    x => { x.jobs.jobs[0].head_sha = "c".repeat(40); },
    x => { x.runs.workflow_runs[0].run_started_at = "invalid"; },
    x => { const y = structuredClone(x.runs.workflow_runs[0]); y.id++; x.runs.workflow_runs.push(y); x.runs.total_count++; }
  ]) { const x = fixture(); mutate(x); assert.equal(assess(x).status, "BLOCKED"); }
});

test("does not accept an older success if a newer matching run has another base or unknown association", () => {
  for (const mutate of [run => { run.pull_requests[0].base.sha = "c".repeat(40); }, run => { run.pull_requests = []; }]) {
    const x = fixture(), newer = structuredClone(x.runs.workflow_runs[0]); newer.id++; newer.run_started_at = "2026-12-07T11:00:00Z"; mutate(newer);
    x.runs.workflow_runs.push(newer); x.runs.total_count++; assert.equal(assess(x).status, "BLOCKED");
  }
});

test("attempt-specific endpoint provenance permits an omitted optional job attempt field", () => {
  const x = fixture(); delete x.jobs.jobs[0].run_attempt;
  assert.equal(assess(x).status, "OBSERVED");
});
