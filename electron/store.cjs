const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

function requireText(value, label, max = 500) {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new Error(`${label} must be between 1 and ${max} characters.`);
  }
  return value.trim();
}

function optionalText(value, label, max) {
  if (typeof value !== "string" || value.length > max) {
    throw new Error(`${label} must be at most ${max} characters.`);
  }
  return value;
}

function novelDetails(values) {
  const list = (value, label, limit) => {
    if (!Array.isArray(value) || value.length > limit) throw new Error(`${label} must contain at most ${limit} entries.`);
    return value.map((item) => requireText(item, label, 80));
  };
  const cover = optionalText(values?.cover, "Cover", 3_000_000);
  if (cover && !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(cover)) {
    throw new Error("Cover must be a local PNG, JPEG, or WebP image.");
  }
  if (typeof values?.mature !== "boolean") throw new Error("Invalid mature content setting.");
  return {
    title: requireText(values?.title, "Title"),
    synopsis: optionalText(values?.synopsis, "Synopsis", 50000),
    cover,
    genres: list(values?.genres, "Genres", 3),
    tags: list(values?.tags, "Tags", 10),
    warnings: list(values?.warnings, "Warnings", 10),
    mature: values.mature,
  };
}

function createStore(directory) {
  const file = path.join(directory, "library.json");
  let queue = Promise.resolve();

  async function read() {
    let text;
    try {
      text = await fs.readFile(file, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") return { version: 1, novels: [] };
      throw error;
    }
    const data = JSON.parse(text);
    if (data.version !== 1 || !Array.isArray(data.novels)) {
      throw new Error("The library file has an unsupported format. Your file was not changed.");
    }
    return data;
  }

  async function write(data) {
    await fs.mkdir(directory, { recursive: true });
    const temp = path.join(directory, `library.${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temp, JSON.stringify(data, null, 2), { encoding: "utf8", flag: "wx" });
      await fs.rename(temp, file);
    } catch (error) {
      await fs.rm(temp, { force: true }).catch(() => {});
      throw error;
    }
  }

  function update(action) {
    const next = queue.then(async () => {
      const data = await read();
      const result = action(data);
      await write(data);
      return result;
    });
    queue = next.catch(() => {});
    return next;
  }

  function novelById(data, id) {
    const novel = data.novels.find((item) => item.id === id);
    if (!novel) throw new Error("Novel not found.");
    return novel;
  }

  return {
    file,
    list: () => queue.then(read),
    createNovel: (title) => update((data) => {
      const now = new Date().toISOString();
      const details = typeof title === "string"
        ? novelDetails({ title, synopsis: "", cover: "", genres: [], tags: [], warnings: [], mature: false })
        : novelDetails(title);
      const novel = { id: randomUUID(), ...details, createdAt: now, updatedAt: now, chapters: [] };
      data.novels.unshift(novel);
      return novel;
    }),
    updateNovel: (id, values) => update((data) => {
      const novel = novelById(data, id);
      Object.assign(novel, novelDetails(values), { updatedAt: new Date().toISOString() });
      return novel;
    }),
    deleteNovel: (id) => update((data) => {
      novelById(data, id);
      data.novels = data.novels.filter((novel) => novel.id !== id);
    }),
    createChapter: (novelId) => update((data) => {
      const novel = novelById(data, novelId);
      const chapter = { id: randomUUID(), title: `Chapter ${novel.chapters.length + 1}`, content: "<p></p>", note: "" };
      novel.chapters.push(chapter);
      novel.updatedAt = new Date().toISOString();
      return chapter;
    }),
    saveChapter: (novelId, chapterId, values) => update((data) => {
      const novel = novelById(data, novelId);
      const chapter = novel.chapters.find((item) => item.id === chapterId);
      if (!chapter) throw new Error("Chapter not found.");
      chapter.title = requireText(values?.title, "Chapter title");
      chapter.content = optionalText(values?.content, "Chapter content", 1000000);
      chapter.note = optionalText(values?.note, "Chapter note", 20000);
      novel.updatedAt = new Date().toISOString();
      return chapter;
    }),
    deleteChapter: (novelId, chapterId) => update((data) => {
      const novel = novelById(data, novelId);
      if (!novel.chapters.some((chapter) => chapter.id === chapterId)) throw new Error("Chapter not found.");
      novel.chapters = novel.chapters.filter((chapter) => chapter.id !== chapterId);
      novel.updatedAt = new Date().toISOString();
    }),
  };
}

module.exports = { createStore };
