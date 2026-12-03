const MODELS = ["qwen3.5:4b", "qwen3.5:9b"];
const URL = "http://127.0.0.1:11434";

async function getModels(fetcher = fetch) {
  const response = await fetcher(`${URL}/api/tags`, { signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status}.`);
  const data = await response.json();
  if (!Array.isArray(data.models)) throw new Error("Ollama returned an invalid model list.");
  return data.models.map((model) => model.name).filter((name) => typeof name === "string");
}

async function generate({ model, prompt, signal, onText, fetcher = fetch }) {
  if (!MODELS.includes(model)) throw new Error("Unsupported model.");
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 30000) {
    throw new Error("The prompt must be between 1 and 30,000 characters.");
  }
  const response = await fetcher(`${URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      think: false,
      messages: [
        { role: "system", content: "You are a creative writing assistant. Follow the author's instructions, preserve continuity, and provide only the requested result." },
        { role: "user", content: prompt },
      ],
      options: { num_ctx: 4096, temperature: 0.8 },
    }),
    signal,
  });
  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (typeof body.error === "string") detail = body.error;
    } catch { /* The response was not JSON. */ }
    throw new Error(`Ollama: ${detail}`);
  }
  if (!response.body) throw new Error("Ollama returned an empty stream.");

  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;
  function processLine(line) {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.error) throw new Error(`Ollama: ${event.error}`);
    if (typeof event.message?.content === "string") onText(event.message.content);
    if (event.done === true) completed = true;
  }
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) processLine(line);
  }
  buffer += decoder.decode();
  if (buffer.trim()) processLine(buffer);
  if (!completed) throw new Error("Ollama stopped before completing the response.");
}

module.exports = { MODELS, getModels, generate };
