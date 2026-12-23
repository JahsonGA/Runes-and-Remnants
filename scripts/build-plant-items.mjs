// =========================================================
// Runes & Remnants — build the alchemy-ingredients compendium
//
//   npm run build:plants
//
// Writes one item per ingredient in ALCHEMY_INGREDIENTS (58) into
// packs/alchemy-ingredients, so a table can hand players the actual plants.
//
// Two sources, and each owns its part:
//   src/data/alchemy.js            rarity, terrain, role, DC, lock, effect
//   scripts/data/plant-entries.json  what the plant looks like, and its icon
//
// The mechanics are never typed twice. If the rules change, change
// alchemy.js and rebuild; the pack follows.
//
// The crafting code does not read this pack yet. Each item carries its rules
// under flags["runes-and-remnants"].ingredient, so a later change can make
// the bench read ingredients from items instead of from the table.
// =========================================================

import { ClassicLevel } from "classic-level";
import fs from "node:fs";
import { ALCHEMY_INGREDIENTS, ENCHANTMENT_BASE } from "../src/data/alchemy.js";
import { idFor, esc } from "./pack-ids.mjs";

const PACK = "packs/alchemy-ingredients";
const ENTRIES = "scripts/data/plant-entries.json";
const MODULE_ID = "runes-and-remnants";

/** Every icon here already ships on an item in harvest-items, so each one is known to exist in Foundry. */
const ICON = {
  root:   "icons/commodities/wood/kindling-sticks-yellow.webp",
  leaf:   "icons/containers/bags/pouch-cloth-tan.webp",
  seed:   "icons/containers/bags/coinpouch-simple-leather-tan.webp",
  powder: "icons/consumables/grains/sack-rice-open-brown.webp",
  fungus: "icons/containers/bags/sack-cloth-brown.webp",
  liquid: "icons/commodities/materials/bowl-liquid-white.webp",
  slime:  "icons/creatures/slimes/slime-bubble-green.webp",
  wood:   "icons/commodities/wood/log-rough-hickory-brown.webp"
};

const ROLE_LABEL = {
  "potion-effect":    "Potion effect",
  "potion-modifier":  "Potion modifier",
  "toxin-effect":     "Poison effect",
  "toxin-modifier":   "Poison modifier",
  "both-modifier":    "Modifier for potion or poison",
  "enchantment":      "Enchantment",
  "enchantment-base": "Enchantment base"
};

/** The data's rarity words to dnd5e's rarity keys. */
const DND_RARITY = { "common": "common", "uncommon": "uncommon", "rare": "rare", "very-rare": "veryRare" };
const RARITY_LABEL = { "common": "Common", "uncommon": "Uncommon", "rare": "Rare", "very-rare": "Very rare" };

const signed = n => (n < 0 ? `−${-n}` : `+${n}`);

/** What a lock means depends on what the ingredient is (see analyseConcoction). */
function lockLine(role) {
  return /modifier$/.test(role)
    ? "Locked: it can’t share the bench with another modifier."
    : "Locked: it takes no modifiers.";
}

const entries = JSON.parse(fs.readFileSync(ENTRIES, "utf8")).entries;
const baseDc = ALCHEMY_INGREDIENTS.find(i => i.name === ENCHANTMENT_BASE)?.dc ?? 0;

// Every ingredient needs words, and every set of words needs an ingredient.
// Either gap would ship silently: a bare item, or text nobody can ever see.
const names = new Set(ALCHEMY_INGREDIENTS.map(i => i.name));
const noText = [...names].filter(n => !entries[n]);
const noRule = Object.keys(entries).filter(n => !names.has(n));
const badForm = Object.entries(entries).filter(([, e]) => !ICON[e.form]).map(([n]) => n);
if (noText.length || noRule.length || badForm.length) {
  if (noText.length) console.error(`✗ no entry in ${ENTRIES} for: ${noText.join(", ")}`);
  if (noRule.length) console.error(`✗ ${ENTRIES} names ingredients alchemy.js doesn't have: ${noRule.join(", ")}`);
  if (badForm.length) console.error(`✗ unknown form (no icon) for: ${badForm.join(", ")}`);
  process.exit(1);
}

function buildItem(spec) {
  const { form, text } = entries[spec.name];

  const dcText = spec.role === "enchantment"
    ? `DC ${signed(spec.dc)} (brews at DC ${10 + baseDc + spec.dc} on ${ENCHANTMENT_BASE})`
    : `DC ${signed(spec.dc)}`;
  const rules = [RARITY_LABEL[spec.rarity], spec.terrain.join(", "), ROLE_LABEL[spec.role], dcText]
    .join(" · ");

  const description = [
    `<p><em>${esc(rules)}</em></p>`,
    `<p>${esc(text)}</p>`,
    `<p><strong>In a brew.</strong> ${esc(spec.effect)}</p>`,
    spec.locked ? `<p>${esc(lockLine(spec.role))}</p>` : ""
  ].join("");

  const ingredient = {
    role: spec.role,
    rarity: spec.rarity,
    dc: spec.dc,
    terrain: [...spec.terrain],
    locked: Boolean(spec.locked),
    effect: spec.effect
  };
  if (spec.note) ingredient.note = spec.note;

  const _id = idFor(`ingredient::${spec.name}`);
  return {
    _id,
    _key: `!items!${_id}`,
    name: spec.name,
    type: "loot",
    img: ICON[form],
    system: {
      description: { value: description, chat: "" },
      source: { custom: "Runes & Remnants" },
      identified: true,
      unidentified: { description: "" },
      container: null,
      quantity: 1,
      weight: { value: 0, units: "lb" },
      price: { value: 0, denomination: "gp" },
      rarity: DND_RARITY[spec.rarity] ?? "",
      properties: [],
      type: { value: "material", subtype: "" }
    },
    effects: [],
    folder: null,
    sort: 0,
    ownership: { default: 0 },
    flags: { [MODULE_ID]: { ingredient, generated: true } }
  };
}

const items = ALCHEMY_INGREDIENTS.map(buildItem);

fs.rmSync(PACK, { recursive: true, force: true });
fs.mkdirSync(PACK, { recursive: true });
const db = new ClassicLevel(PACK, { valueEncoding: "json" });
await db.open();
await db.clear();   // see build-alchemy-items: rmSync alone can leave old keys behind
for (const item of items) await db.put(item._key, item);
// Fold the write-ahead log into .ldb files, so what is committed is the data
// itself and only this pack is touched (packs:compact would reopen them all).
await db.compactRange("\x00", "￿");
await db.close();

// Read it back before claiming success.
const check = new ClassicLevel(PACK, { valueEncoding: "json" });
let written = 0;
for await (const _ of check.keys()) written++;
await check.close();
for (const f of ["LOCK", "LOG", "LOG.old"]) fs.rmSync(`${PACK}/${f}`, { force: true });

if (written !== items.length) {
  console.error(`✗ wrote ${items.length} items but the pack holds ${written}. Delete ${PACK} and run again.`);
  process.exit(1);
}

console.log(`Built ${items.length} ingredients into ${PACK}/`);
for (const i of items) {
  const g = i.flags[MODULE_ID].ingredient;
  console.log(`   ${i.name.padEnd(20)} ${g.rarity.padEnd(10)}${g.role.padEnd(17)}DC ${signed(g.dc).padEnd(3)} ${g.locked ? "locked" : ""}`);
}
