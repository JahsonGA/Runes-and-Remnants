import { describe, it, expect } from "vitest";
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readPack, readJournalPages } from "./read-pack.mjs";
import { ALCHEMY_INGREDIENTS } from "../src/data/alchemy.js";

// What ships is what is committed. If a pack's data only lives in a .log that
// was never committed, the working tree passes every other test while a fresh
// clone opens an empty pack. So read the packs out of HEAD, not the disk.

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rnr-packs-"));
let archived = true;
try {
  const repo = process.cwd();
  // cwd rather than tar -C: GNU tar reads "C:\..." as a remote host.
  execSync(`git -C "${repo}" archive HEAD packs | tar -x`, { cwd: tmp, stdio: "pipe", shell: true });
} catch {
  archived = false;   // not a git checkout (e.g. a zip) - nothing to compare
}

describe.skipIf(!archived)("packs as committed", () => {
  it("alchemy-items opens with its items", async () => {
    expect((await readPack(path.join(tmp, "packs/alchemy-items"))).length).toBeGreaterThanOrEqual(10);
  });
  it("alchemy-ingredients opens with its items", async () => {
    expect((await readPack(path.join(tmp, "packs/alchemy-ingredients"))).length).toBe(ALCHEMY_INGREDIENTS.length);
  });
  it("harvest-items opens with its items", async () => {
    expect((await readPack(path.join(tmp, "packs/harvest-items"))).length).toBeGreaterThanOrEqual(70);
  });
  it("recipes opens with its journal and pages", async () => {
    expect((await readPack(path.join(tmp, "packs/recipes"), "journal")).length).toBe(1);
    expect((await readJournalPages(path.join(tmp, "packs/recipes"))).length).toBeGreaterThanOrEqual(9);
  });
});
