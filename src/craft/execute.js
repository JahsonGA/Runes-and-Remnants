// =========================================================
// Runes & Remnants — Crafting execution
//
// Rolls the check, spends the materials, grants the item.
//
// GM-authoritative, the same shape harvest uses: a player asks over the
// socket, exactly one GM client acts. Without that, every connected client
// runs the handler and the party gets one item per logged-in user.
//
// This is the only file in src/craft/ besides extras.js that touches Foundry
// globals; the rules it enforces live in outcome.js and logic.js.
// =========================================================

import {
  getRecipe,
  planManufacture,
  selectReagents,
  partsFromActor,
  toolProficiencies,
  analyseConcoction,
  alchemyModifier,
  hasAnyTool
} from "./logic.js";
import { resolveCraft, consumptionPlan, OUTCOME } from "./outcome.js";
import { grantCrafted, concoctionItemData, concoctionItemNames, findCraftedItem, specialiseBrew } from "./grant.js";
import { composeEffect } from "./concoct.js";
import { pickExecutorId } from "../harvest/logic.js";
import { summaryCard } from "../ui/summary-card.js";

export const MODULE_ID = "runes-and-remnants";
const REQUEST = "requestCraft";

/** Guards against a doubled socket delivery landing twice. */
const inFlight = new Set();

/**
 * Ask for a craft. Runs it directly if this client is a GM, otherwise sends
 * it to one.
 *
 * @param {object} request { actorId, recipe } or { actorId, bench }
 */
export async function requestCraft(request) {
  if (game.user.isGM) return executeCraft(request);
  game.socket?.emit(`module.${MODULE_ID}`, { action: REQUEST, ...request });
  ui.notifications?.info("Crafting request sent to the GM.");
  return null;
}

/** True when this client is the one GM that should act on a request. */
export function isCraftExecutor() {
  return game.user.id === pickExecutorId(Array.from(game.users ?? []));
}

/**
 * Do the work. GM-side only.
 * @param {object} payload { actorId, recipe?, bench? }
 */
export async function executeCraft(payload = {}) {
  const key = `${payload.actorId}:${payload.recipe ?? (payload.bench ?? []).join(",")}`;
  if (inFlight.has(key)) return null;
  inFlight.add(key);
  try {
    return payload.bench?.length
      ? await craftConcoction(payload)
      : await craftItem(payload);
  } catch (err) {
    console.error(`${MODULE_ID} | craft failed`, err);
    ui.notifications?.error("Crafting failed — see the console.");
    return null;
  } finally {
    inFlight.delete(key);
  }
}

/* ---------------------------------------------
   MANUFACTURING
--------------------------------------------- */

async function craftItem({ actorId, recipe: recipeName, exclude = [] }) {
  const actor = game.actors?.get(actorId);
  const recipe = getRecipe(recipeName);
  if (!actor || !recipe) return null;

  const crafter = crafterFrom(actor);
  // Parts the player set aside in the panel. Honoured here rather than only
  // in the display, or the bench would promise one thing and spend another.
  const held = new Set(exclude);
  crafter.parts = crafter.parts.filter(p => !held.has(p.id));
  const plan = planManufacture(recipe, crafter, crafter.parts);
  const selection = selectReagents(recipe, crafter.parts);

  if (plan.blocked || !selection.met) {
    ui.notifications?.warn(
      `${actor.name} is short ${selection.shortfall} potency of ${plan.reagents.properties.join(" or ")} parts.`
    );
    return null;
  }

  const roll = await rollCheck(actor, plan);
  const result = resolveCraft({ total: roll.total, dc: plan.dc, natural: roll.natural });

  if (result.consumesReagents) await spend(actor, selection.parts);

  // Only a success grants anything, so only a success has something to show
  // in the reward panel. A near-miss or a spoiled batch still gets its full
  // status in chat, same as always — the reward panel is the payoff, not
  // the record of what happened.
  const granted = result.success ? await grantCrafted(actor, recipe) : null;
  let reward = null;
  if (granted) {
    reward = {
      title: result.label,
      subtitle: recipe.name,
      crest: "⚒",   // hammer and pick
      flavour: result.note,
      items: [{
        name: granted.name,
        img: granted.img,
        rarity: granted.system?.rarity,
        quantity: granted.system?.quantity,
        detail: `${plan.hours} hrs`
      }],
      notes: granted.flags?.[MODULE_ID]?.improvised
        ? ["The world had no copy of this to grant — built from the recipe instead."]
        : []
    };
  } else if (result.consumesReagents && selection.parts.length) {
    // A near-miss costs only time — the materials survive, so there is
    // nothing to show here. A failure or a disaster spends them for nothing,
    // and the panel that shows what a success earned is the same one that
    // should show what a ruined attempt actually cost.
    reward = {
      title: result.label,
      subtitle: recipe.name,
      crest: "✕",
      flavour: result.note,
      itemsHeading: "Lost",
      items: groupLost(selection.parts.map(p => p.name)),
      notes: []
    };
  }

  await report({ actor, title: recipe.name, plan, roll, result,
                 materials: selection.parts.map(p => p.name) });
  // The reward panel is not shown here — the caller shows it, after it has
  // refreshed whatever window asked for this, so the panel is not opened
  // only to be covered a moment later by that window's own re-render. See
  // showRewardToOwner's call sites in hub.js and index.js.
  return { ...result, actorId, reward };
}

