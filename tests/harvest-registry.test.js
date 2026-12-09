import { describe, it, expect, afterEach } from "vitest";
import {
  registerHarvestTables, clearHarvestTables, allHarvestTables, harvestSkillTable, harvestPackIds,
  getHarvestOptions, normaliseCreatureType, skillForType, getComponentDC, buildHarvestList,
  lowestComponentDC, HARVEST_PACK_ID, HARVEST_SKILL_KEY, HARVEST_SKILLS, HARVEST_SKILL_BY_TYPE
} from "../src/harvest/logic.js";
import { HARVEST_TABLE } from "../src/data/harvest-table.js";
import { buildApi } from "../src/api.js";

afterEach(() => clearHarvestTables());

const itemsAt = (type, dc) => getHarvestOptions(type).find(t => t.dc === dc)?.items ?? [];

describe("registered creature harvest tables", () => {
  it("with nothing registered, the table is exactly what shipped", () => {
    expect(allHarvestTables()).toEqual(HARVEST_TABLE);
    expect(harvestSkillTable()).toEqual(HARVEST_SKILL_BY_TYPE);
    expect(harvestPackIds()).toEqual([HARVEST_PACK_ID]);
  });

  it("never mutates the shipped table", () => {
    const before = JSON.stringify(HARVEST_TABLE);
    registerHarvestTables([{ type: "beast", tiers: [{ dc: 5, items: ["Whisker"] }] }]);
    registerHarvestTables([{ type: "dragon", mode: "replace", tiers: [{ dc: 5, items: ["Ash"] }] }]);
    allHarvestTables();
    expect(JSON.stringify(HARVEST_TABLE)).toBe(before);
  });

  it("adds a brand-new creature type, and the type is then recognised", () => {
    expect(registerHarvestTables([{
      type: "Shadowborn", skill: "Arcana", pack: "my-exp.harvest-items",
      tiers: [{ dc: 10, items: ["Umbral Ichor"] }, { dc: 20, items: ["Shade Heart"] }]
    }], { source: "Test Expansion" })).toBe(1);

    expect(normaliseCreatureType("shadowborn")).toBe("shadowborn");
    expect(normaliseCreatureType({ value: "custom", custom: "Shadowborn (Lesser)" })).toBe("shadowborn");
    expect(getHarvestOptions("shadowborn").map(t => t.dc)).toEqual([10, 20]);
    expect(skillForType("shadowborn")).toBe("Arcana");
    expect(harvestPackIds()).toEqual([HARVEST_PACK_ID, "my-exp.harvest-items"]);
  });

  it("extends an existing type: new components join the matching tier, or a new tier", () => {
    registerHarvestTables([{ type: "beast", tiers: [{ dc: 5, items: ["Whisker"] }, { dc: 30, items: ["Alpha Fang"] }] }]);
    expect(itemsAt("beast", 5)).toContain("Whisker");
    expect(itemsAt("beast", 5)).toContain("Eye");          // shipped items stay
    expect(itemsAt("beast", 30)).toEqual(["Alpha Fang"]);
    const dcs = getHarvestOptions("beast").map(t => t.dc);
    expect(dcs).toEqual([...dcs].sort((a, b) => a - b));
  });

  it("extending moves a component instead of listing it twice", () => {
    registerHarvestTables([{ type: "beast", tiers: [{ dc: 20, items: ["Heart"] }] }]);
    const holding = getHarvestOptions("beast").filter(t => t.items.includes("Heart"));
    expect(holding.map(t => t.dc)).toEqual([20]);
    expect(getComponentDC("beast", "Heart")).toBe(20);
  });

  it("drops a tier that a move empties", () => {
    registerHarvestTables([{ type: "beast", tiers: [{ dc: 25, items: ["Chitin", "Pelt", "Fur"] }] }]);
    expect(getHarvestOptions("beast").map(t => t.dc)).not.toContain(20);
  });

  it("replace swaps the type's whole table", () => {
    registerHarvestTables([{ type: "dragon", mode: "replace", tiers: [{ dc: 15, items: ["Ash Scale"] }] }]);
    expect(getHarvestOptions("dragon")).toEqual([{ dc: 15, items: ["Ash Scale"] }]);
  });

  it("two owners extending the same type stack rather than overwrite", () => {
    registerHarvestTables([{ type: "beast", tiers: [{ dc: 5, items: ["From A"] }] }], { source: "A" });
    registerHarvestTables([{ type: "beast", tiers: [{ dc: 5, items: ["From B"] }] }], { source: "B" });
    expect(itemsAt("beast", 5)).toEqual(expect.arrayContaining(["From A", "From B"]));
  });

  it("the same owner re-registering a type replaces its own earlier entry", () => {
    registerHarvestTables([{ type: "beast", tiers: [{ dc: 5, items: ["Old"] }] }], { source: "A" });
    registerHarvestTables([{ type: "beast", tiers: [{ dc: 5, items: ["New"] }] }], { source: "A" });
    expect(itemsAt("beast", 5)).toContain("New");
    expect(itemsAt("beast", 5)).not.toContain("Old");
  });

  it("clearing one owner restores what it changed and leaves others", () => {
    registerHarvestTables([{ type: "beast", tiers: [{ dc: 20, items: ["Heart"] }] }], { source: "A" });
    registerHarvestTables([{ type: "ooze", tiers: [{ dc: 5, items: ["Goo"] }] }], { source: "B" });
    clearHarvestTables("A");
    expect(getComponentDC("beast", "Heart")).toBe(15);
    expect(itemsAt("ooze", 5)).toContain("Goo");
  });

  it("registered components price into the cumulative harvest list", () => {
    registerHarvestTables([{ type: "shadowborn", tiers: [{ dc: 10, items: ["Umbral Ichor"] }, { dc: 20, items: ["Shade Heart"] }] }]);
    const list = buildHarvestList(["Umbral Ichor", "Shade Heart"], "shadowborn", 1);
    expect(list.map(e => e.harvestDC)).toEqual([10, 30]);
    expect(list.every(e => !e.unknown)).toBe(true);
  });

  it("an unstamped registered component still finds its lowest DC", () => {
    registerHarvestTables([{ type: "shadowborn", tiers: [{ dc: 10, items: ["Umbral Ichor"] }] }]);
    expect(lowestComponentDC("Umbral Ichor")).toBe(10);
  });

  it("rejects junk: no type, no usable tiers, bad DCs, non-string items", () => {
    expect(registerHarvestTables([
      null,
      { tiers: [{ dc: 5, items: ["X"] }] },
      { type: "beast" },
      { type: "beast", tiers: [{ dc: 0, items: ["X"] }, { dc: "10", items: ["Y"] }] },
      { type: "beast", tiers: [{ dc: 5, items: [42, "", null] }] }
    ])).toBe(0);
    expect(allHarvestTables()).toEqual(HARVEST_TABLE);
  });

  it("ignores a skill that is not a dnd5e skill, keeping the shipped one", () => {
    registerHarvestTables([{ type: "beast", skill: "Cooking", tiers: [{ dc: 5, items: ["Whisker"] }] }]);
    expect(skillForType("beast")).toBe("Survival");
  });

  it("a registered skill overrides the shipped one for that type", () => {
    registerHarvestTables([{ type: "beast", skill: "Nature", tiers: [{ dc: 5, items: ["Whisker"] }] }]);
    expect(skillForType("beast")).toBe("Nature");
  });
});

describe("skill keys", () => {
  it("covers every skill, including the two whose key is not their first letters", () => {
    expect(HARVEST_SKILLS).toHaveLength(18);
    expect(HARVEST_SKILL_KEY.Perception).toBe("prc");
    expect(HARVEST_SKILL_KEY["Sleight of Hand"]).toBe("slt");
    for (const skill of Object.values(HARVEST_SKILL_BY_TYPE)) expect(HARVEST_SKILL_KEY[skill]).toBeTruthy();
  });
});

describe("through the public API", () => {
  it("api.register.harvestTables / list / unregister", () => {
    const api = buildApi();
    expect(api.contentTypes).toContain("harvestTables");
    api.register.harvestTables([{ type: "shadowborn", tiers: [{ dc: 10, items: ["Umbral Ichor"] }] }], { source: "Test" });
    expect(api.list.harvestTables().shadowborn).toEqual([{ dc: 10, items: ["Umbral Ichor"] }]);
    expect(api.registered.harvestTables()).toHaveLength(1);
    api.unregister.harvestTables("Test");
    expect(api.list.harvestTables().shadowborn).toBeUndefined();
  });
});
