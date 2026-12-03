export type Chapter = { id: string; title: string; content: string; note: string };
export type Novel = { id: string; title: string; createdAt: string; updatedAt: string; chapters: Chapter[] };
export type Library = { version: number; novels: Novel[] };

declare global {
  interface Window {
    novelEngine: {
      list(): Promise<Library>;
      createNovel(title: string): Promise<Novel>;
      deleteNovel(id: string): Promise<void>;
      createChapter(novelId: string): Promise<Chapter>;
      saveChapter(novelId: string, chapterId: string, values: Pick<Chapter, "title" | "content" | "note">): Promise<Chapter>;
      deleteChapter(novelId: string, chapterId: string): Promise<void>;
      libraryPath(): Promise<string>;
      models(): Promise<string[]>;
      generate(request: { model: string; prompt: string }): Promise<void>;
      cancel(): Promise<void>;
      onText(callback: (text: string) => void): () => void;
    };
  }
}
