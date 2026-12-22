// =========================================================
// Runes & Remnants — Handing over the finished item
//
// Crafting Leather Armour has to produce Leather Armour: a real dnd5e
// `equipment` item with an AC, a weight and a price. It used to produce a
// `loot` item called "Leather", because the only place it looked was this
// module's own harvest pack — which holds monster components, not gear.
//
// WHY NAMES AND NOT IDS
//
// The dnd5e system ships the SRD as compendiums, so the proper item almost
// always already exists in the world. Hardcoding its id would tie this module
// to one dnd5e version — ids are regenerated across releases and differ in
// localised builds — so it is looked up by name, with several candidate
// spellings tried in order.
//
// Everything above `findCraftedItem` is pure and tested; only the last two
// functions touch Foundry.
// =========================================================

import { ALCHEMY_SRD_ITEM } from "../data/alchemy.js";
import { potionIconFor, concoctionIconFor } from "../data/icons.js";
import { composeEffect, describeEffect, brewSignature } from "./concoct.js";
import { REMEDY_NAME } from "../data/alchemy-effects.js";

export const MODULE_ID = "runes-and-remnants";

/**
 * Recipe name → what the dnd5e SRD calls it, where the two differ.
 *
 * Only the genuine mismatches. Anything the generic rules below already
 * handle — a trailing "(vial)", a "Crossbow, Light" inversion — is left out
 * so this table stays small enough to stay correct.
 */
export const SYSTEM_ITEM_NAME = {
  // Armour: the SRD suffixes most of these with "Armor".
  "Padded": "Padded Armor",
  "Leather": "Leather Armor",
  "Studded Leather": "Studded Leather Armor",
  "Hide": "Hide Armor",
  "Half Plate": "Half Plate Armor",
  "Splint": "Splint Armor",
  "Plate": "Plate Armor",

  // Ammunition. Nothing here that differs only in capitalisation — the
  // lookup compares case-insensitively, so those entries would be dead weight.
  "Bolts": "Crossbow Bolts",
  "Firearm shot": "Firearm Bullets",

  // Consumables.
  "Poison, Basic": "Basic Poison",
  "Alchemist's Fire": "Alchemist's Fire (flask)",

  // Gear.
  "Adventuring gear (generic)": "Backpack"
};

/**
 * Category → the dnd5e item type to build when nothing is found.
 *
 * A wrong type is worse than a missing item: a weapon filed as `loot` cannot
 * be equipped or attacked with, and the player has to rebuild it by hand.
 */
export const FALLBACK_TYPE = {
  "Simple Melee": "weapon",
  "Martial Melee": "weapon",
  "Simple Ranged": "weapon",
  "Martial Ranged": "weapon",
  "Armour": "equipment",
  "Ammunition": "consumable",
  "Consumable": "consumable",
  "Consumable Base": "consumable",
  "Potion": "consumable",
  "Focus & Wondrous": "equipment",
  "Gear": "equipment"
};

/** Armour that a fallback build should at least get the shape of right. */
export const FALLBACK_ARMOUR = {
  "Padded": { type: "light", ac: 11 },
  "Leather": { type: "light", ac: 11 },
  "Studded Leather": { type: "light", ac: 12 },
  "Hide": { type: "medium", ac: 12 },
  "Chain Shirt": { type: "medium", ac: 13 },
  "Scale Mail": { type: "medium", ac: 14 },
  "Breastplate": { type: "medium", ac: 14 },
  "Half Plate": { type: "medium", ac: 15 },
  "Ring Mail": { type: "heavy", ac: 14 },
  "Chain Mail": { type: "heavy", ac: 16 },
  "Splint": { type: "heavy", ac: 17 },
  "Plate": { type: "heavy", ac: 18 },
  "Shield": { type: "shield", ac: 2 }
};

/* ---------------------------------------------
   Names to try
--------------------------------------------- */

/**
 * Every spelling worth trying, best first.
 *
 * Generated rather than tabulated wherever a rule covers it, because a table
 * of a hundred names would rot the first time dnd5e renamed anything.
 *
 *   "Leather"          → Leather Armor, Leather Armour, Leather
 *   "Crossbow, Light"  → Light Crossbow, Crossbow, Light
 *   "Arrows (20)"      → Arrows, Arrows (20)
 *   "Acid (vial)"      → Acid (vial), Acid
 */
