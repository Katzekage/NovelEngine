import { useCallback, useEffect, useMemo, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { Chapter, Novel } from "./types";

const FAST = "qwen3.5:4b";
const QUALITY = "qwen3.5:9b";
const api = window.novelEngine;

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function App() {
  const [novels, setNovels] = useState<Novel[]>([]);
  const [novelId, setNovelId] = useState<string | null>(null);
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [libraryPath, setLibraryPath] = useState("");

  const refresh = useCallback(async () => {
    const library = await api.list();
    setNovels(library.novels);
  }, []);

  useEffect(() => {
    if (!api) {
      setError("Open Novel Engine with the desktop command, not in a browser.");
      setLoading(false);
      return;
    }
    Promise.all([refresh(), api.libraryPath()])
      .then(([, path]) => setLibraryPath(path))
      .catch((err) => setError(message(err)))
      .finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty || busy) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty, busy]);

  const novel = novels.find((item) => item.id === novelId);
  const chapter = novel?.chapters.find((item) => item.id === chapterId);
  const filtered = useMemo(() => novels.filter((item) => item.title.toLowerCase().includes(search.toLowerCase())), [novels, search]);

  function leaveEditor() {
    if (busy) {
      setError("Wait for the current save or generation to finish before switching chapters.");
      return false;
    }
    if (dirty && !window.confirm("Discard unsaved chapter changes?")) return false;
    return true;
  }

  async function createNovel(event: React.FormEvent) {
    event.preventDefault();
    if (!leaveEditor()) return;
    try {
      setError("");
      const created = await api.createNovel(newTitle);
      setNewTitle("");
      await refresh();
      setDirty(false);
      setNovelId(created.id);
      setChapterId(null);
    } catch (err) { setError(message(err)); }
  }

  async function createChapter() {
    if (!novel || !leaveEditor()) return;
    try {
      setError("");
      const created = await api.createChapter(novel.id);
      await refresh();
      setDirty(false);
      setChapterId(created.id);
    } catch (err) { setError(message(err)); }
  }

  async function deleteNovel() {
    if (!novel || !window.confirm(`Permanently delete "${novel.title}" and all its chapters?`) || !leaveEditor()) return;
    try {
      await api.deleteNovel(novel.id);
      setDirty(false);
      setNovelId(null);
      setChapterId(null);
      await refresh();
    } catch (err) { setError(message(err)); }
  }

  async function deleteChapter() {
    if (!novel || !chapter || !window.confirm(`Permanently delete "${chapter.title}"?`) || !leaveEditor()) return;
    try {
      await api.deleteChapter(novel.id, chapter.id);
      setDirty(false);
      setChapterId(null);
      await refresh();
    } catch (err) { setError(message(err)); }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><div className="brand-icon">N</div><div><strong>Novel Engine</strong><small>YOUR PRIVATE WRITING STUDIO</small></div></div>
        <div className="sidebar-heading"><span>YOUR LIBRARY</span><span>{novels.length}</span></div>
        <input aria-label="Search novels" placeholder="Search your library..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="novel-list">
          {filtered.map((item) => (
            <button key={item.id} className={`novel-item ${item.id === novelId ? "selected" : ""}`} onClick={() => {
              if (item.id === novelId || !leaveEditor()) return;
              setDirty(false); setNovelId(item.id); setChapterId(null);
            }}>
              <span className="book-icon">▤</span><span><b>{item.title}</b><small>{item.chapters.length} chapters</small></span>
            </button>
          ))}
          {!loading && filtered.length === 0 && <p className="muted small">No projects found.</p>}
        </div>
        <form className="new-novel" onSubmit={createNovel}>
          <label htmlFor="novel-title">NEW PROJECT</label>
          <input id="novel-title" placeholder="Your novel's title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={500} required />
          <button className="primary" type="submit">+ Create project</button>
        </form>
        <p className="local-note">● LOCAL LIBRARY<br /><span>Your work stays on this device.</span></p>
      </aside>
      <main className="main">
        <header className="topbar"><span>WRITING STUDIO <span className="separator">/</span> {novel?.title ?? "LIBRARY"}</span><span className="pill">● &nbsp;LOCAL FIRST</span></header>
        {error && <div className="error" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error">×</button></div>}
        {loading ? <div className="empty">Loading your library...</div> : !novel ? (
          <div className="welcome">
            <span className="eyebrow">YOUR STORY STARTS HERE</span>
            <h1>A quieter place<br />to <em>create.</em></h1>
            <p>A private writing space with an AI that runs on your own computer. Create a project to begin.</p>
            <div className="welcome-cards">
              <div><span>01</span><h3>Build your world</h3><p>Keep novels and chapters together in your local library.</p></div>
              <div><span>02</span><h3>Find your words</h3><p>Draft, rewrite, and brainstorm with a local AI assistant.</p></div>
              <div><span>03</span><h3>Keep it yours</h3><p>No account or cloud AI required for your writing.</p></div>
            </div>
            <p className="path">Library file: {libraryPath || "unavailable"}. Back it up to protect your work.</p>
          </div>
        ) : (
          <div className="project">
            <div className="chapter-sidebar">
              <span className="eyebrow">PROJECT</span><h2>{novel.title}</h2>
              <div className="chapter-head"><span>CHAPTERS</span><button onClick={createChapter} title="Add chapter">+</button></div>
              {novel.chapters.map((item, index) => (
                <button key={item.id} className={`chapter-item ${item.id === chapterId ? "selected" : ""}`} onClick={() => {
                  if (item.id === chapterId || !leaveEditor()) return;
                  setDirty(false); setChapterId(item.id);
                }}><span>{String(index + 1).padStart(2, "0")}</span>{item.title}</button>
              ))}
              <button className="subtle danger" onClick={deleteNovel}>Delete project</button>
            </div>
            {chapter ? <ChapterEditor key={chapter.id} novel={novel} chapter={chapter} onRefresh={refresh} onDirty={setDirty} onBusy={setBusy} onError={setError} onDelete={deleteChapter} /> : (
              <div className="empty"><span className="eyebrow">THE BLANK PAGE AWAITS</span><h2>Start your next chapter.</h2><p>Select a chapter or create a new one.</p><button className="primary" onClick={createChapter}>+ New chapter</button></div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

type EditorProps = {
  novel: Novel;
  chapter: Chapter;
  onRefresh: () => Promise<void>;
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
  onError: (error: string) => void;
  onDelete: () => void;
};

function ChapterEditor({ novel, chapter, onRefresh, onDirty, onBusy, onError, onDelete }: EditorProps) {
  const [title, setTitle] = useState(chapter.title);
  const [note, setNote] = useState(chapter.note);
  const [content, setContent] = useState(chapter.content);
  const [saved, setSaved] = useState({ title: chapter.title, note: chapter.note, content: chapter.content });
  const [saving, setSaving] = useState(false);
  const [model, setModel] = useState(FAST);
  const [installed, setInstalled] = useState<string[]>([]);
  const [status, setStatus] = useState("Checking Ollama...");
  const [action, setAction] = useState("Continue the story");
  const [instruction, setInstruction] = useState("");
  const [output, setOutput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [toolbarTick, setToolbarTick] = useState(0);
  const editor = useEditor({
    extensions: [StarterKit],
    content: chapter.content,
    onUpdate: ({ editor }) => setContent(editor.getHTML()),
    onTransaction: () => setToolbarTick((value) => value + 1),
    editorProps: { attributes: { class: "editor-content", "aria-label": "Chapter text" } },
  });
  void toolbarTick;

  const dirty = title !== saved.title || note !== saved.note || content !== saved.content;
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => api.onText((text) => setOutput((current) => current + text)), []);
  useEffect(() => { editor?.setEditable(!saving); }, [editor, saving]);

  const checkModels = useCallback(async () => {
    try {
      const models = await api.models();
      setInstalled(models);
      setStatus("Ollama connected");
    } catch (err) {
      setInstalled([]);
      setStatus(`Ollama is not reachable: ${message(err)}. Start Ollama and try again.`);
    }
  }, []);
  useEffect(() => { void checkModels(); }, [checkModels]);

  async function save() {
    setSaving(true);
    onBusy(true);
    onError("");
    try {
      const values = { title, content, note };
      const result = await api.saveChapter(novel.id, chapter.id, values);
      setSaved(result);
      setTitle(result.title);
      await onRefresh();
    } catch (err) { onError(`Could not save chapter: ${message(err)}`); }
    finally { setSaving(false); onBusy(false); }
  }

  async function runAI() {
    if (!editor) return;
    const text = editor.getText({ blockSeparator: "\n\n" });
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to, "\n");
    const previousNotes = novel.chapters.slice(0, novel.chapters.findIndex((item) => item.id === chapter.id))
      .filter((item) => item.note.trim()).map((item) => `${item.title}: ${item.note}`).join("\n").slice(-2000);
    const prompt = [
      `Novel: ${novel.title}\nChapter: ${title}`,
      previousNotes ? `Previous chapter notes:\n${previousNotes}` : "",
      note ? `Current chapter note:\n${note.slice(0, 2000)}` : "",
      text ? `Recent chapter text:\n${text.slice(-6000)}` : "",
      selected ? `Selected text:\n${selected.slice(0, 4000)}` : "",
      `Task: ${action}.`,
      instruction ? `Author instructions: ${instruction.slice(0, 4000)}` : "",
      "Return the result directly, without an introduction.",
    ].filter(Boolean).join("\n\n");
    setOutput("");
    setCancelled(false);
    setGenerating(true);
    onBusy(true);
    onError("");
    try {
      await api.generate({ model, prompt });
    } catch (err) {
      const text = message(err);
      if (!text.toLowerCase().includes("abort")) onError(`AI generation failed: ${text}`);
    } finally {
      setGenerating(false);
      onBusy(false);
    }
  }

  function insertOutput() {
    if (!editor || !output.trim()) return;
    const escaped = output.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    editor.chain().focus().insertContent(escaped.replace(/\n/g, "<br>")).run();
  }

  const hasModel = installed.some((name) => name === model || name === `${model}:latest`);
  return (
    <>
      <section className="writing">
        <div className="writing-top"><div><span className="eyebrow">CHAPTER EDITOR</span><input aria-label="Chapter title" className="chapter-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={500} disabled={saving} /></div>
          <div className="save-actions"><span className="muted small">{dirty ? "Unsaved changes" : "Saved"}</span><button className="subtle danger" onClick={onDelete} disabled={generating || saving}>Delete</button><button className="primary" onClick={save} disabled={!dirty || saving || generating}>{saving ? "Saving..." : "Save chapter"}</button></div>
        </div>
        <fieldset className="toolbar" disabled={saving}>
          <button className={editor?.isActive("bold") ? "active" : ""} onClick={() => editor?.chain().focus().toggleBold().run()} title="Bold"><b>B</b></button>
          <button className={editor?.isActive("italic") ? "active" : ""} onClick={() => editor?.chain().focus().toggleItalic().run()} title="Italic"><i>I</i></button>
          <button className={editor?.isActive("heading", { level: 2 }) ? "active" : ""} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} title="Heading">H</button>
          <button className={editor?.isActive("bulletList") ? "active" : ""} onClick={() => editor?.chain().focus().toggleBulletList().run()} title="Bullet list">☷</button>
          <button className={editor?.isActive("blockquote") ? "active" : ""} onClick={() => editor?.chain().focus().toggleBlockquote().run()} title="Quote">❝</button>
          <button onClick={() => editor?.chain().focus().undo().run()} title="Undo">↶</button>
          <button onClick={() => editor?.chain().focus().redo().run()} title="Redo">↷</button>
          <span className="word-count">{editor?.getText().trim().split(/\s+/).filter(Boolean).length ?? 0} words</span>
        </fieldset>
        <div className="editor-scroll"><EditorContent editor={editor} /></div>
        <div className="note"><label htmlFor="chapter-note">CHAPTER MEMORY / AUTHOR NOTES</label><textarea id="chapter-note" placeholder="Characters, important events, or reminders for future chapters..." value={note} onChange={(event) => setNote(event.target.value)} maxLength={20000} disabled={saving} /><small>Earlier chapter notes are included as context when you generate.</small></div>
      </section>
      <aside className="assistant">
        <span className="eyebrow">YOUR CREATIVE COMPANION</span><h2>AI Assistant <span>✦</span></h2>
        <p className="muted">Ideas and prose, generated on this computer.</p>
        <label htmlFor="model">MODEL</label>
        <select id="model" value={model} onChange={(event) => setModel(event.target.value)} disabled={generating}>
          <option value={FAST}>Fast · Qwen 3.5 4B</option><option value={QUALITY}>Quality · Qwen 3.5 9B</option>
        </select>
        <div className="status"><span>{status}</span><button className="link" onClick={() => void checkModels()}>Refresh</button></div>
        {!hasModel && <div className="setup">Install <a href="https://ollama.com/download" target="_blank" rel="noreferrer">Ollama</a>, then run:<code>ollama pull {model}</code>Click Refresh when the download finishes.</div>}
        <label htmlFor="action">WHAT WOULD YOU LIKE TO DO?</label>
        <select id="action" value={action} onChange={(event) => setAction(event.target.value)} disabled={generating}>
          <option>Continue the story</option><option>Rewrite and improve the selected text, or the recent chapter text if none is selected</option><option>Brainstorm ideas for what happens next</option><option>Improve dialogue in the selected text, or the recent chapter text if none is selected</option><option>Translate the selected text, or recent chapter text, into the language requested by the author</option><option>Summarize the recent chapter text for chapter memory</option>
        </select>
        <label htmlFor="instructions">AUTHOR INSTRUCTIONS <span className="optional">OPTIONAL</span></label>
        <textarea id="instructions" placeholder="Describe the scene, style, or language..." value={instruction} onChange={(event) => setInstruction(event.target.value)} maxLength={4000} />
        {generating ? <button className="secondary full" onClick={() => { setCancelled(true); void api.cancel().catch((err) => onError(message(err))); }}>Stop generation</button> : <button className="primary full" disabled={!hasModel || saving} onClick={() => void runAI()}>✦ Generate locally</button>}
        <label htmlFor="ai-output">AI RESPONSE {generating ? " · GENERATING..." : cancelled ? " · STOPPED" : ""}</label>
        <textarea id="ai-output" className="ai-output" value={output} onChange={(event) => setOutput(event.target.value)} placeholder="Your AI response will appear here..." />
        <button className="secondary full" onClick={insertOutput} disabled={!output.trim() || generating || saving}>Insert at cursor</button>
        <p className="disclaimer">AI can make mistakes. Review its output before adding it to your story.</p>
      </aside>
    </>
  );
}

export default App;
