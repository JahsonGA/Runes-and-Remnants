// =========================================================
// Runes & Remnants — reading a shipped compendium
//
// Foundry has stored packs as LevelDB directories since v11; the single-file
// NeDB `.db` format is legacy. Editing a compendium in Foundry produces
// LevelDB, so that is what the repo ships and what the tests read.
//
// Keys look like `!items!<id>`. Anything with more segments is an embedded
// document — an effect or an activity belonging to an item — and must not be
// counted as a pack entry in its own right.
// =========================================================

import { ClassicLevel } from "classic-level";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Open a throwaway copy of the pack.
 *
 * LevelDB writes a new log and manifest every time it opens a directory, so
 * reading a pack in place made every test run dirty the working tree. The copy
 * is read and discarded; the repo's own files are never touched.
 */
async function withCopy(dir, fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rnr-read-"));
  fs.cpSync(dir, tmp, { recursive: true });
  const db = new ClassicLevel(tmp, { valueEncoding: "json" });
  try {
    return await fn(db);
  } finally {
    await db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const TOP_LEVEL_SEGMENTS = 3;   // "", "items", "<id>"

/**
 * Every top-level document in a pack.
 * @param {string} dir   path to the pack directory, e.g. "packs/harvest-items"
 * @param {string} type  document key, "items" or "journal"
 * @returns {Promise<object[]>}
 */
export async function readPack(dir, type = "items") {
  const prefix = `!${type}!`;
  return withCopy(dir, async db => {
    const docs = [];
    for await (const [key, value] of db.iterator()) {
      if (!key.startsWith(prefix)) continue;
      if (key.split("!").length > TOP_LEVEL_SEGMENTS) continue;
      docs.push(value);
    }
    return docs;
  });
}

/**
 * The pages belonging to a journal entry.
 *
 * Stored under their own key — `!journal.pages!<entryId>.<pageId>` — rather
 * than inside the entry, which is why readPack's top-level filter skips them.
 */
export async function readJournalPages(dir) {
  const pages = await withCopy(dir, async db => {
    const out = [];
    for await (const [key, value] of db.iterator()) {
      if (key.startsWith("!journal.pages!")) out.push(value);
    }
    return out;
  });
  return pages.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
}
