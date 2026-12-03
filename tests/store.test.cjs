const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../electron/store.cjs");

async function setup(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "novel-engine-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return createStore(dir);
}

test("library persists novels, chapters and edits across restarts", async (t) => {
  const store = await setup(t);
  const novel = await store.createNovel("  The Night  ");
  const chapter = await store.createChapter(novel.id);
  await store.saveChapter(novel.id, chapter.id, { title: "First", content: "<p>Hello</p>", note: "A clue" });
  const reopened = createStore(path.dirname(store.file));
  const library = await reopened.list();
  assert.equal(library.novels[0].title, "The Night");
  assert.deepEqual(library.novels[0].chapters[0], { id: chapter.id, title: "First", content: "<p>Hello</p>", note: "A clue" });
  await reopened.deleteChapter(novel.id, chapter.id);
  assert.equal((await reopened.list()).novels[0].chapters.length, 0);
  await reopened.deleteNovel(novel.id);
  assert.deepEqual((await reopened.list()).novels, []);
});

test("concurrent mutations are serialized and a failure does not poison the queue", async (t) => {
  const store = await setup(t);
  await assert.rejects(store.createNovel("  "), /Title/);
  await Promise.all(Array.from({ length: 10 }, (_, index) => store.createNovel(`Story ${index}`)));
  assert.equal((await store.list()).novels.length, 10);
  await assert.rejects(store.deleteChapter("missing", "missing"), /Novel not found/);
  assert.equal((await store.list()).novels.length, 10);
});

test("malformed or unsupported library is not silently replaced", async (t) => {
  const store = await setup(t);
  await fs.writeFile(store.file, '{"version":2,"novels":[]}');
  await assert.rejects(store.list(), /unsupported format/);
  await assert.rejects(store.createNovel("Test"), /unsupported format/);
  assert.equal(await fs.readFile(store.file, "utf8"), '{"version":2,"novels":[]}');
});
