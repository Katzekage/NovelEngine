const test = require("node:test");
const assert = require("node:assert/strict");
const { generate, getModels } = require("../electron/ai.cjs");

test("streams split UTF-8 and JSON lines, using local-only endpoint", async () => {
  const bytes = new TextEncoder().encode('{"message":{"content":"Hello "},"done":false}\n{"message":{"content":"🌙"},"done":false}\n{"done":true}\n');
  const moon = bytes.indexOf(0xf0);
  const chunks = [bytes.slice(0, moon + 2), bytes.slice(moon + 2, moon + 3), bytes.slice(moon + 3)];
  let output = "";
  const fetcher = async (url, options) => {
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    const body = JSON.parse(options.body);
    assert.equal(body.model, "qwen3.5:4b");
    assert.equal(body.think, false);
    return { ok: true, body: { async *[Symbol.asyncIterator]() { yield* chunks; } } };
  };
  await generate({ model: "qwen3.5:4b", prompt: "Write", onText: (text) => output += text, fetcher });
  assert.equal(output, "Hello 🌙");
});

test("reports incomplete streams, server errors, and invalid models", async () => {
  const fetcher = async () => ({ ok: true, body: { async *[Symbol.asyncIterator]() { yield new TextEncoder().encode('{"done":false}\n'); } } });
  await assert.rejects(generate({ model: "qwen3.5:4b", prompt: "Write", onText: () => {}, fetcher }), /before completing/);
  await assert.rejects(generate({ model: "other", prompt: "Write", onText: () => {}, fetcher }), /Unsupported/);
  await assert.rejects(generate({ model: "qwen3.5:4b", prompt: "Write", onText: () => {}, fetcher: async () => ({ ok: false, status: 404, json: async () => ({ error: "model missing" }) }) }), /model missing/);
});

test("reads installed models and rejects invalid responses", async () => {
  const models = await getModels(async () => ({ ok: true, json: async () => ({ models: [{ name: "qwen3.5:4b" }] }) }));
  assert.deepEqual(models, ["qwen3.5:4b"]);
  await assert.rejects(getModels(async () => ({ ok: true, json: async () => ({}) })), /invalid model list/);
});