export function itemNameCandidates(recipe) {
  const raw = typeof recipe === "string" ? recipe : recipe?.name;
  if (!raw) return [];

  const out = [];
  const add = name => {
    const trimmed = String(name ?? "").trim();
    if (trimmed && !out.some(n => n.toLowerCase() === trimmed.toLowerCase())) out.push(trimmed);
  };

  // Strip a trailing count or unit — "Arrows (20)", "Acid (vial)".
  const bare = raw.replace(/\s*\([^)]*\)\s*$/, "").trim();

  // An explicit mapping wins, on either the full name or the bare one.
  add(SYSTEM_ITEM_NAME[raw]);
  add(SYSTEM_ITEM_NAME[bare]);

  // "Crossbow, Light" is how the equipment table sorts it; the item is
  // called "Light Crossbow".
  const comma = raw.match(/^(.+),\s*(.+)$/);
  if (comma) add(`${comma[2]} ${comma[1]}`);

  add(raw);
  add(bare);

  // Both spellings of armour, since a localised build may use either.
  for (const name of [...out]) {
    if (/\bArmor\b/.test(name)) add(name.replace(/\bArmor\b/, "Armour"));
    if (/\bArmour\b/.test(name)) add(name.replace(/\bArmour\b/, "Armor"));
  }

  return out;
}

