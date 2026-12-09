// =========================================================
// Runes & Remnants — compact the LevelDB packs
//
//   npm run packs:compact
//
// Opening a pack rotates its write-ahead .log and MANIFEST, which is why git
// keeps reporting changes nobody made. Compacting folds everything into .ldb
// files and leaves an empty log, so the pack is safe to commit as-is.
// Run it after real pack edits, then commit once.
// =========================================================

import { ClassicLevel } from "classic-level";
import fs from "node:fs";
import path from "node:path";

const PACKS = "packs";

for (const name of fs.readdirSync(PACKS)) {
  const dir = path.join(PACKS, name);
  if (!fs.statSync(dir).isDirectory()) continue;

  const db = new ClassicLevel(dir, { valueEncoding: "json" });
  await db.open();
  let count = 0;
  for await (const _ of db.keys()) count++;
  await db.compactRange("\x00", "\uffff");
  await db.close();
  console.log(`compacted ${dir} (${count} keys)`);
}
