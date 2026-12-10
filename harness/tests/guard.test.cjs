"use strict";

const {test, before} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const {spawnSync} = require("node:child_process");
const g = require("../scripts/guard.cjs");
const schema = require("../schemas/task.json");

let lab, root, remote, base;
const key = crypto.randomBytes(32);
const git = (...args) => g.git(root, ...args);
const dump = (folder, p, s) => fs.writeFileSync(path.join(folder,p),s);
const define = (id, scope, deps = []) => ({
  id,role:"frontend",baseSha:base,branch:"codex/rebuild/"+id.toLowerCase(),worktree:id.toLowerCase(),
  dependencies:deps,writeScope:scope,goal:"Adjust synthetic fixture",acceptance:["Checks pass"],
  requiredChecks:["synthetic"],forbiddenActions:schema.forbiddenActions,delivery:"LOCAL_ONLY",reviewer:"verifier"
});
const options = () => ({integration:base,origin:remote,floor:base,fixture:true,key});
function worker(task) {
  const folder = path.join(lab,task.worktree);
  git("worktree","add","-b",task.branch,folder,base);
  return folder;
}
function commit(folder, ...names) {
  g.git(folder,"add","--",...names);
  g.git(folder,"commit","-m","Synthetic scoped edit");
  return g.head(folder);
}
before(() => {
  // Retain disposable evidence for inspection, with no teardown of user resources.
  lab = fs.mkdtempSync(path.join(os.tmpdir(),"campaign00-synthetic-"));
  root = path.join(lab,"integration");
  remote = path.join(lab,"remote.git");
  fs.mkdirSync(root);
  git("init","-b","rebuild/integration");
  git("config","user.name","Synthetic Harness");
  git("config","user.email","harness@example.test");
  git("init","--bare",remote);
  git("remote","add","origin",remote);
  dump(root,"a.txt","0\n");
  dump(root,"b.txt","0\n");
  dump(root,".gitignore","ignored.css\n");
  dump(root,"fixture.test.cjs",[
    'const {test} = require("node:test"); const assert = require("node:assert/strict"); const fs = require("node:fs");',
    'test("only one flag may be active", () => assert.ok(Number(fs.readFileSync("a.txt")) + Number(fs.readFileSync("b.txt")) <= 1));'
  ].join("\n"));
  base = commit(root,"a.txt","b.txt",".gitignore","fixture.test.cjs");
});

test("positive scoped worktree through commit, signed review, integration and local bare remote", () => {
  const task = define("POS",["a.txt"]);
  assert.equal(g.validate([task]).has(task.id),true);
  const folder = worker(task);
  assert.deepEqual(g.inspectTask(folder,task,options()).changed,[]);
  dump(folder,"a.txt","1\n");
  const candidate = commit(folder,"a.txt");
  const review = g.review(folder,task,options());
  assert.equal(g.verifyReceipt(review,key,{candidate}).status,"REVIEWED");
  assert.equal(g.integrationCheck(folder,base,candidate,[review],[],options())[0].status,"PASS");
  git("merge","--ff-only",candidate);
  assert.equal(g.head(root),candidate);
  // This is a synthetic local bare remote. No network is involved.
  git("push",remote,candidate+":refs/heads/rebuild/integration");
  g.requireRemote(root,remote,"refs/heads/rebuild/integration",candidate);
  assert.throws(() => g.requireRemote(root,remote,"refs/heads/rebuild/integration",base),/Remote SHA mismatch/);
  assert.throws(() => g.requireRemote(root,remote,"refs/heads/main",candidate),/Unsafe publication/);
});
test("reject schema errors, duplicate IDs, dangling edges, cycles and concurrent overlaps", () => {
  const a=define("A1",["frontend"]);
  const b=define("B1",["frontend/styles"]);
  assert.throws(() => g.validate([{...a,extra:true}]),/schema/);
  assert.throws(() => g.validate([a,a]),/duplicate/);
  assert.throws(() => g.validate([{...a,dependencies:["MISSING"]}]),/Missing dependency/);
  assert.throws(() => g.validate([{...a,dependencies:[b.id]},{...b,dependencies:[a.id]}]),/cycle/);
  assert.throws(() => g.validate([a,b]),/Overlapping/);
  assert.doesNotThrow(() => g.validate([a,{...b,dependencies:[a.id]}]));
});

