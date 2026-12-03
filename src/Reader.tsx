import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Color } from "@tiptap/extension-color";
import { Highlight } from "@tiptap/extension-highlight";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import type { Chapter, Novel } from "./types";

export default function Reader({ novel, chapter, onBack, onEdit, onChapter }: {
  novel: Novel; chapter: Chapter; onBack: () => void; onEdit: () => void; onChapter: (id: string) => void;
}) {
  const index = novel.chapters.findIndex((item) => item.id === chapter.id);
  const editor = useEditor({
    extensions: [StarterKit, TextStyle, Color, Highlight.configure({ multicolor: true }), TextAlign.configure({ types: ["heading", "paragraph"] })],
    content: chapter.content,
    editable: false,
    editorProps: { attributes: { class: "reader-content", "aria-label": "Chapter content" } },
  });
  return <div className="reader">
    <header className="reader-header"><button className="back" onClick={onBack}>← {novel.title}</button><span>READING MODE</span><button className="button" onClick={onEdit}>EDIT CHAPTER</button></header>
    <main className="reader-scroll"><article className="reader-paper"><p className="reader-kicker">CHAPTER {index + 1}</p><h1>{chapter.title}</h1><EditorContent editor={editor} />
      <nav className="reader-navigation" aria-label="Chapter navigation">
        <button className="button" disabled={index <= 0} onClick={() => onChapter(novel.chapters[index - 1].id)}>← PREVIOUS CHAPTER</button>
        <button className="button" disabled={index >= novel.chapters.length - 1} onClick={() => onChapter(novel.chapters[index + 1].id)}>NEXT CHAPTER →</button>
      </nav>
    </article></main>
  </div>;
}
