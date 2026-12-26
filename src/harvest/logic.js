// =========================================================
// Runes & Remnants — Harvest Logic
// =========================================================

import { HARVEST_TABLE } from "../data/harvest-table.js";
import { createRegistry } from "../registry.js";

export const MODULE_ID = "runes-and-remnants";

/** The compendium every shipped component lives in. */
export const HARVEST_PACK_ID = `${MODULE_ID}.harvest-items`;

/* ---------------------------------------------
   TYPE & RARITY MODIFIERS
--------------------------------------------- */
export const TYPE_MOD = {
  aberration: 2, beast: 0, celestial: 2, construct: 3, dragon: 4, elemental: 2,
  fey: 2, fiend: 3, giant: 1, humanoid: 0, monstrosity: 2, ooze: 1,
  plant: 1, undead: 3, other: 0
};

/** Mapping creature types to their associated harvest skills */
export const HARVEST_SKILL_BY_TYPE = {
  aberration: "Arcana",
  beast: "Survival",
  celestial: "Religion",
  construct: "Investigation",
  dragon: "Survival",
  elemental: "Arcana",
  fey: "Arcana",
  fiend: "Religion",
  giant: "Medicine",
  humanoid: "Medicine",
  monstrosity: "Survival",
  ooze: "Nature",
  plant: "Nature",
  undead: "Medicine",
  other: "Survival"
};

/**
 * dnd5e skill label → its key. Every skill a creature type may be read with.
 * Keys are not the label's first three letters (Perception is "prc", Sleight
 * of Hand "slt"), so they are spelled out.
 */
export const HARVEST_SKILL_KEY = Object.freeze({
  "Acrobatics": "acr", "Animal Handling": "ani", "Arcana": "arc", "Athletics": "ath",
  "Deception": "dec", "History": "his", "Insight": "ins", "Intimidation": "itm",
  "Investigation": "inv", "Medicine": "med", "Nature": "nat", "Perception": "prc",
  "Performance": "prf", "Persuasion": "per", "Religion": "rel", "Sleight of Hand": "slt",
  "Stealth": "ste", "Survival": "sur"
});

export const HARVEST_SKILLS = Object.freeze(Object.keys(HARVEST_SKILL_KEY));

/* ---------------------------------------------
   REGISTERED CREATURE TABLES

   An expansion, or a GM's homebrew, adds creature harvest tables here rather
   than editing HARVEST_TABLE. One entry:

     { type: "beast",               creature type, as normaliseCreatureType reads it
       tiers: [{ dc, items[] }],    components, same shape as HARVEST_TABLE
       mode: "extend" | "replace",  default: extend an existing type, add a new one
       skill: "Survival",           optional; the skill the type is read with
       pack: "my-mod.harvest-items" optional; compendium the new items live in }

   Extending moves a component rather than duplicating it: an entry putting
   Heart at DC 20 takes it out of the DC 15 tier first. Entries are keyed by
   owner + type, so two expansions both extending "beast" stack rather than
   the second overwriting the first, and they apply in registration order.
--------------------------------------------- */

const cleanTiers = (tiers) => (Array.isArray(tiers) ? tiers : [])
  .filter(t => Number.isFinite(t?.dc) && t.dc > 0 && Array.isArray(t.items))
  .map(t => ({ dc: t.dc, items: [...new Set(t.items.filter(i => typeof i === "string" && i.trim()).map(i => i.trim()))] }))
  .filter(t => t.items.length);

const cleanType = (type) => String(type ?? "").toLowerCase().trim();

export const HARVEST_REGISTRY = createRegistry({
  kind: "creatures",
  isValid: e => !!cleanType(e.type) && cleanTiers(e.tiers).length > 0,
  prepare: (e, source) => ({
    name: e.name,
    source,
    type: cleanType(e.type),
    tiers: cleanTiers(e.tiers),
    mode: e.mode === "replace" ? "replace" : "extend",
    skill: HARVEST_SKILLS.includes(e.skill) ? e.skill : null,
    pack: typeof e.pack === "string" && e.pack.trim() ? e.pack.trim() : null
  })
});

