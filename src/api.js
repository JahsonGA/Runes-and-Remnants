// This Source Code Form is subject to the terms of the MPL, v. 2.0

// =========================================================
// Runes & Remnants — Public API
//
// The one surface other code should use: macros, a world's own homebrew, and
// expansion modules. Reach it with
//
//   game.modules.get("runes-and-remnants").api
//
// or, from another module, wait for it:
//
//   Hooks.once("runesAndRemnants.ready", (api) => {
//     api.register.recipes([...], { source: "My Expansion" });
//   });
//
// The hook fires during this module's `init`. Every module's script has
// loaded by then, so a listener registered at the top level of another
// module's script is always in place in time.
//
// API_VERSION follows semver: a minor bump adds, a major bump breaks. An
// expansion should check `api.version` major before registering.
//
// Pure: the Foundry-side classes are passed in, so this builds under Vitest.
// =========================================================

import {
  RECIPE_REGISTRY, registerExtraRecipes, allRecipes
} from "./craft/logic.js";
import {
  HARVEST_REGISTRY, registerHarvestTables, allHarvestTables
} from "./harvest/logic.js";
import {
  INGREDIENT_REGISTRY, registerAlchemyIngredients, allIngredients,
  BREW_RULE_REGISTRY, registerBrewRules, brewRules
} from "./craft/alchemy-registry.js";

// 1.1.0 — harvestTables
// 2.0.0 — spiritAbilities removed, with the ancestral-weapon mechanic
// 2.1.0 — alchemyIngredients and brewRules
export const API_VERSION = "2.1.0";
export const READY_HOOK = "runesAndRemnants.ready";

/**
 * Each registry, by the name used under api.register / api.unregister /
 * api.list. Adding a content type later means adding a line here.
 */
const REGISTRIES = {
  recipes: {
    registry: RECIPE_REGISTRY,
    register: (entries, { source = "world", owner } = {}) =>
      registerExtraRecipes(entries, source, { owner }),
    list: () => allRecipes()
  },
  // { type, tiers: [{dc, items}], mode?: "extend"|"replace", skill?, pack? }
  // list() returns the whole table keyed by creature type, not an array.
  harvestTables: {
    registry: HARVEST_REGISTRY,
    register: (entries, opts = {}) => registerHarvestTables(entries, opts),
    list: () => allHarvestTables()
  },
  // { name, role, rarity, dc, ...ingredient, formula?, transform?, remedyName?, srdItem? }
  alchemyIngredients: {
    registry: INGREDIENT_REGISTRY,
    register: (entries, opts = {}) => registerAlchemyIngredients(entries, opts),
    list: () => allIngredients()
  },
  // { name, compose?(effect, ctx), describe?(effect, parts), item?(data, effect) }
  brewRules: {
    registry: BREW_RULE_REGISTRY,
    register: (entries, opts = {}) => registerBrewRules(entries, opts),
    list: () => brewRules()
  }
};

/** Content types the API can register, in a stable order. */
export const CONTENT_TYPES = Object.freeze(Object.keys(REGISTRIES));

/**
 * Build the public API.
 *
 * @param {object} [ui]
 * @param {Function} [ui.RunesHub]
 * @param {Function} [ui.HarvestMenu]
 */
export function buildApi({ RunesHub, HarvestMenu } = {}) {
  const map = (fn) => Object.freeze(Object.fromEntries(
    Object.entries(REGISTRIES).map(([type, r]) => [type, fn(r, type)])
  ));

  return Object.freeze({
    version: API_VERSION,
    contentTypes: CONTENT_TYPES,

    /** Open the hub, optionally on a tab: openHub({ tab: "craft" }). */
    openHub: (opts) => RunesHub?.open(opts),
    RunesHub,
    HarvestMenu,

    /**
     * api.register.<type>(entries, { source, owner, replace? })
     * Returns how many entries were accepted. `source` is shown to users;
     * `owner` (default: source) is what unregister clears by.
     */
    register: map(r => (entries, opts) => r.register(entries, opts)),

    /** api.unregister.<type>(owner) — drop everything that owner registered. */
    unregister: map(r => (owner) => {
      if (owner === undefined) throw new Error("Runes & Remnants | unregister needs an owner");
      r.registry.clear(owner);
    }),

    /** api.list.<type>() — what the module will actually use: shipped plus registered. */
    list: map(r => () => r.list()),

    /** api.registered.<type>() — only what has been registered from outside. */
    registered: map(r => () => r.registry.entries())
  });
}