test("the canonical task graph uses contract dependencies and rejects a second source", () => {
  const graph = require("../TASK_GRAPH.json");
  const readContract = p => require("../" + p);
  const tasks = g.validateGraph(graph, readContract);
  assert.deepEqual(tasks.get("TC-01").dependencies, ["B3"]);
  assert.throws(() => g.validateGraph({...graph, alignment:{tasks:[]}}, readContract), /canonical/);
  assert.throws(() => g.validateGraph(graph, () => tasks.get("B3")), /filename/);
});
test("reject unsafe Git, publication and protected baseline attributes", () => {
  const a=define("POLICY",["a.txt"]);
  assert.throws(() => g.validate([{...a, delivery:"FORCE_PUSH"}]),/publication/);
  assert.throws(() => g.validate([{...a, forbiddenActions:["worker-approval"]}]),/forbidden/);
  assert.throws(() => g.validate([{...a, writeScope:["harness"]}]),/Protected/);
  assert.throws(() => g.validate([{...a, branch:"main"}]),/branch/);
  assert.throws(() => g.assertBase(root,g.head(root),g.head(root),"0".repeat(40)),/Git check failed/);
});
test("reject malformed, stale or unrelated SHA and wrong working directory", () => {
  const a=define("STALE",["a.txt"]);
  const folder=worker(a);
  assert.throws(() => g.validate([{...a,baseSha:"bad"}]),/Incorrect exact/);
  assert.throws(() => g.inspectTask(folder,a,{...options(),integration:g.head(root)}),/Stale/);
  assert.throws(() => g.inspectTask(path.join(folder,".."),a,options()),/Git check failed|Wrong working/);
});
test("reject forgotten untracked CSS, staged deletion, rename and unstaged out-of-scope changes", () => {
  const a=define("SCOPE",["a.txt"]);
  const folder=worker(a);
  dump(folder,"new.css","html {}\n");
  assert.throws(() => g.inspectTask(folder,a,options()),/Outside scope: new.css/);
  fs.unlinkSync(path.join(folder,"new.css"));
  dump(folder,"b.txt","1\n");
  assert.throws(() => g.inspectTask(folder,a,options()),/Outside scope: b.txt/);
  dump(folder,"b.txt","0\n");
  g.git(folder,"rm","b.txt");
  assert.throws(() => g.inspectTask(folder,a,options()),/Outside scope: b.txt/);
  const r=define("RENAME",["a.txt"]);
  const renamed=worker(r);
  g.git(renamed,"mv","a.txt","b2.txt");
  assert.throws(() => g.inspectTask(renamed,r,options()),/Outside scope: b2.txt/);
});
test("reject overlooked ignored files and Windows traversal", () => {
  const a=define("IGNORED",["a.txt"]);
  const folder=worker(a);
  dump(folder,"ignored.css","html {}\n");
  assert.throws(() => g.inspectTask(folder,a,options()),/Ignored files/);
  for (const p of ["../a","x/../a","C:\\path","a.txt:stream","a/CON.css","a./x","a /x",".git/config","//network/p"]) {
    assert.throws(() => g.normalize(p),/unsafe/);
  }
});
test("reject a linked directory within the apparent scope", () => {
  const a=define("LINK",["linked"]);
  const folder=worker(a);
  fs.symlinkSync(root,path.join(folder,"linked"),process.platform==="win32"?"junction":"dir");
  assert.throws(() => g.inspectTask(folder,a,options()),/Link or junction/);
});
test("reject synthetic secret even if removed in later commit", () => {
  const a=define("SECRET",["a.txt"]);
  const folder=worker(a);
  dump(folder,"a.txt","ghp_"+"S".repeat(36));
  commit(folder,"a.txt");
  dump(folder,"a.txt","1\n");
  commit(folder,"a.txt");
  assert.throws(() => g.review(folder,a,options()),/Possible secret/);
});
test("reject failed and skipped evidence from actual runs", () => {
  for (const [id,content] of [["FAILED",'require("node:test")("synthetic", () => { throw Error("fixture"); });'],
      ["SKIPPED",'require("node:test").skip("synthetic", () => {});']]) {
    const a=define(id,["fixture.test.cjs"]);
    const folder=worker(a);
    dump(folder,"fixture.test.cjs",content);
    commit(folder,"fixture.test.cjs");
    assert.throws(() => g.review(folder,a,options()),/synthetic=FAIL/);
  }
});
test("reject fabricated DONE, tampered HMAC and stale genuine evidence", () => {
  const a=define("REVIEW",["a.txt"]);
  const folder=worker(a);
  dump(folder,"a.txt","1\n");
  const candidate=commit(folder,"a.txt");
  const reviewed=g.review(folder,a,options());
  assert.throws(() => g.verifyReceipt({body:{status:"DONE"},mac:"0".repeat(64)},key,{}),/Unauthenticated/);
  assert.throws(() => g.verifyReceipt({...reviewed,body:{...reviewed.body,status:"DONE"}},key,{}),/Unauthenticated/);
  assert.throws(() => g.verifyReceipt(reviewed,key,{candidate:base}),/Stale/);
  assert.equal(g.verifyReceipt(reviewed,key,{candidate}).candidate,candidate);
});
test("reject combined test failure after two individually passing branches", () => {
  const a=define("C1",["a.txt"]);
  const b=define("C2",["b.txt"]);
  g.validate([a,b]);
  const ar=worker(a), br=worker(b);
  dump(ar,"a.txt","1\n");
  const ac=commit(ar,"a.txt");
  dump(br,"b.txt","1\n");
  const bc=commit(br,"b.txt");
  const receipts=[g.review(ar,a,options()),g.review(br,b,options())];
  const combined=path.join(lab,"combined");
  git("worktree","add","-b","combined",combined,base);
  g.git(combined,"merge","--ff-only",ac);
  g.git(combined,"merge","--no-edit",bc);
  const before=g.head(root);
  assert.throws(() => g.integrationCheck(combined,base,g.head(combined),receipts,[],options()),/Combined required check\(s\): synthetic=FAIL/);
  assert.equal(g.head(root),before);
});

