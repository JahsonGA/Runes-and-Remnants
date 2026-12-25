// This Source Code Form is subject to the terms of the MPL, v. 2.0

// =========================================================
// Runes & Remnants — Alchemy registries
//
// The shipped alchemy tables (ingredients, effect formulas, modifier
// transforms, remedy names, SRD mappings) are fixed. These registries let an
// expansion add to them through the public API without forking:
//
//   alchemyIngredients — a plant and, optionally, the mechanics that go with
//     it: { ...ingredient, formula?, transform?, remedyName?, srdItem? }
//     The ingredient fields match ALCHEMY_INGREDIENTS (`effect` is the
//     prose). `formula` has the EFFECT_FORMULA shape and `transform` the
//     MODIFIER_TRANSFORM shape. A registered entry with a shipped name
//     replaces the shipped one.
//
//   brewRules — mechanics the core doesn't have. Each rule is a set of
//     optional hooks, run in registration order:
//       compose(effect, ctx)  change the composed brew before its dice are
//                             rendered; ctx = { base, modifiers, alchemyMod }
//                             where modifiers = [{ name, transform, times }]
//       describe(effect, parts)  change the description lines (an array)
//       item(data, effect)    change the item data a brew becomes
//     Each hook may mutate in place or return a replacement. A rule that
//     throws is skipped with a warning, so a broken expansion can't stop a
//     brew. Rules can keep their own state on `effect.extra`, which is part
//     of the brew's signature, so brews that differ there don't stack.
//
// Pure: no Foundry globals, so it is testable under plain Vitest.
// =========================================================

import { ALCHEMY_INGREDIENTS, ALCHEMY_SRD_ITEM } from "../data/alchemy.js";
import { EFFECT_FORMULA, MODIFIER_TRANSFORM, REMEDY_NAME } from "../data/alchemy-effects.js";
import { createRegistry } from "../registry.js";

const ROLES_WITH_NAMES = new Set([
  "potion-effect", "toxin-effect", "potion-modifier", "toxin-modifier",
  "both-modifier", "enchantment", "enchantment-base"
]);

export const INGREDIENT_REGISTRY = createRegistry({
  kind: "alchemyIngredients",
  isValid: (e) => ROLES_WITH_NAMES.has(e.role),
  prepare: (e, source) => ({ source, ...e })
});

const HOOKS = ["compose", "describe", "item"];

export const BREW_RULE_REGISTRY = createRegistry({
  kind: "brewRules",
  isValid: (e) => HOOKS.some(h => typeof e[h] === "function"),
  prepare: (e, source) => ({ source, ...e })
});

/** Register ingredients from outside the module. */
export function registerAlchemyIngredients(entries = [], { source = "world", owner, replace } = {}) {
  return INGREDIENT_REGISTRY.register(entries, { source, owner: owner ?? source, replace });
}

/** Register brew rules from outside the module. */
export function registerBrewRules(entries = [], { source = "world", owner, replace } = {}) {
  return BREW_RULE_REGISTRY.register(entries, { source, owner: owner ?? source, replace });
}

/** Shipped ingredients plus registered ones, registered winning on a name. */
export function allIngredients() {
  return INGREDIENT_REGISTRY.merge(ALCHEMY_INGREDIENTS);
}

/** The registered entry for a name, if an expansion supplied one. */
function registered(name) {
  if (!name) return null;
  const key = String(name).toLowerCase();
  return INGREDIENT_REGISTRY.entries().find(e => e.name.toLowerCase() === key) ?? null;
}

/**
 * A lookup that prefers the registered entry's field and falls back to the
 * shipped table, so re-registering a shipped ingredient to change its text
 * keeps its mechanics unless it gives its own.
 */
const lookup = (field, shipped) => (name) =>
  registered(name)?.[field] ?? shipped[name] ?? null;

export const effectFormula     = lookup("formula", EFFECT_FORMULA);
export const modifierTransform = lookup("transform", MODIFIER_TRANSFORM);
export const remedyName        = lookup("remedyName", REMEDY_NAME);
export const srdItemFor        = lookup("srdItem", ALCHEMY_SRD_ITEM);

/** Every registered rule, in registration order. */
export function brewRules() {
  return BREW_RULE_REGISTRY.entries();
}

/**
 * Run one hook across every rule. A hook returning undefined keeps the value
 * it mutated; anything else replaces it.
 */
export function runBrewHook(hook, value, ...args) {
  let out = value;
  for (const rule of brewRules()) {
    const fn = rule[hook];
    if (typeof fn !== "function") continue;
    try {
      const next = fn(out, ...args);
      if (next !== undefined) out = next;
    } catch (err) {
      globalThis.console?.warn?.(`Runes & Remnants | brew rule "${rule.name}" failed in ${hook}:`, err);
    }
  }
  return out;
}
