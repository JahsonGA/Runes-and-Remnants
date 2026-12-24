import { describe, it, expect } from "vitest";
import { ALCHEMY_INGREDIENTS, ALCHEMY_SRD_ITEM } from "../src/data/alchemy.js";
import { REMEDY_NAME, EFFECT_FORMULA } from "../src/data/alchemy-effects.js";
import { composeEffect, describeEffect } from "../src/craft/concoct.js";
import { analyseConcoction } from "../src/craft/logic.js";
import { specialiseBrew } from "../src/craft/grant.js";

// The plants this module adds on top of the Herbalism & Alchemy table.

const ORIGINALS = [
  "Ashpetal", "Clotwort", "Cindermint", "Drowsy Bellcap", "Owl's Lantern", "Steelheart Clover",
  "Blindweed Milk", "Dreamfern Sap", "Witchglass Pollen", "Ghostcap Spores",
  "Bitterbark", "Lingerroot",
  "Heartsbloom", "Wardmoss", "Clearwater Lily", "Veilthorn"
];

describe("the original plants", () => {
  it("are all in the ingredient table", () => {
    const names = ALCHEMY_INGREDIENTS.map(i => i.name);
    for (const n of ORIGINALS) expect(names, n).toContain(n);
  });

  it("don't reuse a name the table already has", () => {
    const names = ALCHEMY_INGREDIENTS.map(i => i.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it("each brew has either an SRD item or its own formula and remedy name", () => {
    const brews = ALCHEMY_INGREDIENTS.filter(i =>
      ORIGINALS.includes(i.name) && /^(potion-effect|toxin-effect|enchantment)$/.test(i.role));
    for (const i of brews) {
      if (ALCHEMY_SRD_ITEM[i.name]) continue;
      expect(EFFECT_FORMULA[i.name], i.name).toBeTruthy();
      expect(REMEDY_NAME[i.name], i.name).toBeTruthy();
    }
  });
});

describe("Ashpetal: temporary hit points", () => {
  const brew = (mods = [], mod = 3) => composeEffect("Ashpetal", mods, mod);

  it("rolls 1d6 + the brewer's modifier as temporary hit points", () => {
    const e = brew();
    expect(e.healType).toBe("temphp");
    expect(e.dice).toBe("1d6 + 3");
    expect(describeEffect(e)).toContain("Grants 1d6 + 3 temporary hit points.");
    expect(describeEffect(e)).not.toContain("Heals");
  });

  it("takes the healing modifiers like any other heal", () => {
    expect(brew(["Milkweed Seeds"]).dice).toBe("2d6");
    expect(brew(["Dried Ephedra"]).dice).toBe("1d8 + 3");
  });

  it("writes dnd5e's temphp type onto the item, not healing", () => {
    const item = { name: "Ashpetal Tincture", type: "consumable", system: { damage: { parts: [] } } };
    const out = specialiseBrew(item, brew([], 2));
    expect(out.system.damage.parts).toEqual([["1d6 + 2", "temphp"]]);
    expect(out.system.actionType).toBe("heal");
  });

  it("a temphp heal activity gets the temphp type", () => {
    const item = {
      name: "Ashpetal Tincture", type: "consumable",
      system: { damage: { parts: [] }, activities: { a1: { _id: "a1", type: "heal", healing: {} } } }
    };
    const out = specialiseBrew(item, brew([], 2));
    expect(out.system.activities.a1.healing.types).toEqual(["temphp"]);
  });
});

describe("Lingerroot: doubles the duration", () => {
  it("doubles a flat duration", () => {
    expect(composeEffect("Ashpetal", ["Lingerroot"], 3).duration).toEqual({ flat: 2, unit: "hour" });
    expect(describeEffect(composeEffect("Ashpetal", ["Lingerroot"], 3))).toContain("Lasts 2 hours.");
  });

  it("doubles the dice of a rolled duration", () => {
    expect(composeEffect("Mandrake Root", ["Lingerroot"], 3).duration).toEqual({ count: 4, die: 12, unit: "hours" });
  });

  it("cancels out against Quicksilver Lichen's halving", () => {
    const e = composeEffect("Witchglass Pollen", ["Lingerroot", "Quicksilver Lichen"], 3);
    expect(e.duration).toEqual({ flat: 1, unit: "minute" });
  });

  it("does not stack", () => {
    expect(composeEffect("Ashpetal", ["Lingerroot", "Lingerroot"], 3).duration.flat).toBe(2);
  });

  it("can't be added to a locked effect", () => {
    const r = analyseConcoction(["Dreamfern Sap", "Lingerroot"]);
    expect(r.valid).toBe(false);
  });
});

describe("the original toxins", () => {
  it("save against 8 + the brewer's Alchemy modifier", () => {
    for (const n of ["Blindweed Milk", "Dreamfern Sap", "Witchglass Pollen", "Ghostcap Spores"]) {
      expect(composeEffect(n, [], 4).saveDC, n).toBe(12);
    }
  });

  it("say what a failed save does", () => {
    for (const n of ["Blindweed Milk", "Dreamfern Sap", "Witchglass Pollen", "Ghostcap Spores"]) {
      expect(composeEffect(n, [], 4).riders.join(" "), n).toMatch(/On a failed save/);
    }
  });

  it("a halved 1-round blinding still lasts the round it lands in", () => {
    const e = composeEffect("Blindweed Milk", ["Quicksilver Lichen"], 4);
    expect(describeEffect(e)).toContain("Lasts 1 round.");
  });

  it("Bitterbark adds its rider", () => {
    const e = composeEffect("Wyrmtongue Petals", ["Bitterbark"], 4);
    expect(e.riders).toContain("While poisoned, the target can't regain hit points.");
  });
});
