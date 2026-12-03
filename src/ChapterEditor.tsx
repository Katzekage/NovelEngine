import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Color } from "@tiptap/extension-color";
import { Highlight } from "@tiptap/extension-highlight";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { errorMessage } from "./common";
import type { Chapter, Novel } from "./types";

const FAST = "qwen3.5:4b";
const QUALITY = "qwen3.5:9b";
const LANGUAGES = ["English", "Spanish", "Portuguese", "French", "German", "Italian", "Dutch", "Russian", "Ukrainian", "Polish", "Turkish", "Arabic", "Hebrew", "Hindi", "Chinese", "Japanese", "Korean"];
const api = window.novelEngine;
type Action = "continue" | "refine" | "custom" | "format" | "translate";
type Props = {
  novel: Novel; chapter: Chapter; onRefresh: () => Promise<void>;
  onDirty: (dirty: boolean) => void; onBusy: (busy: boolean) => void;
  onError: (error: string) => void; onBack: () => void; onRead: () => void; onSettings: () => void;
};

export default function ChapterEditor({ novel, chapter, onRefresh, onDirty, onBusy, onError, onBack, onRead, onSettings }: Props) {
  const [title, setTitle] = useState(chapter.title);
  const [note, setNote] = useState(chapter.note);
  const [content, setContent] = useState(chapter.content);
  const [saved, setSaved] = useState({ title: chapter.title, note: chapter.note, content: chapter.content });
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sidebar, setSidebar] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [model, setModel] = useState(FAST);
  const [installed, setInstalled] = useState<string[]>([]);
  const [status, setStatus] = useState("Checking Ollama...");
  const [group, setGroup] = useState<"draft" | "rewrite" | "translate">("draft");
  const [language, setLanguage] = useState("English");
  const [words, setWords] = useState(150);
  const [stopWhen, setStopWhen] = useState("");
  const [style, setStyle] = useState("Fix Grammar & Flow");
  const [instruction, setInstruction] = useState("");
  const [characters, setCharacters] = useState(false);
  const [, setToolbarTick] = useState(0);
  const stream = useRef<{ start: number; end: number; rewrite: boolean; received: boolean } | null>(null);

  const editor = useEditor({
    extensions: [StarterKit, TextStyle, Color, Highlight.configure({ multicolor: true }), TextAlign.configure({ types: ["heading", "paragraph"] })],
    content: chapter.content,
    onUpdate: ({ editor }) => setContent(editor.getHTML()),
    onTransaction: () => setToolbarTick((value) => value + 1),
    editorProps: { attributes: { class: "editor-content", "aria-label": "Chapter text" } },
  });
  const dirty = title !== saved.title || note !== saved.note || content !== saved.content;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  useEffect(() => { editor?.setEditable(!saving && !generating); }, [editor, saving, generating]);

  useEffect(() => {
    if (!editor) return;
    return api.onText((text) => {
      const current = stream.current;
      if (!current || !text) return;
      const transaction = editor.state.tr;
      let nextEnd = current.end;
      const lines = text.replace(/\r/g, "").split("\n");
      lines.forEach((line, index) => {
        if (index > 0) {
          transaction.insert(nextEnd, editor.schema.nodes.hardBreak.create());
          nextEnd += 1;
        }
        if (line) {
          transaction.insertText(line, nextEnd);
          nextEnd += line.length;
        }
      });
      if (current.rewrite) transaction.addMark(current.end, nextEnd, editor.schema.marks.highlight.create({ color: "#86efac" }));
      editor.view.dispatch(transaction);
      current.end = nextEnd;
      current.received = true;
    });
  }, [editor]);

  const checkModels = useCallback(async () => {
    try { setInstalled(await api.models()); setStatus("Ollama connected"); }
    catch (err) { setInstalled([]); setStatus(`Ollama unavailable: ${errorMessage(err)}`); }
  }, []);
  useEffect(() => { void checkModels(); }, [checkModels]);

  async function save() {
    if (!editor) return;
    setSaving(true); onBusy(true); onError("");
    try {
      const result = await api.saveChapter(novel.id, chapter.id, { title, content: editor.getHTML(), note });
      setSaved(result);
      setTitle(result.title);
      await onRefresh();
    } catch (err) { onError(`Could not save chapter: ${errorMessage(err)}`); }
    finally { setSaving(false); onBusy(false); }
  }

  async function runAI(action: Action) {
    if (!editor || generating || saving) return;
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to, "\n");
    if (action !== "continue" && !selected.trim()) { onError("Select the text you want to edit first."); return; }
    if (action !== "continue" && selected.length > 8000) { onError("Select no more than 8,000 characters for one AI edit."); return; }
    if (action === "custom" && !instruction.trim()) { onError("Enter a custom instruction first."); return; }
    const fullText = editor.getText({ blockSeparator: "\n\n" });
    const previous = novel.chapters.slice(0, novel.chapters.findIndex((item) => item.id === chapter.id))
      .filter((item) => item.note.trim()).map((item) => `${item.title}: ${item.note}`).join("\n").slice(-2000);
    const tasks: Record<Action, string> = {
      continue: `Continue the story with engaging paragraphs. Maximum ${words} words.${stopWhen.trim() ? ` Stop once this happens: ${stopWhen.trim()}.` : ""}`,
      refine: `Rewrite and refine the selected text. Goal: ${style}. Keep its core meaning.`,
      custom: `Apply this instruction to the selected text: ${instruction.trim()}`,
      format: "Format the selected text for readability. Fix paragraph breaks and start dialogue on new lines.",
      translate: `Translate the selected text into ${language}, preserving meaning, tone, and narrative flow.`,
    };
    const prompt = [
      `Novel: ${novel.title}\nChapter: ${title}`,
      previous ? `Previous chapter notes:\n${previous}` : "",
      note ? `Current chapter note:\n${note.slice(0, 2000)}` : "",
      fullText ? `Recent story:\n${fullText.slice(-6000)}` : "",
      selected ? `Selected text:\n${selected.slice(0, 8000)}` : "",
      `Task: ${tasks[action]}\nWrite in ${language}. Return only the result without an introduction.`,
    ].filter(Boolean).join("\n\n");
    const original = editor.getJSON();
    const rewrite = action !== "continue";
    setGenerating(true); onBusy(true); onError("");
    if (rewrite) editor.view.dispatch(editor.state.tr.deleteSelection());
    else if (from !== to) editor.commands.setTextSelection(to);
    const position = editor.state.selection.from;
    stream.current = { start: position, end: position, rewrite, received: false };
    try {
      await api.generate({ model, prompt });
      const current = stream.current;
      if (!current?.received) throw new Error("The model returned no text.");
      if (rewrite) editor.view.dispatch(editor.state.tr.removeMark(current.start, current.end, editor.schema.marks.highlight));
      editor.commands.setTextSelection(current.end);
    } catch (err) {
      editor.commands.setContent(original);
      const max = editor.state.doc.content.size - 1;
      editor.commands.setTextSelection({ from: Math.max(1, Math.min(from, max)), to: Math.max(1, Math.min(to, max)) });
      onError(`AI generation stopped; the original chapter was restored. ${errorMessage(err)}`);
    } finally {
      stream.current = null;
      setGenerating(false); onBusy(false);
    }
  }

  const hasModel = installed.includes(model);
  const disabled = generating || saving;
  return <div className={`writer ${expanded ? "expanded" : ""}`}>
    <header className="writer-header"><div><button className="back" onClick={onBack} disabled={disabled}>← {novel.title}</button><input aria-label="Chapter title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} disabled={disabled} /></div>        <div className="writer-actions"><span>{dirty ? "Unsaved changes" : "Saved"}</span><button className="button" onClick={onSettings}>SETTINGS</button><button className="button" onClick={onRead} disabled={disabled}>READ</button><button className="button" onClick={() => setSidebar(!sidebar)} disabled={expanded || disabled}>{sidebar ? "CLOSE TOOLS" : "AI TOOLS"}</button><button className="button light" onClick={save} disabled={!dirty || disabled}>{saving ? "SAVING..." : "SAVE CHAPTER"}</button></div></header>
    <div className="writer-body"><div className="writing-area"><div className="paper">
      <fieldset className="toolbar" disabled={disabled}>
        <button aria-label="Bold" className={editor?.isActive("bold") ? "active" : ""} onClick={() => editor?.chain().focus().toggleBold().run()}><b>B</b></button>
        <button aria-label="Italic" className={editor?.isActive("italic") ? "active" : ""} onClick={() => editor?.chain().focus().toggleItalic().run()}><i>I</i></button>
        <button aria-label="Underline" className={editor?.isActive("underline") ? "active" : ""} onClick={() => editor?.chain().focus().toggleUnderline().run()}><u>U</u></button>
        <button aria-label="Align left" onClick={() => editor?.chain().focus().setTextAlign("left").run()}>≡</button><button aria-label="Align center" onClick={() => editor?.chain().focus().setTextAlign("center").run()}>≣</button>
        <label className="color-control" title="Text color">◒<input aria-label="Text color" type="color" onChange={(e) => editor?.chain().focus().setColor(e.target.value).run()} /></label>
        <button aria-label="Undo" onClick={() => editor?.chain().focus().undo().run()}>↶</button><button aria-label="Redo" onClick={() => editor?.chain().focus().redo().run()}>↷</button>
        <button aria-label="Special characters" onClick={() => setCharacters(!characters)}>Ω</button><button aria-label="Expand editor" onClick={() => setExpanded(!expanded)}>{expanded ? "⤡" : "⤢"}</button>
        <span className="counter">{(editor?.getText().length ?? 0).toLocaleString()} characters</span>
      </fieldset>
      {characters && <div className="character-picker">{Array.from("ΩαβγΔ∞≈≠≤≥§¶•—–†‡♪★☆☾☼✦✧").map((char) => <button disabled={disabled} key={char} onClick={() => { editor?.chain().focus().insertContent(char).run(); setCharacters(false); }}>{char}</button>)}</div>}
      <EditorContent editor={editor} />
    </div></div>
    {sidebar && !expanded && <aside className="ai-sidebar">
      <div className="panel"><h3>SYSTEM <span className="online">●</span></h3><p>Novel Engine · Local AI</p><label htmlFor="model">MODEL</label><select id="model" value={model} onChange={(e) => setModel(e.target.value)} disabled={disabled}><option value={FAST}>Fast · Qwen 3.5 4B</option><option value={QUALITY}>Quality · Qwen 3.5 9B</option></select><p className="muted small">{status} <button className="text-button" onClick={() => void checkModels()}>Refresh</button></p>
        {!hasModel && <p className="setup">Start <a href="https://ollama.com/download" target="_blank" rel="noreferrer">Ollama</a> and run <code>ollama pull {model}</code>, then refresh.</p>}
      </div>
      <div className="panel"><h3>CHAPTER MEMORY</h3><p className="muted small">Keep notes for this chapter and future prompts.</p><label htmlFor="note">AUTHOR INTENT NOTE</label><textarea id="note" placeholder="Key reveal, emotional beat, foreshadowing..." value={note} onChange={(e) => setNote(e.target.value)} maxLength={20000} disabled={disabled} /></div>
      <div className="tool-controls"><label htmlFor="language">OUTPUT LANGUAGE</label><select id="language" value={language} onChange={(e) => setLanguage(e.target.value)} disabled={disabled}>{LANGUAGES.map((item) => <option key={item}>{item}</option>)}</select>
        <label>AI TOOL GROUP</label><div className="groups">{(["draft", "rewrite", "translate"] as const).map((item) => <button key={item} className={group === item ? "selected" : ""} onClick={() => setGroup(item)} disabled={disabled}>{item}</button>)}</div>
        {group === "draft" ? <div className="panel"><h3>DRAFT BUILDER</h3><input aria-label="Stop when" placeholder="Stop when..." value={stopWhen} maxLength={500} onChange={(e) => setStopWhen(e.target.value)} disabled={disabled} /><p className="target">Target length <b>{words} words</b></p><input aria-label="Target length" type="range" min={80} max={600} step={20} value={words} onChange={(e) => setWords(Number(e.target.value))} disabled={disabled} /><div className="presets">{[120, 180, 260, 400].map((n) => <button key={n} onClick={() => setWords(n)} disabled={disabled}>{n}</button>)}</div><button className="button light full" onClick={() => void runAI("continue")} disabled={disabled || !hasModel}>WRITE NEXT PARTS</button></div>
          : group === "rewrite" ? <div className="panel"><h3>REFINE SELECTION</h3><select aria-label="Refine style" value={style} onChange={(e) => setStyle(e.target.value)} disabled={disabled}>{["Fix Grammar & Flow", "Make it more Descriptive", "Show, Don't Tell", "Darker & More Melancholic", "More Action & Pacing", "Simplify & Make Concise"].map((item) => <option key={item}>{item}</option>)}</select><button className="button full" onClick={() => void runAI("refine")} disabled={disabled || !hasModel}>REFINE PROSE</button><h3>READABILITY</h3><button className="button full" onClick={() => void runAI("format")} disabled={disabled || !hasModel}>FORMAT & SPACE SELECTION</button><h3>CUSTOM EDIT</h3><input aria-label="Custom instruction" placeholder="e.g. Change to past tense" value={instruction} maxLength={4000} onChange={(e) => setInstruction(e.target.value)} disabled={disabled} /><button className="button light full" onClick={() => void runAI("custom")} disabled={disabled || !hasModel}>APPLY TO SELECTION</button></div>
          : <div className="panel"><h3>TRANSLATE SELECTION</h3><p className="muted small">Select a passage and translate it to the output language.</p><button className="button light full" onClick={() => void runAI("translate")} disabled={disabled || !hasModel}>TRANSLATE HIGHLIGHTED TEXT</button></div>}
        {generating && <div className="generating">Generating in your chapter... <button className="button full" onClick={() => void api.cancel().catch((err) => onError(errorMessage(err)))}>STOP & RESTORE</button></div>}
      </div>
    </aside>}
    </div>
  </div>;
}
