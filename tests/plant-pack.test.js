import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { readPack } from "./read-pack.mjs";
import { ALCHEMY_INGREDIENTS, ALCHEMY_SRD_ITEM } from "../src/data/alchemy.js";
import { REMEDY_NAME } from "../src/data/alchemy-effects.js";
import { searchablePacks } from "../src/craft/grant.js";

// The alchemy-ingredients pack is generated from ALCHEMY_INGREDIENTS by
// scripts/build-plant-items.mjs. These tests hold it to that table, so the
// pack can't quietly drift from the rules the crafting bench enforces.

const MODULE_ID = "runes-and-remnants";
const items = await readPack("packs/alchemy-ingredients");
const byName = new Map(items.map(i => [i.name, i]));
const manifest = JSON.parse(fs.readFileSync("module.json", "utf8"));

// Icons already shipped on items in the other packs, so each one is known to exist.
const knownIcons = new Set([
  ...(await readPack("packs/harvest-items")).map(i => i.img),
  ...(await readPack("packs/alchemy-items")).map(i => i.img)
]);

describe("alchemy-ingredients pack ↔ the ingredient table", () => {
  it("holds exactly one item per ingredient", () => {
    expect(items.length).toBe(ALCHEMY_INGREDIENTS.length);
    expect([...byName.keys()].sort()).toEqual(ALCHEMY_INGREDIENTS.map(i => i.name).sort());
  });

  it("carries each ingredient's rules unchanged in its flags", () => {
    const drift = [];
    for (const spec of ALCHEMY_INGREDIENTS) {
      const got = byName.get(spec.name)?.flags?.[MODULE_ID]?.ingredient;
      const want = {
        role: spec.role, rarity: spec.rarity, dc: spec.dc, terrain: spec.terrain,
        locked: Boolean(spec.locked), effect: spec.effect, ...(spec.note ? { note: spec.note } : {})
      };
      try { expect(got).toEqual(want); } catch { drift.push(spec.name); }
    }
    expect(drift, `pack disagrees with alchemy.js for: ${drift.join(", ")} — run npm run build:plants`)
      .toEqual([]);
  });

  it("maps rarity onto dnd5e's keys", () => {
    const key = { "common": "common", "uncommon": "uncommon", "rare": "rare", "very-rare": "veryRare" };
    for (const spec of ALCHEMY_INGREDIENTS) {
      expect(byName.get(spec.name).system.rarity, spec.name).toBe(key[spec.rarity]);
    }
  });

  it("states the rules, the look and the effect in every description", () => {
    for (const spec of ALCHEMY_INGREDIENTS) {
      const html = byName.get(spec.name).system.description.value;
      const [rules, look, effect] = html.match(/<p>.*?<\/p>/g) ?? [];
      expect(rules, spec.name).toContain(spec.terrain.join(", "));
      expect(look?.length ?? 0, `${spec.name} has no description text`).toBeGreaterThan(40);
      expect(effect, spec.name).toContain("In a brew.");
      expect(html.includes("Locked:"), `${spec.name} lock line`).toBe(Boolean(spec.locked));
    }
  });
});

describe("alchemy-ingredients pack — integrity", () => {
  it("every entry has a unique 16-character _id", () => {
    const ids = items.map(i => i._id);
    expect(ids.every(id => /^[A-Za-z0-9]{16}$/.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("is plain dnd5e loot, with no world-export baggage", () => {
    for (const i of items) {
      expect(i.type, i.name).toBe("loot");
      expect(i.system.type.value, i.name).toBe("material");
      expect(i.flags?.exportSource, i.name).toBeUndefined();
      expect(i.flags?.["scene-packer"], i.name).toBeUndefined();
    }
  });

  it("uses only icons that already ship elsewhere in the module", () => {
    const unknown = items.filter(i => !knownIcons.has(i.img)).map(i => `${i.name}: ${i.img}`);
    expect(unknown).toEqual([]);
  });

  it("is declared in module.json", () => {
    expect(manifest.packs.find(p => p.name === "alchemy-ingredients"))
      .toMatchObject({ path: "packs/alchemy-ingredients", type: "Item", system: "dnd5e" });
  });
});

describe("a brew never hands over a raw ingredient", () => {
  // findCraftedItem looks a brew up by name across every Item pack except
  // harvest-items. A brew whose name is also an ingredient's (Primordial
  // Balm) must reach the remedy in alchemy-items, which it does only while
  // alchemy-items is declared, and so searched, first.
  const brewNames = new Set([...Object.values(REMEDY_NAME), ...Object.values(ALCHEMY_SRD_ITEM)]);
  const shared = [...byName.keys()].filter(n => brewNames.has(n));

  it("knows which names are shared", () => {
    expect(shared).toEqual(["Primordial Balm"]);
  });

  it("searches alchemy-items before alchemy-ingredients", () => {
    const fake = manifest.packs.filter(p => p.type === "Item").map(p => ({
      documentName: "Item",
      collection: `${MODULE_ID}.${p.name}`,
      metadata: { packageName: MODULE_ID, packageType: "module" }
    }));
    const order = searchablePacks(fake).map(p => p.collection);
    expect(order.indexOf(`${MODULE_ID}.alchemy-items`))
      .toBeLessThan(order.indexOf(`${MODULE_ID}.alchemy-ingredients`));
  });
});