/**
 * Register creature harvest tables.
 *
 * @param {object[]} tables  see the shape above
 * @param {object}   [opts]
 * @param {string}   [opts.source] shown in the UI
 * @param {string}   [opts.owner]  who to file them under; defaults to source
 * @returns {number} how many were accepted
 */
export function registerHarvestTables(tables = [], { source = "world", owner } = {}) {
  const who = owner ?? source;
  const named = (Array.isArray(tables) ? tables : [])
    .map(t => (t && typeof t === "object" ? { ...t, name: `${who}/${cleanType(t.type)}` } : t));
  return HARVEST_REGISTRY.register(named, { source, owner: who });
}

/** Drop one owner's tables, or all of them. */
export function clearHarvestTables(owner) {
  HARVEST_REGISTRY.clear(owner);
}

/** Fold incoming tiers into a type's tiers, moving any component they name. */
function extendTiers(base, incoming) {
  const moved = new Set(incoming.flatMap(t => t.items.map(i => i.toLowerCase())));
  const tiers = base
    .map(t => ({ dc: t.dc, items: t.items.filter(i => !moved.has(i.toLowerCase())) }));
  for (const add of incoming) {
    const same = tiers.find(t => t.dc === add.dc);
    if (same) same.items.push(...add.items);
    else tiers.push({ dc: add.dc, items: add.items.slice() });
  }
  return tiers.filter(t => t.items.length).sort((a, b) => a.dc - b.dc);
}

/**
 * The harvest table the module actually uses: shipped types, with every
 * registered table applied in the order it was registered.
 *
 * @returns {Record<string, {dc:number, items:string[]}[]>}
 */
export function allHarvestTables() {
  const table = Object.fromEntries(Object.entries(HARVEST_TABLE)
    .map(([type, tiers]) => [type, tiers.map(t => ({ dc: t.dc, items: t.items.slice() }))]));
  for (const e of HARVEST_REGISTRY.entries()) {
    table[e.type] = e.mode === "replace" || !table[e.type]
      ? e.tiers.map(t => ({ dc: t.dc, items: t.items.slice() })).sort((a, b) => a.dc - b.dc)
      : extendTiers(table[e.type], e.tiers);
  }
  return table;
}

/** Shipped skill per type, overridden by the last registered table to name one. */
export function harvestSkillTable() {
  const skills = { ...HARVEST_SKILL_BY_TYPE };
  for (const e of HARVEST_REGISTRY.entries()) if (e.skill) skills[e.type] = e.skill;
  return skills;
}

/** The module's own pack first, then every pack a registered table names. */
export function harvestPackIds() {
  const extra = HARVEST_REGISTRY.entries().map(e => e.pack).filter(Boolean);
  return [...new Set([HARVEST_PACK_ID, ...extra])];
}

/** Rarity difficulty modifiers */
export const RARITY_MOD = {
  common: 0,
  uncommon: 2,
  rare: 5,
  "very-rare": 8,
  legendary: 10
};

/* ---------------------------------------------
   ESSENCE / REMNANT TABLE
--------------------------------------------- */
// Names match compendium item names exactly (runes-and-remnants.harvest-items).
/**
 * The remnant a corpse yields, by CR.
 *
 * Called "Essence" until the module was named for these; `legacyName` keeps
 * items already in a world working, since everything here is matched by name
 * and a rename would otherwise make a party's hard-won essences invisible.
 */
