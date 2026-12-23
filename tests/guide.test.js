import { describe, it, expect } from "vitest";
import { readPack, readJournalPages } from "./read-pack.mjs";
import { guidePages, allComponents, componentUses, gearCombinations, componentSources } from "../scripts/guide-pages.mjs";
import { ENCHANTMENTS } from "../src/data/enchanting.js";
import { COMPONENT_PROPERTIES } from "../src/data/reagents.js";
import { GUIDE_NAME } from "../src/ui/help.js";

// The guide is generated from the tables the code reads. These check it
// covers everything those tables hold, and that the shipped pack is a
// current build of it rather than a stale one.

const pages = guidePages();
const byName = Object.fromEntries(pages.map(p => [p.name, p.html]));

describe("the guide's content", () => {
  it("has the how-to pages and the three reference pages, in reading order", () => {
    expect(pages.map(p => p.name)).toEqual([
      "Getting Started", "Harvesting", "Crafting and Alchemy", "Enchanting", "Settings",
      "Components", "What Each Component Makes", "Gear Combinations"
    ]);
  });

  it("lists every component the harvest table can drop, with its properties", () => {
    for (const name of allComponents()) {
      expect(byName["Components"], name).toContain(`<strong>${name.replace(/&/g, "&amp;")}</strong>`);
      expect(COMPONENT_PROPERTIES[name], `${name} has no properties`).toBeTruthy();
    }
  });

  it("says what every component makes, and every component makes something", () => {
    for (const name of allComponents()) {
      expect(byName["What Each Component Makes"], name).toContain(`<strong>${name}</strong>`);
      const u = componentUses(name);
      expect(u.gearCategories.length + u.potions.length + u.enchantments.length, `${name} makes nothing`).toBeGreaterThan(0);
    }
  });

  it("gives a worked combination for every enchantment, with a part that really carries its property", () => {
    const combos = gearCombinations();
    expect(combos.map(c => c.enchantment).sort()).toEqual(ENCHANTMENTS.map(e => e.name).sort());
    for (const c of combos) {
      const e = ENCHANTMENTS.find(x => x.name === c.enchantment);
      expect(c.part, c.enchantment).toBeTruthy();
      expect(COMPONENT_PROPERTIES[c.part]).toContain(e.property);
      expect(componentSources().get(c.part).length, `${c.part} drops from nothing`).toBeGreaterThan(0);
      expect(c.baseCraftable, `${c.base} isn't a recipe`).toBe(true);
      expect(c.remnant === null || typeof c.remnant === "string").toBe(true);
    }
  });

  it("names the buttons by their real labels", () => {
    expect(byName["Crafting and Alchemy"]).toContain("Craft it");
    expect(byName["Crafting and Alchemy"]).toContain("Brew it");
    expect(byName["Enchanting"]).toContain("Bind it");
  });
});

describe("the shipped Guide pack", () => {
  it("is a current build: one entry, the same pages with the same text", async () => {
    const entries = await readPack("packs/guide", "journal");
    expect(entries.map(e => e.name)).toEqual([GUIDE_NAME]);
    expect(entries[0].ownership?.default).toBe(2);   // every player can read it
    const shipped = await readJournalPages("packs/guide");
    expect(shipped.map(p => p.name)).toEqual(pages.map(p => p.name));
    // Foundry loads only the pages the entry lists, so every one must be linked.
    expect([...entries[0].pages].sort()).toEqual(shipped.map(p => p._id).sort());
    for (const [i, p] of shipped.entries()) {
      expect(p.text.content, `"${p.name}" is stale: run npm run build:guide`).toBe(pages[i].html.trim());
    }
  });
});
