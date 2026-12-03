const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("node:path");
const { createStore } = require("./store.cjs");
const { getModels, generate } = require("./ai.cjs");

let mainWindow;
let store;
let activeGeneration;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: "#0c0b10",
    title: "Novel Engine",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url === "https://ollama.com/download") void shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
}

function handle(channel, callback) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame) {
      throw new Error("Unauthorized request.");
    }
    return callback(...args);
  });
}

app.whenReady().then(() => {
  store = createStore(app.getPath("userData"));
  handle("library:list", () => store.list());
  handle("library:createNovel", (title) => store.createNovel(title));
  handle("library:deleteNovel", (id) => store.deleteNovel(id));
  handle("library:createChapter", (novelId) => store.createChapter(novelId));
  handle("library:saveChapter", (novelId, chapterId, values) => store.saveChapter(novelId, chapterId, values));
  handle("library:deleteChapter", (novelId, chapterId) => store.deleteChapter(novelId, chapterId));
  handle("library:path", () => store.file);
  handle("ai:models", () => getModels());
  handle("ai:cancel", () => activeGeneration?.abort());
  handle("ai:generate", async ({ model, prompt }) => {
    if (activeGeneration) throw new Error("A generation is already running.");
    const controller = new AbortController();
    activeGeneration = controller;
    try {
      await generate({
        model, prompt, signal: controller.signal,
        onText: (text) => {
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("ai:text", text);
        },
      });
    } finally {
      if (activeGeneration === controller) activeGeneration = undefined;
    }
  });
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}).catch((error) => {
  dialog.showErrorBox("Novel Engine failed to start", String(error));
  app.quit();
});

app.on("window-all-closed", () => {
  activeGeneration?.abort();
  if (process.platform !== "darwin") app.quit();
});
