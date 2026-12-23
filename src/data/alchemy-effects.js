// =========================================================
// Runes & Remnants — Alchemy, made mechanical
//
// The ingredient table says what each thing does in prose. That is enough to
// read at a table and not enough to roll, so a brewed potion arrived as a
// description its drinker had to interpret.
//
// This encodes the same rules as numbers a transform can act on. A base
// effect becomes { count, die, mod } — 2d4 + the Alchemy modifier — and a
// modifier becomes an operation on it: double the dice, step the die up,
// drop the modifier, change the damage type. Composing them produces a real
// formula, which is the whole point of the modifier system: the combination
// does something none of the parts do alone.
//
// Only mechanics live here. The prose stays in alchemy.js.
// =========================================================

/** The die ladder a "step up" walks. Nothing in 5e steps past d12. */
export const DIE_LADDER = [4, 6, 8, 10, 12];

/**
 * What a home-brewed remedy is actually called.
 *
 * "Potion of Wild Sageroot" reads like something bought off a shelf. These
 * are made at a camp fire out of what grew nearby, so they are named the way
 * folk medicine is named — by its *form*, and the form fits the function:
 *
 *   poultice   mashed and pressed to a wound       heals
 *   decoction  roots boiled long and drunk          draws out sickness
 *   tincture   steeped strong, taken in drops       fast, small dose
 *   compress   soaked cloth, held against the skin  warmth, endurance
 *   mash       food, not medicine                   sustenance
 *   extract    concentrated, painted on a blade     poison
 *   vapour     breathed rather than swallowed       hits the lungs
 *   liniment   rubbed into a grip or a limb         steadies the hand
 *   balm       thick, salved on                     lasting change
 *   infusion   steeped gently and sipped            slow-acting power
 *
 * Only the brews with no SRD equivalent are here. Anything unlisted falls
 * back to "<Potion|Poison|Elixir> of <ingredient>", so a new ingredient works
 * without an entry and gets a better name by adding one.
 *
 * These are the lookup keys for a hand-authored item, so renaming one here
 * means renaming the item in Foundry to match. `alchemy-pack.test.js` is
 * what catches it if the two drift.
 */
export const REMEDY_NAME = {
  // ---- healing ----
  "Wild Sageroot":     "Sageroot Poultice",

  // ---- cures ----
  "Mandrake Root":     "Mandrake Decoction",
  "Hyancinth Nectar":  "Hyancinth Tincture",

  // ---- buffs ----
  "Fennel Silk":       "Fennel Silk Compress",
  "Arrow Root":        "Arrow Root Liniment",
  "Primordial Balm":   "Primordial Balm",
  "Silver Hibiscus":   "Silver Hibiscus Infusion",

  // ---- sustenance ----
  "Bloodgrass":        "Bloodgrass Mash",

  // ---- poison and debuff ----
  "Wyrmtongue Petals": "Wyrmtongue Extract",
  "Basilisk Breath":   "Basilisk Breath Vapour",

  // ---- Runes & Remnants originals ----
  "Ashpetal":          "Ashpetal Tincture",
  "Clotwort":          "Clotwort Poultice",
  "Cindermint":        "Cindermint Compress",
  "Drowsy Bellcap":    "Bellcap Infusion",
  "Owl's Lantern":     "Owl's Lantern Tincture",
  "Steelheart Clover": "Steelheart Infusion",
  "Blindweed Milk":    "Blindweed Extract",
  "Dreamfern Sap":     "Dreamfern Extract",
  "Witchglass Pollen": "Witchglass Vapour",
  "Ghostcap Spores":   "Ghostcap Vapour"
};

/**
 * The compendium id each remedy shipped with.
 *
 * Worlds link to these items by id: actors that were given one, journal links
 * and dnd5e's record of where an item came from. A rebuild that hands out new
 * ids breaks every one of those links, so build:alchemy reuses these and only
 * generates an id for a remedy that isn't listed here yet.
 */