export const ESSENCE_TABLE = [
  { crMin: 3,  crMax: 6,  dc: 25, name: "Remnant (Frail)",  legacyName: "Essence (Frail)",  rarity: "uncommon"  },
  { crMin: 7,  crMax: 11, dc: 30, name: "Remnant (Robust)", legacyName: "Essence (Robust)", rarity: "rare"      },
  { crMin: 12, crMax: 17, dc: 35, name: "Remnant (Potent)", legacyName: "Essence (Potent)", rarity: "veryRare"  },
  { crMin: 18, crMax: 24, dc: 40, name: "Remnant (Mythic)", legacyName: "Essence (Mythic)", rarity: "legendary" },
  { crMin: 25, crMax: 99, dc: 50, name: "Remnant (Deific)", legacyName: "Essence (Deific)", rarity: "artifact"  }
];

/**
 * Which remnant a corpse yields, by CR.
 *
 * CR 0–2 falls through to the weakest tier — at a slightly easier DC, since
 * nothing that small is hiding much. Taken from the table rather than written
 * out again, so a rename can never leave this one line behind.
 */
export function getEssenceByCR(cr) {
  const entry = ESSENCE_TABLE.find(e => cr >= e.crMin && cr <= e.crMax);
  if (entry) return entry;
  return { ...ESSENCE_TABLE[0], dc: 20 };
}

/* ---------------------------------------------
   DIFFICULTY COMPUTATION
--------------------------------------------- */

/**
 * Computes a CR/type/rarity-scaled DC.
 *
 * NOTE: This is **not** used by the harvest workflow. Harvesting is gated by
 * the cumulative Harvest DCs built from per-component costs — see
 * buildHarvestList. This helper remains exported for macros and third-party
 * callers that want a single scaled difficulty number.
 */
export function computeHarvestDC({
  cr = 0,
  type = "other",
  rarity = "common",
  rarityMultiplier = null,
  baseDC = 10
}) {
  const t = (String(type || "other").toLowerCase());
  const typeMod = TYPE_MOD[t] ?? TYPE_MOD.other;

  let rarityMod;
  if (rarityMultiplier !== null && !Number.isNaN(Number(rarityMultiplier))) {
    rarityMod = Number(rarityMultiplier);
  } else {
    const r = (String(rarity || "common").toLowerCase());
    rarityMod = RARITY_MOD[r] ?? 0;
  }

  const crMod = Math.floor(Number(cr || 0) / 2);
  return Math.max(5, baseDC + crMod + typeMod + rarityMod);
}

/* ---------------------------------------------
   SKILL ROLL HELPERS
--------------------------------------------- */

/**
 * Returns the best of a list of skill keys for an actor.
 */
export function bestSkillFor(actor, skills = ["sur"]) {
  const bag = actor?.system?.skills || {};
  let best = { key: skills[0], mod: -Infinity };
  for (const k of skills) {
    const s = bag[k];
    const mod = (s?.total ?? s?.mod ?? -Infinity);
    if (mod > best.mod) best = { key: k, mod };
  }
  return best;
}

/**
 * Rolls a skill check generically.
 */
export async function rollSkillCheck(actor, skillKey, label = "Harvest Check") {
  const bag = actor?.system?.skills || {};
  const mod = (bag[skillKey]?.total ?? bag[skillKey]?.mod ?? 0);
  const roll = await (new Roll("1d20 + @mod", { mod })).evaluate();
  await roll.toMessage({
    flavor: `${label} — ${actor.name} (${skillKey.toUpperCase()})`,
    speaker: ChatMessage.getSpeaker({ actor })
  });
  return { total: roll.total, roll };
}

/* ---------------------------------------------
   ROLE-SPECIFIC ROLLS
--------------------------------------------- */

/**
 * The modifier on an Assessment ("int") or Carving ("dex") roll: the ability
 * modifier, plus proficiency when the actor is proficient in the creature
 * type's harvest skill. The rolls and the recommended list both read this,
 * so the suggestion is sized to the roll that will actually be made.
 */
