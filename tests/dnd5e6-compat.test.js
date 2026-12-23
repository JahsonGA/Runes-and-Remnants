import { describe, it, expect } from "vitest";
import { toolProficiencies, DND5E_TOOL_LABEL, planManufacture, getRecipe, hasAnyTool } from "../src/craft/logic.js";
import { TOOL_ABILITY } from "../src/data/manufacturing.js";
import { ALCHEMY_TOOLS } from "../src/data/alchemy.js";
import { specialiseBrew, specialiseActivities } from "../src/craft/grant.js";
import { composeEffect } from "../src/craft/concoct.js";

// Found in a live dnd5e 6.0.6 world: every crafter rolled at disadvantage
// without proficiency, and every brewed potion rolled its base dice, because
// the module read fields dnd5e 3+ no longer writes.

describe("toolProficiencies", () => {
  const actor = tools => ({ system: { tools } });

  it("reads dnd5e 3+ tool proficiencies and returns the table's labels", () => {
    const got = toolProficiencies(actor({
      leatherworker: { value: 1 }, herb: { value: 2 }, pois: { value: 1 }
    }));
    expect(got).toEqual(expect.arrayContaining(["Leatherworker's tools", "Herbalism kit", "Poisoner's kit"]));
  });

  it("ignores tools held without proficiency, and half proficiency", () => {
    expect(toolProficiencies(actor({ smith: { value: 0 }, tinker: { value: 0.5 } }))).toEqual([]);
  });

  it("still reads the old traits.toolProf set", () => {
    expect(toolProficiencies({ system: { traits: { toolProf: { value: new Set(["smith"]) } } } }))
      .toEqual(["Smith's tools"]);
  });

  it("returns nothing for a missing actor", () => {
    expect(toolProficiencies(null)).toEqual([]);
  });

  it("maps to every crafting tool label the tables use", () => {
    const labels = new Set(Object.values(DND5E_TOOL_LABEL));
    for (const tool of Object.keys(TOOL_ABILITY)) expect(labels.has(tool), tool).toBe(true);
  });

  it("lets a proficient leatherworker craft Leather without disadvantage", () => {
    const tools = toolProficiencies(actor({ leatherworker: { value: 1 } }));
    const plan = planManufacture(getRecipe("Leather"), { abilities: { dex: 1 }, tools, proficiency: 3 });
    expect(plan.proficient).toBe(true);
    expect(plan.disadvantage).toBe(false);
  });

  it("matches the alchemy tools too", () => {
    const tools = toolProficiencies(actor({ herb: { value: 1 } }));
    expect(hasAnyTool(tools, ALCHEMY_TOOLS.potion)).toBe(true);
  });
});

describe("specialiseActivities", () => {
  const heal = () => ({ abc: { type: "heal", healing: { number: 2, denomination: 4, bonus: "", types: ["healing"] } } });

  it("writes the brewer's dice into a heal activity", () => {
    const out = specialiseActivities(heal(), composeEffect("Wild Sageroot", [], 5));
    expect(out.abc.healing.custom).toEqual({ enabled: true, formula: "2d4 + 5" });
    expect(out.abc.healing.types).toEqual(["healing"]);
  });

  it("carries modifiers into the activity, not just the old damage field", () => {
    const out = specialiseActivities(heal(), composeEffect("Wild Sageroot", ["Milkweed Seeds"], 5));
    expect(out.abc.healing.custom.formula).toBe("4d4");
  });

  it("writes a poison's damage and scaled save into a save activity", () => {
    const acts = { s: { type: "save", save: { ability: ["con"], dc: { calculation: "", formula: "10" } }, damage: { parts: [] } } };
    const composed = composeEffect("Basilisk Breath", [], 7);
    const out = specialiseActivities(acts, composed);
    expect(out.s.save.dc.formula).toBe(String(composed.saveDC));
    expect(out.s.save.ability).toEqual([composed.save.ability]);
    if (composed.dice) expect(out.s.damage.parts[0].custom.formula).toBe(composed.dice);
  });

  it("leaves activities that roll something else alone", () => {
    const acts = { u: { type: "utility", roll: { formula: "" } } };
    const out = specialiseActivities(acts, composeEffect("Wild Sageroot", [], 5));
    expect(out.u).toEqual(acts.u);
  });

  it("does not mutate what it was given", () => {
    const acts = heal();
    specialiseActivities(acts, composeEffect("Wild Sageroot", [], 5));
    expect(acts.abc.healing.custom).toBeUndefined();
  });

  it("is applied by specialiseBrew when the item has activities", () => {
    const item = { name: "Sageroot Poultice", type: "consumable", system: { activities: heal() } };
    const out = specialiseBrew(item, composeEffect("Wild Sageroot", [], 3));
    expect(out.system.activities.abc.healing.custom.formula).toBe("2d4 + 3");
  });
});

describe("damage brews with no save", () => {
  // Wyrmtongue is a coating: damage, no save. Marked "save", dnd5e 4+
  // migrated it into a save activity with no ability and DC 0.
  it("are not marked as save actions", () => {
    const legacy = { name: "Wyrmtongue Extract", system: { save: { ability: "", dc: null }, damage: { parts: [] }, actionType: "" } };
    const out = specialiseBrew(legacy, composeEffect("Wyrmtongue Petals", [], null));
    expect(out.system.actionType).toBe("other");
    expect(out.system.damage.parts[0][1]).toBe("poison");
  });

  it("keep save when the effect has one", () => {
    const legacy = { name: "Basilisk Breath Vapour", system: { save: { ability: "", dc: null }, damage: { parts: [] }, actionType: "" } };
    const out = specialiseBrew(legacy, composeEffect("Basilisk Breath", [], null));
    expect(out.system.actionType).toBe("save");
    expect(out.system.save.ability).toBe("con");
  });
});