export const REMEDY_ITEM_ID = {
  "Sageroot Poultice":        "HLScLFGfuOQZbQsn",
  "Mandrake Decoction":       "7s1QXLuQfMMWRuSS",
  "Hyancinth Tincture":       "1FcUf0RcYHMDur42",
  "Fennel Silk Compress":     "Y8lMtr2auODVqUfc",
  "Arrow Root Liniment":      "r4vzsdfMbkXgsQG7",
  "Primordial Balm":          "pKm0VvAjvzfasmQ3",
  "Silver Hibiscus Infusion": "5DWPU4SFiPL7llyl",
  "Bloodgrass Mash":          "netzZNbD15sDuUAS",
  "Wyrmtongue Extract":       "YH3JfZ0C22BpqTcw",
  "Basilisk Breath Vapour":   "WeDlTZDTXBk1QkR2",
  "Ashpetal Tincture":       "Z2gn0i5C3WFCfnKd",
  "Bellcap Infusion":        "2X3KJyt3u9hIpjQ8",
  "Blindweed Extract":       "KmPvpfQiQ6zlzG2C",
  "Cindermint Compress":     "vSgnJuq9hIBcyRsl",
  "Clotwort Poultice":       "qs9Gy2kyqaLIXweN",
  "Dreamfern Extract":       "Ka1eN1sNq2JwhfiZ",
  "Ghostcap Vapour":         "2DW7Le0qCTGCb9Bg",
  "Owl's Lantern Tincture":  "5SfDrtlqboYoSjUU",
  "Steelheart Infusion":     "ue50EWTnG2pkd4Qm",
  "Witchglass Vapour":       "x5tJQdG0lJu6fKrk"
};

/**
 * What a base effect rolls.
 *
 * `mod: true` means the crafter's Alchemy modifier is added — that is what
 * makes a good alchemist's potions better than a poor one's, so a modifier
 * that drops it (Milkweed Seeds) is a real trade rather than a downside.
 *
 * An effect with no dice is not broken; some do their work through a
 * condition or a duration, and `rider` carries that instead.
 *
 * `healType: "temphp"` makes a heal grant temporary hit points instead —
 * dnd5e's own healing type for them, so the roll applies the right way.
 */
export const EFFECT_FORMULA = {
  // ---- potions ----
  "Wild Sageroot": {
    kind: "heal", count: 2, die: 4, mod: true
  },
  "Mandrake Root": {
    kind: "utility", duration: { count: 2, die: 12, unit: "hours" },
    rider: "Halves the potency of a disease or poison already in the system."
  },
  "Hyancinth Nectar": {
    kind: "utility", count: 1, die: 6, unit: "rounds",
    rider: "Removes that many rounds of poison already in the system. One round always remains."
  },
  "Fennel Silk": {
    kind: "utility", duration: { flat: 1, unit: "hour" },
    rider: "Stabilises body heat against cold or wet conditions."
  },
  "Bloodgrass": {
    kind: "utility",
    rider: "Also feeds a creature for a day. Rides alongside another potion effect rather than replacing it."
  },

  // ---- poisons ----
  "Wyrmtongue Petals": {
    kind: "damage", damageType: "poison", count: 1, die: 4, mod: true,
    perRound: true, condition: "poisoned", duration: { flat: 1, unit: "minute" }
  },
  "Basilisk Breath": {
    kind: "control", save: { ability: "con", base: 5, mod: true },
    rider: "Slowed for 4 turns. On a failed save, paralysed for 4 rounds."
  },

  // ---- enchantment brews with no SRD item ----
  "Arrow Root": {
    kind: "buff", bonus: 1, target: "attack rolls",
    duration: { flat: 1, unit: "minute" },
    rider: "Applied to a weapon."
  },
  "Primordial Balm": {
    kind: "utility",
    rider: "Frost, fire or stone giant strength — the brewer chooses which."
  },
  "Silver Hibiscus": {
    kind: "utility", uses: 3,
    rider: "Grants a random elemental breath weapon."
  },

  // ---- Runes & Remnants originals: potions ----
  "Ashpetal": {
    kind: "heal", healType: "temphp", count: 1, die: 6, mod: true,
    duration: { flat: 1, unit: "hour" },
    rider: "The hit points are temporary and fade when the effect ends."
  },
  "Clotwort": {
    kind: "utility",
    rider: "Stabilises a creature at 0 hit points and stops any bleeding."
  },
  "Cindermint": {
    kind: "utility", duration: { flat: 8, unit: "hours" },
    rider: "Keeps the body cool in extreme heat, and biting insects keep their distance."
  },
  "Drowsy Bellcap": {
    kind: "utility", duration: { flat: 8, unit: "hours" },
    rider: "A long rest started before it wears off removes one extra level of exhaustion."
  },
  "Owl's Lantern": {
    kind: "buff", duration: { flat: 1, unit: "hour" },
    rider: "Darkvision out to 60 feet, or 30 feet more if the drinker already has it."
  },
  "Steelheart Clover": {
    kind: "buff", duration: { flat: 1, unit: "hour" },
    rider: "Advantage on saving throws against being frightened."
  },

  // ---- Runes & Remnants originals: poisons ----
  "Blindweed Milk": {
    kind: "control", save: { ability: "con", base: 8, mod: true },
    duration: { flat: 1, unit: "round" },
    rider: "On a failed save the target is blinded."
  },
  "Dreamfern Sap": {
    kind: "control", save: { ability: "con", base: 8, mod: true },
    duration: { flat: 1, unit: "minute" },
    rider: "On a failed save the target falls unconscious. Taking damage, or someone using an action to shake it, wakes it."
  },
  "Witchglass Pollen": {
    kind: "control", save: { ability: "wis", base: 8, mod: true },
    duration: { flat: 1, unit: "minute" },
    rider: "On a failed save the target is frightened of the creature that exposed it, and repeats the save at the end of each of its turns."
  },
  "Ghostcap Spores": {
    kind: "control", save: { ability: "wis", base: 8, mod: true },
    duration: { flat: 1, unit: "minute" },
    rider: "On a failed save the target sees things that are not there: disadvantage on attack rolls and Wisdom (Perception) checks."
  }
};