export function harvestRollMod(actor, ability, creatureType = "other") {
  const skillName = skillForType(creatureType);
  const skillKey = HARVEST_SKILL_KEY[skillName] ?? skillName.toLowerCase().slice(0, 3);
  const abilityMod = actor?.system?.abilities?.[ability]?.mod ?? 0;
  const skill = actor?.system?.skills?.[skillKey];
  const prof = skill?.prof > 0 ? (actor?.system?.attributes?.prof ?? 2) : 0;
  return abilityMod + prof;
}

/**
 * Performs the Assessment (Intelligence-based) roll.
 * This roll identifies harvesting method and weak points.
 */
export async function rollAssessment(actor, creatureType = "other", options = {}) {
  const skillName = skillForType(creatureType);
  const mod = harvestRollMod(actor, "int", creatureType);

  const formula = options.disadvantage ? "2d20kl1 + @mod" : "1d20 + @mod";
  const roll = await (new Roll(formula, { mod })).evaluate();

  await roll.toMessage({
    flavor: `${options.disadvantage ? "Disadvantaged " : ""}Assessment Check (${skillName}) — ${actor.name}`,
    speaker: ChatMessage.getSpeaker({ actor })
  });

  return { total: roll.total, skillName };
}


/**
 * Performs the Carving (Dexterity-based) roll.
 * This roll extracts materials from the target.
 */
export async function rollCarving(actor, creatureType = "other", options = {}) {
  const skillName = skillForType(creatureType);
  const mod = harvestRollMod(actor, "dex", creatureType);

  // Only applies disadvantage if passed from menu.js
  const formula = options.disadvantage ? "2d20kl1 + @mod" : "1d20 + @mod";
  const roll = await (new Roll(formula, { mod })).evaluate();

  await roll.toMessage({
    flavor: `${options.disadvantage ? "Disadvantaged " : ""}Carving Check (${skillName}) — ${actor.name}`,
    speaker: ChatMessage.getSpeaker({ actor })
  });

  return { total: roll.total, skillName };
}

/* ---------------------------------------------
   HELPER BONUS COMPUTATION
--------------------------------------------- */

/**
 * Computes total helper contribution and cap based on size.
 * Helpers add full proficiency if trained, half if untrained.
 */
export function computeHelperBonus(helpers = [], skillKey = "sur", sizeKey = "med") {
  const sizeCap = { tiny: 0, sm: 1, med: 2, lg: 4, huge: 6, grg: 10 }[sizeKey?.toLowerCase?.()] ?? 3;
  const breakdown = [];
  let total = 0;

  for (let i = 0; i < Math.min(helpers.length, sizeCap); i++) {
    const helper = helpers[i];
    const actor = game.actors.get(helper.actorId);
    if (!actor) continue;

    const prof = actor.system?.attributes?.prof ?? 2;
    const skill = actor.system?.skills?.[skillKey];
    const proficient = skill?.prof > 0;
    const contribution = proficient ? prof : Math.floor(prof / 2);

    total += contribution;
    breakdown.push({ name: helper.name, contribution, proficient });
  }

  return { total, breakdown, cap: sizeCap };
}

/* ---------------------------------------------
   MATERIAL GRANTING
--------------------------------------------- */

/**
 * Grants harvested materials to an actor or drops them on the map.
 */
/**
 * Lowest DC this component is ever worth, across every creature type.
 *
 * Used when a part in someone's pack predates origin stamping, or was made
 * by hand. Deliberately the *lowest* — an unlabelled heart should not be
 * assumed to have come off a dragon.
 */
export function lowestComponentDC(name) {
  if (!name) return null;
  const key = String(name).toLowerCase();
  let lowest = null;
  for (const tiers of Object.values(allHarvestTables())) {
    for (const tier of tiers) {
      if (!tier.items.some(i => i.toLowerCase() === key)) continue;
      if (lowest === null || tier.dc < lowest) lowest = tier.dc;
    }
  }

  // Essences are not in HARVEST_TABLE — they have their own CR-scaled ladder.
  // Without this an unstamped essence returned null, partFromItem dropped it,
  // and the Enchanting tab reported no remnants while one sat in the pack.
  if (lowest === null) return essenceDC(name);
  return lowest;
}

