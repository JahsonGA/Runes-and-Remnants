// =========================================================
// Runes & Remnants — the pages of the in-world guide
//
// Used by build-guide-journal.mjs, and by tests/guide.test.js to check the
// guide covers every component and enchantment.
//
// The how-to pages are written by hand. The reference pages (components,
// what each one makes, gear combinations) are generated from the same
// tables the crafting and enchanting code reads, so they can't drift from
// what actually happens in play. Change the tables, then rebuild.
// =========================================================

import { HARVEST_TABLE } from "../src/data/harvest-table.js";
import { COMPONENT_PROPERTIES, PROPERTY_LABELS, PROPERTY_HINTS, POTENCY_BY_DC, POTION_PROPERTY,
         ESSENCE_POTENCY_BY_DC } from "../src/data/reagents.js";
import { ENCHANTMENTS, REMNANT_TIERS } from "../src/data/enchanting.js";
import { MANUFACTURING_TABLE } from "../src/data/manufacturing.js";
import { ESSENCE_TABLE, skillForType } from "../src/harvest/logic.js";
import { reagentRequirement } from "../src/craft/logic.js";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const list = items => items.length ? items.join(", ") : "—";

/* ---------------------------------------------
   Facts the reference pages are built from
--------------------------------------------- */

/** Component name → every creature type that drops it, with the DC. */
export function componentSources() {
  const out = new Map();
  for (const [type, tiers] of Object.entries(HARVEST_TABLE)) {
    for (const { dc, items } of tiers) {
      for (const name of items) {
        if (!out.has(name)) out.set(name, []);
        out.get(name).push({ type, dc });
      }
    }
  }
  for (const rows of out.values()) rows.sort((a, b) => a.dc - b.dc || a.type.localeCompare(b.type));
  return out;
}

/** Every component name the harvest table can drop, sorted. */
export function allComponents() {
  return [...componentSources().keys()].sort((a, b) => a.localeCompare(b));
}

/** Gear recipes (not potions or consumables) whose materials accept a property. */
function gearFor(property) {
  return MANUFACTURING_TABLE
    .filter(r => !["Potion", "Consumable"].includes(r.category))
    .filter(r => reagentRequirement(r)?.properties?.includes(property));
}

/** What a component can go into: gear categories, potions and enchantments. */
export function componentUses(name) {
  const props = COMPONENT_PROPERTIES[name] ?? [];
  const gear = new Set();
  for (const p of props) for (const r of gearFor(p)) gear.add(r.category);
  const potions = Object.entries(POTION_PROPERTY)
    .filter(([, v]) => props.includes(v.property)).map(([k]) => k);
  const enchantments = ENCHANTMENTS.filter(e => props.includes(e.property));
  return { properties: props, gearCategories: [...gear].sort(), potions, enchantments };
}

/** The part most creature types drop that carries a property — the easy one to find. */
function commonestWith(property) {
  const sources = componentSources();
  return allComponents()
    .filter(n => (COMPONENT_PROPERTIES[n] ?? []).includes(property))
    .sort((a, b) => sources.get(b).length - sources.get(a).length || a.localeCompare(b))[0] ?? null;
}

/** A base item of each kind to show an enchantment on. */
const EXAMPLE_BASE = { weapon: "Longsword", armour: "Breastplate", wondrous: "Ring" };

/** One worked example per enchantment: base, its material, the bound part, the remnant. */
export function gearCombinations() {
  return ENCHANTMENTS.map(e => {
    const kind = e.kinds[0];
    const baseName = EXAMPLE_BASE[kind];
    const base = MANUFACTURING_TABLE.find(r => r.name === baseName);
    const material = base ? reagentRequirement(base)?.properties ?? [] : [];
    const part = commonestWith(e.property);
    const tier = REMNANT_TIERS.find(t => t.rarity === e.rarity);
    return {
      enchantment: e.name, kind, effect: e.effect, rarity: e.rarity,
      base: baseName, baseCraftable: Boolean(base), baseMaterial: material.map(p => PROPERTY_LABELS[p]),
      part, property: PROPERTY_LABELS[e.property],
      remnant: tier?.remnant ?? null, dc: tier?.dc ?? null, hours: tier?.hours ?? null,
      sources: part ? componentSources().get(part).slice(0, 3) : []
    };
  });
}

/* ---------------------------------------------
   Hand-written how-to pages
--------------------------------------------- */

