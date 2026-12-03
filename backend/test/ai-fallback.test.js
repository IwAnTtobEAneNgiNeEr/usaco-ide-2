"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const ai = require("../src/ai");
const settingsStore = require("../src/settingsStore");

function okResponse(content = "ok") {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
}

function rateLimitedResponse() {
  return new Response(JSON.stringify({ error: { message: "Too Many Requests" } }), {
    status: 429,
    headers: { "content-type": "application/json", "retry-after": "30" }
  });
}

test("AI switches immediately to an explicit fallback after a 429", async () => {
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body.model);
    return calls.length === 1 ? rateLimitedResponse() : okResponse("fallback ok");
  };

  try {
    const result = await ai.chat({
      settings: { apiKey: "test", baseUrl: "https://example.test/v1", model: "primary", fallbackModels: "backup" },
      messages: [{ role: "user", content: "ping" }],
      timeoutMs: 1000
    });
    assert.equal(result, "fallback ok");
    assert.deepEqual(calls, ["primary", "backup"]);
  } finally {
    global.fetch = originalFetch;
  }
});

test("AI infers provider fallbacks when Settings has none", async () => {
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body.model);
    return calls.length === 1 ? rateLimitedResponse() : okResponse("auto fallback ok");
  };

  try {
    const result = await ai.chat({
      settings: { apiKey: "test", baseUrl: "https://api.openai.com/v1", model: "gpt-4.1-mini", fallbackModels: "" },
      messages: [{ role: "user", content: "ping" }],
      timeoutMs: 1000
    });
    assert.equal(result, "auto fallback ok");
    assert.deepEqual(calls, ["gpt-4.1-mini", "gpt-4o-mini"]);
  } finally {
    global.fetch = originalFetch;
  }
});

test("AI infers Mercury model IDs for Inception Labs", async () => {
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body.model);
    return calls.length === 1 ? rateLimitedResponse() : okResponse("mercury fallback ok");
  };

  try {
    const result = await ai.chat({
      settings: { apiKey: "test", baseUrl: "https://platform.inceptionlabs.ai", model: "mercury-2.0", fallbackModels: "" },
      messages: [{ role: "user", content: "ping" }],
      timeoutMs: 1000
    });
    assert.equal(result, "mercury fallback ok");
    assert.deepEqual(calls, ["mercury-2.0", "mercury-2.5"]);
  } finally {
    global.fetch = originalFetch;
  }
});

test("Inception settings normalize to the official API endpoint and model id", async () => {
  const originalRead = require("../src/fileStore").readJson;
  require("../src/fileStore").readJson = async () => ({
    apiKey: "test",
    baseUrl: "https://platform.inceptionlabs.ai",
    model: "mercury-2.0",
    fallbackModels: ""
  });
  try {
    const settings = await settingsStore.getAiSettings();
    assert.equal(settings.baseUrl, "https://api.inceptionlabs.ai/v1");
    assert.equal(settings.model, "mercury-2");
    assert.equal(settingsStore.redactAi(settings).fallbackModels, "mercury-2.5, mercury-2");
  } finally {
    require("../src/fileStore").readJson = originalRead;
  }
});
