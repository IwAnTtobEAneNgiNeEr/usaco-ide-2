"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const g = require("./guard.cjs");

const controller = path.resolve(__dirname, "../..");
const graph = require("../TASK_GRAPH.json");
function read(p) {
  g.checkPath(path.dirname(p), path.basename(p));
  const stat = fs.statSync(p);
  g.allowed(stat.isFile() && stat.size <= 128 * 1024, "Invalid JSON evidence file");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}
function put(p, value) {
  const temporary = path.join(path.dirname(p), "pending-" + crypto.randomUUID());
  const fd = fs.openSync(temporary, "wx", 0o600);
  try {
    try {
      fs.writeFileSync(fd, JSON.stringify(value, null, 2) + "\n");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    // Publish a complete receipt without replacing existing evidence.
    fs.linkSync(temporary, p);
  } finally {
    fs.unlinkSync(temporary);
  }
}
const config = require("../baseline.json");
let root, workers;

function identify() {
  const worktreeBlocks = g.git(controller, "worktree", "list", "--porcelain", "-z").split("\0\0");
  const integration = worktreeBlocks.map(block => block.split("\0")).filter(fields =>
    fields.includes("branch refs/heads/" + config.integrationBranch));
  g.allowed(integration.length === 1 && integration[0][0].startsWith("worktree "), "Expected one registered integration checkout");
  root = path.resolve(integration[0][0].slice(9));
  workers = path.join(path.dirname(root), "usaco-harness-worktrees");
  g.allowed(path.resolve(g.gitRoot(root)) === root &&
    g.branch(root) === config.integrationBranch &&
    g.git(root, "config", "--local", "--get", "remote.origin.url").trim() === g.ORIGIN,
    "Unexpected integration branch or repository");
  const base = g.head(root);
  g.assertBase(root, g.PRESERVED, base);
  return base;
}

function checkedPath(rel) {
  g.checkPath(path.dirname(root), path.join(path.basename(workers), rel));
  return path.join(workers, rel);
}

function privateDir(dir) {
  const approved = path.join(process.env.LOCALAPPDATA || "", "USACO-IDE-Campaign00-2026-12-03");
  g.allowed(path.resolve(dir) === approved, "Controller state must use the sandbox-denied location");
  g.allowed(path.isAbsolute(dir) && fs.realpathSync(dir) === path.resolve(dir), "Private state must be an existing canonical directory");
  const relative = path.relative(dir, root);
  const workerRelative = path.relative(dir, workers);
  const checks = [relative, workerRelative, path.relative(root, dir), path.relative(workers, dir)];
  g.allowed(checks.every(r => r.startsWith(".." + path.sep) || path.isAbsolute(r)), "Private state cannot overlap source or workers");
  return dir;
}

function key(dir) {
  g.checkPath(dir, "review.key");
  const file = path.join(dir, "review.key");
  g.allowed(fs.statSync(file).isFile() && fs.statSync(file).size === 32, "Invalid controller signing key");
  return fs.readFileSync(file);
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
    g.git(root, "cat-file", "-e", receipt.body.candidate + "^{commit}");
    if (g.containsCommit(root, receipt.body.candidate, base)) completed.add(receipt.body.id);
  }
  return completed;
}

function savedCheckpoints(dir, task, signer) {
  const names = fs.readdirSync(dir).filter(name => name.startsWith(task.id + ".") &&
    /^[A-Z0-9-]+\.[a-f0-9]{40}\.checkpoint\.json$/.test(name));
  g.allowed(names.length <= 128, "Too many worker checkpoints");
  return names.flatMap(name => {
    const {body, mac} = read(path.join(dir, name));
    g.allowed(body && mac === g.signed(body, signer).mac && body.id === task.id &&
      body.status === "CHECKPOINT_UNVERIFIED" && name === task.id + "." + body.candidate + ".checkpoint.json",
    "Unauthenticated worker checkpoint");
    return body.base === task.baseSha ? [body.candidate] : [];
  });
}

