"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { resolveConfig, browserOptions } = require("./visual-e2e-config.cjs");

const base = "http://127.0.0.1:5050/";
const root = path.resolve(__dirname, "../../..");
const solution = "#include <iostream>\nint main() { int a, b; std::cin >> a >> b; std::cout << a + b << '\\n'; }\n";
const wrong = solution.replace("a + b", "a - b");
const invalid = solution.replace("int main()", "int main(");
const config = resolveConfig({ ...process.env, USACO_E2E_BASE_URL: base }, root);

let server;
async function start() {
  assert.equal(process.env.USACO_IDE_HOST, "127.0.0.1");
  assert.equal(process.env.USACO_COMPANION_PORT, "0");
  assert.ok(process.env.USACO_IDE_USER_DATA_DIR);
  server = spawn(process.execPath, ["backend/server.js"], {
    cwd: root,
    env: { ...process.env, USACO_IDE_PORT: "5050" },
    stdio: ["ignore", "inherit", "inherit"]
  });
  for (let i = 0; i < 100; i += 1) {
    if (server.exitCode !== null) throw new Error("Application server exited");
    const response = await fetch(base + "api/health").catch(() => null);
    if (response?.ok) {
      const { compiler } = await response.json();
      assert.equal(compiler.available, true);
      console.log("Compiler:", compiler.version);
      return;
    }
    await delay(100);
  }
  throw new Error("Application server did not start");
}

async function stop() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const done = once(server, "exit");
  server.kill();
  await done;
}

async function setField(page, selector, value) {
  await page.$eval(selector, (el, value) => {
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

async function setCode(page, source) {
  await page.click(".cm-content");
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.sendCharacter(source);
  await page.waitForFunction(source => document.querySelector("#code-editor").value === source, {}, source);
}

async function operation(page, kind, verdict) {
  const response = page.waitForResponse(r => r.url().endsWith("/" + kind) && r.request().method() === "POST");
  await page.click("#btn-" + kind);
  const received = await response;
  assert.equal(received.status(), 200);
  const result = await received.json();
  assert.equal(result.verdict, verdict);
  await page.waitForFunction(verdict => document.querySelector("#output-verdict").textContent === verdict, {}, verdict);
  await page.waitForSelector("#btn-" + kind + ":not(.btn-stop)");
  return result;
}

(async () => {
  let browser;
  try {
    await start();
    const options = browserOptions(config);
    assert.ok(!options.args.some(arg => /no-sandbox|disable-setuid-sandbox/.test(arg)));
    browser = await require(config.puppeteer).launch(options);
    console.log("Browser:", await browser.version());
    const page = await browser.newPage();
    const aiCalls = [];
    const outsideRequests = [];
    let failInputSave = false;
    let runs = 0;
    await page.setRequestInterception(true);
    page.on("request", request => {
      if (request.url().startsWith(base + "api/ai/") && request.method() === "POST") aiCalls.push(request.url());
      if (request.method() === "POST" && request.url().endsWith("/run")) runs += 1;
      if (failInputSave && request.method() === "PUT" && request.url().endsWith("/input")) {
        request.respond({ status: 503, contentType: "application/json", body: '{"error":"Synthetic save failure"}' });
        return;
      }
      if (request.url().startsWith(base) || /^(data|blob):/.test(request.url())) request.continue();
      else { outsideRequests.push(request.url()); request.abort(); }
    });
    const shot = name => page.screenshot({ path: path.join(config.output, "personal-" + name + ".png") });

    await page.evaluateOnNewDocument(() => {
      if (!localStorage.getItem("usaco-ui-language")) localStorage.setItem("usaco-ui-language", "en");
    });
    await page.goto(base, { waitUntil: "networkidle2" });
    await page.click("#welcome-start");
    await page.waitForSelector(".cm-content");
    await page.click('[data-mode="split"]');
    await page.waitForFunction(() => document.querySelector("#statement-rendered").textContent.includes("Tổng hai số"));
    await setCode(page, solution);
    await setField(page, "#io-input", "7 9\n");
    await setField(page, "#io-expected", "16\n");
    const run = await operation(page, "run", "AC");
    assert.equal(run.stdout, "16\n");
    assert.equal(run.completion.verified, false);
    console.log("PASS Run: custom input produced 16 using g++");

    const accepted = await operation(page, "judge", "AC");
    assert.equal(accepted.completion.verified, true);
    assert.equal(accepted.results.length, 3);
    assert.ok(accepted.results.every(row => row.name && Number.isFinite(row.timeMs)));
    await shot("accepted");
    await page.click('[data-tab="tests"]');
    await page.waitForSelector("#tests-list .tcard", { visible: true });
    assert.equal(await page.$$eval("#tests-list .tcard", entries => entries.length), 3);
    await setCode(page, wrong);
    assert.notEqual(await page.$eval("[data-truth-status]", el => el.dataset.truthStatus), "verified");
    const rejected = await operation(page, "judge", "WA");
    assert.ok(rejected.results.some(row => row.status === "WA" && row.expected !== row.actual));
    await page.waitForSelector("#diff-section:not(.hidden)");
    const inputHeights = await page.$$eval("#io-input, #io-expected", fields => fields.map(field => field.clientHeight));
    assert.ok(inputHeights.every(height => height >= 48), `Input controls shrank after WA: ${inputHeights.join(", ")}`);
    await shot("wrong-answer");

    await setCode(page, invalid);
    const diagnostics = await operation(page, "judge", "CE");
    assert.match(diagnostics.compile.stderr, /error:/);
    assert.match(await page.$eval("#output-stderr", el => el.textContent), /error:/);
    await shot("compile-error");
    console.log("PASS Judge: full AC, WA and diff, CE with g++ diagnostics");

    await stop();
    await start();
    await page.reload({ waitUntil: "networkidle2" });
    await page.waitForFunction(source => document.querySelector("#code-editor").value === source, {}, invalid);
    await page.click('[data-tab="history"]');
    await page.waitForSelector("#history-list [data-i]");
    const verdicts = await page.$$eval("#history-list .vbadge", entries => entries.map(entry => entry.textContent.trim()));
    assert.deepEqual(verdicts, ["CE", "WA", "AC", "AC"]);
    await page.locator("#history-list [data-i]").filter(item => item.querySelector(".vbadge").textContent === "CE").click();
    await page.waitForFunction(() => document.querySelector("#history-detail").textContent.includes("error:"));
    await shot("history-restart");
    failInputSave = true;
    const runsBeforeFailure = runs;
    await setCode(page, solution);
    await page.click('[data-tab="run"]');
    await setField(page, "#io-input", "8 9\n");
    await setField(page, "#io-expected", "17\n");
    await page.click("#btn-run");
    await page.waitForFunction(() => document.querySelector("#output-verdict").textContent === "SAVE FAILED");
    assert.equal(runs, runsBeforeFailure, "Run must not silently use the previously saved input");
    failInputSave = false;
    const retry = await operation(page, "run", "AC");
    assert.equal(retry.stdout, "17\n");
    console.log("PASS save failure: no execution with stale input and retry uses the new input");

    assert.deepEqual(aiCalls, []);
    assert.deepEqual(outsideRequests, []);
    console.log("PASS restart: saved code, historical AC and CE with diagnostics, no AI execution");
  } finally {
    try { if (browser) await browser.close(); } finally { await stop(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
