const { performance } = require("node:perf_hooks");

async function benchmark() {
  const start = performance.now();
  const response = await fetch("http://127.0.0.1:11434/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "qwen3.5:4b",
      stream: true,
      think: false,
      messages: [
        { role: "system", content: "You are a creative writing assistant. Follow the author's instructions, preserve continuity, and provide only the requested result." },
        { role: "user", content: "Write a short atmospheric opening scene: a courier discovers an abandoned lighthouse on a stormy coast." },
      ],
      options: { num_ctx: 4096, num_predict: 220, temperature: 0.8 },
    }),
  });
  if (!response.ok || !response.body) throw new Error(`Ollama returned HTTP ${response.status}: ${await response.text()}`);
  const decoder = new TextDecoder();
  let buffer = "";
  let firstToken;
  let result;
  function line(text) {
    if (!text.trim()) return;
    const data = JSON.parse(text);
    if (data.error) throw new Error(data.error);
    if (data.message?.content && firstToken === undefined) firstToken = performance.now() - start;
    if (data.done) result = data;
  }
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    lines.forEach(line);
  }
  buffer += decoder.decode();
  line(buffer);
  if (!result || firstToken === undefined || !result.eval_duration) throw new Error("Incomplete benchmark response.");
  console.log(`First text: ${(firstToken / 1000).toFixed(2)} s`);
  console.log(`Generation: ${(result.eval_count / (result.eval_duration / 1e9)).toFixed(1)} tokens/s (${result.eval_count} tokens)`);
  console.log(`Total time: ${((performance.now() - start) / 1000).toFixed(2)} s`);
}

benchmark().catch((error) => { console.error(`Benchmark failed: ${error.message}`); process.exitCode = 1; });