/** True when this name is one of the essences, whatever its origin says. */
export function isEssenceName(name) {
  return essenceDC(name) !== null;
}

/**
 * The DC of a named remnant, or null if it is not one.
 *
 * Matches the old "Essence (…)" spelling as well, so a party's existing
 * remnants keep working after the rename.
 */
export function essenceDC(name) {
  if (!name) return null;
  const key = String(name).toLowerCase();
  const found = ESSENCE_TABLE.find(e =>
    e.name.toLowerCase() === key || e.legacyName?.toLowerCase() === key);
  return found?.dc ?? null;
}

/**
 * @param {object} [origin] Where the part came from — { creatureType, cr, dc,
 *   essence }. Stamped onto the granted item so crafting can weigh it later
 *   without guessing; a Heart is worth more off a dragon than off a goblin.
 */
export async function grantMaterial({ item, qty = 1, toActor = null, dropAt = null, origin = null }) {
  let q = Number(qty);
  if (Number.isNaN(q)) {
    try { q = (await new Roll(String(qty)).evaluate()).total; }
    catch { q = 1; }
  }
  q = Math.max(1, Math.floor(q));

  const pilesActive = game.modules.get("item-piles")?.active;
  if (dropAt && pilesActive) {
    const api = game.modules.get("item-piles")?.api;
    if (api?.createItemPile) {
      const data = stampOrigin(item.toObject(), origin);
      data.system = data.system || {};
      data.system.quantity = q;
      await api.createItemPile(dropAt, { items: [data] });
      return;
    }
  }

  if (toActor) {
    const data = stampOrigin(item.toObject(), origin);
    data.system = data.system || {};
    data.system.quantity = q;
    await toActor.createEmbeddedDocuments("Item", [data]);
  }
}

/**
 * Record where a component came from, in the module's own flag namespace so
 * it survives export/import and never collides with the system's fields.
 */
export function stampOrigin(data, origin) {
  if (!origin) return data;
  data.flags = data.flags || {};
  data.flags[MODULE_ID] = { ...(data.flags[MODULE_ID] ?? {}), origin };
  return data;
}

/* ---------------------------------------------
   COMPENDIUM DUPLICATE RESOLUTION
--------------------------------------------- */

/**
 * Type-hints for disambiguating compendium items that share a name.
 *
 * Structure: { itemName: { creatureType: { fieldKey: expectedValue } } }
 *
 * The shipped pack no longer has duplicate names — the former collisions
 * ("Bone", "Hair", "Membrane") were renamed to "Bone Shards", "Fur",
 * "Membrane (Ooze)" and "Membrane (Plant)", because item names are the join
 * key between HARVEST_TABLE and the compendium. This map is kept empty as an
 * extension point for worlds that add their own same-named variants.
 */
export const DUPLICATE_RESOLVER = {};

/**
 * Finds the best matching compendium index entry for an item name,
 * using DUPLICATE_RESOLVER to pick the correct variant when multiple
 * entries share the same name.
 *
 * @param {object[]} loot         - compendium index array (from pack.getIndex())
 * @param {string}   itemName     - exact item name to find
 * @param {string}   creatureType - creature type being harvested (for disambiguation)
 * @returns {object|null}
 */
export function findCompendiumEntry(loot, itemName, creatureType) {
  const candidates = loot.filter(i => i.name === itemName);
  if (candidates.length <= 1) return candidates[0] ?? null;

  const t = String(creatureType || "other").toLowerCase();
  const hints = DUPLICATE_RESOLVER[itemName]?.[t];
  if (hints) {
    const match = candidates.find(c =>
      Object.entries(hints).every(([k, v]) => c[k] === v)
    );
    if (match) return match;
  }

  return candidates[0];
}