/* ---------------------------------------------
   ALCHEMY
--------------------------------------------- */

async function craftConcoction({ actorId, bench = [] }) {
  const actor = game.actors?.get(actorId);
  if (!actor) return null;

  const concoction = analyseConcoction(bench);
  if (!concoction.valid) {
    ui.notifications?.warn(concoction.errors[0] ?? "That mixture will not hold together.");
    return null;
  }

  const abilities = abilityMods(actor);
  const bonus = alchemyModifier({
    int: abilities.int,
    wis: abilities.wis,
    proficient: hasTool(actor, concoction.tools),
    proficiency: actor.system?.attributes?.prof ?? 2
  });

  const roll = await evaluate(`1d20 + ${bonus}`);
  const result = resolveCraft({ total: roll.total, dc: concoction.dc, natural: roll.natural });

  // A success used to grant nothing at all — it rolled, wrote a chat card and
  // stopped, leaving the crafter holding an empty vial's worth of nothing.
  let brewed = null;
  if (result.success) {
    // A real item first — the SRD's own, or one the table authored under the
    // brew's name. Either arrives with its activation and rolls already
    // wired, which a built item cannot have. Only fall back to building one
    // when nothing exists to hand over.
    let data = null;
    for (const name of concoctionItemNames(concoction)) {
      const found = await findCraftedItem({ name });
      if (found) { delete found._id; data = found; break; }
    }
    data ??= concoctionItemData(concoction, bench, actor.name, bonus);

    // An authored item carries base dice and no modifier — one item has to
    // serve every brew of it. Write this vial's real numbers over them, or
    // authoring an item would make brews WORSE than building one.
    const base = concoction.effects?.[0]?.name ?? null;
    const composed = base
      ? composeEffect(base, (concoction.modifiers ?? []).map(m => m.name), bonus)
      : null;
    if (data && composed) data = specialiseBrew(data, composed, { brewer: actor.name });

    if (data) {
      // A brew is as rare as its rarest ingredient. An authored item serves
      // every brew of its name, so its own rarity can't say that; a Basilisk
      // Breath vial came out common because the packed item was.
      data.system = {
        ...(data.system ?? {}),
        quantity: 1,
        ...(concoction.rarity ? { rarity: concoction.rarity } : {})
      };
      data.flags = {
        ...(data.flags ?? {}),
        [MODULE_ID]: {
          ...(data.flags?.[MODULE_ID] ?? {}),
          crafted: true, concoction: true, ingredients: [...bench]
        }
      };
      [brewed] = await actor.createEmbeddedDocuments("Item", [data]);
    }
  }

  let reward = null;
  if (brewed) {
    reward = {
      title: result.label,
      subtitle: concoction.kindLabel,
      crest: "⚗",   // alembic
      flavour: result.note,
      items: [{
        name: brewed.name,
        img: brewed.img,
        rarity: brewed.system?.rarity,
        quantity: brewed.system?.quantity,
        // The brewer's own numbers, already baked into the item — pulled
        // back out of its flags rather than recomposed here.
        detail: brewed.flags?.[MODULE_ID]?.effect?.formula ?? null
      }],
      notes: []
    };
  } else if (result.consumesReagents) {
    // Same rule as manufacturing: a near-miss wastes only time and shows
    // nothing, a failed or ruined brew spends the ingredients for nothing
    // and shows what that cost.
    reward = {
      title: result.label,
      subtitle: concoction.kindLabel,
      crest: "✕",
      flavour: result.note,
      itemsHeading: "Lost",
      items: groupLost(bench),
      notes: []
    };
  }

  // Alchemy spends plant ingredients rather than harvested parts; those are
  // GM-tracked for now, so nothing is deducted here. Said plainly in chat
  // rather than left for someone to discover.
  await report({
    actor,
    title: brewed?.name ?? concoction.kindLabel ?? "Concoction",
    plan: { dc: concoction.dc, time: concoction.timeLabel ?? "10 minutes", tool: concoction.tools?.[0] ?? "Alchemist's supplies" },
    heading: "Brewing Summary", roll, result,
    materials: bench, usedLabel: "used",
    footer: `Ingredients used: ${bench.join(", ")}. Deduct them by hand — alchemy stock is not tracked yet.`
  });
  // See the note in craftItem — the reward panel is shown by the caller,
  // after it refreshes, not here.
  return { ...result, actorId, reward };
}

