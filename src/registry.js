// This Source Code Form is subject to the terms of the MPL, v. 2.0

// =========================================================
// Runes & Remnants — Content registries
//
// Every list of game content this module ships (recipes, spirit abilities,
// and later creatures, ingredients, enchantments, flaws) is a fixed table in
// src/data. A registry sits beside one of those tables and holds what other
// code has added: a world's own compendium, a homebrew macro, or an expansion
// module. merge() is the one place the two are put together.
//
// Pure: no Foundry globals, so it is testable under plain Vitest.
//
// Every entry is filed under an *owner* — whoever registered it. That is what
// lets one contributor reload its own entries without wiping anyone else's:
// a GM changing the compendium setting must not remove what an expansion
// registered, and an expansion being disabled must not remove the GM's.
// =========================================================

const keyOf = (entry) => String(entry.name).toLowerCase();

/**
 * @template T
 * @param {object}   spec
 * @param {string}   spec.kind               What it holds, for messages ("recipes")
 * @param {(e:any)=>boolean} [spec.isValid]  Entries failing this are dropped
 * @param {(e:any, source:string)=>T} [spec.prepare] Shape an accepted entry
 */
export function createRegistry({ kind, isValid = (e) => !!e?.name, prepare = (e) => ({ ...e }) }) {
  /** @type {{owner:string, entry:T}[]} */
  let held = [];

  return {
    kind,

    /**
     * Add entries. A name already registered (by anyone) is replaced, so
     * re-registering is how a contributor updates an entry, and a reload
     * never doubles up.
     *
     * @param {object[]} entries
     * @param {object}   [opts]
     * @param {string}   [opts.source]  Shown in the UI ("Grim Hollow")
     * @param {string}   [opts.owner]   Who to file them under; defaults to source
     * @param {boolean}  [opts.replace] Drop every registered entry first
     * @returns {number} how many were accepted
     */
    register(entries = [], { source = "world", owner = source, replace = false } = {}) {
      const accepted = (Array.isArray(entries) ? entries : [])
        .filter(e => e && typeof e === "object" && e.name && isValid(e))
        .map(e => prepare(e, source));
      if (replace) held = [];
      const names = new Set(accepted.map(keyOf));
      held = held
        .filter(h => !names.has(keyOf(h.entry)))
        .concat(accepted.map(entry => ({ owner, entry })));
      return accepted.length;
    },

    /** Drop one owner's entries, or every entry when no owner is given. */
    clear(owner) {
      held = owner === undefined ? [] : held.filter(h => h.owner !== owner);
    },

    /** Registered entries only, in registration order. */
    entries() {
      return held.map(h => h.entry);
    },

    /** Owners with at least one entry, for diagnostics. */
    owners() {
      return [...new Set(held.map(h => h.owner))];
    },

    /**
     * Shipped entries plus registered ones. A registered entry with a
     * shipped entry's name takes its place rather than sitting beside it.
     */
    merge(shipped = []) {
      const extra = held.map(h => h.entry);
      const overridden = new Set(extra.map(keyOf));
      return shipped.filter(s => !overridden.has(keyOf(s))).concat(extra);
    }
  };
}
