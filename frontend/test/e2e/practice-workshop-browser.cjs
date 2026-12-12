"use strict";
// Browser regression uses only synthetic data; neither compiler nor scenario executes C++.
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { resolveConfig, browserOptions } = require("./visual-e2e-config.cjs");
const root = path.resolve(__dirname, "../../..");
const compilerIdentity = require("../../../backend/src/compilerIdentity");
compilerIdentity.getCompilerIdentity = async () => ({digest:"synthetic", resolved:null, available:true});
const runCpp = require("../../../backend/src/runCpp");
for (const name of ["compileSource", "compileFiles", "compileProject", "compileStandalone", "runBinary"]) {
  runCpp[name] = async () => { throw new Error("C++ execution forbidden in browser fixture"); };
}
runCpp.checkCompiler = async () => ({available:true});
const judge = require("../../../backend/src/judgeService");
judge.compileAndJudge = async ({tests}) => ({verdict:"AC",compileOk:true,compile:{stderr:""},
  results:tests.map((item) => ({testId:item.id,status:"AC",actual:item.expected})),
  summary:{total:tests.length,passed:tests.length,failed:0,timeMs:0}});
const runtime = require("../../../backend/src/xuongRuntime");
const registry = require("../../../backend/src/xuongScenarioRegistry");
runtime.runScenario = async ({project,scenarioId,runId}) => {
  const passed = project.files.some((file) => file.content?.includes("synthetic learner edit") || file.source?.includes("synthetic learner edit"));
  return {type:"scenario-run",id:runId,projectId:project.id,scenarioId,
    sourceRevision:runtime.sourceRevision(project.files),status:"completed",durationMs:1,eventCount:0,
    diagnostics:[],_passed:passed,_actual:passed ? 1 : 0,_expected:1,_observable:null,_recipe:null,
    registryVersion:registry.REGISTRY_VERSION};
};
const ai = require("../../../backend/src/ai");
ai.chat = async () => JSON.stringify({analysis:{summary:"Lời giải hiện tại đã tìm được đường trên bản đồ.",concepts:["bfs"],constraints:["Chưa đi chéo"],evidenceRefs:[]},
  pathways:[{id:"maze-navigator",title:"Điều hướng kho linh hoạt",purpose:"Xây bộ điều hướng giúp nhân viên kho tìm đường tới vị trí cần lấy hàng.",
    context:"Nhân viên kho cần đổi tuyến ngay khi lối đi trong kho thay đổi.",application:"Thuật toán duyệt bản đồ để chọn tuyến ngắn tới điểm cần đến.",
    target:"cpp",seedId:"grid-pathfinder",deliverables:[],verification:"Compiler kiểm tra hành vi.",tasks:[],contractCriteria:[]}]});
const store = require("../../../backend/src/problemStore");
const {buildApp} = require("../../../backend/server");
(async () => {
  let browser, server;
  try {
    const problem = await store.createProblem({title:"Bài luyện tổng hợp",code:"int main() {}",statement:"Tìm đường trong kho",tests:[{input:"1",expected:"1"}]});
    server = http.createServer(buildApp());
    await new Promise((resolve) => server.listen(0,"127.0.0.1",resolve));
    const base = `http://127.0.0.1:${server.address().port}/`;
    const judged = await fetch(`${base}api/problems/${problem.id}/judge`, {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code:"int main() {}"})});
    assert.equal(judged.status,200); assert.equal((await judged.json()).completion.verified,true);
    const config = resolveConfig({...process.env,USACO_E2E_BASE_URL:base},root);
    const puppeteer = require(config.puppeteer);
    const options = browserOptions(config);
    assert.ok(!options.args.some((arg) => arg.includes("no-sandbox") || arg.includes("disable-setuid-sandbox")));
    browser = await puppeteer.launch(options);
    console.log("Browser:",await browser.version());
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      const url = request.url();
      if (url.startsWith(base) || url.startsWith("data:") || url.startsWith("blob:")) request.continue();
      else request.abort();
    });
    page.on("pageerror", (error) => console.error("Browser page error:",error.message));
    const shot = async (name) => page.screenshot({path:path.join(config.output,`${name}.png`)});
    await page.goto(base,{waitUntil:"networkidle2"});
    await page.evaluate(() => localStorage.setItem("usaco2.welcomed","1"));
    await page.reload({waitUntil:"networkidle2"});
    await shot("00-practice");
    await page.waitForSelector('#jh-chip-home',{visible:true});
    await page.click('#jh-chip-home');
    await page.waitForSelector('[data-action="open-xuong"]',{visible:true});
    await shot("01-home");
    await page.click('[data-action="open-xuong"]');
    await page.waitForSelector('[data-xg-start]',{visible:true});
    await page.click('[data-xg-start]');
    await page.waitForSelector('[data-xg-pick]',{visible:true});
    await page.click('[data-xg-pick]');
    await page.waitForSelector('input[name="xg-pathway"]',{visible:true});
    await page.click('input[name="xg-pathway"]');
    await shot("02-pathway");
    await store.setFile(problem.id,"statement","Tìm đường trong kho có lối đi mới");
    const responsePromise = page.waitForResponse((response) => response.url().includes("/api/xuong/sessions/") && response.url().endsWith("/select"));
    await page.click('[data-xg-cta]');
    const stale = await responsePromise;
    assert.equal(stale.status(),409); assert.equal((await stale.json()).error.code,"STALE_ORIGIN");
    await page.waitForFunction(() => { const button=document.querySelector('[data-xg-cta]'); return button && !button.disabled; });
    assert.equal(await page.$('[data-xg-reanalyze]'),null,"baseline: recovery control unexpectedly exists");
    await shot("03-stale-baseline");
    console.log("PASS browser baseline: stale session returns 409 and has no recovery control");
    await page.setViewport({width:390,height:844,deviceScaleFactor:1});
    await shot("04-stale-narrow");
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => { console.error(error); process.exitCode=1; });
