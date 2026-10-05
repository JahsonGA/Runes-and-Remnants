// =========================================================
// Runes & Remnants — default icons for items the module builds itself
//
// Foundry gives an item with no `img` its mystery-flask placeholder, which is
// what a crafted potion looked like whenever the world had no SRD item to
// copy. Every path here is one already shipped on an alchemy-items entry.
// =========================================================

const P = "icons/consumables/potions/";

export const POTION_ICON = {
  default: `${P}bottle-round-corked-orante-red.webp`,
  healing: `${P}bottle-corked-red.webp`,
  poison:  `${P}bottle-circular-corked-labeled-green.webp`,
  oil:     `${P}vial-ornet-silver-black.webp`,
  philter: `${P}potion-flask-corked-labeled-pink.webp`,
  elixir:  `${P}vial-cork-blue.webp`,
  toxin:   `${P}round-decorated-snake-green.webp`
};

/** Icon for a manufactured potion, chosen from its name. */
export function potionIconFor(name = "") {
  if (/healing/i.test(name)) return POTION_ICON.healing;
  if (/poison/i.test(name)) return POTION_ICON.poison;
  if (/^oil\b/i.test(name)) return POTION_ICON.oil;
  if (/^philter\b/i.test(name)) return POTION_ICON.philter;
  return POTION_ICON.default;
}

/** Icon for a brewed concoction, by what kind of brew it is. */
export function concoctionIconFor(kind) {
  if (kind === "poison") return POTION_ICON.toxin;
  if (kind === "enchantment") return POTION_ICON.elixir;
  return POTION_ICON.default;
}