/* ---------------------------------------------
   EXECUTION AUTHORITY
--------------------------------------------- */

/**
 * Picks the single client responsible for executing a harvest.
 *
 * The menu is broadcast to every connected client, so without one designated
 * executor any of them could run the harvest and grant the loot again. The
 * rule is "the active GM with the lowest user id" — deterministic, so every
 * client independently agrees on the same answer without needing to negotiate.
 *
 * Foundry exposes `game.users.activeGM`, but it is not present on every
 * version, so this resolves the same rule from a plain user list.
 *
 * @param {Array<{id: string, active: boolean, isGM: boolean}>} users
 * @returns {string|null} the executor's user id, or null if no GM is connected
 */
/**
 * Whether a user may put this actor into a harvest role.
 *
 * A GM may pick anyone. A player may pick an actor they can at least see,
 * and any player character, because party members help each other harvest.
 * What a player can't pick is an NPC the GM hasn't shown them: listing one
 * would leak its name and portrait, and its skills would roll for the party.
 *
 * @param {object} actor  { canSee, isPC, hasPlayerOwner }
 * @param {boolean} isGM  whether the user choosing is a GM
 */
export function canPickForRole({ canSee = false, isPC = false, hasPlayerOwner = false } = {}, isGM = false) {
  if (isGM) return true;
  if (canSee) return true;
  return isPC && hasPlayerOwner;
}

export function pickExecutorId(users = []) {
  const gmIds = (users ?? [])
    .filter(u => u?.active && u?.isGM && u?.id)
    .map(u => u.id);

  if (!gmIds.length) return null;
  return gmIds.sort((a, b) => String(a).localeCompare(String(b)))[0];
}

/* ---------------------------------------------
   HARVEST TABLE LOOKUP
--------------------------------------------- */

/**
 * Retrieves harvestable DC tiers for a given creature type.
 * Returns an array of { dc, items[] } tiers sourced from HARVEST_TABLE.
 * Falls back to "other" if the type is unrecognized.
 */
/**
 * Reduce whatever a stat block calls itself to a type this table knows.
 *
 * The module never knows a monster's name — it reads the creature type — so
 * anything from any book harvests without being added here. What it does
 * have to survive is the several shapes that type arrives in:
 *
 *   "monstrosity"                    the plain case
 *   { value: "beast", swarm: "tiny" }  dnd5e's object form
 *   { value: "custom", custom: "Monstrosity (Shapechanger)" }
 *   "Humanoid (any race)"            a subtype in the string itself
 *
 * Exact matching handled only the first, so a shapechanger or a custom type
 * fell through to the generic table and lost two thirds of its components.
 * Books past the SRD lean on subtypes and custom types far more than the SRD
 * does, which is exactly where this bit.
 */