function gettingStarted() {
  return `
<p><strong>Runes &amp; Remnants</strong> turns what the party kills into what the party carries. You strip a corpse for parts, then work those parts into gear, potions and magic items.</p>
<h2>Opening the hub</h2>
<ul>
  <li><strong>From a corpse:</strong> right-click the defeated creature's token and choose the cleaver icon. The hub opens on <em>Harvest</em> with that creature as the target.</li>
  <li><strong>From the toolbar:</strong> the mortar-and-pestle button in the token controls opens the hub on the tab chosen in <em>Opening tab</em> (see Settings).</li>
</ul>
<h2>The three tabs</h2>
<ol>
  <li><strong>Harvest:</strong> pick parts from the corpse, assign who does the work, and roll.</li>
  <li><strong>Crafting:</strong> build weapons, armour and kit from those parts, or brew potions and poisons.</li>
  <li><strong>Enchanting:</strong> bind a part into an item you own to give it a magic property, or grow an ancestral weapon.</li>
</ol>
<h2>A first session</h2>
<ol>
  <li>Defeat something. A beast is a good start: its parts are easy to cut.</li>
  <li>Open Harvest on it, add a few cheap parts to the list, set an Assessor and a Harvester, and press <em>Start Harvest</em>.</li>
  <li>The parts land in the Harvester's inventory. Open Crafting, pick a recipe, and the workbench shows which of your parts it can use.</li>
</ol>
<p>Hover over any field, icon or button in the hub for a short explanation. Every component and what it makes is listed later in this guide.</p>`;
}

function harvestingPage() {
  const skills = Object.keys(HARVEST_TABLE).sort()
    .map(t => `<tr><td>${esc(cap(t))}</td><td>${esc(skillForType(t))}</td></tr>`).join("");
  const essence = ESSENCE_TABLE
    .map(e => `<tr><td>${e.crMin}–${e.crMax >= 99 ? "+" : e.crMax}</td><td>${esc(e.name)}</td><td>${e.dc}</td></tr>`).join("");
  return `
<p>A creature's parts each have a cost, from 5 to 25. Cheap parts are skin and scraps; expensive ones are hearts, eyes and plates. Every creature also holds a <strong>remnant</strong>, its essence, which is harder to reach the higher its CR.</p>
<h2>Building the harvest list</h2>
<ul>
  <li>Click parts on the left to add them to the list. You can add the same part more than once.</li>
  <li>Each part's <strong>Harvest DC</strong> is its own cost plus the cost of everything above it. Order matters: put what you want most at the top.</li>
  <li>Use ▲ and ▼ to reorder, ✕ to remove.</li>
  <li><strong>Recommended</strong> parts are marked ★. They are one part for each kind of material the creature offers, cheapest first, with the kinds most things are made from ahead of the rest. Once you pick an Assessor and a Harvester there are two plans: <em>Safe</em> fits a roll they make 3 times in 4, and <em>Average</em> fits their average roll. The Use button on a plan puts its parts on the list in that order; you can still change it.</li>
</ul>
<h2>Roles</h2>
<ul>
  <li><strong>Assessor:</strong> rolls Intelligence plus the creature's skill (below) to judge where to cut.</li>
  <li><strong>Harvester:</strong> rolls Dexterity plus the same skill to cut it free.</li>
  <li><strong>Helpers:</strong> each adds a bonus from their proficiency. A creature's size limits how many can help.</li>
  <li>One character can be both Assessor and Harvester, but then both rolls are made at disadvantage.</li>
</ul>
<h2>The roll</h2>
<p>The Assessor's and Harvester's totals are added, plus the helpers' bonus. Going down the list, you get every part whose Harvest DC that total meets. The first part it doesn't meet, and everything after it, is lost.</p>
<h2>Which skill</h2>
<table><thead><tr><th>Creature type</th><th>Skill</th></tr></thead><tbody>${skills}</tbody></table>
<h2>Remnants (essences)</h2>
<p>A remnant is the creature's essence. It's the strongest reagent there is, and enchanting uses it to set how powerful an item becomes.</p>
<table><thead><tr><th>CR</th><th>Remnant</th><th>Cost</th></tr></thead><tbody>${essence}</tbody></table>`;
}