/**
 * What a modifier does to the formula.
 *
 * `stacks: true` means two of the same ingredient apply twice — the source
 * says so for exactly two of them, and it is the difference between a
 * modifier being a choice and being a checkbox.
 *
 * A modifier with only `rider` changes no numbers. That is not a gap: half
 * of them add a condition rather than more dice, and pretending otherwise
 * would invent mechanics the rules do not have.
 */
export const MODIFIER_TRANSFORM = {
  // ---- potion ----
  "Milkweed Seeds":      { doubleDice: true, dropMod: true, stacks: true },
  "Dried Ephedra":       { stepDie: 1 },
  "Gengko Brush":        { doubleDice: true, halveTotal: true, perRound: true },

  // ---- toxin ----
  "Amanita Cap":         { rider: "Non-lethal — the target is incapacitated rather than killed." },
  "Harrada Leaf":        { rider: "While poisoned, the target has disadvantage on ability checks." },
  "Arctic Creeper":      { damageType: "cold", rider: "Or necrotic, brewer's choice. Still counts as poison while crafting." },
  "Drakus Flower":       { damageType: "fire", rider: "Or acid, brewer's choice. Still counts as poison while crafting." },
  "Radiant Synthseed":   { damageType: "radiant", rider: "Still counts as poison while crafting." },
  "Cactus Juice":        { rider: "The target does not notice the poison until it has taken 5 rounds of damage." },
  "Quicksilver Lichen":  { doubleDice: true, halveDuration: true, stacks: true },
  "Spineflower Berries": { stepDie: 1 },
  "Frozen Seedlings":    { rider: "While poisoned, the target's speed drops by 10 feet for 1 minute." },

  // ---- either ----
  "Lavender Sprig":      { craftingOnly: true, rider: "Steadied during brewing — no change to the finished effect." },
  "Emetic Wax":          { delay: { count: 1, die: 6, unit: "rounds" } },
  "Chromus Slime":       { inverts: true, rider: "The effect is inverted entirely — the GM adjudicates what that means here." },

  // ---- Runes & Remnants originals ----
  "Bitterbark":          { rider: "While poisoned, the target can't regain hit points." },
  "Lingerroot":          { doubleDuration: true }
};
