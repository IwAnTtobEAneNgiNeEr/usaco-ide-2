"use strict";
require("./_isolate-workspace");

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const problemStore = require("../src/problemStore");
const compilerIdentity = require("../src/compilerIdentity");
const originalCompilerIdentity = compilerIdentity.getCompilerIdentity;
compilerIdentity.getCompilerIdentity = async () => ({ digest:"synthetic", resolved:null, available:true });
const judgeState = require("../src/judgeState");
const judgeService = require("../src/judgeService");
const workshop = require("../src/applicationProjectStore");
const runtime = require("../src/xuongRuntime");
const registry = require("../src/xuongScenarioRegistry");
const fileStore = require("../src/fileStore");
const { buildApp } = require("../server");

test("current accepted attempt remains bound through Workshop checks and evolve", async (t) => {
  const original = { judge: judgeService.compileAndJudge, run: runtime.runScenario };
  t.after(() => {
    compilerIdentity.getCompilerIdentity = originalCompilerIdentity;
    judgeService.compileAndJudge = original.judge;
    runtime.runScenario = original.run;
  });
  judgeService.compileAndJudge = async ({ tests }) => ({
    verdict:"AC", compileOk:true, compile:{ stderr:"" },
    results:tests.map((item) => ({testId:item.id,status:"AC",actual:item.expected})),
    summary:{total:tests.length,passed:tests.length,failed:0,timeMs:0},
  });
  let passed = false;
  runtime.runScenario = async ({ project, scenarioId, runId }) => ({
    type:"scenario-run", id:runId, projectId:project.id, scenarioId,
    sourceRevision:runtime.sourceRevision(project.files), status:"completed", durationMs:1,
    eventCount:0, diagnostics:[], _passed:passed, _actual:passed ? 1 : 0, _expected:1,
    _observable:null, _recipe:null, registryVersion:registry.REGISTRY_VERSION,
  });
  const problem = await problemStore.createProblem({title:"Synthetic Practice",code:"int main() {}",
    statement:"Tìm đường trong kho",tests:[{input:"1",expected:"1"}]});
  t.after(() => problemStore.deleteProblem(problem.id));
  const server = http.createServer(buildApp());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/problems/${problem.id}/judge`, {
    method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({code:"int main() {}"}),
  });
  assert.equal(response.status, 200);
  const judged = await response.json();
  assert.equal(judged.completion.verified, true);
  const provider = async () => ({
    analysis:{summary:"Lời giải hiện tại đã tìm được đường trên bản đồ.",concepts:["bfs"],constraints:["Chưa đi chéo"],evidenceRefs:[]},
    pathways:[{id:"maze-navigator",title:"Điều hướng kho linh hoạt",
      purpose:"Xây bộ điều hướng giúp nhân viên kho tìm đường tới vị trí cần lấy hàng.",
      context:"Nhân viên kho cần đổi tuyến ngay khi lối đi trong kho thay đổi.",
      application:"Thuật toán duyệt bản đồ để chọn tuyến ngắn tới điểm cần đến.",
      target:"cpp",seedId:"grid-pathfinder",deliverables:[],verification:"Compiler kiểm tra hành vi.",tasks:[],contractCriteria:[]}],
  });
  const session = await workshop.createAnalysisSession({problemId:problem.id},{provider});
  assert.equal(session.origin.attemptId, judged.evidence.runId);
  assert.equal(session.origin.judgeFingerprint, judged.judgeFingerprint);
  await problemStore.setFile(problem.id,"code","changed");
  await assert.rejects(workshop.selectPathway(session.id,session.pathways[0].id), {status:409});
  await problemStore.setFile(problem.id,"code","int main() {}");
  const writeText = fileStore.writeText;
  let entered;
  let release;
  let laterWriteStarted = false;
  const started = new Promise((resolve) => { entered = resolve; });
  const pause = new Promise((resolve) => { release = resolve; });
  fileStore.writeText = async (file, content) => {
    if (String(file).includes("xuong") && String(file).includes("files")) {
      entered();
      await pause;
    }
    if (content === "edited during publication") laterWriteStarted = true;
    return writeText(file, content);
  };
  let project;
  try {
    const selecting = workshop.selectPathway(session.id,session.pathways[0].id);
    let timer;
    try {
      await Promise.race([started, selecting.then(() => {
        throw new Error("Selection completed before the publication pause");
      }), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Selection did not reach publication")), 5000);
      })]);
    } finally {
      clearTimeout(timer);
    }
    const editing = problemStore.setFile(problem.id,"code","edited during publication");
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(laterWriteStarted,false);
    release();
    ({project} = await selecting);
    await editing;
    assert.equal(laterWriteStarted,true);
  } finally {
    release();
    fileStore.writeText = writeText;
  }
  assert.equal(project.origin.attemptId, judged.evidence.runId);
  const scenarioId = session.pathways[0].scenarioId;
  const fail = await workshop.runProjectScenario(project.id,{scenarioId});
  assert.equal((await workshop.checkProjectRun(project.id,fail.run.id)).evidence[0].outcome,"fail");
  const file = project.files.find((item) => item.editable);
  project = await workshop.saveProjectFile(project.id,file.path,file.source + "\n// learner edit",file.contentHash);
  passed = true;
  const pass = await workshop.runProjectScenario(project.id,{scenarioId});
  assert.equal((await workshop.checkProjectRun(project.id,pass.run.id)).project.requirements[0].state,"met");
  const evolved = await workshop.evolveProject(project.id,{});
  assert.equal(evolved.requirements.length,2);
  assert.equal(evolved.origin.attemptId, judged.evidence.runId);
});
