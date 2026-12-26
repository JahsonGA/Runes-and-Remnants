// This Source Code Form is subject to the terms of the MPL, v. 2.0

// =========================================================
// Runes & Remnants — recommended components
//
// Suggests a harvest list for the creature on the table. What a part is good
// for comes from its material properties (Vital, Structural, Arcane…): each
// property is what a recipe, potion or enchantment asks for. So a good list
// covers the properties the party can reach, as cheaply as it can, rather
// than stacking three parts that all do the same job. A property counts for
// as many things as ask for it: Structural, which most gear is built from,
// comes before Perceptive, which almost nothing uses.
//
// "Can reach" is the average Harvesting check of the chosen Assessor and
// Harvester plus their helpers. With no roles picked there is no budget, and
// the suggestion is just the cheapest full coverage.
//
// Pure: no Foundry globals, so it runs under Vitest.
// =========================================================

import { COMPONENT_PROPERTIES } from "../data/reagents.js";
import { ENCHANTMENTS } from "../data/enchanting.js";
import { allRecipes, reagentRequirement } from "../craft/logic.js";

/** Average of 1d20, and of 2d20 keep lowest (disadvantage). */
const AVG_D20 = 10.5;
const AVG_D20_DIS = 7.175;

/**
 * The average Harvesting check: Assessment + Carving + helpers.
 * Both rolls are at disadvantage when one actor takes both roles.
 *
 * @returns {number} rounded down, so the plan errs on the safe side
 */
export function expectedHarvestTotal({ assessMod = 0, carveMod = 0, helperBonus = 0, disadvantage = false } = {}) {
  const die = disadvantage ? AVG_D20_DIS : AVG_D20;
  return Math.floor(die * 2 + Number(assessMod || 0) + Number(carveMod || 0) + Number(helperBonus || 0));
}

/** How likely a "low roll" is to be beaten: the safe plan fits a roll made 3 times in 4. */
export const SAFE_CHANCE = 0.75;

/** P(die = k) for k = 1..20, straight or at disadvantage (2d20 keep lowest). */
function d20Odds(disadvantage) {
  const odds = [];
  for (let k = 1; k <= 20; k++) odds[k] = disadvantage ? (41 - 2 * k) / 400 : 1 / 20;
  return odds;
}

/**
 * A low Harvesting check: the highest total the Assessment and Carving dice
 * plus modifiers reach at least `chance` of the time. Worked out exactly
 * from the two dice, so it holds at disadvantage too. With no modifiers this
 * is 15 on two straight d20s (the average is 21).
 */
export function lowHarvestTotal({ assessMod = 0, carveMod = 0, helperBonus = 0, disadvantage = false } = {},
                                chance = SAFE_CHANCE) {
  const odds = d20Odds(disadvantage);
  const atLeast = new Array(42).fill(0);   // atLeast[s] = P(dice sum >= s)
  for (let a = 1; a <= 20; a++)
    for (let b = 1; b <= 20; b++)
      for (let s = 2; s <= a + b; s++) atLeast[s] += odds[a] * odds[b];
  let dice = 2;
  for (let s = 2; s <= 40; s++) if (atLeast[s] >= chance - 1e-9) dice = s;
  return dice + Number(assessMod || 0) + Number(carveMod || 0) + Number(helperBonus || 0);
}

/** The material properties a component carries (empty when it has none). */
export function propertiesOf(name, table = COMPONENT_PROPERTIES) {
  return table[name] ?? [];
}

/**
 * How many things each property can go into: every recipe and potion whose
 * materials accept it (registered ones included), plus every enchantment
 * bound with it.
 *
 * @returns {Record<string, number>}
 */
export function propertyWeights(recipes = allRecipes(), enchantments = ENCHANTMENTS) {
  const out = {};
  const add = p => { out[p] = (out[p] ?? 0) + 1; };
  for (const r of recipes) for (const p of reagentRequirement(r)?.properties ?? []) add(p);
  for (const e of enchantments) if (e.property) add(e.property);
  return out;
}

