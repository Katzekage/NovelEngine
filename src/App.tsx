import { useCallback, useEffect, useMemo, useState } from "react";
import type { Novel, NovelDetails } from "./types";
import { Cover, errorMessage } from "./common";
import NovelForm from "./NovelForm";
import ChapterEditor from "./ChapterEditor";
import Reader from "./Reader";

const api = window.novelEngine;

type Screen = "library" | "create" | "project" | "edit" | "writer" | "reader";
const themes = [
  { id: "dark", label: "Dark" },
  { id: "white", label: "White" },
  { id: "frost-light", label: "Frost light" },
  { id: "frost-dark", label: "Frost dark" },
  { id: "frost-white", label: "Frost white" },
] as const;
type Theme = typeof themes[number]["id"];

export default function App() {
  const [novels, setNovels] = useState<Novel[]>([]);
  const [screen, setScreen] = useState<Screen>("library");
  const [novelId, setNovelId] = useState<string | null>(null);
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("newest");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [libraryPath, setLibraryPath] = useState("");
  const [theme, setTheme] = useState<Theme>("dark");
  const [settings, setSettings] = useState(false);
  const [fullscreen, setFullscreen] = useState(true);
  const refresh = useCallback(async () => setNovels((await api.list()).novels), []);

  useEffect(() => {
    if (!api) {
      setError("Open Novel Engine with npm run desktop, not in a browser.");
      setLoading(false);
      return;
    }
    Promise.all([refresh(), api.libraryPath()])
      .then(([, path]) => setLibraryPath(path))
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("novel-engine-theme");
      if (saved && themes.some((item) => item.id === saved)) setTheme(saved as Theme);
      else if (saved) setError(`Unknown saved theme "${saved}". Using Dark.`);
    } catch (err) { setError(`Could not load appearance settings: ${errorMessage(err)}`); }
    if (!api) return;
    const unsubscribe = api.onFullScreen(setFullscreen);
    api.isFullScreen().then(setFullscreen).catch((err) => setError(`Could not check full-screen mode: ${errorMessage(err)}`));
    return unsubscribe;
  }, []);

  function changeTheme(value: Theme) {
    try {
      localStorage.setItem("novel-engine-theme", value);
      setTheme(value);
    } catch (err) { setError(`Could not save appearance settings: ${errorMessage(err)}`); }
  }

  async function toggleFullscreen() {
    try { await api.setFullScreen(!fullscreen); }
    catch (err) { setError(`Could not change full-screen mode: ${errorMessage(err)}`); }
  }

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "F11" && !event.repeat) {
        event.preventDefault();
        void api.setFullScreen(!fullscreen).catch((err) => setError(`Could not change full-screen mode: ${errorMessage(err)}`));
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [fullscreen]);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirty || busy) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, busy]);

  const novel = novels.find((item) => item.id === novelId);
  const chapter = novel?.chapters.find((item) => item.id === chapterId);
  const filtered = useMemo(() => {
    const result = novels.filter((item) => item.title.toLowerCase().includes(search.toLowerCase()));
    return result.sort((a, b) => sort === "title-asc" ? a.title.localeCompare(b.title)
      : sort === "title-desc" ? b.title.localeCompare(a.title)
      : sort === "oldest" ? a.createdAt.localeCompare(b.createdAt)
      : b.createdAt.localeCompare(a.createdAt));
  }, [novels, search, sort]);

  function navigate(next: Screen) {
    if (busy) { setError("Wait for the current operation to finish first."); return false; }
    if (dirty && !window.confirm("Discard unsaved changes?")) return false;
    setDirty(false);
    setError("");
    setScreen(next);
    return true;
  }

  async function saveNovel(details: NovelDetails) {
    setBusy(true);
    setError("");
    try {
      const saved = screen === "edit" && novel
        ? await api.updateNovel(novel.id, details) : await api.createNovel(details);
      await refresh();
      setNovelId(saved.id);
      setDirty(false);
      setScreen("project");
    } catch (err) { setError(`Could not save project: ${errorMessage(err)}`); }
    finally { setBusy(false); }
  }

  async function createChapter() {
    if (!novel || !navigate("project")) return;
    setBusy(true);
    try {
      const created = await api.createChapter(novel.id);
      await refresh();
      setChapterId(created.id);
      setScreen("writer");
    } catch (err) { setError(`Could not create chapter: ${errorMessage(err)}`); }
    finally { setBusy(false); }
  }

  async function deleteNovel() {
    if (!novel || !window.confirm(`Permanently delete "${novel.title}" and all its chapters?`)) return;
    setBusy(true);
    try {
      await api.deleteNovel(novel.id);
      await refresh();
      setNovelId(null);
      setScreen("library");
    } catch (err) { setError(`Could not delete project: ${errorMessage(err)}`); }
    finally { setBusy(false); }
  }

  async function deleteChapter(id: string) {
    if (!novel || !window.confirm("Permanently delete this chapter?")) return;
    setBusy(true);
    try {
      await api.deleteChapter(novel.id, id);
      await refresh();
    } catch (err) { setError(`Could not delete chapter: ${errorMessage(err)}`); }
    finally { setBusy(false); }
  }

  return <div className="app-shell" data-theme={theme}>
    <nav className="nav"><button className="brand" onClick={() => navigate("library")}>◈ &nbsp; NOVEL ENGINE</button><div className="nav-links"><button onClick={() => navigate("library")}>MY LIBRARY</button><button onClick={() => setSettings(true)}>SETTINGS</button><button onClick={() => void toggleFullscreen()}>{fullscreen ? "EXIT FULL SCREEN" : "FULL SCREEN"}</button></div></nav>
    {settings && <div className="settings-backdrop" onClick={() => setSettings(false)}><section role="dialog" aria-modal="true" aria-labelledby="settings-title" className="settings-panel" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") setSettings(false); }}>
      <div className="settings-header"><div><h2 id="settings-title">Settings</h2><p>Make your writing space your own.</p></div><button autoFocus className="settings-close" aria-label="Close settings" onClick={() => setSettings(false)}>×</button></div>
      <label htmlFor="theme">APPEARANCE</label><select id="theme" value={theme} onChange={(event) => changeTheme(event.target.value as Theme)}>{themes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
      <p className="settings-hint">The selected theme applies throughout the app, including the writer and reader.</p>
      <h3>WINDOW</h3><button className="button" onClick={() => void toggleFullscreen()}>{fullscreen ? "EXIT FULL SCREEN" : "ENTER FULL SCREEN"}</button><p className="settings-hint">Press F11 to toggle full screen at any time.</p>
    </section></div>}
    {error && <div className="error" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error">×</button></div>}
    {loading ? <div className="loading">Loading your library...</div>
      : screen === "library" ? <main className="dashboard">
        <section className="library-head"><div><h2>Your Novel Library</h2>{novels.length === 0 && <p>No projects yet. Start your first novel.</p>}</div>
          <div className="library-controls"><input aria-label="Search novels" placeholder="Search your library..." value={search} onChange={(e) => setSearch(e.target.value)} /><label>SORT <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="title-asc">Title A-Z</option><option value="title-desc">Title Z-A</option></select></label></div>
        </section>
        <div className="book-grid">
          <button className="new-book" onClick={() => navigate("create")}><b>+</b><span>ADD NEW</span></button>
          {filtered.map((item) => <button key={item.id} className="book-card" onClick={() => { setNovelId(item.id); navigate("project"); }}>
            <Cover novel={item} /><span className="cover-genres">{item.genres?.map((genre) => <small key={genre}>{genre}</small>)}</span><span className="cover-label"><b>{item.title}</b><small>{item.chapters.length} chapters</small></span>
          </button>)}
        </div>
        <p className="path">Library file: {libraryPath || "unavailable"}. Back it up while the app is closed.</p>
      </main> : (screen === "create" || screen === "edit") ? <NovelForm key={screen === "edit" ? novel?.id : "new"} novel={screen === "edit" ? novel : undefined} onDirty={setDirty} onSave={saveNovel} onCancel={() => navigate(novel && screen === "edit" ? "project" : "library")} busy={busy} onError={setError} />
      : screen === "project" && novel ? <main className="project-page">
        <button className="back" onClick={() => navigate("library")}>← BACK TO LIBRARY</button>
        <div className="project-hero"><div className="project-cover"><Cover novel={novel} /></div><div className="project-info"><h1>{novel.title}</h1><p className="muted">Your local project</p>
          <div className="chips">{novel.genres?.map((item) => <span key={item}>{item}</span>)}{novel.mature && <span className="mature">18+</span>}</div>
          {!!novel.tags?.length && <><h4>TAGS</h4><div className="chips">{novel.tags.map((item) => <span key={item}>{item}</span>)}</div></>}
          {!!novel.warnings?.length && <><h4>CONTENT WARNINGS</h4><div className="chips warnings">{novel.warnings.map((item) => <span key={item}>{item}</span>)}</div></>}
          <h4>SYNOPSIS</h4><p className="synopsis">{novel.synopsis || "No description provided. The mystery begins here."}</p>
          <div className="project-actions">{novel.chapters.length > 0 && <button className="button" onClick={() => { setChapterId(novel.chapters[0].id); navigate("reader"); }}>READ STORY</button>}<button className="button light" onClick={createChapter} disabled={busy}>+ WRITE CHAPTER</button><button className="button" onClick={() => navigate("edit")}>EDIT PROJECT</button><button className="button danger" onClick={deleteNovel} disabled={busy}>DELETE PROJECT</button></div>
        </div></div>
        <section className="chapters"><div className="section-title"><div><h2>Chapters</h2><p>{novel.chapters.length} chapters in your story</p></div><button className="button" onClick={createChapter} disabled={busy}>+ NEW CHAPTER</button></div>
          {novel.chapters.length === 0 && <p className="muted">No chapters yet. Start writing your story.</p>}
          {novel.chapters.map((item, index) => <div className="chapter-row" key={item.id}><button className="chapter-open" onClick={() => { setChapterId(item.id); navigate("writer"); }}><span>{String(index + 1).padStart(2, "0")}</span><strong>{item.title}</strong></button><button className="delete-link" onClick={() => deleteChapter(item.id)} disabled={busy}>DELETE</button></div>)}
        </section>
      </main> : screen === "writer" && novel && chapter ? <ChapterEditor key={chapter.id} novel={novel} chapter={chapter} onRefresh={refresh} onDirty={setDirty} onBusy={setBusy} onError={setError} onBack={() => navigate("project")} onRead={() => navigate("reader")} onSettings={() => setSettings(true)} /> : screen === "reader" && novel && chapter ? <Reader key={chapter.id} novel={novel} chapter={chapter} onBack={() => navigate("project")} onEdit={() => navigate("writer")} onChapter={setChapterId} /> : <div className="loading">Project not found.</div>}
  </div>;
}