/**
 * Collapse a list of spent names into reward-panel tiles with a count, so
 * four bones read as one tile marked ×4 rather than four identical ones.
 */
function groupLost(names = []) {
  const counts = new Map();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, quantity]) => ({ name, quantity, lost: true }));
}

/* ---------------------------------------------
   Foundry glue
--------------------------------------------- */

function abilityMods(actor) {
  const out = {};
  for (const [key, data] of Object.entries(actor.system?.abilities ?? {})) {
    out[key] = data?.mod ?? 0;
  }
  return out;
}

function hasTool(actor, tools = []) {
  return hasAnyTool(toolProficiencies(actor), tools);
}

function crafterFrom(actor) {
  return {
    abilities: abilityMods(actor),
    tools: toolProficiencies(actor),
    proficiency: actor.system?.attributes?.prof ?? 2,
    parts: partsFromActor(actor)
  };
}

/** Rolls the check, honouring the disadvantage an unproficient crafter takes. */
async function rollCheck(actor, plan) {
  const dice = plan.disadvantage ? "2d20kl1" : "1d20";
  return evaluate(`${dice} + ${plan.bonus}`);
}

async function evaluate(formula) {
  const roll = await new Roll(formula).evaluate();
  // The kept d20, so a natural 20 on a disadvantaged roll still reads right.
  const d20 = roll.dice.find(d => d.faces === 20);
  const kept = d20?.results?.filter(r => r.active) ?? [];
  return { roll, total: roll.total, natural: kept[0]?.result ?? null };
}

// Granting lives in grant.js. It used to look only in this module's own
// harvest pack, which holds monster components — so crafting Leather Armour
// produced a `loot` item called "Leather" rather than armour anyone could
// wear. See src/craft/grant.js for how the real item is found.

/** Removes what the build consumed. */
async function spend(actor, parts) {
  const { deletes, updates } = consumptionPlan(parts);
  if (updates.length) {
    await actor.updateEmbeddedDocuments("Item",
      updates.map(u => ({ _id: u._id, "system.quantity": u.quantity })));
  }
  if (deletes.length) await actor.deleteEmbeddedDocuments("Item", deletes);
}

async function report({ actor, title, heading = "Crafting Summary", plan, roll, result,
                        materials = [], usedLabel = "spent", footer = "" }) {
  const rows = materials.map(name => ({
    name,
    detail: "",
    status: result.consumesReagents ? usedLabel : "kept",
    ok: !result.consumesReagents || result.success
  }));

  const content = summaryCard({
    heading,
    facts: [
      ["Item", title],
      ["Crafter", actor.name],
      ["Time", `${plan.time ?? `${plan.hours} hrs`} at the ${plan.tool ?? "bench"}`]
    ],
    check: `${roll.total} vs DC ${plan.dc} (${result.margin >= 0 ? "+" : ""}${result.margin})`,
    tableTitle: "Materials",
    tableHead: ["", "Result"],
    rows,
    outcome: { label: result.label, good: Boolean(result.success), note: result.note },
    notes: footer ? [footer] : []
  });

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content,
    rolls: [roll.roll],
    flags: { [MODULE_ID]: { craft: true, outcome: result.outcome } }
  });
}

export { OUTCOME };