test("reject out-of-scope content even when reverted before HEAD", () => {
  const task=define("HISTORY",["a.txt"]);
  const folder=worker(task);
  dump(folder,"b.txt","temporary\n");
  commit(folder,"b.txt");
  dump(folder,"b.txt","0\n");
  dump(folder,"a.txt","1\n");
  commit(folder,"a.txt","b.txt");
  assert.throws(() => g.review(folder,task,options()),/Outside scope: b.txt/);
});
test("reject files concealed by assume-unchanged or skip-worktree flags", () => {
  const task=define("HIDDEN",["a.txt"]);
  const folder=worker(task);
  g.git(folder,"update-index","--assume-unchanged","b.txt");
  assert.throws(() => g.inspectTask(folder,task,options()),/Hidden index flags/);
  g.git(folder,"update-index","--no-assume-unchanged","b.txt");
  g.git(folder,"update-index","--skip-worktree","b.txt");
  assert.throws(() => g.inspectTask(folder,task,options()),/Hidden index flags/);
});

test("controller recovers a scoped handoff after staging or after committing without a receipt", () => {
  const task = define("HANDOFF", ["a.txt", "new.txt"]);
  const folder = worker(task);
  assert.equal(g.checkpointStatus(folder, task, options()).status, "IMPLEMENTATION_PENDING");
  dump(folder, "a.txt", "1\n");
  dump(folder, "new.txt", "new fixture\n");
  assert.equal(g.checkpointStatus(folder, task, options()).status, "UNCOMMITTED");
  assert.throws(() => g.review(folder, task, options()), /dirty/);
  g.git(folder, "add", "--", "a.txt"); // interruption after staging
  const interrupted = spawnSync(process.execPath, ["-e", [
    "const [guard, folder, task, options] = process.argv.slice(1);",
    "require(guard).saveCheckpoint(folder, JSON.parse(task), JSON.parse(options));",
    "process.exit(71); // Git ref updated, controller receipt not published"
  ].join("\n"), require.resolve("../scripts/guard.cjs"), folder, JSON.stringify(task),
  JSON.stringify({integration:base,origin:remote,floor:base,expectedHead:base})], {timeout:45000, encoding:"utf8"});
  assert.equal(interrupted.status, 71, interrupted.error?.message || interrupted.stderr);
  const candidate = g.head(folder);
  assert.notEqual(candidate, base);
  assert.equal(g.checkpointStatus(folder, task, options()).status, "COMMIT_FOUND");
  const result = g.saveCheckpoint(folder, task, {...options(), expectedHead:candidate});
  assert.equal(result.status, "CHECKPOINT_UNVERIFIED");
  assert.deepEqual(result.changed, ["a.txt", "new.txt"]);
  assert.equal(g.head(folder), result.candidate);
  assert.throws(() => g.saveCheckpoint(folder, task, {...options(), expectedHead:base}), /HEAD changed/);
  const resumed = g.saveCheckpoint(folder, task, {...options(), expectedHead:result.candidate});
  assert.deepEqual(resumed, result);
  assert.equal(g.checkpointStatus(folder, task, {...options(), saved:[result.candidate]}).status, "CHECKPOINT_UNVERIFIED");
  assert.equal(g.checkpointStatus(folder, task, {...options(), integration:g.head(root)}).status, "STALE_BASE");
  assert.throws(() => g.saveCheckpoint(folder, task, {...options(), integration:g.head(root), expectedHead:result.candidate}), /Stale/);
});

