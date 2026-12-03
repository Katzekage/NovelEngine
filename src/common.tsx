import type { Novel } from "./types";

export const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

export function Cover({ novel }: { novel: Pick<Novel, "title" | "cover"> }) {
  return novel.cover ? <img className="cover-image" src={novel.cover} alt={`${novel.title} cover`} /> : <div className="cover-placeholder"><span>◈</span><strong>{novel.title}</strong><small>YOUR STORY</small></div>;
}
