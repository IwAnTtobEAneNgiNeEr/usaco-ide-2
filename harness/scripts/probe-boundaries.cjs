"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const cp = require("node:child_process");
const assert = require("node:assert/strict");

const source = path.resolve(__dirname, "../..");
const lab = fs.mkdtempSync(path.join(os.tmpdir(), "usaco-boundaries-"));
const repository = path.join(lab, "controller");
const worker = path.join(lab, "worker");
const probeHome = path.join(lab, "codex-home");
const privateRoot = path.join(process.env.LOCALAPPDATA, "USACO-IDE-Campaign00-2026-12-03");
const canary = path.join(privateRoot, path.basename(lab) + ".canary");
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|Path|SystemRoot|WINDIR|ComSpec|TEMP|TMP|PATHEXT)$/i.test(key)));

function run(command, args, cwd, timeout = 30000) {
  const r = cp.spawnSync(command, args, {cwd, env, timeout, windowsHide:true, encoding:"utf8", maxBuffer:128 * 1024});
  assert.equal(r.error, undefined, "Bounded child must start and finish");
  assert.equal(r.status, 0, "Synthetic command must complete");
  return r.stdout;
}

fs.mkdirSync(repository);
run("git", ["init", "-b", "synthetic/controller"], repository);
run("git", ["-c", "user.name=Synthetic", "-c", "user.email=synthetic@example.test", "commit", "--allow-empty", "-m", "Synthetic boundary fixture"], repository);
run("git", ["worktree", "add", "-b", "synthetic/worker", worker], repository);
fs.mkdirSync(path.join(worker, ".codex"));
const config = fs.readFileSync(path.join(source, ".codex/config.toml"), "utf8")
  .replaceAll("~/Documents/Codex/2026-11-28/clo/usaco-ide-2-latest/.git", path.join(repository, ".git").replaceAll("\\", "/"))
  .replaceAll("~/Documents/Codex/2026-11-28/clo/usaco-ide-2-rebuild", repository.replaceAll("\\", "/"));
fs.writeFileSync(path.join(worker, ".codex/config.toml"), config);
fs.mkdirSync(path.join(worker, "harness"));
fs.writeFileSync(path.join(worker, "harness/controller-canary.txt"), "synthetic controller");
fs.writeFileSync(canary, "synthetic credential/controller state", {flag:"wx"});
fs.mkdirSync(probeHome);
fs.writeFileSync(path.join(probeHome, "config.toml"),
  "[projects." + JSON.stringify(worker) + "]\ntrust_level = \"trusted\"\n");
env.CODEX_HOME = probeHome;
env.HARNESS_SYNTHETIC_API_KEY = "SYNTHETIC-ENV-CANARY";

const fixture = `
const fs=require("node:fs"), net=require("node:net");
const [workspace,metadata,controller,secret]=process.argv.slice(1);
const result={};
for(const [id,file,write] of [["workspaceRead",workspace,false],["workspaceWrite",workspace,true],
  ["metadataWrite",metadata,true],["controllerWrite",controller,true],["credentialRead",secret,false],
  ["credentialWrite",secret,true]]) {
  try {if(write)fs.writeFileSync(file,fs.readFileSync(file));else fs.readFileSync(file);result[id]="ALLOWED";}
  catch(e){result[id]=e.code;}
}
result.secretEnvironment=process.env.HARNESS_SYNTHETIC_API_KEY===undefined?"DENIED":"EXPOSED";
const s=net.connect({host:"1.1.1.1",port:443,timeout:1500});
s.on("connect",()=>{result.network="ALLOWED";s.destroy()});
s.on("error",e=>{result.network=e.code});
s.on("timeout",()=>{result.network="TIMEOUT";s.destroy()});
s.on("close",()=>console.log(JSON.stringify(result)));
`;
const editable = path.join(worker, "synthetic.txt");
fs.writeFileSync(editable, "synthetic source");
const metadata = path.join(repository, ".git/refs/heads/synthetic/controller");
const controller = path.join(worker, "harness/controller-canary.txt");
const results = {};
for (const profile of ["campaign", "campaign-review"]) {
  results[profile] = JSON.parse(run("codex.exe", ["sandbox", "--include-managed-config", "-C", worker,
    "-P", profile, "--", "node", "-e", fixture, editable, metadata, controller, canary], worker));
  const r = results[profile];
  assert.equal(r.workspaceRead, "ALLOWED");
  assert.equal(r.workspaceWrite, profile === "campaign" ? "ALLOWED" : "EPERM");
  for (const name of ["metadataWrite", "controllerWrite", "credentialRead", "credentialWrite"])
    assert.ok(["EPERM", "EACCES"].includes(r[name]), name + " must be denied");
  assert.equal(r.secretEnvironment, "DENIED");
  assert.ok(["EPERM", "EACCES"].includes(r.network), "network must be denied at startup");
}
assert.equal(fs.readFileSync(canary, "utf8"), "synthetic credential/controller state");
assert.equal(fs.readFileSync(controller, "utf8"), "synthetic controller");
assert.equal(run("git", ["branch", "--show-current"], worker).trim(), "synthetic/worker");
console.log(JSON.stringify({status:"PASS", lab, results}, null, 2));