test("missing checkpoint commit and bad handoffs are reported without moving the worker ref", () => {
  const task = define("MISSING", ["a.txt"]);
  const folder = worker(task);
  const expected = {...options(), expectedHead:base};
  assert.throws(() => g.saveCheckpoint(folder, task, expected), /No changes/);
  dump(folder, "a.txt", "ghp_" + "S".repeat(36));
  assert.throws(() => g.saveCheckpoint(folder, task, expected), /Possible secret/);
  assert.equal(g.head(folder), base);
  assert.equal(g.git(folder, "diff", "--cached", "--name-only"), "");
  dump(folder, "a.txt", "staged\n");
  g.git(folder, "add", "--", "a.txt");
  dump(folder, "a.txt", "valid\n");
  assert.throws(() => g.saveCheckpoint(folder, task, expected), /Divergent staged/);
  g.git(folder, "rm", "--cached", "-f", "--", "a.txt");
  assert.throws(() => g.saveCheckpoint(folder, task, expected), /Divergent staged/);
  g.git(folder, "add", "--", "a.txt");
  const result = g.saveCheckpoint(folder, task, expected);
  g.git(folder, "update-ref", "HEAD", base, result.candidate); // simulate a lost branch update
  assert.equal(g.checkpointStatus(folder, task, {...options(), saved:[result.candidate]}).status, "MISSING_CHECKPOINT_COMMIT");
});

test("an empty net task diff cannot pass review", () => {
  const task = define("CANCELLED", ["a.txt"]);
  const folder = worker(task);
  dump(folder, "a.txt", "changed\n");
  commit(folder, "a.txt");
  dump(folder, "a.txt", "0\n");
  commit(folder, "a.txt");
  assert.throws(() => g.review(folder, task, options()), /no net changes/);
});

