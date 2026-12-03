"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const g = require("./guard.cjs");

const root = path.resolve(__dirname, "../..");
const workers = path.join(path.dirname(root), "usaco-harness-worktrees");
const graph = require("../TASK_GRAPH.json");
function read(p) {
  g.checkPath(path.dirname(p), path.basename(p));
  const stat = fs.statSync(p);
  g.allowed(stat.isFile() && stat.size <= 128 * 1024, "Invalid JSON evidence file");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}
function put(p, value) { fs.writeFileSync(p, JSON.stringify(value, null, 2) + "\n", {flag:"wx"}); }
const config = require("../baseline.json");

function identify() {
  g.allowed(g.gitRoot(root) && path.resolve(g.gitRoot(root)) === root &&
    g.branch(root) === config.integrationBranch &&
    g.git(root, "config", "--local", "--get", "remote.origin.url").trim() === g.ORIGIN,
    "Unexpected integration branch or repository");
  const base = g.head(root);
  g.assertBase(root, g.PRESERVED, base);
  return base;
}

function graphTasks() {
  g.allowed(graph.version === 1 && Array.isArray(graph.contracts) &&
    graph.contracts.every(p => /^tasks\/[A-Z0-9-]+\.json$/.test(p)), "Invalid task graph");
  return graph.contracts.map(p => read(path.join(__dirname, "..", p)));
}

function checkedPath(rel) {
  g.checkPath(path.dirname(root), path.join(path.basename(workers), rel));
  return path.join(workers, rel);
}

function privateDir(dir) {
  g.allowed(path.isAbsolute(dir) && fs.realpathSync(dir) === path.resolve(dir), "Private state must be an existing canonical directory");
  const relative = path.relative(dir, root);
  const workerRelative = path.relative(dir, workers);
  const checks = [relative, workerRelative, path.relative(root, dir), path.relative(workers, dir)];
  g.allowed(checks.every(r => r.startsWith(".." + path.sep) || path.isAbsolute(r)), "Private state cannot overlap source or workers");
  return dir;
}

function key(dir) {
  g.checkPath(dir, "review.key");
  return fs.readFileSync(path.join(dir, "review.key"));
}

function receiptFile(dir, id, sha) {
  g.allowed(g.SHA.test(sha), "Invalid receipt SHA");
  return path.join(dir, id + "." + sha + ".review.json");
}

function checkpoints(dir, base, signer) {
  const names = fs.readdirSync(dir).filter(name => /^[A-Z0-9-]+\.[a-f0-9]{40}\.integration\.json$/.test(name));
  g.allowed(names.length <= 128, "Too many integration checkpoints");
  const completed = new Set();
  for (const name of names) {
    const receipt = read(path.join(dir, name));
    g.allowed(receipt.mac === g.signed(receipt.body, signer).mac && receipt.body.status === "LOCAL_ONLY" &&
      name === receipt.body.id + "." + receipt.body.candidate + ".integration.json", "Unauthenticated integration checkpoint");
    const ancestor = g.git(root, "merge-base", receipt.body.candidate, base).trim();
    if (ancestor === receipt.body.candidate) completed.add(receipt.body.id);
  }
  return completed;
}

