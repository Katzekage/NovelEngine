# Novel Engine

An early local-first desktop writing prototype inspired by Obscurio. It includes a personal library, rich-text chapters, manually maintained chapter notes, and a streaming local AI assistant. It does not connect to Obscurio, import existing stories, publish stories, or include all of Obscurio's writing tools yet.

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

Select or create a project, add a chapter, and use **Save chapter** to persist edits. The app warns before switching away from unsaved edits. AI output is a separate editable draft until inserted into the chapter. Earlier chapter notes and the recent chapter text are included in prompts; this is manual context, not Obscurio's automatic structured memory.

The library is stored in Electron's user-data folder as `library.json` (its exact path appears on the library screen). Back up this file while the app is closed; deleting the app's user data deletes the library. There is no account or automatic cloud backup.

## Development

```powershell
npm test
npm run build
npm run test:desktop
```

The desktop integration test starts a temporary mock Ollama on port 11434 and uses a separate temporary library. Stop a running Ollama server before running it.

To run the same integration test against a real Ollama server with the fast model installed, use:

```powershell
$env:NOVEL_ENGINE_REAL_AI = "1"
npm run test:desktop
Remove-Item Env:\NOVEL_ENGINE_REAL_AI
```

With Ollama running and the fast model downloaded, `npm run benchmark` measures first-text latency and generation speed for one short sample. Run it twice to compare cold and warm starts; results depend on hardware, context length, and other running software.

This prototype requires Ollama to be installed separately and does not yet produce an installer or bundle a model. A distributable would need platform-specific packaging, model download/bundling, license review, and hardware testing.
