import { describe, it, expect } from "vitest";
import { expectedHarvestTotal, lowHarvestTotal, recommendComponents, propertyWeights,
         buildRecommendation } from "../src/harvest/recommend.js";
import { HARVEST_TABLE } from "../src/data/harvest-table.js";
import { COMPONENT_PROPERTIES } from "../src/data/reagents.js";
import { harvestRollMod } from "../src/harvest/logic.js";


// The recommended harvest list: one part for each kind of material the
// creature offers, cheapest first per property gained, within the roll the
// chosen roles average.

describe("expectedHarvestTotal", () => {
  it("adds two average d20s, both modifiers and the helpers", () => {
    expect(expectedHarvestTotal({ assessMod: 3, carveMod: 5, helperBonus: 2 })).toBe(31);
  });

  it("uses the lower average when one actor rolls both at disadvantage", () => {
    expect(expectedHarvestTotal({ assessMod: 3, carveMod: 5, disadvantage: true })).toBe(22);
  });
});

describe("lowHarvestTotal", () => {
  it("is 15 on two straight d20s, a roll beaten 3 times in 4", () => {
    expect(lowHarvestTotal()).toBe(15);
  });

  it("drops to 9 at disadvantage", () => {
    expect(lowHarvestTotal({ disadvantage: true })).toBe(9);
  });

  it("adds both modifiers and the helpers on top", () => {
    expect(lowHarvestTotal({ assessMod: 3, carveMod: 5, helperBonus: 2 })).toBe(25);
  });

  it("is never above the average", () => {
    for (const disadvantage of [false, true])
      expect(lowHarvestTotal({ disadvantage })).toBeLessThan(expectedHarvestTotal({ disadvantage }));
  });
});

describe("buildRecommendation", () => {
  const tiers = [{ dc: 5, items: ["A"] }, { dc: 10, items: ["C"] }, { dc: 20, items: ["E"] }];
  const props = { A: ["vital"], C: ["structural"], E: ["arcane"] };

  it("offers one unlimited plan before the roles are picked", () => {
    const r = buildRecommendation({ tiers, properties: props });
    expect(r.sized).toBe(false);
    expect(r.plans.map(p => p.id)).toEqual(["full"]);
  });

  it("offers a safe and an average plan once they are", () => {
    const r = buildRecommendation({ tiers, properties: props, rolls: { low: 15, average: 21 } });
    expect(r.plans.map(p => p.id)).toEqual(["safe", "average"]);
    for (const p of r.plans) expect(p.total).toBeLessThanOrEqual(p.reach);
  });

  it("drops a plan that can't reach any part", () => {
    const r = buildRecommendation({ tiers: [{ dc: 20, items: ["E"] }], properties: props,
      rolls: { low: 10, average: 21 } });
    expect(r.plans.map(p => p.id)).toEqual(["average"]);
  });

  it("says when the harvest list already matches a plan", () => {
    const r = buildRecommendation({ tiers, properties: props, rolls: { low: 15, average: 40 },
      current: ["A", "C"] });
    expect(r.plans.find(p => p.id === "safe").inUse).toBe(true);
    expect(r.plans.find(p => p.id === "average").inUse).toBe(false);
  });
});

describe("recommendComponents", () => {
  const tiers = [
    { dc: 5,  items: ["A", "B"] },
    { dc: 10, items: ["C", "D"] },
    { dc: 20, items: ["E"] }
  ];
  const props = { A: ["vital"], B: ["vital"], C: ["structural", "fibrous"], D: ["structural"], E: ["arcane"] };

  it("covers every property once, with no duplicates", () => {
    const r = recommendComponents(tiers, Infinity, { properties: props });
    expect(r.picks.map(p => p.name)).toEqual(["A", "C", "E"]);
    expect(r.covered.sort()).toEqual(["arcane", "fibrous", "structural", "vital"]);
    expect(r.missed).toEqual([]);
    expect(r.total).toBe(35);
  });

  it("keeps the running Harvest DC on each pick", () => {
    const r = recommendComponents(tiers, Infinity, { properties: props });
    expect(r.picks.map(p => p.harvestDC)).toEqual([5, 15, 35]);
  });

  it("stops at the budget and says what it left out", () => {
    const r = recommendComponents(tiers, 15, { properties: props });
    expect(r.picks.map(p => p.name)).toEqual(["A", "C"]);
    expect(r.missed).toEqual(["arcane"]);
    expect(r.total).toBeLessThanOrEqual(15);
  });

  it("skips a part it can't afford and takes a cheaper one that still adds something", () => {
    const r = recommendComponents([{ dc: 20, items: ["Big"] }, { dc: 5, items: ["Small"] }], 10,
      { properties: { Big: ["arcane", "vital"], Small: ["vital"] } });
    expect(r.picks.map(p => p.name)).toEqual(["Small"]);
  });

  it("recommends nothing when even the cheapest part is out of reach", () => {
    expect(recommendComponents(tiers, 3, { properties: props }).picks).toEqual([]);
  });

  it("ignores parts with no properties", () => {
    const r = recommendComponents([{ dc: 5, items: ["Mystery"] }], Infinity, { properties: {} });
    expect(r.picks).toEqual([]);
  });

  it("takes the part that feeds more things first", () => {
    const r = recommendComponents([{ dc: 5, items: ["Eye"] }, { dc: 10, items: ["Bone"] }], 10,
      { properties: { Eye: ["perceptive"], Bone: ["structural"] }, weights: { perceptive: 1, structural: 10 } });
    expect(r.picks.map(p => p.name)).toEqual(["Bone"]);
  });

  it("gives every shipped creature type a recommendation from the real tables", () => {
    for (const [type, t] of Object.entries(HARVEST_TABLE)) {
      const r = recommendComponents(t);
      expect(r.picks.length, type).toBeGreaterThan(0);
      expect(r.missed, type).toEqual([]);
      for (const p of r.picks) expect(COMPONENT_PROPERTIES[p.name], p.name).toBeTruthy();
    }
  });
});

describe("propertyWeights", () => {
  it("counts recipes, potions and enchantments for each property", () => {
    const w = propertyWeights();
    expect(w.structural).toBeGreaterThan(w.perceptive);
    for (const p of ["vital", "virulent", "elemental", "arcane", "perceptive", "structural", "viscous", "fibrous"])
      expect(w[p], p).toBeGreaterThan(0);
  });

  it("counts an enchantment once for its property", () => {
    expect(propertyWeights([], [{ property: "arcane" }, { property: "arcane" }])).toEqual({ arcane: 2 });
  });
});

describe("harvestRollMod", () => {
  const actor = (prof) => ({
    system: {
      abilities: { int: { mod: 2 }, dex: { mod: 3 } },
      skills: { sur: { prof }, prc: { prof } },
      attributes: { prof: 4 }
    }
  });

  it("is the ability modifier plus proficiency when proficient", () => {
    expect(harvestRollMod(actor(1), "dex", "beast")).toBe(7);
  });

  it("is just the ability modifier when not proficient", () => {
    expect(harvestRollMod(actor(0), "int", "beast")).toBe(2);
  });
});
