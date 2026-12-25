import { describe, it, expect, afterEach } from "vitest";
import {
  registerAlchemyIngredients, registerBrewRules, INGREDIENT_REGISTRY, BREW_RULE_REGISTRY,
  allIngredients, effectFormula, modifierTransform, remedyName, srdItemFor
} from "../src/craft/alchemy-registry.js";
import { getIngredient, ingredientsByRole, analyseConcoction } from "../src/craft/logic.js";
import { composeEffect, describeEffect, brewSignature } from "../src/craft/concoct.js";
import { concoctionItemData, specialiseBrew } from "../src/craft/grant.js";
import { buildApi } from "../src/api.js";
import { ALCHEMY_INGREDIENTS } from "../src/data/alchemy.js";

// A stand-in for an expansion's content. Nothing here ships.
const testroot = {
  name: "Testroot", role: "potion-effect", rarity: "common", dc: 1,
  terrain: ["Forest"], effect: "A root used only by the tests.",
  formula: { kind: "heal", count: 1, die: 6, mod: true, healType: "temphp", duration: { flat: 1, unit: "hour" } },
  remedyName: "Testroot Tincture"
};
const stretchleaf = {
  name: "Stretchleaf", role: "both-modifier", rarity: "common", dc: 1,
  effect: "Makes an effect last longer.", transform: { doubleDuration: true }
};

// The two mechanics an expansion would add on top of the API.
const tempHpRule = {
  name: "temp-hp",
  compose(effect, { base }) { if (base.healType) effect.extra.healType = base.healType; },
  describe(parts, effect) {
    if (effect.extra.healType !== "temphp") return;
    return parts.map(p => p.replace(/^Heals (.+)\.$/, "Grants $1 temporary hit points."));
  },
  item(data, effect) {
    if (effect.extra.healType === "temphp") data.flags = { ...(data.flags ?? {}), test: { temphp: true } };
  }
};
const doubleRule = {
  name: "double-duration",
  compose(effect, { modifiers }) {
    if (!effect.duration?.flat) return;
    for (const m of modifiers) {
      if (m.transform.doubleDuration) effect.duration = { ...effect.duration, flat: effect.duration.flat * 2 };
    }
  }
};

afterEach(() => { INGREDIENT_REGISTRY.clear(); BREW_RULE_REGISTRY.clear(); });

describe("alchemy ingredient registry", () => {
  it("adds registered ingredients to the shipped ones", () => {
    expect(registerAlchemyIngredients([testroot, stretchleaf], { source: "Test" })).toBe(2);
    expect(allIngredients()).toHaveLength(ALCHEMY_INGREDIENTS.length + 2);
    expect(getIngredient("testroot")?.source).toBe("Test");
    expect(ingredientsByRole("both-modifier").map(i => i.name)).toContain("Stretchleaf");
  });

  it("rejects entries without a known role", () => {
    expect(registerAlchemyIngredients([{ name: "Rock", role: "geology" }])).toBe(0);
  });

  it("serves a registered ingredient's mechanics", () => {
    registerAlchemyIngredients([testroot, stretchleaf]);
    expect(effectFormula("Testroot")?.die).toBe(6);
    expect(modifierTransform("Stretchleaf")?.doubleDuration).toBe(true);
    expect(remedyName("Testroot")).toBe("Testroot Tincture");
    expect(srdItemFor("Testroot")).toBeNull();
  });

  it("keeps shipped mechanics when a shipped name is re-registered with new text", () => {
    const shipped = ALCHEMY_INGREDIENTS.find(i => effectFormula(i.name));
    const before = effectFormula(shipped.name);
    registerAlchemyIngredients([{ ...shipped, effect: "Reworded." }]);
    expect(getIngredient(shipped.name).effect).toBe("Reworded.");
    expect(effectFormula(shipped.name)).toEqual(before);
    expect(allIngredients()).toHaveLength(ALCHEMY_INGREDIENTS.length);
  });

  it("brews a registered effect with a registered modifier", () => {
    registerAlchemyIngredients([testroot, stretchleaf]);
    const c = analyseConcoction(["Testroot", "Stretchleaf"]);
    expect(c.valid).toBe(true);
    expect(c.unknown).toEqual([]);
    expect(concoctionItemData(c, [], "Ana", 2).name).toBe("Testroot Tincture");
  });
});

describe("brew rules", () => {
  it("change nothing until registered", () => {
    registerAlchemyIngredients([testroot, stretchleaf]);
    const e = composeEffect("Testroot", ["Stretchleaf"], 2);
    expect(e.duration.flat).toBe(1);
    expect(describeEffect(e)).toMatch(/^Heals 1d6 \+ 2\./);
  });

  it("compose, describe and item hooks reach the brew", () => {
    registerAlchemyIngredients([testroot, stretchleaf]);
    expect(registerBrewRules([tempHpRule, doubleRule], { source: "Test" })).toBe(2);
    const e = composeEffect("Testroot", ["Stretchleaf"], 2);
    expect(e.duration.flat).toBe(2);
    expect(e.dice).toBe("1d6 + 2");
    expect(describeEffect(e)).toMatch(/^Grants 1d6 \+ 2 temporary hit points\. Lasts 2 hours\./);
    const item = specialiseBrew({ name: "Testroot Tincture", system: {} }, e);
    expect(item.flags.test.temphp).toBe(true);
  });

  it("puts rule state in the signature, and leaves untouched brews alone", () => {
    registerAlchemyIngredients([testroot]);
    const plain = brewSignature(composeEffect("Testroot", [], 2));
    registerBrewRules([tempHpRule]);
    expect(brewSignature(composeEffect("Testroot", [], 2))).not.toBe(plain);

    const shipped = ALCHEMY_INGREDIENTS.find(i => effectFormula(i.name))?.name;
    const before = brewSignature(composeEffect(shipped, [], 2));
    BREW_RULE_REGISTRY.clear();
    expect(brewSignature(composeEffect(shipped, [], 2))).toBe(before);
  });

  it("skips a rule that throws", () => {
    registerAlchemyIngredients([testroot]);
    registerBrewRules([{ name: "broken", compose() { throw new Error("boom"); } }]);
    const warn = console.warn; console.warn = () => {};
    try { expect(composeEffect("Testroot", [], 1)?.dice).toBe("1d6 + 1"); }
    finally { console.warn = warn; }
  });

  it("rejects a rule with no hooks", () => {
    expect(registerBrewRules([{ name: "empty" }])).toBe(0);
  });

  it("are reachable through the public API, and unregister by owner", () => {
    const api = buildApi();
    api.register.alchemyIngredients([testroot], { source: "Exp" });
    api.register.brewRules([tempHpRule], { source: "Exp" });
    expect(api.registered.alchemyIngredients().map(i => i.name)).toEqual(["Testroot"]);
    expect(api.list.brewRules().map(r => r.name)).toEqual(["temp-hp"]);
    api.unregister.alchemyIngredients("Exp");
    api.unregister.brewRules("Exp");
    expect(api.registered.alchemyIngredients()).toEqual([]);
    expect(api.list.brewRules()).toEqual([]);
  });
});
