"use strict";
// Read-only snapshot. Never authorizes a push or substitutes for harness gates.
const { spawnSync } = require("node:child_process");
const REPO = "IwAnTtobEAneNgiNeEr/usaco-ide-2";
const BASE = "rebuild/integration";
const OWNER = "iwanttobeanengineer";
const WORKFLOW = ".github/workflows/ci.yml";
const SHA = /^[a-f0-9]{40}$/;
const HEAD = /^codex\/rebuild\/[a-z0-9]+(?:[/-][a-z0-9]+)*$/;
const WINDOWS_GH = "C:\\Program Files\\GitHub CLI\\gh.exe";
const blocked = reason => ({ status: "BLOCKED", reason });
function completeList(x, property) {
  return x && Number.isSafeInteger(x.total_count) && x.total_count >= 0 && x.total_count <= 100 &&
    Array.isArray(x[property]) && x[property].length === x.total_count;
}
function matchingPr(pr, number, candidate, head) {
  return pr && pr.number === number && pr.state === "open" && pr.draft === true &&
    pr.head?.repo?.full_name === REPO && pr.base?.repo?.full_name === REPO &&
    Number.isSafeInteger(pr.head?.repo?.id) && pr.head.repo.id === pr.base.repo.id &&
    pr.head?.sha === candidate && pr.head?.ref === head && pr.base?.ref === BASE && SHA.test(pr.base?.sha || "");
}
function matchingWorkflow(workflow) {
  return workflow && Number.isSafeInteger(workflow.id) && workflow.path === WORKFLOW && workflow.state === "active";
}
function strictTime(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return null;
  const millis = Date.parse(value);
  return Number.isFinite(millis) && new Date(millis).toISOString().replace(".000Z", "Z") === value ? millis : null;
}
function latestRun(runs, workflow, pr, number, candidate, head) {
  if (!completeList(runs, "workflow_runs")) return null;
  const relevant = runs.workflow_runs.filter(run => run?.workflow_id === workflow.id && run.path === WORKFLOW &&
    run.event === "pull_request" && run.repository?.full_name === REPO && run.head_repository?.full_name === REPO &&
    run.head_sha === candidate && run.head_branch === head);
  // An unassociated matching run could be newer; do not silently ignore it.
  if (relevant.some(run => !Array.isArray(run.pull_requests) || !run.pull_requests.some(link =>
      link?.number === number && link.head?.ref === head && link.head?.sha === candidate && link.base?.ref === BASE &&
      link.head?.repo?.id === pr.head.repo.id && link.base?.repo?.id === pr.base.repo.id))) return null;
  if (!relevant.length || relevant.some(run => !Number.isSafeInteger(run.id) || !Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1 || strictTime(run.run_started_at) === null) ||
      new Set(relevant.map(run => run.id)).size !== relevant.length) return null;
  relevant.sort((a,b) => strictTime(b.run_started_at) - strictTime(a.run_started_at));
  if (relevant.length > 1 && strictTime(relevant[0].run_started_at) === strictTime(relevant[1].run_started_at)) return null;
  const latest = relevant[0];
  if (!latest.pull_requests.some(link => link.number === number && link.base?.sha === pr.base.sha)) return null;
  return latest;
}
function assess({ host, user, pr, workflow, runs, jobs, jobsRunId, jobsAttempt, prAfter = pr, workflowAfter = workflow, runsAfter = runs, number, candidate, head }) {
  if (host !== "github.com" || typeof user?.login !== "string" || user.login.toLowerCase() !== OWNER ||
      !SHA.test(candidate) || !Number.isSafeInteger(number) || number < 1 || !HEAD.test(head)) return blocked("invalid host, owner or PR identity");
  if (!matchingPr(pr, number, candidate, head) || !matchingPr(prAfter, number, candidate, head) || prAfter.base.sha !== pr.base.sha) return blocked("PR state, repository, base or head changed");
  if (!matchingWorkflow(workflow) || !matchingWorkflow(workflowAfter) || workflow.id !== workflowAfter.id) return blocked("workflow identity unavailable or changed");
  const run = latestRun(runs, workflow, pr, number, candidate, head);
  const after = latestRun(runsAfter, workflowAfter, prAfter, number, candidate, head);
  if (!run || !after || run.id !== after.id || run.run_attempt !== after.run_attempt || run.run_started_at !== after.run_started_at ||
      run.status !== "completed" || run.conclusion !== "success" || after.status !== run.status || after.conclusion !== run.conclusion) return blocked("exact workflow run unavailable, changed, incomplete or failed");
  if (jobsRunId !== run.id || jobsAttempt !== run.run_attempt || !completeList(jobs, "jobs")) return blocked("incomplete or wrong-attempt workflow job inventory");
  const matching = jobs.jobs.filter(job => job?.name === "static" && job.run_id === run.id && (job.run_attempt === undefined || job.run_attempt === run.run_attempt) && job.head_sha === candidate);
  if (matching.length !== 1 || !Number.isSafeInteger(matching[0].id) || matching[0].status !== "completed" || matching[0].conclusion !== "success") return blocked("static job unavailable, ambiguous or failed");
  return { status: "OBSERVED", candidate, pr: number, head, base: BASE, baseSha: pr.base.sha,
    workflowId: workflow.id, runId: run.id, runAttempt: run.run_attempt, jobId: matching[0].id,
    limitation: "Point-in-time read-only CI observation; owner approval, controller, browser and containment gates remain separate." };
}
function childEnv(env) {
  const allowed = /^(PATH|Path|SystemRoot|SYSTEMROOT|WINDIR|ComSpec|TEMP|TMP|PATHEXT|USERPROFILE|APPDATA|LOCALAPPDATA|HOME|HOMEDRIVE|HOMEPATH)$/i;
  return { ...Object.fromEntries(Object.entries(env).filter(([name]) => allowed.test(name))), GH_PROMPT_DISABLED: "1", GH_PAGER: "cat" };
}
function fetchJson(endpoint) {
  if (process.platform !== "win32") throw new Error("Unreviewed GitHub CLI location for this platform");
  const result = spawnSync(WINDOWS_GH, ["api", "--hostname", "github.com", "--method", "GET", endpoint], {
    windowsHide: true, encoding: "utf8", timeout: 15000, maxBuffer: 2 * 1024 * 1024, env: childEnv(process.env)
  });
  if (result.error || result.status !== 0) throw new Error("GitHub read unavailable or authentication failed");
  try { return JSON.parse(result.stdout); } catch { throw new Error("Invalid GitHub response"); }
}
function main(args) {
  if (args.length !== 3 || !/^[1-9][0-9]{0,8}$/.test(args[0]) || !SHA.test(args[1]) || !HEAD.test(args[2])) throw new Error("Usage: node scripts/publication-status.cjs <pr-number> <full-sha> <codex/rebuild/branch>");
  const number = Number(args[0]), candidate = args[1], head = args[2], prefix = `repos/${REPO}`;
  const user = fetchJson("user"), pr = fetchJson(`${prefix}/pulls/${number}`), workflow = fetchJson(`${prefix}/actions/workflows/ci.yml`);
  if (user?.login?.toLowerCase() !== OWNER || !matchingPr(pr, number, candidate, head) || !matchingWorkflow(workflow)) return blocked("preflight identity or workflow mismatch");
  const endpoint = `${prefix}/actions/workflows/${workflow.id}/runs?event=pull_request&head_sha=${candidate}&per_page=100`;
  const runs = fetchJson(endpoint), run = latestRun(runs, workflow, pr, number, candidate, head);
  if (!run) return blocked("matching complete workflow run not found");
  // Endpoint and provenance are built from the selected run, never Issue input.
  const jobsRunId = run.id, jobsAttempt = run.run_attempt;
  const jobs = fetchJson(`${prefix}/actions/runs/${jobsRunId}/attempts/${jobsAttempt}/jobs?per_page=100`);
  const prAfter = fetchJson(`${prefix}/pulls/${number}`), workflowAfter = fetchJson(`${prefix}/actions/workflows/ci.yml`), runsAfter = fetchJson(endpoint);
  return assess({ host: "github.com", user, pr, workflow, runs, jobs, jobsRunId, jobsAttempt, prAfter, workflowAfter, runsAfter, number, candidate, head });
}
if (require.main === module) {
  try { const result = main(process.argv.slice(2)); console.log(JSON.stringify(result, null, 2)); if (result.status !== "OBSERVED") process.exitCode = 1; }
  catch (error) { console.error("BLOCKED " + error.message); process.exitCode = 1; }
}
module.exports = { assess, childEnv };