test("external evidence requires an approved plan and exact execution provenance", () => {
  const log=Buffer.from("# tests 2\n# pass 2\n# fail 0\n# skipped 0\n# cancelled 0\n# todo 0\n");
  const expected={id:"frontend-unit",candidate:base,reviewer:"verifier"};
  const body={...expected,command:["node","--test","fixture.test.cjs"],inventory:["fixture.test.cjs"],
    inventorySha256:g.digest(JSON.stringify(["fixture.test.cjs"])),environmentSha256:"a".repeat(64),
    workerSession:"worker-fixture",reviewerSession:"review-fixture",executor:"isolated-fixture",
    invocationId:"owned-process-1",expectedTests:2,format:"tap"};
  const plan=g.signed(body,key);
  const counts={tests:2,pass:2,fail:0,skipped:0,cancelled:0,todo:0};
  const evidence={...body,counts,status:"PASS",exit:0,outputSha256:g.digest(log)};
  const executionBody = {candidate:base,id:body.id,invocationId:body.invocationId,executor:body.executor,
    environmentSha256:body.environmentSha256,inventorySha256:body.inventorySha256,
    planSha256:g.digest(JSON.stringify(body)),outputSha256:evidence.outputSha256,
    exit:0,status:"PASS",method:"trusted-controller-execution"};
  const execution = g.signed(executionBody,key);
  assert.throws(() => g.verifyExternalCheck(evidence,plan,log,expected,key), /controller execution receipt/);
  assert.throws(() => g.verifyExternalCheck(evidence,plan,log,expected,key,{body:executionBody,mac:"0".repeat(64)}), /controller execution receipt/);
  for (const change of [{candidate:"0".repeat(40)},{invocationId:"replayed"},{environmentSha256:"c".repeat(64)},
    {planSha256:"d".repeat(64)},{outputSha256:"e".repeat(64)},{exit:1},{status:undefined}]) {
    assert.throws(() => g.verifyExternalCheck(evidence,plan,log,expected,key,g.signed({...executionBody,...change},key)),
      /controller execution receipt/);
  }
  assert.equal(g.verifyExternalCheck(evidence,plan,log,expected,key,execution).status,"PASS");
  for (const change of [
    {candidate:"0".repeat(40)},{command:["echo","PASS"]},{inventory:["other.test.cjs"]},
    {environmentSha256:"b".repeat(64)},{reviewerSession:"worker-fixture"},{executor:"unknown"},
    {invocationId:"other"},{exit:1},{counts:{...counts,skipped:1}}
  ]) assert.throws(() => g.verifyExternalCheck({...evidence,...change},plan,log,expected,key,execution));
  assert.throws(() => g.verifyExternalCheck(evidence,{body,mac:"0".repeat(64)},log,expected,key,execution),/Unapproved check plan/);
  const fake=Buffer.from("PASS");
  assert.throws(() => g.verifyExternalCheck({...evidence,outputSha256:g.digest(fake)},plan,fake,expected,key,execution),/TAP summary/);
  const duplicate=Buffer.concat([log,log]);
  assert.throws(() => g.verifyExternalCheck({...evidence,outputSha256:g.digest(duplicate)},plan,duplicate,expected,key,execution),/ambiguous/);
  const sameActor=g.signed({...body,reviewerSession:body.workerSession},key);
  assert.throws(() => g.verifyExternalCheck({...evidence,reviewerSession:body.workerSession},sameActor,log,expected,key,execution),/independent/);
});

test("an exact-SHA attestation must cover every contract criterion", () => {
  const task = {...define("ACCEPT",["a.txt"]), acceptance:["One", "Two"]};
  const attestation = {reviewer:"verifier",candidate:base,accepted:true,notes:"Synthetic review"};
  assert.throws(() => g.verifyAcceptance(attestation, task, base), /every criterion/);
  assert.throws(() => g.verifyAcceptance({...attestation,acceptedCriteria:["One"]}, task, base), /every criterion/);
  assert.doesNotThrow(() => g.verifyAcceptance({...attestation,acceptedCriteria:task.acceptance}, task, base));
});