/**
 * Picks the recommended parts from a creature's component tiers.
 *
 * Greedy cover: each step takes the part whose not-yet-covered properties
 * are worth the most for each point of cost, ties going to the cheaper part,
 * then by name. A property is worth its weight (1 when no weights are
 * given). It stops when nothing new fits under the budget. The list keeps the
 * order the parts were picked in, so the most useful part per point sits on
 * top, where a low roll still reaches it.
 *
 * @param {Array<{dc:number, items:string[]}>} tiers  the creature's table
 * @param {number} [budget=Infinity]  the Harvest DC the list may reach
 * @param {object} [opts]
 * @param {Record<string,string[]>} [opts.properties]  component → properties
 * @param {Record<string,number>}   [opts.weights]     property → worth
 * @returns {{ picks: Array<{name:string, dc:number, adds:string[], harvestDC:number}>,
 *             covered: string[], missed: string[], total: number }}
 */
export function recommendComponents(tiers = [], budget = Infinity,
                                    { properties: table = COMPONENT_PROPERTIES, weights = null } = {}) {
  const worth = p => (weights ? (weights[p] ?? 0) : 1);
  const pool = [];
  const seen = new Set();
  for (const { dc, items } of tiers) {
    for (const name of items ?? []) {
      if (seen.has(name)) continue;
      seen.add(name);
      const props = propertiesOf(name, table);
      if (props.length) pool.push({ name, dc: Number(dc) || 0, props });
    }
  }

  const offered = [...new Set(pool.flatMap(p => p.props))];
  const covered = new Set();
  const picks = [];
  let total = 0;

  for (;;) {
    let best = null;
    for (const p of pool) {
      if (picks.some(x => x.name === p.name)) continue;
      if (total + p.dc > budget) continue;
      const adds = p.props.filter(x => !covered.has(x));
      if (!adds.length) continue;
      const score = adds.reduce((sum, x) => sum + worth(x), 0) / Math.max(p.dc, 1);
      if (!best || score > best.score ||
          (score === best.score && (p.dc < best.p.dc || (p.dc === best.p.dc && p.name.localeCompare(best.p.name) < 0)))) {
        best = { p, adds, score };
      }
    }
    if (!best) break;
    total += best.p.dc;
    best.adds.forEach(x => covered.add(x));
    picks.push({ name: best.p.name, dc: best.p.dc, adds: best.adds, harvestDC: total });
  }

  return {
    picks,
    covered: offered.filter(x => covered.has(x)),
    missed: offered.filter(x => !covered.has(x)),
    total
  };
}

/**
 * What the harvest menu shows: one plan with no roles picked, or a safe plan
 * (a low roll) and an average plan once both roles are chosen. Each plan
 * carries its labels and whether the harvest list already matches it.
 *
 * @param {object} args
 * @param {Array}  args.tiers     the creature's component tiers
 * @param {{low:number, average:number}|null} args.rolls  null with no roles
 * @param {Record<string,number>} [args.weights]
 * @param {Record<string,string[]>} [args.properties]  component → properties
 * @param {Record<string,string>} [args.labels]  property → display label
 * @param {string[]} [args.current]  the harvest list as it stands
 */
export function buildRecommendation({ tiers = [], rolls = null, weights = null, properties = COMPONENT_PROPERTIES,
                                      labels = {}, current = [] } = {}) {
  const label = p => labels[p] ?? p;
  const shape = (id, title, reach) => {
    const r = recommendComponents(tiers, reach ?? Infinity, { weights, properties });
    const names = r.picks.map(p => p.name);
    return {
      id, title, reach,
      total: r.total,
      names,
      inUse: names.length > 0 && names.length === current.length && names.every((n, i) => n === current[i]),
      picks: r.picks.map(p => ({ ...p, addsLabel: p.adds.map(label).join(", ") })),
      coveredLabel: r.covered.map(label).join(", "),
      missedLabel: r.missed.map(label).join(", ")
    };
  };

  const plans = rolls
    ? [shape("safe", "Safe", rolls.low), shape("average", "Average", rolls.average)]
    : [shape("full", "Everything", null)];
  const shown = plans.filter(p => p.picks.length);
  return {
    has: shown.length > 0,
    sized: !!rolls,
    plans: shown,
    names: [...new Set(shown.flatMap(p => p.names))]
  };
}
