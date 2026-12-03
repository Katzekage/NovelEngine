const { _electron: electron } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

async function main() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "novel-engine-desktop-"));
  const realAI = process.env.NOVEL_ENGINE_REAL_AI === "1";
  let application;
  async function launch() {
    application = await electron.launch({ executablePath: require("electron"), args: [path.resolve("."), `--user-data-dir=${directory}`] });
    if (!realAI) await application.evaluate(() => {
      global.fetch = async (url, options) => {
        if (String(url).endsWith("/api/tags")) return new Response(JSON.stringify({ models: [{ name: "qwen3.5:4b" }] }));
        global.lastPrompt = JSON.parse(options.body).messages[1].content;
        return new Response(new ReadableStream({
          start(controller) {
            const encoder = new TextEncoder();
            controller.enqueue(encoder.encode('{"message":{"content":"The moon"},"done":false}\n'));
            const timer = setTimeout(() => {
              controller.enqueue(encoder.encode(global.failNext ? '{"error":"Test failure"}\n' : '{"message":{"content":" rose.\\nA shadow."},"done":false}\n{"done":true}\n'));
              global.failNext = false;
              controller.close();
            }, 500);
            options.signal.addEventListener("abort", () => {
              clearTimeout(timer);
              controller.error(new DOMException("Aborted", "AbortError"));
            }, { once: true });
          },
        }));
      };
    });
    return application.firstWindow();
  }
  try {
    let page = await launch();
    await page.getByText("Your Novel Library").waitFor();
    assert.equal(await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()), true);
    assert.equal(await page.getByText("Project control for your writing studio.").count(), 0);
    await page.getByRole("button", { name: "SETTINGS", exact: true }).click();
    for (const theme of ["white", "frost-light", "frost-dark", "frost-white", "dark"]) {
      await page.getByLabel("APPEARANCE").selectOption(theme);
      assert.equal(await page.locator(".app-shell").getAttribute("data-theme"), theme);
    }
    await page.getByLabel("APPEARANCE").selectOption("frost-light");
    await page.getByRole("button", { name: "EXIT FULL SCREEN", exact: true }).last().click();
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some((button) => button.textContent === "ENTER FULL SCREEN"));
    await page.getByRole("button", { name: "ENTER FULL SCREEN" }).click();
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some((button) => button.textContent === "EXIT FULL SCREEN"));
    await page.getByRole("button", { name: "Close settings" }).click();
    await page.bringToFront();
    await page.keyboard.press("F11");
    await page.getByRole("button", { name: "FULL SCREEN", exact: true }).waitFor();
    await page.keyboard.press("F11");
    await page.getByRole("button", { name: "EXIT FULL SCREEN", exact: true }).waitFor();
    const libraryPath = await page.evaluate(() => window.novelEngine.libraryPath());
    assert.equal(path.dirname(libraryPath).toLowerCase(), directory.toLowerCase(), "Test must use an isolated library");
    await page.getByRole("button", { name: "ADD NEW" }).click();
    await page.getByLabel("NOVEL TITLE").fill("Test novel");
    await page.getByLabel("SYNOPSIS").fill("A quiet mystery.");
    await page.getByRole("button", { name: "Mystery", exact: true }).click();
    await page.getByRole("button", { name: "CREATE NOVEL" }).click();
    await page.getByText("A quiet mystery.").waitFor();
    await page.getByRole("button", { name: "EDIT PROJECT" }).click();
    await page.getByLabel("NOVEL TITLE").fill("Edited novel");
    await page.getByRole("button", { name: "SAVE CHANGES" }).click();
    await page.getByRole("heading", { name: "Edited novel" }).waitFor();
    await page.getByRole("button", { name: "WRITE CHAPTER" }).click();
    await page.getByLabel("Chapter title").fill("First chapter");
    await page.locator(".tiptap").fill("Once upon a time.");
    await page.getByLabel("AUTHOR INTENT NOTE").fill("Remember the moon.");
    await page.getByRole("button", { name: "SAVE CHAPTER" }).click();
    await page.getByText("Saved", { exact: true }).waitFor();
    await page.getByText("Ollama connected").waitFor();
    await page.getByRole("button", { name: "WRITE NEXT PARTS" }).click();
    await page.getByText("Generating in your chapter...").waitFor();
    await page.getByText("Generating in your chapter...").waitFor({ state: "hidden", timeout: 120000 });
    const output = await page.locator(".tiptap").innerText();
    assert.notEqual(output, "Once upon a time.");
    if (!realAI) assert.match(output, /The moon rose/);

    if (!realAI) {
      await page.getByRole("button", { name: "rewrite", exact: true }).click();
      await page.locator(".tiptap").click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.getByRole("button", { name: "REFINE PROSE" }).click();
      await page.locator(".tiptap mark").waitFor();
      await page.getByText("Generating in your chapter...").waitFor({ state: "hidden" });
      assert.equal(await page.locator(".tiptap mark").count(), 0, "Temporary highlight must be cleared");
      const rewriteHtml = await page.locator(".tiptap").innerHTML();
      assert.equal(await page.locator(".tiptap").innerText(), "The moon rose.\nA shadow.", `Unexpected rewrite markup: ${rewriteHtml}`);
      for (const [button, expected] of [["FORMAT & SPACE SELECTION", "Format the selected text"], ["APPLY TO SELECTION", "Change to past tense"]]) {
        if (button === "APPLY TO SELECTION") await page.getByLabel("Custom instruction").fill(expected);
        await page.locator(".tiptap").click();
        await page.keyboard.press("ControlOrMeta+A");
        await page.getByRole("button", { name: button }).click();
        await page.getByText("Generating in your chapter...").waitFor({ state: "hidden" });
        assert.match(await application.evaluate(() => global.lastPrompt), new RegExp(expected));
      }
      await page.getByRole("button", { name: "translate", exact: true }).click();
      await page.getByLabel("OUTPUT LANGUAGE").selectOption("Spanish");
      await page.locator(".tiptap").click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.getByRole("button", { name: "TRANSLATE HIGHLIGHTED TEXT" }).click();
      await page.getByText("Generating in your chapter...").waitFor({ state: "hidden" });
      assert.match(await application.evaluate(() => global.lastPrompt), /Translate the selected text into Spanish/);
      await page.getByRole("button", { name: "rewrite", exact: true }).click();
      await page.locator(".tiptap").click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.getByRole("button", { name: "Bold", exact: true }).click();
      const beforeFailure = await page.locator(".tiptap").innerHTML();
      assert.match(beforeFailure, /<strong>/, "The original selection should have formatting to restore");
      await page.locator(".tiptap").click();
      await page.keyboard.press("ControlOrMeta+A");
      await application.evaluate(() => { global.failNext = true; });
      await page.getByRole("button", { name: "REFINE PROSE" }).click();
      await page.getByRole("alert").getByText(/original chapter was restored/).waitFor();
      assert.equal(await page.locator(".tiptap").innerHTML(), beforeFailure);
      await page.getByRole("button", { name: "Dismiss error" }).click();
      await page.locator(".tiptap").click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.getByRole("button", { name: "REFINE PROSE" }).click();
      await page.locator(".tiptap mark").waitFor();
      await page.getByRole("button", { name: "STOP & RESTORE" }).click();
      await page.getByRole("alert").getByText(/original chapter was restored/).waitFor();
      assert.equal(await page.locator(".tiptap").innerHTML(), beforeFailure);
    }

    await page.getByRole("button", { name: "SAVE CHAPTER" }).click();
    await page.getByText("Saved", { exact: true }).waitFor();
    const savedText = await page.locator(".tiptap").innerText();
    await page.getByLabel("Chapter title").fill("Unsaved reader test");
    await page.evaluate(() => { window.confirm = () => false; });
    await page.getByRole("button", { name: "READ", exact: true }).click();
    assert.equal(await page.getByLabel("Chapter title").inputValue(), "Unsaved reader test");
    await page.getByLabel("Chapter title").fill("First chapter");
    await page.getByRole("button", { name: "READ", exact: true }).click();
    assert.equal(await page.locator(".reader-content").innerText(), savedText);
    assert.equal(await page.locator(".reader-content").getAttribute("contenteditable"), "false");
    assert.equal(await page.getByRole("button", { name: "← PREVIOUS CHAPTER" }).isDisabled(), true);
    assert.equal(await page.getByRole("button", { name: "NEXT CHAPTER →" }).isDisabled(), true);
    await page.getByRole("button", { name: "← Edited novel" }).click();
    await page.getByRole("button", { name: "NEW CHAPTER" }).click();
    await page.getByLabel("Chapter title").fill("Second chapter");
    await page.locator(".tiptap").fill("Another chapter.");
    await page.getByRole("button", { name: "SAVE CHAPTER" }).click();
    await page.getByText("Saved", { exact: true }).waitFor();
    await page.getByRole("button", { name: "READ", exact: true }).click();
    await page.getByRole("button", { name: "← PREVIOUS CHAPTER" }).click();
    assert.equal(await page.locator(".reader-content").innerText(), savedText);
    await page.getByRole("button", { name: "NEXT CHAPTER →" }).click();
    assert.equal(await page.locator(".reader-content").innerText(), "Another chapter.");
    await page.getByRole("button", { name: "← Edited novel" }).click();
    await application.close();
    page = await launch();
    await page.getByText("Your Novel Library").waitFor();
    assert.equal(await page.locator(".app-shell").getAttribute("data-theme"), "frost-light");
    await page.getByRole("button", { name: /Edited novel/ }).click();
    await page.getByRole("button", { name: /First chapter/ }).click();
    assert.equal(await page.locator(".tiptap").innerText(), savedText);
    assert.equal(await page.getByLabel("AUTHOR INTENT NOTE").inputValue(), "Remember the moon.");
    await page.getByLabel("Chapter title").fill("Unsaved");
    await page.evaluate(() => { window.confirm = () => false; });
    await page.getByRole("button", { name: /Edited novel/ }).click();
    assert.equal(await page.getByLabel("Chapter title").inputValue(), "Unsaved");
    await page.getByRole("button", { name: "SAVE CHAPTER" }).click();
    await page.getByText("Saved", { exact: true }).waitFor();
    await application.close(); application = undefined;
    console.log(`Desktop integration passed (${realAI ? "real Ollama" : "mock AI"}).`);
  } finally {
    if (application) await application.evaluate(({ app }) => app.exit(1)).catch(() => {});
    await fs.rm(directory, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