function main([cmd, ...args]) {
  const counts = {validate:0, ready:0, bind:1, prepare:3, inspect:2, review:3, integrate:3, "verify-remote":1, "init-review":1};
  g.allowed(Object.hasOwn(counts, cmd) && (args.length === counts[cmd] || (cmd === "ready" && args.length === 1)), "Invalid command or argument count");
  const originals = graphTasks();
  const tasks = g.validate(originals);
  const base = identify();
  if (cmd === "validate") {
    g.git(root, "cat-file", "-e", g.PRESERVED + "^{commit}");
    for (const task of tasks.values()) g.assertBase(root, task.baseSha, base);
    return {base, contracts: tasks.size, status: "PASS"};
  }
  if (cmd === "init-review") {
    const dir = privateDir(args[0]);
    fs.writeFileSync(path.join(dir, "review.key"), crypto.randomBytes(32), {flag:"wx",mode:0o600});
    return {status:"KEY_CREATED"};
  }
  if (cmd === "ready") {
    const dir = args.length ? privateDir(args[0]) : null;
    const complete = dir ? checkpoints(dir,base,key(dir)) : new Set();
    return [...tasks.values()].map(t => ({id:t.id, dependsOn:t.dependencies,
      status:complete.has(t.id) ? "LOCAL_ONLY" : t.dependencies.every(id => complete.has(id)) ?
        "READY_FOR_AUTHORIZATION" : "WAITING_FOR_DEPENDENCIES",
      base, role:t.role}));
  }
  if (cmd === "verify-remote") {
    g.requireRemote(root, g.ORIGIN, "refs/heads/" + config.integrationBranch, args[0]);
    return {status:"PUSHED", sha:args[0]};
  }
  if (cmd === "bind") {
    const t = tasks.get(args[0]);
    g.allowed(t, "Unknown task");
    g.requireClean(root);
    return {...t, baseSha:base};
  }
  const [file, workerPath, dirArg] = args;
  const task = read(file);
  const original = tasks.get(task.id);
  g.allowed(original, "Unknown graph task");
  const bound = {...original, baseSha:base};
  g.allowed(g.digest(JSON.stringify(task)) === g.digest(JSON.stringify(bound)), "Stale or modified task contract");
  g.validate(originals.map(t => t.id === task.id ? task : t));
  const worker = checkedPath(task.worktree);
  g.allowed(path.resolve(workerPath) === worker, "Expected canonical worker path");
  const dir = cmd === "inspect" ? null : privateDir(dirArg);
  const signer = dir ? key(dir) : null;
  if (cmd === "prepare") {
    g.requireClean(root);
    g.allowed(!fs.existsSync(worker), "Worker path already exists");
    const completed = checkpoints(dir, base, signer);
    g.allowed(task.dependencies.every(id => completed.has(id)), "Dependencies require reviewed integration checkpoints");
    g.allowed(!completed.has(task.id), "Task already integrated");
    const live = g.git(root, "worktree", "list", "--porcelain", "-z").split("\0")
      .filter(x => x.startsWith("worktree " + workers.replaceAll("\\", "/") + "/"));
    const liveTasks = live.map(entry => path.basename(entry.slice(9)));
    // The minimal scheduler edits serially and retains completed worker worktrees.
    g.allowed(liveTasks.every(name => completed.has(name.toUpperCase())), "Sequential dispatch requires previous worker handoff");
    fs.mkdirSync(workers, {recursive:true});
    g.checkPath(path.dirname(root), path.basename(workers));
    g.git(root, "-c", "core.hooksPath=" + (process.platform === "win32" ? "NUL" : "/dev/null"),
      "worktree", "add", "-b", task.branch, worker, base);
    return {status:"IMPLEMENTATION_PENDING", worker, ...g.inspectTask(worker, task, {integration:base})};
  }
  g.allowed(path.resolve(process.cwd()) === worker || cmd === "integrate", "Invoke from the worker's actual cwd");
  const common = folder => g.git(folder, "rev-parse", "--path-format=absolute", "--git-common-dir").trim();
  g.allowed(common(root) === common(worker), "Worker belongs to a different Git repository");
  const inspected = g.inspectTask(worker, task, {integration:base});
  if (cmd === "inspect") return inspected;
  const externalCheck = (id, candidate) => {
    const name = task.id + "." + candidate + "." + id + ".evidence.json";
    g.checkPath(dir, name);
    if (!fs.existsSync(path.join(dir, name))) return {id,status:"BLOCKED"};
    const external = read(path.join(dir, name));
    const log = task.id + "." + candidate + "." + id + ".log";
    g.checkPath(dir, log);
    const file = path.join(dir, log);
    g.allowed(fs.statSync(file).size > 0 && fs.statSync(file).size <= 8 * 1024 * 1024, "Invalid external evidence size");
    const outputSha256 = g.digest(fs.readFileSync(file));
    g.allowed(external.id === id && external.candidate === candidate && external.reviewer === task.reviewer &&
      external.status === "PASS" && external.exit === 0 && external.outputSha256 === outputSha256 &&
      typeof external.command === "string" && external.command.trim() && typeof external.environment === "string" && external.environment.trim(),
      "Missing, stale or failed external check evidence");
    return {id,status:"PASS",exit:0,outputSha256};
  };
  const receiptPath = receiptFile(dir, task.id, inspected.candidate);
  if (cmd === "review") {
    const attestation = read(path.join(dir, task.id + ".attestation.json"));
    g.allowed(attestation.reviewer === task.reviewer && attestation.candidate === inspected.candidate &&
      attestation.accepted === true && typeof attestation.notes === "string" && attestation.notes.trim().length,
      "Independent exact-SHA acceptance required");
    const receipt = g.review(worker, task, {integration:base,key:signer,externalCheck});
    put(receiptPath, receipt);
    return {status:"REVIEWED", receipt:receiptPath};
  }
  const receipt = read(receiptPath);
  g.verifyReceipt(receipt, signer, {id:task.id, base, candidate:inspected.candidate,
    contract:g.digest(JSON.stringify(task))});
  g.requireClean(root);
  const checks = g.integrationCheck(worker, base, inspected.candidate, [receipt], ["repo-static"], {key:signer,externalCheck});
  g.allowed(g.head(root) === base, "Integration branch advanced while checks were running");
  const checkpoint = path.join(dir, task.id + "." + inspected.candidate + ".integration.json");
  // Write the intent first. Readiness ignores it until the candidate is in integration ancestry.
  if (fs.existsSync(checkpoint)) {
    const existing = read(checkpoint);
    g.allowed(existing.mac === g.signed(existing.body, signer).mac && existing.body.base === base &&
      existing.body.id === task.id && existing.body.candidate === inspected.candidate, "Conflicting integration checkpoint");
  } else {
    put(checkpoint, g.signed({id:task.id,status:"LOCAL_ONLY",base,candidate:inspected.candidate,checks}, signer));
  }
  g.git(root, "-c", "core.hooksPath=" + (process.platform === "win32" ? "NUL" : "/dev/null"),
    "merge", "--ff-only", inspected.candidate);
  g.allowed(g.head(root) === inspected.candidate, "Unexpected integration tip after fast-forward");
  return {status:"LOCAL_ONLY", candidate:inspected.candidate};
}

try { console.log(JSON.stringify(main(process.argv.slice(2)), null, 2)); }
catch (error) { console.error("BLOCKED " + error.message); process.exitCode = 1; }
