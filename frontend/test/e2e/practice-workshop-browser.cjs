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
let analysisCalls = 0;
ai.chat = async ({messages} = {}) => {
  if ((messages || []).some((item) => item.role === "system" && item.content.includes("kiến trúc sư sản phẩm"))) analysisCalls += 1;
  return JSON.stringify({analysis:{summary:"Lời giải hiện tại đã tìm được đường trên bản đồ.",concepts:["bfs"],constraints:["Chưa đi chéo"],evidenceRefs:[]},
  pathways:[{id:"maze-navigator",title:analysisCalls > 1 ? "Điều hướng kho cập nhật" : "Điều hướng kho linh hoạt",purpose:"Xây bộ điều hướng giúp nhân viên kho tìm đường tới vị trí cần lấy hàng.",
    context:"Nhân viên kho cần đổi tuyến ngay khi lối đi trong kho thay đổi.",application:"Thuật toán duyệt bản đồ để chọn tuyến ngắn tới điểm cần đến.",
    target:"cpp",seedId:"grid-pathfinder",deliverables:[],verification:"Compiler kiểm tra hành vi.",tasks:[],contractCriteria:[]}]});
};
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
    await page.waitForSelector('#btn-judge:not([disabled])',{visible:true});
    const judgeResponse = page.waitForResponse((response) => response.url().endsWith('/judge') && response.request().method() === 'POST');
    await page.click('#btn-judge');
    assert.equal((await judgeResponse).status(),200);
    await page.waitForFunction(() => [...document.querySelectorAll('#verdict-rail .rail-chip')].some((button) => button.textContent.includes('Phát triển lời giải')));
    await shot("00-practice");
    const bridge = await page.$('#verdict-rail .rail-chip[data-chip="0"]');
    assert.match(await bridge.evaluate((button) => button.textContent),/Phát triển lời giải/);
    await bridge.click();
    await page.waitForSelector('input[name="xg-pathway"]',{visible:true});
    await page.click('input[name="xg-pathway"]');
    await shot("02-pathway");
    await store.setFile(problem.id,"statement","Tìm đường trong kho có lối đi mới");
    const responsePromise = page.waitForResponse((response) => response.url().includes("/api/xuong/sessions/") && response.url().endsWith("/select"));
    await page.click('[data-xg-cta]');
    const stale = await responsePromise;
    assert.equal(stale.status(),409); assert.equal((await stale.json()).error.code,"STALE_ORIGIN");
    await page.waitForSelector('[data-xg-reanalyze]',{visible:true});
    await shot("03-stale-recovery");
    await page.setViewport({width:390,height:844,deviceScaleFactor:1});
    await shot("04-recovery-narrow");
    const bounds = await page.$eval('.xg-sheet', (el) => ({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right}));
    assert.ok(bounds.left >= 0 && bounds.right <= 390,"recovery dialog fits narrow viewport");
    await page.setViewport({width:1600,height:940,deviceScaleFactor:1});
    const analysis = page.waitForResponse((response) => response.url().endsWith('/api/xuong/analyze') && response.request().method() === 'POST');
    await page.click('[data-xg-reanalyze]');
    const analysisResponse = await analysis;
    assert.equal(analysisResponse.status(),200,await analysisResponse.text());
    await page.waitForSelector('input[name="xg-pathway"]',{visible:true});
    await page.click('input[name="xg-pathway"]');
    const selected = page.waitForResponse((response) => response.url().endsWith('/select') && response.request().method() === 'POST');
    await page.click('[data-xg-cta]');
    const selectedResponse = await selected;
    assert.equal(selectedResponse.status(),200);
    const projectId = (await selectedResponse.json()).project.id;
    await page.waitForSelector('[data-provenance="reference"]',{visible:true});
    await shot("05-reference");
    await page.click('[data-xg-cta]');
    await page.waitForSelector('#aw-run',{visible:true});
    await shot("06-workshop");
    const activeEditor = '.aw-editor-host:not(.hidden) .cm-content';
    try { await page.waitForSelector(activeEditor,{visible:true,timeout:10000}); }
    catch (error) {
      console.error("Editor state:",await page.$eval('#aw-editor-stack', (el) => el.innerText));
      await shot("06-editor-error");
      throw error;
    }
    assert.equal(await page.$eval(activeEditor, (el) => el.isContentEditable), true);
    await page.click('.aw-file-tab.is-locked');
    await page.waitForSelector(activeEditor,{visible:true});
    assert.equal(await page.$eval(activeEditor, (el) => el.isContentEditable), false,"contract file must be read-only");
    await page.click('.aw-file-tab:not(.is-locked)');
    const run = () => page.waitForResponse((response) => response.url().endsWith('/run') && response.request().method() === 'POST');
    let response = run(); await page.click('#aw-run'); assert.equal((await response).status(),200);
    await page.locator('[data-xg-tab="checks"]').click();
    response = page.waitForResponse((item) => item.url().endsWith('/checks') && item.request().method() === 'POST');
    await page.click('[data-xg-checks]'); assert.equal((await response).status(),200);
    await page.waitForSelector('.xg-check[data-state="failing"]',{visible:true});
    await shot("07-check-fail");
    await page.click(activeEditor);
    await page.keyboard.down('Control'); await page.keyboard.press('End'); await page.keyboard.up('Control');
    await page.keyboard.type('\n// synthetic learner edit');
    response = page.waitForResponse((item) => item.url().includes('/files/') && item.request().method() === 'PUT');
    await page.click('#aw-save'); assert.equal((await response).status(),200);
    response = run(); await page.click('#aw-run'); assert.equal((await response).status(),200);
    await page.locator('[data-xg-tab="checks"]').click();
    response = page.waitForResponse((item) => item.url().endsWith('/checks') && item.request().method() === 'POST');
    await page.click('[data-xg-checks]'); assert.equal((await response).status(),200);
    await page.waitForSelector('[data-xg-evolve]',{visible:true});
    await shot("08-check-pass");
    response = page.waitForResponse((item) => item.url().endsWith('/evolve') && item.request().method() === 'POST');
    await page.click('[data-xg-evolve]'); assert.equal((await response).status(),200);
    await page.waitForFunction(() => document.querySelectorAll('[data-xg-scenario]').length >= 2);
    await shot("09-evolved");
    await page.setViewport({width:390,height:844,deviceScaleFactor:1});
    await shot("10-workshop-narrow");
    await page.setViewport({width:1600,height:940,deviceScaleFactor:1});
    await page.reload({waitUntil:"networkidle2"});
    await page.waitForSelector('#jh-chip-home',{visible:true});
    await page.click('#jh-chip-home');
    await page.waitForSelector('[data-action="open-xuong"]',{visible:true});
    await page.locator('[data-action="open-xuong"]').click();
    const projectCard = `[data-xg-project="${projectId}"]`;
    await page.waitForSelector(projectCard,{visible:true});
    await page.locator(projectCard).click();
    await page.waitForSelector('#aw-run',{visible:true});
    await page.waitForFunction(() => document.querySelectorAll('[data-xg-scenario]').length >= 2);
    const activeScenario = await page.$eval('[data-xg-scenario][aria-current="true"]', (el) => el.dataset.xgScenario);
    const newestScenario = await page.$$eval('[data-xg-scenario]', (els) => els.at(-1).dataset.xgScenario);
    assert.equal(activeScenario,newestScenario,"reload must select the current stage");
    const instructions = await page.$eval('.xg-steps', (el) => el.textContent);
    assert.match(instructions,/hai ô kề vuông góc/);
    assert.doesNotMatch(instructions,/thêm bốn tổ hợp chéo/);
    await shot("11-reloaded");
    console.log("PASS browser: Practice Judge, stale recovery, fail/edit/pass, evolve and reload with simulated execution");
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => { console.error(error); process.exitCode=1; });