export function normaliseCreatureType(type) {
  // dnd5e stores this as an object; a custom type puts the real name aside.
  const raw = typeof type === "object" && type !== null
    ? (String(type.value).toLowerCase() === "custom" ? type.custom : type.value)
    : type;

  const text = String(raw ?? "").toLowerCase().trim();
  if (!text) return "other";
  // Registered types count too, so an expansion's "shadowborn" is recognised.
  const table = allHarvestTables();
  if (table[text]) return text;

  // "monstrosity (shapechanger)" → "monstrosity"
  const bare = text.replace(/\s*\(.*$/, "").trim();
  if (table[bare]) return bare;

  // "swarm of tiny beasts" and friends — the first word that names a type,
  // singularised, since a swarm is described in the plural.
  for (const word of text.split(/[^a-z]+/)) {
    if (table[word]) return word;
    const singular = word.replace(/s$/, "");
    if (table[singular]) return singular;
  }
  return "other";
}

/** The skill a creature's type is read with. Normalised, so subtypes work. */
export function skillForType(type) {
  const skills = harvestSkillTable();
  return skills[normaliseCreatureType(type)] ?? skills.other;
}

/** The type's component tiers — shipped plus registered. Falls back to "other". */
export function getHarvestOptions(type) {
  const table = allHarvestTables();
  return table[normaliseCreatureType(type)] ?? table.other ?? [];
}

/* ---------------------------------------------
   HARVEST LIST  (cumulative DCs)
--------------------------------------------- */

/**
 * Looks up the component DC for a single component name.
 *
 * Essence is not in HARVEST_TABLE — it is appended to every creature's table
 * and priced by CR instead, so it is resolved separately.
 *
 * @returns {number|null} null when the name belongs to neither source
 */
export function getComponentDC(type, name, cr = 0) {
  const essence = getEssenceByCR(Number(cr) || 0);
  if (name === essence.name) return essence.dc;

  for (const tier of getHarvestOptions(type)) {
    if (tier.items.includes(name)) return tier.dc;
  }
  return null;
}

/**
 * Builds the harvest list: the chosen components in the harvesters' chosen
 * order, each carrying its own component DC and the running Harvest DC that
 * must be met to extract it.
 *
 * The running total is what makes ordering a real decision — putting an
 * expensive component early pushes everything after it out of reach, so a
 * party trades breadth against the one part they actually came for.
 *
 * Order is preserved exactly as given; components may repeat, since a
 * creature can yield more than one of the same part.
 *
 * @param {string[]} orderedNames  components in the order they'll be taken
 * @param {string}   type          creature type, for component DC lookup
 * @param {number}   cr            challenge rating, for essence pricing
 * @returns {Array<{name, componentDC, harvestDC, order, unknown}>}
 */
export function buildHarvestList(orderedNames = [], type = "other", cr = 0) {
  let running = 0;

  return orderedNames.map((name, i) => {
    const componentDC = getComponentDC(type, name, cr);
    const known = componentDC !== null;

    // An unrecognised name would silently corrupt every later Harvest DC,
    // so it contributes nothing and is flagged instead.
    if (known) running += componentDC;

    return {
      name,
      order: i + 1,
      componentDC: known ? componentDC : null,
      harvestDC: running,
      unknown: !known
    };
  });
}

/**
 * Resolves a harvest list against a Harvesting check result.
 *
 * A component is extracted if the check met or exceeded its Harvest DC.
 * Because the running total only ever increases, this is the leading run of
 * the list — the party gets everything up to the point the corpse beat them.
 *
 * @returns {{ awarded: object[], missed: object[], total: number }}
 */
export function resolveHarvest(harvestList = [], checkTotal = 0) {
  const usable = harvestList.filter(e => !e.unknown);
  return {
    awarded: usable.filter(e => checkTotal >= e.harvestDC),
    missed:  usable.filter(e => checkTotal <  e.harvestDC),
    total: checkTotal
  };
}

/* ---------------------------------------------
   RESULT INTERPRETATION
--------------------------------------------- */

/**
 * Derives an outcome label from how much of the harvest list was extracted.
 *
 * @param {number} awardedCount  components successfully extracted
 * @param {number} listLength    components the harvesters asked for
 */
export function harvestOutcome(awardedCount, listLength) {
  if (listLength <= 0) return "failure";
  if (awardedCount <= 0) return "failure";
  if (awardedCount >= listLength) return "critical-success";
  if (awardedCount === 1) return "partial";
  return "success";
}

/**
 * Determines success level based on DC and total roll.
 * Retained for macros and third-party callers.
 */
export function finalHarvestResult(dc, total) {
  if (total >= dc + 10) return "critical-success";
  if (total >= dc) return "success";
  if (total <= dc - 10) return "critical-failure";
  return "failure";
}

/**
 * Legacy alias for tests or older macros.
 */
export function rollOutcome({ rollTotal, dc }) {
  return finalHarvestResult(dc, rollTotal);
}
