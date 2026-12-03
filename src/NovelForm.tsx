import { useEffect, useState } from "react";
import { Cover } from "./common";
import type { Novel, NovelDetails } from "./types";

const GENRES = ["Action", "Adventure", "Romance", "Comedy", "Mystery", "Drama", "LitRPG", "Tragedy", "Historical", "Sci-Fi", "Horror"];
const TAGS = ["ACTION", "ADVENTURE", "ROMANCE", "REINCARNATION", "SYSTEM", "MAGIC", "MYSTERY", "DARK", "SURVIVAL", "VILLAIN", "REVENGE", "ANTIHERO", "SUPERNATURAL", "HIGH FANTASY", "URBAN FANTASY"];
const WARNINGS = ["Graphic Violence", "Trauma bonding", "Sensitive Content", "Sexual Content"];

function initial(novel?: Novel): NovelDetails {
  return { title: novel?.title ?? "", cover: novel?.cover ?? "", synopsis: novel?.synopsis ?? "", genres: novel?.genres ?? [], tags: novel?.tags ?? [], warnings: novel?.warnings ?? [], mature: novel?.mature ?? false };
}

export default function NovelForm({ novel, onDirty, onSave, onCancel, busy, onError }: {
  novel?: Novel; onDirty: (dirty: boolean) => void; onSave: (details: NovelDetails) => void;
  onCancel: () => void; busy: boolean; onError: (message: string) => void;
}) {
  const [details, setDetails] = useState(() => initial(novel));
  const [baseline] = useState(() => JSON.stringify(initial(novel)));
  const [tag, setTag] = useState("");
  const [readingCover, setReadingCover] = useState(false);
  useEffect(() => onDirty(JSON.stringify(details) !== baseline), [baseline, details, onDirty]);

  function toggle(key: "genres" | "tags" | "warnings", value: string, limit: number) {
    setDetails((prev) => ({ ...prev, [key]: prev[key].includes(value) ? prev[key].filter((item) => item !== value) : prev[key].length < limit ? [...prev[key], value] : prev[key] }));
  }
  function coverFile(file?: File) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2_000_000) {
      onError("Choose a PNG, JPEG or WebP cover no larger than 2 MB.");
      return;
    }
    const reader = new FileReader();
    setReadingCover(true);
    reader.onerror = () => onError("Could not read the cover image.");
    reader.onload = () => {
      const cover = reader.result;
      if (typeof cover === "string") setDetails((old) => ({ ...old, cover }));
    };
    reader.onloadend = () => setReadingCover(false);
    reader.readAsDataURL(file);
  }
  return <main className="form-page"><div className="form-layout"><form onSubmit={(event) => { event.preventDefault(); onSave(details); }}>
    <button type="button" className="back" onClick={onCancel}>← BACK</button>
    <h1>{novel ? "EDIT WORLD" : "FORGE NEW WORLD"}</h1><p className="subtitle">{novel ? "UPDATE YOUR NOVEL DETAILS" : "PROJECT INITIALIZATION PHASE"}</p>
    <div className="form-fields"><div className="two-fields"><label>NOVEL TITLE<input required maxLength={500} placeholder="Enter title..." value={details.title} onChange={(event) => setDetails({ ...details, title: event.target.value })} /></label>
      <label>COVER IMAGE <span className="muted">(LOCAL FILE, UP TO 2 MB)</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => coverFile(event.target.files?.[0])} />{details.cover && <button type="button" className="text-button" onClick={() => setDetails({ ...details, cover: "" })}>Remove cover</button>}</label></div>
      <label>SYNOPSIS (DESCRIPTION)<textarea placeholder="Tell the world about your story..." value={details.synopsis} maxLength={50000} onChange={(event) => setDetails({ ...details, synopsis: event.target.value })} /></label>
      <Choice label="GENRES" items={GENRES} selected={details.genres} limit={3} toggle={(item) => toggle("genres", item, 3)} />
      <Choice label="TAGS" items={TAGS} selected={details.tags} limit={10} toggle={(item) => toggle("tags", item, 10)} />
      <div className="custom-tag"><input aria-label="Custom tag" placeholder="Add a custom tag..." maxLength={80} value={tag} onChange={(event) => setTag(event.target.value)} /><button type="button" className="button" onClick={() => { const value = tag.trim().replace(/^#/, "").toUpperCase(); if (value && !details.tags.includes(value) && details.tags.length < 10) { toggle("tags", value, 10); setTag(""); } }}>ADD TAG</button></div>
      <div className="chips">{details.tags.filter((item) => !TAGS.includes(item)).map((item) => <button type="button" key={item} onClick={() => toggle("tags", item, 10)}>{item} ×</button>)}</div>
      <Choice label="CONTENT WARNINGS" items={WARNINGS} selected={details.warnings} limit={10} toggle={(item) => toggle("warnings", item, 10)} />
      <label className="checkbox"><input type="checkbox" checked={details.mature} onChange={(event) => setDetails({ ...details, mature: event.target.checked })} /> MATURE CONTENT (18+)</label>
      <button className="button light" type="submit" disabled={busy || readingCover}>{busy ? "SAVING..." : novel ? "SAVE CHANGES" : "CREATE NOVEL"}</button>
    </div>
  </form><aside className="preview"><h4>LIVE PREVIEW</h4><div className="preview-cover"><Cover novel={{ title: details.title || "Untitled Novel", cover: details.cover }} /><div className="cover-label"><b>{details.title || "Untitled Novel"}</b></div></div><p>Your project stays private on this device.</p></aside></div></main>;
}

function Choice({ label, items, selected, limit, toggle }: { label: string; items: string[]; selected: string[]; limit: number; toggle: (item: string) => void }) {
  return <div><label>{label} (MAX {limit}) <span className="muted">{selected.length}/{limit}</span></label><div className="choices">{items.map((item) => <button type="button" key={item} aria-pressed={selected.includes(item)} onClick={() => toggle(item)}>{item}</button>)}</div></div>;
}
