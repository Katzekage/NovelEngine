const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("novelEngine", {
  list: () => ipcRenderer.invoke("library:list"),
  createNovel: (title) => ipcRenderer.invoke("library:createNovel", title),
  updateNovel: (id, values) => ipcRenderer.invoke("library:updateNovel", id, values),
  deleteNovel: (id) => ipcRenderer.invoke("library:deleteNovel", id),
  createChapter: (novelId) => ipcRenderer.invoke("library:createChapter", novelId),
  saveChapter: (novelId, chapterId, values) => ipcRenderer.invoke("library:saveChapter", novelId, chapterId, values),
  deleteChapter: (novelId, chapterId) => ipcRenderer.invoke("library:deleteChapter", novelId, chapterId),
  libraryPath: () => ipcRenderer.invoke("library:path"),
  isFullScreen: () => ipcRenderer.invoke("window:fullscreen"),
  setFullScreen: (value) => ipcRenderer.invoke("window:setFullscreen", value),
  onFullScreen: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("window:fullscreen", listener);
    return () => ipcRenderer.removeListener("window:fullscreen", listener);
  },
  models: () => ipcRenderer.invoke("ai:models"),
  generate: (request) => ipcRenderer.invoke("ai:generate", request),
  cancel: () => ipcRenderer.invoke("ai:cancel"),
  onText: (callback) => {
    const listener = (_event, text) => callback(text);
    ipcRenderer.on("ai:text", listener);
    return () => ipcRenderer.removeListener("ai:text", listener);
  },
});
