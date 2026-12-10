"use strict";

const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const crypto = require("node:crypto");
const schema = require("../schemas/task.json");

const SHA = /^[a-f0-9]{40}$/;
const ORIGIN = "https://github.com/IwAnTtobEAneNgiNeEr/usaco-ide-2.git";
const PRESERVED = "a8247e20d8894f956824adb5a6cbb2622706841e";
const baseId = /^[A-Z][A-Z0-9-]{1,39}$/;
const line = /^[^\r\n\0]+$/;
const oid = /^[a-f0-9]{64}$/;
const allowed = (ok, message) => { if (!ok) throw new Error(message); };
const digest = data => crypto.createHash("sha256").update(data).digest("hex");

function run(executable, args, cwd, timeout = 15000) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(PATH|SystemRoot|WINDIR|ComSpec|TEMP|TMP|PATHEXT|GIT_(?:AUTHOR|COMMITTER)_(?:NAME|EMAIL))$/i.test(key)));
  Object.assign(env, { GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0",
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null" });
  const result = cp.spawnSync(executable, args, {cwd, env, timeout, maxBuffer: 4 * 1024 * 1024, encoding: "buffer", windowsHide: true});
  allowed(!result.error && result.status !== null, "Subprocess timed out, exceeded output cap or could not start");
  return result;
}

function gitResult(root, args) {
  return run("git", ["-c", "core.fsmonitor=false", "-c", "gc.auto=0", "-c", "credential.helper=", ...args], root);
}

function git(root, ...args) {
  const result = gitResult(root, args);
  allowed(result.status === 0, "Git check failed: " + args[0]);
  return result.stdout.toString("utf8");
}

function normalize(value) {
  allowed(typeof value === "string" && value.length <= 260, "Invalid relative path");
  const p = value.replaceAll("\\", "/");
  const parts = p.split("/");
  allowed(parts.every(piece => /^[\w.-][\w. -]*$/.test(piece) && piece !== "." && piece !== ".." &&
    !/[. ]$/.test(piece) && !/^(?:\.git|con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(piece)),
  "Ambiguous or unsafe path");
  return parts.join("/").toLowerCase();
}

function checkPath(root, rel) {
  normalize(rel);
  let cursor = fs.realpathSync(root);
  for (const piece of rel.replaceAll("\\", "/").split("/")) {
    cursor = path.join(cursor, piece);
    try {
      const stat = fs.lstatSync(cursor);
      allowed(!stat.isSymbolicLink() && samePath(fs.realpathSync(cursor), cursor), "Link or junction in path");
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return;
      throw error;
    }
  }
}

function samePath(a, b) {
  const resolve = p => process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p);
  return resolve(a) === resolve(b);
}

function list(items, predicate, name, nonempty = true) {
  allowed(Array.isArray(items) && (!nonempty || items.length > 0) && items.length <= 128 &&
    items.every(predicate) && new Set(items).size === items.length, "Invalid " + name);
}

const within = (parent, child) => parent === child || child.startsWith(parent + "/");
const intersects = (a, b) => within(a, b) || within(b, a);

function validate(tasks) {
  allowed(Array.isArray(tasks) && tasks.length <= 128, "Invalid task count");
  const byId = new Map();
  for (const task of tasks) {
    allowed(task && Object.keys(task).length === schema.required.length &&
      schema.required.every(key => Object.hasOwn(task, key)), "Invalid task schema");
    allowed(baseId.test(task.id) && !byId.has(task.id), "Invalid or duplicate task ID");
    allowed(schema.editors.includes(task.role) && schema.reviewers.includes(task.reviewer), "Invalid role");
    allowed(SHA.test(task.baseSha) && typeof task.baseSha === "string", "Incorrect exact base SHA");
    const suffix = task.id.toLowerCase();
    allowed(task.branch === "codex/rebuild/" + suffix && task.worktree === suffix, "Incorrect branch/worktree identity");
    allowed(typeof task.goal === "string" && line.test(task.goal), "Invalid goal");
    list(task.acceptance, x => typeof x === "string" && line.test(x), "acceptance");
    list(task.dependencies, x => typeof x === "string" && baseId.test(x), "dependencies", false);
    list(task.requiredChecks, x => schema.checks.includes(x), "checks");
    list(task.forbiddenActions, x => schema.forbiddenActions.includes(x), "forbidden actions");
    allowed(task.forbiddenActions.length === schema.forbiddenActions.length && task.delivery === "LOCAL_ONLY",
      "Unsafe publication or incomplete forbidden actions");
    list(task.writeScope, x => normalize(x) === x, "canonical write scope");
    allowed(task.writeScope.every(scope => !["harness", ".codex", ".agents", ".github", "agents.md", ".gitignore",
      ".gitattributes", "data", "workspace"].some(protectedPath => intersects(protectedPath, scope))), "Protected write scope");
    byId.set(task.id, task);
  }
  const ancestors = new Map();
  function traverse(id, visiting) {
    allowed(byId.has(id), "Missing dependency: " + id);
    allowed(!visiting.has(id), "Dependency cycle: " + id);
    if (ancestors.has(id)) return ancestors.get(id);
    const found = new Set();
    const next = new Set([...visiting, id]);
    for (const dep of byId.get(id).dependencies) {
      found.add(dep);
      for (const inherited of traverse(dep, next)) found.add(inherited);
    }
    ancestors.set(id, found);
    return found;
  }
  for (const id of byId.keys()) traverse(id, new Set());
  for (let i = 0; i < tasks.length; i++) {
    for (const b of tasks.slice(i + 1)) {
      const a = tasks[i];
      if (ancestors.get(a.id).has(b.id) || ancestors.get(b.id).has(a.id)) continue;
      allowed(!a.writeScope.some(x => b.writeScope.some(y => intersects(x, y))), "Overlapping write scopes");
    }
  }
  return byId;
}

function validateGraph(graph, readContract) {
  allowed(graph?.version === 1 && Array.isArray(graph.contracts) && Object.keys(graph).length === 2 &&
    graph.contracts.length > 0 && graph.contracts.length <= 128 &&
    graph.contracts.every(p => typeof p === "string" && /^tasks\/[A-Z0-9-]+\.json$/.test(p)),
  "Use TASK_GRAPH.json to list canonical task contracts");
  return validate(graph.contracts.map(p => {
    const task = readContract(p);
    allowed(p === "tasks/" + task?.id + ".json", "Contract filename must match its task ID");
    return task;
  }));
}

const paths = text => text.split("\0").filter(Boolean);
const head = root => git(root, "rev-parse", "--verify", "HEAD").trim();
const gitRoot = root => git(root, "rev-parse", "--show-toplevel").trim();
const branch = root => git(root, "symbolic-ref", "--short", "HEAD").trim();

function assertBase(root, base, candidate, floor = PRESERVED) {
  allowed(SHA.test(base) && SHA.test(candidate) && SHA.test(floor), "Invalid baseline identity");
  git(root, "merge-base", "--is-ancestor", floor, base);
  git(root, "merge-base", "--is-ancestor", base, candidate);
}

function inventory(root, base, scopes) {
  const ignored = paths(git(root, "ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory"));
  allowed(ignored.length === 0, "Ignored files in task worktree");
  allowed(!paths(git(root, "ls-files", "-v", "-z")).some(entry => /^[a-zS] /.test(entry)),
    "Hidden index flags are disallowed");
  const flags = ["--no-renames", "--name-only", "-z"];
  const commits = git(root, "rev-list", "--max-count=65", base + "..HEAD").trim().split("\n").filter(Boolean);
  allowed(commits.length <= 64, "Commit range too large");
  const durable = commits.flatMap(commit => {
    const entries = paths(git(root, "diff-tree", "-r", "-m", "--no-commit-id", "--raw", "--no-renames", "-z", commit));
    const changed = [];
    for (let i = 0; i < entries.length; i += 2) {
      const modes = /^:(\d{6}) (\d{6}) /.exec(entries[i]);
      allowed(modes && i + 1 < entries.length && modes.slice(1).every(mode => ["000000","100644","100755"].includes(mode)),
        "Nonregular file in introduced commit");
      changed.push(entries[i + 1]);
    }
    return changed;
  });
  const changed = new Set([
    ...durable,
    ...paths(git(root, "diff", ...flags, base, "HEAD", "--")),
    ...paths(git(root, "diff", ...flags, "--cached", "--")),
    ...paths(git(root, "diff", ...flags, "--")),
    ...paths(git(root, "ls-files", "-z", "--others", "--exclude-standard"))
  ]);
  const normalized = new Set();
  const currentNames = paths(git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard"));
  const namesByCase = new Map();
  for (const name of currentNames) {
    const key = name.toLowerCase();
    const existing = namesByCase.get(key);
    allowed(existing === undefined || existing === name || (!changed.has(name) && !changed.has(existing)),
      "Windows path collision with existing file");
    namesByCase.set(key, name);
  }
  for (const rel of changed) {
    const target = rel.endsWith("/") ? rel.slice(0, -1) : rel;
    const key = normalize(target);
    allowed(!normalized.has(key), "Windows path collision");
    normalized.add(key);
    allowed(scopes.some(scope => within(scope, key)), "Outside scope: " + rel);
    checkPath(root, target);
    allowed(rel === target, "Unexpected Git directory entry");
  }
  for (const entry of paths(git(root, "ls-files", "--stage", "-z"))) {
    const name = entry.slice(entry.indexOf("\t") + 1);
    allowed(!changed.has(name) || /^(100644|100755) [a-f0-9]+ 0\t/.test(entry), "Nonregular or conflicted index entry");
  }
  const tree = git(root, "ls-tree", "-rz", "HEAD");
  for (const entry of paths(tree)) {
    const name = entry.slice(entry.indexOf("\t") + 1);
    allowed(!changed.has(name) || /^(100644|100755) blob /.test(entry), "Nonregular candidate file");
  }
  return [...changed].sort();
}

function scanIntroduced(root, base, candidate) {
  const range = git(root, "rev-list", "--max-count=65", base + ".." + candidate).trim().split("\n").filter(Boolean);
  allowed(range.length <= 64, "Commit range too large");
  for (const commit of range) {
    const patch = git(root, "show", "--format=", "--no-ext-diff", "--no-textconv", "-m", "--no-renames", "--diff-filter=AMT", "--unified=0", commit);
    scanPatch(patch);
  }
}

const protectedFiles = /(^|\/)(?:\.env(?!\.example$)(?:\.|$)|id_(?:rsa|ed25519)|credentials(?:\.|$)|(?:profile|node_modules|user-data|workspace|data)\/)/i;
const secret = /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-(?:proj-)?[A-Za-z0-9_-]{24,}|AKIA[A-Z0-9]{16})\b/;

function scanPatch(patch) {
  for (const line of patch.split("\n")) {
    allowed(!line.startsWith("+++ b/") || !protectedFiles.test(line.slice(6)), "Sensitive path introduced");
    allowed(!line.startsWith("+") || !secret.test(line), "Possible secret introduced");
  }
}

function inspectTask(root, task, options = {}) {
  const candidate = head(root);
  allowed(samePath(root, gitRoot(root)) && path.basename(root) === task.worktree &&
    branch(root) === task.branch, "Wrong working directory, branch or worktree");
  allowed(git(root, "config", "--local", "--get", "remote.origin.url").trim() === (options.origin || ORIGIN), "Incorrect repository identity");
  const registered = git(root, "worktree", "list", "--porcelain", "-z").split("\0");
  allowed(registered.some(entry => entry.startsWith("worktree ") && samePath(entry.slice(9), root)),
    "Worktree is not registered");
  allowed(options.integration === task.baseSha, "Stale task contract");
  assertBase(root, task.baseSha, candidate, options.floor);
  const changed = inventory(root, task.baseSha, task.writeScope);
  return {candidate, changed};
}

const statusEntries = root => paths(git(root, "status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"));

function requireClean(root) {
  allowed(statusEntries(root).length === 0, "Candidate is dirty");
}

function containsCommit(root, ancestor, candidate) {
  allowed(SHA.test(ancestor) && SHA.test(candidate), "Invalid ancestry identity");
  const result = gitResult(root, ["merge-base", "--is-ancestor", ancestor, candidate]);
  return result.status === 0;
}

function checkpointStatus(root, task, options) {
  const result = inspectTask(root, task, {...options, integration:task.baseSha});
  const {candidate} = result;
  const saved = options.saved || [];
  const missing = saved.find(sha => !containsCommit(root, sha, candidate));
  let status = "IMPLEMENTATION_PENDING";
  if (missing) status = "MISSING_CHECKPOINT_COMMIT";
  else if (options.integration !== task.baseSha) status = "STALE_BASE";
  else if (statusEntries(root).length) status = "UNCOMMITTED";
  else if (saved.includes(candidate)) status = "CHECKPOINT_UNVERIFIED";
  else if (candidate !== task.baseSha) status = "COMMIT_FOUND";
  return {...result, base:task.baseSha, status, missingCandidate:missing};
}

function saveCheckpoint(root, task, options) {
  const inspected = inspectTask(root, task, options);
  const {candidate} = inspected;
  const {saved = [], expectedHead} = options;
  allowed(candidate === expectedHead, "Worker HEAD changed; run resume and inspect the new candidate");
  allowed(saved.every(sha => containsCommit(root, sha, candidate)),
    "Missing checkpoint commit; recover the recorded SHA before saving again");
  scanIntroduced(root, task.baseSha, candidate);
  const edits = statusEntries(root);
  if (!edits.length) {
    allowed(candidate !== task.baseSha, "No changes to checkpoint");
    return {...inspected, status:"CHECKPOINT_UNVERIFIED"};
  }

  const filenames = edits.map(entry => entry.slice(3));
  allowed(edits.every(entry => /^([ AMDT] | [AMDT]|\?\?) /.test(entry)) &&
    new Set(filenames.map(normalize)).size === filenames.length,
    "Divergent staged and working changes; reconcile the index before checkpointing");
  const gitDir = git(root, "rev-parse", "--absolute-git-dir").trim();
  allowed(!["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "sequencer"]
    .some(entry => fs.existsSync(path.join(gitDir, entry))), "Finish the in-progress Git operation before checkpointing");
  for (const file of filenames) {
    allowed(!protectedFiles.test(file), "Sensitive path introduced");
    const absolute = path.join(root, file);
    if (!fs.existsSync(absolute)) continue; // Deletion
    const stat = fs.lstatSync(absolute);
    allowed(stat.isFile() && stat.size <= 4 * 1024 * 1024, "Checkpoint requires a regular, bounded file: " + file);
    allowed(!secret.test(fs.readFileSync(absolute, "utf8")), "Possible secret introduced");
  }
  scanPatch(git(root, "diff", "--cached", "--no-ext-diff", "--no-textconv", "--unified=0", "--"));
  // The index is recoverable if interrupted, and the branch moves only after the staged tree has passed scope checks.
  git(root, "add", "-A", "--", ...filenames);
  inventory(root, task.baseSha, task.writeScope);
  allowed(statusEntries(root).every(entry => /^[AMDT]  /.test(entry)), "Worktree changed while staging");
  const tree = git(root, "write-tree").trim();
  const next = git(root, "commit-tree", tree, "-p", candidate, "-m", "checkpoint(" + task.id + "): preserve worker handoff").trim();
  scanIntroduced(root, candidate, next);
  allowed(tree === git(root, "write-tree").trim(), "Index changed while saving checkpoint");
  git(root, "update-ref", "-m", "checkpoint " + task.id, "refs/heads/" + task.branch, next, candidate);
  const savedHead = inspectTask(root, task, options);
  allowed(savedHead.candidate === next, "Worker HEAD changed after checkpoint; inspect recorded Git history");
  return {...savedHead, status:"CHECKPOINT_UNVERIFIED"};
}

function verifyAcceptance(attestation, task, candidate) {
  allowed(attestation?.reviewer === task.reviewer && attestation.candidate === candidate &&
    attestation.accepted === true && JSON.stringify(attestation.acceptedCriteria) === JSON.stringify(task.acceptance) &&
    typeof attestation.notes === "string" && attestation.notes.trim(),
  "Independent exact-SHA acceptance required for every criterion in the bound contract");
}

function verifyWitness(receipt, check, logSha256, key) {
  const body = receipt?.body;
  allowed(body && receipt.mac === signed(body, key).mac && body.candidate === check.candidate &&
    body.reviewer === check.reviewer && body.reviewerSession === check.reviewerSession &&
    Array.isArray(body.observed), "Signed independent live witness required");
  const matches = body.observed.filter(item => item?.id === check.id);
  allowed(matches.length === 1 && matches[0].invocationId === check.invocationId &&
    matches[0].outputSha256 === logSha256 && typeof matches[0].notes === "string" && matches[0].notes.trim(),
  "Live witness did not observe this exact check invocation and output");
}

function requireRemote(root, remote, ref, expected) {
  allowed(SHA.test(expected) && /^refs\/heads\/(?:rebuild|codex\/rebuild)\/[a-z0-9/-]+$/.test(ref) &&
    !ref.includes(".."), "Unsafe publication target");
  allowed(remote === ORIGIN || (path.isAbsolute(remote) && fs.existsSync(remote) &&
    git(remote, "rev-parse", "--is-bare-repository").trim() === "true"), "Unexpected remote destination");
  const record = git(root, "ls-remote", "--refs", "--exit-code", "--", remote, ref).trim();
  allowed(record === expected + "\t" + ref, "Remote SHA mismatch");
}

function check(root, id, fixture = false) {
  const plans = {
    "repo-static": ["scripts/verify-repository.cjs"],
    "frontend-unit": ["--test", "--test-reporter=tap", "frontend/test/*.test.mjs", "frontend/test/e2e/visual-e2e-config.test.cjs"],
    "agent-status": ["--test", "--test-reporter=tap", "scripts/test/agent-status.test.cjs"],
    "harness-test": ["--test", "--test-reporter=tap", "harness/tests/*.test.cjs"],
  };
  if (fixture) plans.synthetic = ["--test", "--test-reporter=tap", "fixture.test.cjs"];
  if (!Object.hasOwn(plans, id)) return {id, status: "BLOCKED"};
  const result = run(process.execPath, plans[id], root, 90000);
  const output = result.stdout.toString("utf8");
  const isTest = plans[id][0] === "--test";
  const count = key => {
    const matches = [...output.matchAll(new RegExp("^# " + key + " (\\d+)\\r?$", "gm"))];
    return matches.length === 1 ? Number(matches[0][1]) : NaN;
  };
  const pass = result.status === 0 && (!isTest || (count("tests") > 0 && count("tests") === count("pass") &&
    count("fail") === 0 && count("cancelled") === 0 && count("skipped") === 0 && count("todo") === 0));
  return {id, status: pass ? "PASS" : "FAIL", exit: result.status, outputSha256: digest(Buffer.concat([result.stdout, result.stderr]))};
}

function signed(body, key) {
  allowed(Buffer.isBuffer(key) && key.length === 32, "Invalid orchestrator receipt key");
  return {body, mac: crypto.createHmac("sha256", key).update(JSON.stringify(body)).digest("hex")};
}

function verifyReceipt(receipt, key, fields) {
  allowed(receipt?.body && typeof receipt.mac === "string" && oid.test(receipt.mac) &&
    crypto.timingSafeEqual(Buffer.from(receipt.mac, "hex"), Buffer.from(signed(receipt.body, key).mac, "hex")),
  "Unauthenticated reviewer evidence");
  for (const [k,v] of Object.entries(fields)) allowed(receipt.body[k] === v, "Stale reviewer evidence");
  const {checks, reviewer, status, required} = receipt.body;
  allowed(status === "REVIEWED" && schema.reviewers.includes(reviewer) &&
    Array.isArray(checks) && Array.isArray(required) && checks.length === required.length &&
    checks.every((r, i) => r.id === required[i] && r.status === "PASS" && r.exit === 0 && oid.test(r.outputSha256)),
  "Missing, failed or skipped check evidence");
  return receipt.body;
}

function review(root, task, options) {
  const {candidate, changed} = inspectTask(root, task, options);
  requireClean(root);
  allowed(changed.length && candidate !== task.baseSha, "Durable commit required");
  allowed(git(root, "diff", "--name-only", task.baseSha, candidate, "--").length > 0,
    "Candidate has no net changes from its base");
  scanIntroduced(root, task.baseSha, candidate);
  const checks = task.requiredChecks.map(id => executeCheck(root, id, options));
  allowed(checks.every(c => c.status === "PASS"), "Required check(s): " +
    checks.filter(c => c.status !== "PASS").map(c => c.id + "=" + c.status).join(", "));
  allowed(head(root) === candidate && !inventory(root, task.baseSha, task.writeScope).some(p => !changed.includes(p)), "Candidate changed during checks");
  requireClean(root);
  return signed({id: task.id, base: task.baseSha, candidate, contract: digest(JSON.stringify(task)),
    reviewer: task.reviewer, status: "REVIEWED", required: task.requiredChecks, checks, changed}, options.key);
}

function executeCheck(root, id, options) {
  if (options.fixture) return check(root, id, true);
  if (id !== "repo-static") return options.externalCheck?.(id, head(root)) ?? {id, status:"BLOCKED"};
  // The host may parse candidate inputs only with the reviewed baseline checker.
  const file = "scripts/verify-repository.cjs";
  checkPath(root, file);
  const trusted = git(root, "show", PRESERVED + ":" + file);
  const actual = fs.readFileSync(path.join(root, file), "utf8").replaceAll("\r\n", "\n");
  allowed(actual === trusted.replaceAll("\r\n", "\n"), "Unreviewed repository checker");
  return check(root, id);
}


function verifyExternalCheck(external, plan, log, expected, key, witness) {
  allowed(plan?.body && plan.mac === signed(plan.body, key).mac, "Unapproved check plan");
  const approved = plan.body;
  for (const [name, value] of Object.entries(expected)) {
    allowed(external?.[name] === value && approved[name] === value, "Stale check identity");
  }
  const exact = value => JSON.stringify(value);
  allowed(Array.isArray(approved.command) && approved.command.length > 0 &&
    approved.command.every(v => typeof v === "string" && v.length > 0) &&
    Array.isArray(approved.inventory) && approved.inventory.length > 0 &&
    approved.inventory.every(v => typeof v === "string" && v.length > 0) &&
    new Set(approved.inventory).size === approved.inventory.length &&
    approved.inventorySha256 === digest(exact(approved.inventory)) &&
    oid.test(approved.environmentSha256) &&
    typeof approved.workerSession === "string" && approved.workerSession.length > 0 &&
    typeof approved.reviewerSession === "string" && approved.reviewerSession.length > 0 &&
    approved.workerSession !== approved.reviewerSession &&
    typeof approved.executor === "string" && approved.executor.length > 0 &&
    typeof approved.invocationId === "string" && approved.invocationId.length > 0,
    "Incomplete execution plan or independent review identity");
  for (const field of ["command", "inventory", "inventorySha256", "environmentSha256",
    "workerSession", "reviewerSession", "executor", "invocationId"]) {
    allowed(exact(external[field]) === exact(approved[field]), "Unapproved execution provenance");
  }
  allowed(Buffer.isBuffer(log) && log.length > 0 && log.length <= 8 * 1024 * 1024 &&
    external.outputSha256 === digest(log) && external.exit === 0 && external.status === "PASS",
    "Missing or failed execution log");
  allowed(Number.isInteger(approved.expectedTests) && approved.expectedTests > 0 &&
    approved.format === "tap", "Check requires an approved TAP adapter");
  const text = log.toString("utf8");
  const counts = {};
  for (const name of ["tests", "pass", "fail", "skipped", "cancelled", "todo"]) {
    const matches = [...text.matchAll(new RegExp("^# " + name + " (\\d+)\\r?$", "gm"))];
    allowed(matches.length === 1, "Missing or ambiguous TAP summary");
    counts[name] = Number(matches[0][1]);
  }
  allowed(exact(external.counts) === exact(counts) &&
    counts.tests === approved.expectedTests && counts.pass === counts.tests &&
    ["fail", "skipped", "cancelled", "todo"].every(name => counts[name] === 0),
    "Failed, skipped or changed test inventory");
  verifyWitness(witness, approved, external.outputSha256, key);
  return {id: expected.id, status:"PASS", exit:0, outputSha256:external.outputSha256,
    planSha256:digest(exact(plan.body)), counts};
}

function integrationCheck(root, base, candidate, receipts, checks, options) {
  allowed(samePath(root, gitRoot(root)) && head(root) === candidate && candidate !== base, "Wrong integration candidate");
  requireClean(root);
  assertBase(root, base, candidate, options.floor);
  allowed(receipts.length > 0, "Independent receipts required");
  const reviewed = receipts.map(r => verifyReceipt(r, options.key, {base}));
  for (const r of reviewed) git(root, "merge-base", "--is-ancestor", r.candidate, candidate);
  const expected = new Set(reviewed.flatMap(r => r.changed).map(normalize));
  const actual = inventory(root, base, [...expected]);
  allowed(actual.length > 0, "Empty integration");
  for (const p of actual) {
    const blob = git(root, "ls-tree", candidate, "--", p);
    allowed(reviewed.some(r => r.changed.includes(p) && git(root, "ls-tree", r.candidate, "--", p) === blob),
      "Combined candidate contains an unreviewed file version");
  }
  scanIntroduced(root, base, candidate);
  const results = [...new Set([...reviewed.flatMap(r => r.required), ...checks])].map(id => executeCheck(root, id, options));
  allowed(results.every(r => r.status === "PASS"), "Combined required check(s): " +
    results.filter(r => r.status !== "PASS").map(r => r.id + "=" + r.status).join(", "));
  allowed(head(root) === candidate, "Candidate changed during integration checks");
  requireClean(root);
  return results;
}

module.exports = { ORIGIN, PRESERVED, SHA, allowed, digest, normalize, checkPath, git, head, gitRoot, branch,
  containsCommit, checkpointStatus, saveCheckpoint,
  verifyAcceptance,
  validate, validateGraph, inventory, assertBase, inspectTask, scanIntroduced, requireClean, requireRemote, check,
  signed, verifyReceipt, verifyExternalCheck, executeCheck, review, integrationCheck };