function craftingPage() {
  const ladder = Object.entries(POTENCY_BY_DC).map(([dc, p]) => `<tr><td>${dc}</td><td>${p}</td></tr>`).join("");
  const props = Object.keys(PROPERTY_LABELS)
    .map(p => `<tr><td>${esc(PROPERTY_LABELS[p])}</td><td>${esc(PROPERTY_HINTS[p])}</td></tr>`).join("");
  return `
<h2>Gear</h2>
<ol>
  <li>Open <em>Crafting</em> and choose <em>Gear</em>. Pick a recipe from the list, or type in the filter to find one.</li>
  <li>Choose the crafter. They need one of the tools the recipe names.</li>
  <li>The workbench lists the crafter's parts. Only parts with a property the recipe accepts count. Click a part to set it aside or put it back.</li>
  <li>When the parts add up to enough <strong>potency</strong>, press <em>Craft it</em>. It asks before anything is used up, unless <em>Confirm before spending materials</em> is turned off.</li>
</ol>
<h2>Potency</h2>
<p>A part's potency comes from how hard it was to harvest. Two lesser parts can stand in for one great one.</p>
<table><thead><tr><th>Harvest cost</th><th>Potency</th></tr></thead><tbody>${ladder}</tbody></table>
<h2>Properties</h2>
<p>Every part has one or more properties. Recipes ask for a property, never a specific monster, so many creatures can supply the same build.</p>
<table><thead><tr><th>Property</th><th>What it is</th></tr></thead><tbody>${props}</tbody></table>
<h2>Alchemy</h2>
<ol>
  <li>Choose <em>Alchemy</em>. Click ingredients to put them on the workbench: one effect, then up to three modifiers.</li>
  <li>The bench shows the DC, the brew time and what the result will do.</li>
  <li>Press <em>Brew it</em>. The concoction is made to the brewer's own numbers.</li>
</ol>
<p>Low-tier brews take about 10 minutes; the most potent take about an hour. Every ingredient and potion recipe is in the <em>Crafting Recipes</em> journal.</p>`;
}

function enchantingPage() {
  const tiers = REMNANT_TIERS.map(t =>
    `<tr><td>${t.remnant ?? "none"}</td><td>${esc(cap(t.rarity))}</td><td>${t.dc}</td><td>${t.hours.toLocaleString("en")}</td></tr>`).join("");
  return `
<h2>Bind</h2>
<ol>
  <li>Open <em>Enchanting</em> and choose <em>Bind</em>. Pick the enchanter, then the item to enchant: a weapon, armour or a wondrous item they own.</li>
  <li>Pick an enchantment. Each one needs a component with a particular property.</li>
  <li>Pick the component, then a remnant. The remnant sets the rarity, and with it the DC and how many hours it takes.</li>
  <li>Tick <em>Requires attunement</em> or <em>A consumable</em> if they apply, then press <em>Bind it</em>.</li>
</ol>
<p>A poor roll can still bind the enchantment, but with a <strong>flaw</strong>: a drawback that comes with it.</p>
<h2>Remnant tiers</h2>
<table><thead><tr><th>Remnant</th><th>Rarity</th><th>DC</th><th>Hours</th></tr></thead><tbody>${tiers}</tbody></table>
<p>Attunement doubles the hours. A consumable takes a tenth of them.</p>
<h2>Evolve</h2>
<p>An ancestral weapon grows with its wielder. The GM awards spirit points for deeds it takes part in, and each point unlocks abilities on the weapon. Spending a remnant on it also gives spirit points, but then the weapon can't be enchanted the ordinary way.</p>`;
}

function settingsPage() {
  return `
<p>Find these under <em>Configure Settings → Runes &amp; Remnants</em>. The GM settings apply to everyone; the rest only change your own screen.</p>
<h2>For the GM</h2>
<ul><li><strong>Allow players to open the hub:</strong> lets players open it, not only GMs.</li>
  <li><strong>Confirm before spending materials:</strong> asks before a craft or binding uses anything up.</li></ul>
<h2>Help</h2>
<ul>
  <li><strong>Show hover help:</strong> short explanations on fields, icons and buttons.</li>
  <li><strong>Opening tab:</strong> which tab the toolbar button opens on.</li>
  <li><strong>Show the getting-started message:</strong> a one-time chat message pointing here.</li>
  <li><strong>Open the guide:</strong> opens this journal.</li>
</ul>
<h2>Accessibility</h2>
<ul>
  <li><strong>Text size:</strong> Normal, Larger (115%) or Largest (130%).</li>
  <li><strong>High contrast:</strong> brighter text, solid backgrounds, heavier borders.</li>
  <li><strong>Readable font:</strong> a plain font with wider spacing, which many people with dyslexia find easier.</li>
  <li><strong>Reduce motion:</strong> stops the module's animations.</li>
</ul>`;
}

/* ---------------------------------------------
   Generated reference pages
--------------------------------------------- */

