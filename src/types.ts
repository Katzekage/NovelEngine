export type Chapter = { id: string; title: string; content: string; note: string };
export type NovelDetails = { title: string; synopsis: string; cover: string; genres: string[]; tags: string[]; warnings: string[]; mature: boolean };
export type Novel = { id: string; createdAt: string; updatedAt: string; chapters: Chapter[] } & Partial<Omit<NovelDetails, "title">> & Pick<NovelDetails, "title">;
export type Library = { version: number; novels: Novel[] };

declare global {
  interface Window {
    novelEngine: {
      list(): Promise<Library>;
      createNovel(details: NovelDetails): Promise<Novel>;
      updateNovel(id: string, details: NovelDetails): Promise<Novel>;
      deleteNovel(id: string): Promise<void>;
      createChapter(novelId: string): Promise<Chapter>;
      saveChapter(novelId: string, chapterId: string, values: Pick<Chapter, "title" | "content" | "note">): Promise<Chapter>;
      deleteChapter(novelId: string, chapterId: string): Promise<void>;
      libraryPath(): Promise<string>;
      isFullScreen(): Promise<boolean>;
      setFullScreen(value: boolean): Promise<void>;
      onFullScreen(callback: (value: boolean) => void): () => void;
      models(): Promise<string[]>;
      generate(request: { model: string; prompt: string }): Promise<void>;
      cancel(): Promise<void>;
      onText(callback: (text: string) => void): () => void;
    };
  }
}
