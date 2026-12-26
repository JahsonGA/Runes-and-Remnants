// =========================================================
// Runes & Remnants — build the in-world guide
//
//   npm run build:guide
//
// Writes packs/guide/: one JournalEntry, "Runes & Remnants Guide", with how-to
// pages and reference pages generated from the module's own tables. The pages
// themselves are in scripts/guide-pages.mjs.
//
// GENERATED, NOT AUTHORED. Edit guide-pages.mjs or the tables, then rebuild;
// an edit made in Foundry is overwritten by the next build. Ids come from
// names, so an unchanged rebuild writes the same ids and links keep working.
// =========================================================

import { ClassicLevel } from "classic-level";
import fs from "node:fs";
import { guidePages } from "./guide-pages.mjs";
import { GUIDE_NAME } from "../src/ui/help.js";

const PACK = "packs/guide";
const MODULE_ID = "runes-and-remnants";
const ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** A stable 16-character id for a name (same scheme as build-recipe-journal). */
function idFor(text) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + text.charCodeAt(i) + i, 0x85ebca6b) >>> 0;
  }
  let id = "";
  for (let i = 0; i < 16; i++) {
    const mix = (i % 2 ? h1 : h2) >>> ((i % 8) * 3);
    id += ALPHABET[(mix + i * 7) % ALPHABET.length];
    if (i % 2) h1 = Math.imul(h1, 0x27220a95) >>> 0;
    else h2 = Math.imul(h2, 0x165667b1) >>> 0;
  }
  return id;
}

const pages = guidePages();
const entryId = idFor(GUIDE_NAME);

fs.rmSync(PACK, { recursive: true, force: true });
fs.mkdirSync(PACK, { recursive: true });
const db = new ClassicLevel(PACK, { valueEncoding: "json" });
await db.open();
await db.clear();

const pageIds = [];
for (const [i, page] of pages.entries()) {
  const pageId = idFor(`${GUIDE_NAME}::${page.name}`);
  pageIds.push(pageId);
  const key = `!journal.pages!${entryId}.${pageId}`;
  await db.put(key, {
    _id: pageId,
    name: page.name,
    type: "text",
    title: { show: true, level: 1 },
    text: { format: 1, content: page.html.trim() },
    sort: (i + 1) * 100000,
    ownership: { default: -1 },
    flags: { [MODULE_ID]: { generated: true } },
    _key: key
  });
}

await db.put(`!journal!${entryId}`, {
  _id: entryId,
  name: GUIDE_NAME,
  // Foundry loads only the pages an entry lists here. Left empty, the pages
  // sit in the pack but the journal opens blank.
  pages: pageIds,
  folder: null,
  sort: 0,
  ownership: { default: 2 },   // everyone can read it
  flags: { [MODULE_ID]: { generated: true, source: "scripts/build-guide-journal.mjs" } },
  _key: `!journal!${entryId}`
});

await db.compactRange("\x00", "\uffff");
await db.close();
console.log(`Built ${PACK}: "${GUIDE_NAME}", ${pages.length} pages`);
for (const p of pages) console.log(`  ${p.name.padEnd(28)} ${p.html.length} chars`);
