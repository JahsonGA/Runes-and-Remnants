/**
 * Words for the keys dnd5e stores, so cards and panels never show "int",
 * "med" or "CR 0.25" to a player.
 *
 * Pure: no Foundry globals, so the tables below are the whole answer and the
 * functions are testable in node. Unknown keys come back unchanged rather
 * than blank, so a homebrew size still reads as something.
 */

export const ABILITY_NAME = Object.freeze({
  str: "Strength", dex: "Dexterity", con: "Constitution",
  int: "Intelligence", wis: "Wisdom", cha: "Charisma"
});

export const SIZE_NAME = Object.freeze({
  tiny: "Tiny", sm: "Small", med: "Medium", lg: "Large", huge: "Huge", grg: "Gargantuan"
});

export const RARITY_NAME = Object.freeze({
  common: "common", uncommon: "uncommon", rare: "rare", veryRare: "very rare",
  "very-rare": "very rare", legendary: "legendary", artifact: "artifact"
});

const CR_FRACTION = { 0.125: "1/8", 0.25: "1/4", 0.5: "1/2" };

export function abilityName(key) {
  return ABILITY_NAME[String(key ?? "").toLowerCase()] ?? (key ?? "?");
}

export function sizeName(key) {
  return SIZE_NAME[String(key ?? "").toLowerCase()] ?? (key ?? "");
}

export function rarityName(key) {
  return RARITY_NAME[key] ?? (key ?? "");
}

/** 0.25 → "1/4"; whole numbers as they are. */
export function crLabel(cr) {
  const n = Number(cr);
  if (!Number.isFinite(n)) return String(cr ?? "—");
  return CR_FRACTION[n] ?? String(n);
}

/** 40 → "40 hours", 1 → "1 hour". */
export function hoursLabel(hours) {
  const n = Number(hours) || 0;
  return `${n} hour${n === 1 ? "" : "s"}`;
}