function componentsPage() {
  const sources = componentSources();
  const rows = allComponents().map(name => {
    const props = (COMPONENT_PROPERTIES[name] ?? []).map(p => PROPERTY_LABELS[p]);
    const from = sources.get(name);
    const dcs = [...new Set(from.map(s => s.dc))];
    const potency = dcs.map(dc => POTENCY_BY_DC[dc]).filter(Boolean);
    const types = [...new Set(from.map(s => cap(s.type)))];
    return `<tr><td><strong>${esc(name)}</strong></td><td>${esc(list(props))}</td>`
      + `<td>${dcs.join(", ")}</td><td>${potency.join(", ")}</td><td>${esc(list(types))}</td></tr>`;
  }).join("");
  const remnants = ESSENCE_TABLE.map(e =>
    `<tr><td><strong>${esc(e.name)}</strong></td><td>CR ${e.crMin}${e.crMax >= 99 ? "+" : `–${e.crMax}`}</td><td>${e.dc}</td><td>${ESSENCE_POTENCY_BY_DC[e.dc] ?? "—"}</td></tr>`).join("");
  return `
<p>Every part a creature can yield. <em>Cost</em> is what it adds to the Harvest DC, and the same part can cost more on a creature where it's harder to reach. <em>Potency</em> is what it's worth at a workbench at that cost.</p>
<table><thead><tr><th>Component</th><th>Properties</th><th>Cost</th><th>Potency</th><th>Dropped by</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Remnants</h2>
<table><thead><tr><th>Remnant</th><th>From</th><th>Cost</th><th>Potency</th></tr></thead><tbody>${remnants}</tbody></table>`;
}

function usesPage() {
  const rows = allComponents().map(name => {
    const u = componentUses(name);
    const ench = u.enchantments.map(e => `${e.name} (${e.kinds.join("/")})`);
    return `<tr><td><strong>${esc(name)}</strong></td><td>${esc(list(u.gearCategories))}</td>`
      + `<td>${esc(list(u.potions))}</td><td>${esc(list(ench))}</td></tr>`;
  }).join("");
  return `
<p>What each component can go into. A part counts for any recipe or enchantment that asks for one of its properties.</p>
<table><thead><tr><th>Component</th><th>Gear it can build</th><th>Potions it can brew</th><th>Enchantments it can bind</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function combinationsPage() {
  const rows = gearCombinations().map(c => {
    const from = c.sources.map(s => `${cap(s.type)} (cost ${s.dc})`).join(", ");
    const base = c.baseCraftable ? `${esc(c.base)}, built from a ${esc(list(c.baseMaterial))} part` : esc(c.base);
    return `<tr><td><strong>${esc(c.base)} of ${esc(c.enchantment)}</strong><br><em>${esc(c.effect)}</em></td>`
      + `<td>${base}</td><td>${esc(c.part ?? "—")} (${esc(c.property)})<br>from ${esc(from || "—")}</td>`
      + `<td>${esc(c.remnant ?? "none")} → ${esc(cap(c.rarity))}<br>DC ${c.dc}, ${c.hours?.toLocaleString("en")} hrs</td></tr>`;
  }).join("");
  return `
<p>One worked example for every enchantment. Each one is a base item you craft, a component to bind into it, and the remnant that sets its rarity. Any part with the same property works in place of the one shown. The one shown is just the easiest to find.</p>
<table><thead><tr><th>Result</th><th>Base item</th><th>Bind</th><th>Remnant</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Kits that work together</h2>
<ul>
  <li><strong>Venom hunter:</strong> a Venomous weapon, an Antivenom Charm and a stock of Potions of Poison. All three take virulent parts, so a venomous beast's poison glands and stingers supply the lot.</li>
  <li><strong>Frontliner:</strong> Enduring armour and a Lifedrinker weapon, both from vital parts, plus Potions of Healing from the same hearts and livers.</li>
  <li><strong>Spellguard:</strong> Warding Sigils armour and an Arcane Focus, both from arcane parts such as brains and undying hearts.</li>
  <li><strong>Elemental hunter:</strong> an Elemental Brand weapon and Elemental Ward armour from the same creature, so both carry its element.</li>
</ul>`;
}

/** The guide, in reading order. */
export function guidePages() {
  return [
    { name: "Getting Started", html: gettingStarted() },
    { name: "Harvesting", html: harvestingPage() },
    { name: "Crafting and Alchemy", html: craftingPage() },
    { name: "Enchanting", html: enchantingPage() },
    { name: "Settings", html: settingsPage() },
    { name: "Components", html: componentsPage() },
    { name: "What Each Component Makes", html: usesPage() },
    { name: "Gear Combinations", html: combinationsPage() }
  ];
}
