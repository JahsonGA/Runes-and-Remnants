import { describe, it, expect, afterEach, vi } from "vitest";
import { buildApi, API_VERSION, CONTENT_TYPES, READY_HOOK } from "../src/api.js";
import { clearExtraRecipes, getRecipe, allRecipes, registerExtraRecipes } from "../src/craft/logic.js";
import { clearSpiritAbilities, getAbility } from "../src/enchant/spirit.js";
import { MANUFACTURING_TABLE } from "../src/data/manufacturing.js";
import { SPIRIT_ABILITIES } from "../src/data/spirit.js";
import { PACK_OWNER } from "../src/craft/extras.js";

afterEach(() => {
  clearExtraRecipes();
  clearSpiritAbilities();
});

const blade = { name: "Hollowsteel Blade", category: "Expansion Weapons", tools: ["Smith's tools"], hours: 12, dc: 16 };

describe("public API", () => {
  it("reports a semver version and the hook name expansions listen for", () => {
    const api = buildApi();
    expect(api.version).toBe(API_VERSION);
    expect(API_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(READY_HOOK).toBe("runesAndRemnants.ready");
  });

  it("exposes register / unregister / list / registered for every content type", () => {
    const api = buildApi();
    expect(api.contentTypes).toEqual(CONTENT_TYPES);
    for (const group of ["register", "unregister", "list", "registered"]) {
      expect(Object.keys(api[group])).toEqual([...CONTENT_TYPES]);
      for (const fn of Object.values(api[group])) expect(typeof fn).toBe("function");
    }
  });

  it("is frozen, so one module cannot swap out another's functions", () => {
    const api = buildApi();
    expect(Object.isFrozen(api)).toBe(true);
    expect(Object.isFrozen(api.register)).toBe(true);
  });

  it("still opens the hub the way macros already call it", () => {
    const RunesHub = { open: vi.fn() };
    buildApi({ RunesHub }).openHub({ tab: "craft" });
    expect(RunesHub.open).toHaveBeenCalledWith({ tab: "craft" });
  });

  it("registers recipes that the crafting code then finds", () => {
    const api = buildApi();
    expect(api.register.recipes([blade], { source: "Test Expansion" })).toBe(1);
    expect(getRecipe("Hollowsteel Blade")).toMatchObject({ source: "Test Expansion", srd: false });
    expect(api.list.recipes()).toHaveLength(MANUFACTURING_TABLE.length + 1);
    expect(api.registered.recipes()).toHaveLength(1);
  });

  it("registers spirit abilities that the enchanting code then finds", () => {
    const api = buildApi();
    api.register.spiritAbilities([{ name: "Emberwake", tier: "lesser", kinds: ["weapon"], effect: "Warm." }],
      { source: "Test Expansion" });
    expect(getAbility("Emberwake")).toBeTruthy();
    expect(api.list.spiritAbilities()).toHaveLength(SPIRIT_ABILITIES.length + 1);
  });

  it("unregister removes only that owner's entries", () => {
    const api = buildApi();
    api.register.recipes([blade], { source: "Test Expansion" });
    registerExtraRecipes([{ ...blade, name: "GM Thing" }], "My Book", { owner: PACK_OWNER });
    api.unregister.recipes("Test Expansion");
    expect(getRecipe("Hollowsteel Blade")).toBeNull();
    expect(getRecipe("GM Thing")).toBeTruthy();
  });

  it("refuses an unregister with no owner rather than wiping everyone", () => {
    const api = buildApi();
    api.register.recipes([blade], { source: "Test Expansion" });
    expect(() => api.unregister.recipes()).toThrow(/owner/);
    expect(getRecipe("Hollowsteel Blade")).toBeTruthy();
  });

  it("a compendium re-scan's clear leaves expansion recipes in place", () => {
    // This is the bug the owner split fixes: loadExtraRecipes() used to
    // clear every registered recipe whenever the GM edited the pack list.
    const api = buildApi();
    api.register.recipes([blade], { source: "Test Expansion" });
    registerExtraRecipes([{ ...blade, name: "GM Thing" }], "My Book", { owner: PACK_OWNER });
    clearExtraRecipes(PACK_OWNER);
    expect(getRecipe("Hollowsteel Blade")).toBeTruthy();
    expect(getRecipe("GM Thing")).toBeNull();
    expect(allRecipes()).toHaveLength(MANUFACTURING_TABLE.length + 1);
  });
});