function main([cmd, ...args]) {
  const counts = {validate:0, ready:0, bind:1, prepare:3, inspect:2, resume:3, evidence:3, checkpoint:4, review:3, integrate:3, "verify-remote":1, "init-review":1};
  g.allowed(Object.hasOwn(counts, cmd) && (args.length === counts[cmd] || (cmd === "ready" && args.length === 1)), "Invalid command or argument count");
  const tasks = g.validateGraph(graph, p => read(path.join(__dirname, "..", p)));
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
      status:complete.has(t.id) ? "LOCAL_ONLY" :
        !t.dependencies.every(id => complete.has(id)) ? "WAITING_FOR_DEPENDENCIES" :
        fs.existsSync(checkedPath(t.worktree)) ? "USE_RESUME" : "READY_FOR_AUTHORIZATION",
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
  const bound = {...original, baseSha:task.baseSha};
  g.allowed(g.digest(JSON.stringify(task)) === g.digest(JSON.stringify(bound)), "Modified task contract");
  g.allowed(cmd === "resume" || task.baseSha === base, "Stale task contract; run resume to inspect preserved work");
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
  g.allowed(cmd !== "inspect" || path.resolve(process.cwd()) === worker, "Invoke inspect from the worker's actual cwd");
  const common = folder => g.git(folder, "rev-parse", "--path-format=absolute", "--git-common-dir").trim();
  g.allowed(common(root) === common(worker), "Worker belongs to a different Git repository");
  if (cmd === "inspect") return g.inspectTask(worker, task, {integration:base});
  const saved = savedCheckpoints(dir, task, signer);
  if (cmd === "resume") {
    const result = g.checkpointStatus(worker, task, {integration:base,saved});
    const integrated = checkpoints(dir, base, signer).has(task.id);
    return {...result, integration:base, integrated, requiredChecks:task.requiredChecks};
  }
  const completed = checkpoints(dir, base, signer);
  g.allowed(task.dependencies.every(id => completed.has(id)) && !completed.has(task.id),
    "Task dependencies must be integrated and task must remain pending");
  if (cmd === "checkpoint") {
    const expectedHead = args[3];
    g.allowed(g.SHA.test(expectedHead), "Use the full worker HEAD from resume");
    const result = g.saveCheckpoint(worker, task, {integration:base, saved, expectedHead});
    const file = path.join(dir, task.id + "." + result.candidate + ".checkpoint.json");
    if (!saved.includes(result.candidate)) put(file, g.signed({...result, id:task.id, base}, signer));
    return {...result, receipt:file};
  }
  const inspected = g.inspectTask(worker, task, {integration:base});
  g.allowed(saved.includes(inspected.candidate), "Save a controller checkpoint for this exact candidate before review");
  const externalCheck = (id, candidate) => {
    const executionFile = path.join(dir, task.id + "." + candidate + "." + id + ".execution.json");
    g.checkPath(dir, path.basename(executionFile));
    if (!fs.existsSync(executionFile)) return {id,status:"BLOCKED",reason:"Missing trusted controller execution receipt"};
    const name = task.id + "." + candidate + "." + id + ".evidence.json";
    g.checkPath(dir, name);
    if (!fs.existsSync(path.join(dir, name))) return {id,status:"BLOCKED",reason:"Missing exact-SHA runtime evidence"};
    const external = read(path.join(dir, name));
    const log = task.id + "." + candidate + "." + id + ".log";
    g.checkPath(dir, log);
    const file = path.join(dir, log);
    g.allowed(fs.statSync(file).size > 0 && fs.statSync(file).size <= 8 * 1024 * 1024, "Invalid external evidence size");
    const plan = read(path.join(dir, task.id + "." + candidate + "." + id + ".plan.json"));
    return g.verifyExternalCheck(external, plan, fs.readFileSync(file),
      {id, candidate, reviewer:task.reviewer}, signer, read(executionFile));
  };
  if (cmd === "evidence") {
    g.requireClean(worker);
    const checks = task.requiredChecks.map(id => g.executeCheck(worker, id, {externalCheck}));
    return {candidate:inspected.candidate, status:checks.every(check => check.status === "PASS") ? "CHECKS_PASS" : "BLOCKED", checks};
  }
  const receiptPath = receiptFile(dir, task.id, inspected.candidate);
  const attestation = path.join(dir, task.id + ".attestation.json");
  g.allowed(fs.existsSync(attestation), "Missing independent exact-SHA acceptance attestation");
  g.verifyAcceptance(read(attestation), task, inspected.candidate);
  if (cmd === "review") {
    const receipt = g.review(worker, task, {integration:base,key:signer,externalCheck});
    if (fs.existsSync(receiptPath)) {
      g.allowed(JSON.stringify(read(receiptPath)) === JSON.stringify(receipt), "Conflicting review receipt");
    } else put(receiptPath, receipt);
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

try {
  const result = main(process.argv.slice(2));
  console.log(JSON.stringify(result, null, 2));
  if (process.argv[2] === "evidence" && result.status !== "CHECKS_PASS") process.exitCode = 1;
}
catch (error) { console.error("BLOCKED " + error.message); process.exitCode = 1; }
