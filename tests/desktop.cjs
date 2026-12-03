const { _electron: electron } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

async function main() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "novel-engine-desktop-"));
  const realAI = process.env.NOVEL_ENGINE_REAL_AI === "1";
  const server = http.createServer((request, response) => {
    if (request.url === "/api/tags") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ models: [{ name: "qwen3.5:4b" }] }));
    } else if (request.url === "/api/chat") {
      response.writeHead(200, { "Content-Type": "application/x-ndjson" });
      response.end('{"message":{"content":"The moon rose."},"done":false}\n{"done":true}\n');
    } else {
      response.writeHead(404);
      response.end();
    }
  });
  let application;
  try {
    if (!realAI) {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(11434, "127.0.0.1", resolve);
      });
    }
    application = await electron.launch({
      executablePath: require("electron"),
      args: [path.resolve("."), `--user-data-dir=${directory}`],
    });
    let page = await application.firstWindow();
    await page.getByText("A quieter place").waitFor();
    const libraryPath = await page.evaluate(() => window.novelEngine.libraryPath());
    assert.equal(path.dirname(libraryPath).toLowerCase(), directory.toLowerCase(), "Test must use an isolated library");

    await page.getByLabel("NEW PROJECT").fill("Test novel");
    await page.getByRole("button", { name: "Create project" }).click();
    await page.getByRole("button", { name: "New chapter" }).click();
    await page.getByLabel("Chapter title").fill("First chapter");
    await page.locator(".tiptap").fill("Once upon a time.");
    await page.getByLabel("CHAPTER MEMORY").fill("Remember the moon.");
    await page.getByRole("button", { name: "Save chapter" }).click();
    await page.getByText("Saved", { exact: true }).waitFor();
    await page.getByText("Ollama connected").waitFor();
    await page.getByLabel("AUTHOR INSTRUCTIONS").fill("Write one short sentence.");
    await page.getByRole("button", { name: "Generate locally" }).click();
    await page.getByLabel("AI RESPONSE").waitFor();
    await page.waitForFunction(
      () => document.querySelector("#ai-output")?.value && !document.querySelector("#ai-output")?.previousElementSibling?.textContent?.includes("GENERATING"),
      null,
      { timeout: 120000 }
    );
    const output = await page.getByLabel("AI RESPONSE").inputValue();
    assert.ok(output.trim(), "AI should generate text");
    if (!realAI) assert.equal(output, "The moon rose.");
    await page.getByRole("button", { name: "Insert at cursor" }).click();
    await page.getByRole("button", { name: "Save chapter" }).click();
    await page.getByText("Saved", { exact: true }).waitFor();

    await application.close();
    application = await electron.launch({
      executablePath: require("electron"),
      args: [path.resolve("."), `--user-data-dir=${directory}`],
    });
    page = await application.firstWindow();
    await page.getByRole("button", { name: /Test novel/ }).click();
    await page.getByRole("button", { name: /First chapter/ }).click();
    assert.ok((await page.locator(".tiptap").innerText()).includes(output.trim().slice(0, 20)));
    assert.equal(await page.getByLabel("CHAPTER MEMORY").inputValue(), "Remember the moon.");
    await page.getByLabel("Chapter title").fill("Unsaved");
    await page.evaluate(() => { window.confirm = () => false; });
    await page.locator('button[title="Add chapter"]').click();
    assert.equal(await page.getByLabel("Chapter title").inputValue(), "Unsaved");
    await page.getByRole("button", { name: "Save chapter" }).click();
    await page.getByText("Saved", { exact: true }).waitFor();
    await application.close();
    application = undefined;
    console.log(`Desktop integration passed (${realAI ? "real Ollama" : "mock AI"}): local library, editing, AI streaming, persistence, and unsaved guard.`);
  } finally {
    if (application) await application.evaluate(({ app }) => app.exit(1)).catch(() => {});
    if (server.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await fs.rm(directory, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