/** Loose comparison, for a last pass when nothing matched exactly. */
export function normaliseName(name) {
  return String(name ?? "")
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\b(armor|armour)\b/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

/* ---------------------------------------------
   The fallback
--------------------------------------------- */

/**
 * The item to build when the world has nothing to copy.
 *
 * Better a weapon of the right type with no stats than a `loot` entry the
 * player has to rebuild — at least it can be equipped and rolled.
 */
export function fallbackItemData(recipe, crafterName = "someone") {
  if (!recipe?.name) return null;

  const type = FALLBACK_TYPE[recipe.category] ?? "loot";
  const system = {
    quantity: 1,
    description: {
      value: `<p>Crafted by ${crafterName}.</p>`
           + `<p><i>The world had no ${recipe.name} to copy, so this was built from `
           + `the recipe. Fill in its statistics, or import the SRD compendium.</i></p>`
    }
  };

  if (recipe.valueGp != null) system.price = { value: recipe.valueGp, denomination: "gp" };
  if (recipe.rarity) system.rarity = recipe.rarity;

  const armour = FALLBACK_ARMOUR[recipe.name];
  if (type === "equipment" && armour) {
    system.armor = { type: armour.type, value: armour.ac, dex: armour.type === "medium" ? 2 : null };
    system.type = { value: armour.type };
  }

  return {
    name: recipe.name,
    type,
    ...(recipe.category === "Potion" ? { img: potionIconFor(recipe.name) } : {}),
    system,
    flags: {
      [MODULE_ID]: {
        crafted: true,
        category: recipe.category,
        // Marked so a GM can find everything that came out of a fallback and
        // fix it in one pass.
        improvised: true
      }
    }
  };
}

/* ---------------------------------------------
   Alchemy
--------------------------------------------- */

/**
 * Write a brew's real numbers onto a hand-authored item.
 *
 * A table authors `Sageroot Poultice` once, with base dice and no modifier —
 * that one item has to serve every brew of it. The dice that actually belong
 * to *this* vial depend on the brewer's Alchemy modifier and on whatever
 * modifiers went in the pot, neither of which exist when the item is written.
 *
 * So the authored item is a **template**: it supplies the schema, the icon
 * and the flavour, and this overwrites the formula with what was really
 * brewed. Without it, authoring an item made brews *worse* than building one
 * — the authored dice would silently replace the composed ones.
 *
 * The brewer's modifier is baked in as a number rather than left as roll
 * data. `@abilities.int.mod` would resolve against whoever drinks it, and the
 * potion's quality belongs to whoever made it.
 *
 * Shaped for dnd5e 3.x — `system.damage.parts` is `[[formula, type]]`.
 */
export function specialiseBrew(data, composed, { brewer = null } = {}) {
  if (!data || !composed) return data;

  const out = { ...data, system: { ...(data.system ?? {}) } };

  // Two alchemists brewing the same remedy — or one alchemist on two days
  // with a different bench — produce items with the same name and DIFFERENT
  // dice. Foundry stacks by name, so without this a 4d6 brew merges into a
  // 2d4 one and the better of the two is lost.
  //
  // The brewer's name is attribution; the signature is what actually makes
  // it correct, since it differs exactly when the brew does. Identical
  // brews still share a name and still stack, which a random id would have
  // broken.
  if (brewer) {
    const sig = brewSignature(composed);
    out.name = sig ? `${data.name} - ${brewer} (${sig})` : `${data.name} - ${brewer}`;
  }

  // `dice`, not `formula` — the readable form can say "+ the Alchemy
  // modifier" when the brewer is unknown, and a damage field that cannot be
  // evaluated produces an item that will not roll.
  if (composed.dice) {
    if (composed.kind === "heal" || composed.kind === "damage") {
      const type = composed.kind === "heal" ? "healing" : (composed.damageType ?? "");
      out.system.damage = { ...(out.system.damage ?? {}), parts: [[composed.dice, type]] };
      // Damage with no save (Wyrmtongue's coating) is "other". Marking it
      // "save" made dnd5e 4+ migrate it into a save activity with no ability
      // and DC 0, which rolled a pointless STR save.
      out.system.actionType = composed.kind === "heal" ? "heal"
        : (out.system.actionType || (composed.save ? "save" : "other"));
    } else {
      // Hyancinth Tincture rolls 1d6 *rounds of poison removed*. That is
      // neither healing nor damage, and dnd5e keeps such rolls in its own
      // "Other Formula" field. Filed as damage it would have shown up as
      // 1d6 damage — and with no action type, dnd5e hides the damage block
      // entirely, so the formula would have been set and unreachable.
      out.system.formula = composed.dice;
      out.system.actionType ||= "util";
    }
  }

  // The save falls back to its base the same way the dice do. Writing
  // nothing when the brewer is unknown left the item with no save ability at
  // all, so dragging it out of the compendium prompted nothing — worse than
  // an understated DC, which at least rolls.
  if (composed.save) {
    out.system.save = {
      ability: composed.save.ability,
      dc: Number.isFinite(composed.saveDC) ? composed.saveDC : composed.save.base,
      scaling: "flat"
    };
    out.system.actionType ||= "save";
  }

  if (composed.uses) {
    out.system.uses = { ...(out.system.uses ?? {}), value: composed.uses, max: String(composed.uses), spent: 0 };
  }

  // dnd5e 4 and later roll from activities, not from the item's own damage,
  // formula and save fields. An authored item arrives with its activities
  // already built from the base dice, so the fields above alone left every
  // brew rolling the base — no modifier, no Alchemy bonus.
  if (out.system.activities && typeof out.system.activities === "object") {
    out.system.activities = specialiseActivities(out.system.activities, composed);
  }

  return out;
}

/** A dnd5e damage or healing part that rolls a fixed formula. */
const formulaPart = (formula, types = []) => ({
  number: null, denomination: null, bonus: "",
  types, custom: { enabled: true, formula }, scaling: { mode: "", number: null, formula: "" }
});

/**
 * The brew's numbers, written into each of the item's activities.
 *
 * Only activities that already roll the matching thing are changed: a heal
 * activity gets the healing, damage and save activities get the damage, a
 * utility activity gets an "other" roll. Anything else the author built
 * (a separate attack, a description-only use) is left as it was.
 */
export function specialiseActivities(activities, composed) {
  const out = {};
  for (const [id, raw] of Object.entries(activities ?? {})) {
    const act = { ...raw };
    const dice = composed.dice;

    if (dice && composed.kind === "heal" && act.type === "heal") {
      act.healing = { ...(act.healing ?? {}), ...formulaPart(dice, ["healing"]) };
    } else if (dice && composed.kind === "damage" && ["damage", "save", "attack"].includes(act.type)) {
      const types = composed.damageType ? [composed.damageType] : [];
      act.damage = { ...(act.damage ?? {}), parts: [formulaPart(dice, types)] };
    } else if (dice && !["heal", "damage"].includes(composed.kind) && act.type === "utility") {
      act.roll = { ...(act.roll ?? {}), formula: dice };
    }

    if (composed.save && act.type === "save") {
      const dc = Number.isFinite(composed.saveDC) ? composed.saveDC : composed.save.base;
      act.save = {
        ...(act.save ?? {}),
        ability: [composed.save.ability],
        dc: { calculation: "", formula: String(dc) }
      };
    }

    out[id] = act;
  }
  return out;
}

/** What a brew is called, by what it is. */
const CONCOCTION_KIND = { potion: "Potion", poison: "Poison", enchantment: "Elixir" };

/** Weakest to strongest, for taking a brew's rarity from its ingredients. */
const RARITY_RANK = ["common", "uncommon", "rare", "veryRare", "legendary", "artifact"];

/**
 * The item a successful brew produces.
 *
 * Alchemy used to grant nothing at all — it rolled, wrote a chat card, and
 * stopped, so a success left the crafter holding an empty vial's worth of
 * nothing. There is no SRD item to look up here either: a concoction is
 * defined by the ingredients that went into it, so the item has to be built.
 *
 * The description composes the source's own effect text for the base and
 * every modifier, which is what makes the result worth reading — the whole
 * point of the modifier system is that the combination does something none of
 * the parts do alone.
 */
/**
 * Names to look for before building a brew from scratch, best first.
 *
 * A real item beats a built one: it arrives with its own activation and rolls
 * wired up, so the table gets a potion that works rather than one they read.
 * The synthesised name comes second so a world item authored under it — the
 * intended way to give a custom brew real mechanics — is found too.
 *
 * The SRD name is offered ONLY for an unmodified brew. A modifier makes it
 * something the SRD has no item for, and handing over the vanilla potion
 * would throw away exactly what the alchemist added.
 */
export function concoctionItemNames(concoction) {
  if (!concoction?.valid) return [];

  const base = concoction.effects?.[0] ?? null;
  const names = [];

  if (base && !(concoction.modifiers ?? []).length) {
    const srd = ALCHEMY_SRD_ITEM[base.name];
    if (srd) names.push(srd);
  }

  const built = concoctionItemData(concoction)?.name;
  if (built && !names.includes(built)) names.push(built);
  return names;
}

export function concoctionItemData(concoction, bench = [], crafterName = "someone", alchemyMod = null) {
  if (!concoction?.valid) return null;

  const base = concoction.effects?.[0] ?? null;
  const kind = CONCOCTION_KIND[concoction.kind] ?? "Concoction";
  // A remedy name where one is written, because these are made at a camp fire
  // out of what grew nearby rather than bought off a shelf. Falls back to the
  // generic pattern so a new ingredient works with no entry at all.
  const name = base
    ? (REMEDY_NAME[base.name] ?? `${kind} of ${base.name}`)
    : kind;
  const modifiers = concoction.modifiers ?? [];

  // What the vial actually does, with every modifier already folded in. The
  // item used to list its ingredients and leave the drinker to work it out.
  const composed = base
    ? composeEffect(base.name, modifiers.map(m => m.name), alchemyMod)
    : null;
  const summary = composed ? describeEffect(composed) : "";

  const lines = [];
  // The composed line leads, because it is the one a player acts on.
  if (summary) lines.push(`<p><b>${escapeHtml(summary)}</b></p>`);
  for (const rider of composed?.riders ?? []) {
    lines.push(`<p>${escapeHtml(rider)}</p>`);
  }
  if (composed?.inverted) {
    lines.push('<p class="rnr-danger">Inverted — the GM decides what this brew does instead.</p>');
  }

  lines.push("<hr>");
  if (base) lines.push(`<p><i>${escapeHtml(base.name)} — ${escapeHtml(base.effect)}</i></p>`);
  if (modifiers.length) {
    lines.push("<h4>Modifiers</h4><ul>"
      + modifiers.map(m => `<li><b>${escapeHtml(m.name)}</b> — ${escapeHtml(m.effect)}</li>`).join("")
      + "</ul>");
  }
  lines.push(`<p><i>Brewed by ${escapeHtml(crafterName)} against DC ${concoction.dc}.</i></p>`);

  return {
    name,
    type: "consumable",
    img: concoctionIconFor(concoction.kind),
    system: {
      quantity: 1,
      // A brew is only as refined as its rarest ingredient.
      rarity: highestRarity([base, ...modifiers].filter(Boolean)),
      description: { value: lines.join("") }
    },
    flags: {
      [MODULE_ID]: {
        crafted: true,
        concoction: true,
        kind: concoction.kind,
        dc: concoction.dc,
        // The composed effect, machine-readable. A macro or a later version
        // that wires this into a dnd5e activity reads it from here rather
        // than parsing the description back out of prose.
        effect: composed && {
          formula: composed.formula,
          damageType: composed.damageType,
          perRound: composed.perRound,
          condition: composed.condition,
          duration: composed.duration,
          save: composed.save,
          riders: composed.riders,
          inverted: composed.inverted
        },
        // The exact bench, so two brews sharing a name are still tellable
        // apart — and so a GM can see what went in months later.
        ingredients: [...bench]
      }
    }
  };
}

function highestRarity(ingredients = []) {
  let best = "common";
  for (const i of ingredients) {
    if (RARITY_RANK.indexOf(i?.rarity) > RARITY_RANK.indexOf(best)) best = i.rarity;
  }
  return best;
}

/** Ingredient names and effect text come from data this module does not own. */
function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

/* ---------------------------------------------
   Foundry
--------------------------------------------- */

/**
 * Packs worth searching, in order of trust.
 *
 * The dnd5e system's own compendiums first, because they hold the SRD the
 * recipes are written against. World packs next — that is where a table puts
 * its own and its third-party content. Other modules last. This module's
 * harvest pack is skipped entirely: it holds components, and a recipe that
 * happens to share a name with one would produce a lump of monster instead
 * of a sword.
 */
export function searchablePacks(packs) {
  return Array.from(packs ?? [])
    .filter(p => p?.documentName === "Item")
    .filter(p => p.collection !== `${MODULE_ID}.harvest-items`)
    .sort((a, b) => rank(a) - rank(b));
}

function rank(pack) {
  const pkg = pack?.metadata?.packageName ?? pack?.metadata?.package;
  const type = pack?.metadata?.packageType ?? pack?.metadata?.type;
  if (pkg === "dnd5e" || type === "system") return 0;
  if (type === "world") return 1;
  return 2;
}

/**
 * Find the real item a recipe should produce.
 * @returns {Promise<object|null>} item data ready to create, or null
 */
export async function findCraftedItem(recipe) {
  // A world-loaded recipe already knows exactly which document it came from.
  if (recipe?.uuid) {
    const doc = await fromUuid(recipe.uuid).catch(() => null);
    if (doc) return doc.toObject();
  }

  const candidates = itemNameCandidates(recipe);
  if (!candidates.length) return null;
  const packs = searchablePacks(game.packs);

  // Exact names first, across every pack, before falling back to a looser
  // match — an exact hit in a low-priority pack beats a fuzzy one anywhere.
  for (const wanted of candidates) {
    for (const pack of packs) {
      const index = await pack.getIndex().catch(() => null);
      const entry = index?.find(e => e.name?.toLowerCase() === wanted.toLowerCase());
      if (entry) return (await pack.getDocument(entry._id)).toObject();
    }
  }

  const loose = normaliseName(recipe?.name);
  if (loose) {
    for (const pack of packs) {
      const index = await pack.getIndex().catch(() => null);
      const entry = index?.find(e => normaliseName(e.name) === loose);
      if (entry) return (await pack.getDocument(entry._id)).toObject();
    }
  }

  // Finally the world's own loose items, for a table that never imported a
  // compendium and just keeps its gear in the sidebar.
  const worldItem = game.items?.find(i =>
    candidates.some(n => i.name?.toLowerCase() === n.toLowerCase()));
  return worldItem ? worldItem.toObject() : null;
}

/** Put the finished item in the crafter's hands. */
export async function grantCrafted(actor, recipe) {
  const found = await findCraftedItem(recipe);
  const data = found ?? fallbackItemData(recipe, actor?.name);
  if (!data) return null;

  // Never carry another item's id, and never inherit a stack size.
  delete data._id;
  data.system = { ...(data.system ?? {}), quantity: 1 };
  data.flags = {
    ...(data.flags ?? {}),
    [MODULE_ID]: { ...(data.flags?.[MODULE_ID] ?? {}), crafted: true }
  };

  const [created] = await actor.createEmbeddedDocuments("Item", [data]);
  if (!found) {
    ui.notifications?.warn(
      `No "${recipe.name}" found in any compendium — an improvised ${data.type} was made instead. `
      + `Import the dnd5e SRD items to get the real one.`
    );
  }
  return created;
}
