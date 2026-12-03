# Novel Engine

An early local-first desktop writing prototype inspired by Obscurio. It includes a personal novel library, project metadata and local cover images, rich-text chapters, manually maintained chapter notes, and a streaming local AI assistant. It does not connect to Obscurio, import existing stories, publish stories, or include Obscurio's full-novel generator.

## Requirements

- Windows, macOS, or Linux, with Node.js and npm for this development prototype.
- [Ollama](https://ollama.com/download) running on the same computer.
- A model downloaded through Ollama. On a 16 GB laptop, start with the smaller model:

```powershell
ollama pull qwen3.5:4b
```

For the optional quality mode, download `qwen3.5:9b` as well. Model files, context and the application all use memory; speed and whether a model fits depend on the machine. Downloading models requires internet access; normal writing and local inference do not.

## Run

```powershell
npm install
npm run desktop
```

The desktop command builds the application and starts Electron. Start Ollama first; the assistant panel displays connection and installation instructions. The application talks only to `127.0.0.1:11434` for inference and does not send prompts to a cloud model. The optional download link opens the Ollama website in your browser.

Create a project with an optional local PNG, JPEG, or WebP cover (up to 2 MB), synopsis, genres, tags, and content warnings. Select a chapter and use **Save chapter** to persist edits. The app warns before switching away from unsaved edits.

The app starts in full screen. Use **Exit full screen** in the top bar or press **F11** to toggle it. Open **Settings** to choose Dark, White, Frost light, Frost dark, or Frost white; your theme is saved locally and applies to the whole app. Open a story's **Read story** button for a read-only chapter view with previous/next navigation, or use **Read** in the chapter editor. Save your changes before leaving the editor for reading mode.

The assistant streams directly into the editor. Continue writes at the cursor; refine, custom edit, formatting, and translation require selected text and show a temporary green highlight during generation. Stopping or a generation error restores the chapter to its state before the operation. Earlier chapter notes and recent chapter text are included in prompts; this is manual context, not Obscurio's automatic structured memory. Local model output and speed can differ from Obscurio's cloud AI.

The library is stored in Electron's user-data folder as `library.json` (its exact path appears on the library screen). Back up this file while the app is closed; deleting the app's user data deletes the library. There is no account or automatic cloud backup.

## Development

```powershell
npm test
npm run build
npm run test:desktop
```

The desktop integration test mocks Ollama inside the test process and uses a separate temporary library.

To run the same integration test against a real Ollama server with the fast model installed, use:

```powershell
$env:NOVEL_ENGINE_REAL_AI = "1"
npm run test:desktop
Remove-Item Env:\NOVEL_ENGINE_REAL_AI
```

With Ollama running and the fast model downloaded, `npm run benchmark` measures first-text latency and generation speed for one short sample. Run it twice to compare cold and warm starts; results depend on hardware, context length, and other running software.

## Windows executable

On Windows, run `npm run package:windows` to build a standalone portable executable for ARM64 Windows (including Snapdragon laptops) in `release/`. Double-click the resulting `NovelEngine-<version>-arm64.exe` to open it; Node.js is not needed to run it. The executable is unsigned, so Windows may display a security warning. It uses the same local `novel-engine` user-data folder as the development app, so existing stories remain available.

The executable does **not** bundle Ollama or the model. Install and start Ollama and download `qwen3.5:4b` separately to use the AI. The build targets ARM64, not Intel/AMD x64, and has not been tested for distribution on other machines.
