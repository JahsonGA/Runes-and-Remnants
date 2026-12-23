// =========================================================
// Runes & Remnants — Harvest Menu
// =========================================================

// Difficulty comes entirely from the flat tier DCs in HARVEST_TABLE plus the
// CR-scaled essence DCs in ESSENCE_TABLE. See docs/ROADMAP.md § 1.2.

import {
  MODULE_ID,
  grantMaterial,
  getHarvestOptions,
  normaliseCreatureType,
  rollAssessment,
  rollCarving,
  buildHarvestList,
  resolveHarvest,
  getEssenceByCR,
  harvestOutcome,
  pickExecutorId,
  canPickForRole,
  computeHelperBonus,
  findCompendiumEntry,
  skillForType,
  harvestPackIds,
  harvestRollMod,
  HARVEST_SKILL_KEY
} from "./logic.js";
import { expectedHarvestTotal, recommendComponents, propertyWeights } from "./recommend.js";
import { PROPERTY_LABELS } from "../data/reagents.js";
import { RewardPanel } from "../ui/reward-panel.js";
import { crLabel, sizeName } from "../ui/labels.js";
import { runWithProgress } from "../ui/qol.js";
import { RnrWindow, openWindows } from "../ui/window.js";

/**
 * The index of every pack harvested items can come from: this module's own,
 * then any a registered creature table names. Each entry carries `packId` so
 * the document can be fetched from the right pack. A missing pack is skipped
 * with a warning rather than taking down the harvest.
 */
async function loadHarvestIndex() {
  const loot = [];
  for (const id of harvestPackIds()) {
    const pack = game.packs.get(id);
    if (!pack) {
      console.warn(`[${MODULE_ID}] Harvest pack "${id}" not found — its items will show as missing.`);
      continue;
    }
    const idx = await pack.getIndex();
    for (const entry of (idx.contents ?? idx)) loot.push({ ...entry, packId: id });
  }
  return loot;
}

export class HarvestMenu extends RnrWindow {
  constructor(initialTokenDoc = null, options = {}) {
    super(options);
    this.targetToken = initialTokenDoc ?? null;
    this.targetActor = this.targetToken?.actor ?? null;

    this.loot = [];
    this._lootLoaded = false;

    // Ordered component names — the "harvest list". Order is the whole point:
    // each entry's Harvest DC is the running total of everything before it.
    // A plain array, not a Set, because a creature can yield duplicates.
    this.harvestList = [];

    // Roles
    this.assessor = null;
    this.harvester = null;
    this.helpers = [];
  }

  // Read by RnrWindow, which turns it into ApplicationV2 or V1 options.
  static RNR_WINDOW = {
    id: "rnr-harvest-menu",
    title: "Harvest Materials",
    // The harvest panel renders standalone as well as inside the hub, so a
    // bare HarvestMenu still works for macros and older integrations.
    template: "modules/runes-and-remnants/templates/panels/harvest.html",
    width: 700,
    height: "auto",
    classes: ["rnr-harvest", "grimdark"]
  };

  // ---------------------- Data Loading ----------------------

  async _ensureLootIndex() {
    if (this._lootLoaded) return;

    // Full compendium index, kept only to resolve item names to documents.
    // What the player actually sees is built by _buildComponentPool().
    this.loot = await loadHarvestIndex();

    this._lootLoaded = true;
  }

  /**
   * The pool of components this creature can yield, grouped by component DC.
   * These are per-component costs, not thresholds — actual difficulty is the
   * running total built in the harvest list.
   */
  _buildComponentPool() {
    if (!this.targetActor) return { tiers: [], essence: null };

    const { type, cr } = this._actorSummary(this.targetActor);
    const typeKey = String(type).toLowerCase();
    const countTaken = name => this.harvestList.filter(n => n === name).length;

    const tiers = getHarvestOptions(type).map(tier => ({
      dc: tier.dc,
      items: tier.items.map(name => ({
        name,
        taken: countTaken(name),
        missing: !findCompendiumEntry(this.loot, name, typeKey)
      }))
    }));

    // Essence is appended to every creature's table and priced by CR.
    const essence = getEssenceByCR(Number(cr) || 0);
    return {
      tiers,
      essence: { dc: essence.dc, name: essence.name, taken: countTaken(essence.name) }
    };
  }

  /**
   * The suggested harvest list for this creature: one part for each kind of
   * material it offers, sized to the chosen roles' average check. With no
   * Assessor and Harvester picked yet there is no roll to size it to.
   */
  _recommend(type, helperBonus = 0, sameActor = false) {
    const assessorActor = this.assessor?.actorId ? game.actors.get(this.assessor.actorId) : null;
    const harvesterActor = this.harvester?.actorId ? game.actors.get(this.harvester.actorId) : null;
    const sized = !!(assessorActor && harvesterActor);
    const expected = sized ? expectedHarvestTotal({
      assessMod: harvestRollMod(assessorActor, "int", type),
      carveMod: harvestRollMod(harvesterActor, "dex", type),
      helperBonus,
      disadvantage: sameActor
    }) : null;

    const { picks, covered, missed, total } =
      recommendComponents(getHarvestOptions(type), sized ? expected : Infinity, { weights: propertyWeights() });
    const label = p => PROPERTY_LABELS[p] ?? p;
    const names = picks.map(p => p.name);
    const inUse = names.length === this.harvestList.length && names.every((n, i) => n === this.harvestList[i]);

    return {
      has: picks.length > 0,
      sized,
      expected,
      total,
      names,
      inUse,
      picks: picks.map(p => ({ ...p, addsLabel: p.adds.map(label).join(", ") })),
      coveredLabel: covered.map(label).join(", "),
      missedLabel: missed.map(label).join(", ")
    };
  }

  _actorSummary(actor) {
    // The whole type object, not just `.value` — a custom type keeps its real
    // name in `.custom` while `.value` reads "custom", and normaliseCreatureType
    // knows how to unpick that. This is what lets a creature from any book
    // harvest without the module ever knowing its name.
    const raw = actor?.system?.details?.type ?? "Unknown";
    const type = normaliseCreatureType(raw);
    const cr = actor?.system?.details?.cr ?? actor?.system?.details?.challenge ?? "—";
    return { type, cr };
  }

  _getPortrait(actor) {
    if (!actor) return "icons/svg/mystery-man.svg";
    return actor.img || actor.prototypeToken?.texture?.src || "icons/svg/mystery-man.svg";
  }

  _skillKeyForType(type) {
    const skillName = skillForType(type);
    return { skillName, skillKey: HARVEST_SKILL_KEY[skillName] ?? "sur" };
  }

  _getAvailableActors() {
    const allActors = Array.from(game.actors.values());
    const activeUsers = game.users.filter(u => u.active);
    const activeUserIds = new Set(activeUsers.map(u => u.id));

    const sceneActorIds = new Set(
      (canvas?.tokens?.placeables ?? [])
        .map(t => t.actor?.id)
        .filter(Boolean)
    );

    const me = game.user;
    const choosable = allActors.filter(a => canPickForRole({
      canSee: a.testUserPermission(me, "LIMITED"),
      isPC: a.type === "character",
      hasPlayerOwner: game.users.some(u => !u.isGM && a.testUserPermission(u, "OWNER"))
    }, me.isGM));

    const weighted = choosable.map(a => {
      const isPC = a.type === "character";
      const owners = game.users.filter(u => a.testUserPermission(u, "OWNER"));
      const activeOwners = owners.filter(u => activeUserIds.has(u.id));

      let priority = 3;
      if (isPC && activeOwners.length) priority = 1;
      else if (sceneActorIds.has(a.id)) priority = 2;

      return {
        id: a.id,
        name: a.name,
        img: this._getPortrait(a),
        priority
      };
    });

    weighted.sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
    return weighted;
  }

  // ---------------------- Data for Template ----------------------

  async getData() {
    await this._ensureLootIndex();

    const targetName = this.targetActor?.name ?? "Unknown Target";
    const targetImg = this._getPortrait(this.targetActor);
    const { type, cr } = this._actorSummary(this.targetActor);
    const sizeKey = this.targetActor?.system?.traits?.size ?? "med";

    const { skillName, skillKey } = this._skillKeyForType(type);
    const { total: helperBonus, cap: helperCap } = computeHelperBonus(this.helpers, skillKey, sizeKey);
    this._helperCap = helperCap;

    const helperBonusClass =
      helperBonus <= 0 ? "none" :
      helperBonus <= 3 ? "low" :
      helperBonus <= 6 ? "medium" : "high";

    const sameActor = !!(this.assessor?.actorId && this.harvester?.actorId &&
                         this.assessor.actorId === this.harvester.actorId);

    const availableActors = this._getAvailableActors();
    const takenHelperIds = new Set(this.helpers.map(h => h.actorId));
    const assessorId  = this.assessor?.actorId  ?? null;
    const harvesterId = this.harvester?.actorId ?? null;

    const availableForAssessor  = availableActors.filter(a => !takenHelperIds.has(a.id));
    const availableForHarvester = availableActors.filter(a => !takenHelperIds.has(a.id));
    const availableHelpers      = availableActors.filter(a => a.id !== assessorId && a.id !== harvesterId && !takenHelperIds.has(a.id));


    const { tiers: componentTiers, essence } = this._buildComponentPool();
    const recommendation = this._recommend(type, helperBonus, sameActor);
    const recommended = new Set(recommendation.names);
    for (const tier of componentTiers)
      for (const item of tier.items) item.recommended = recommended.has(item.name);

    // The ordered list, with each entry's running Harvest DC.
    const harvestList = buildHarvestList(this.harvestList, type, Number(cr) || 0);
    const lastEntry = harvestList[harvestList.length - 1];

    return {
      hasTarget: !!this.targetActor,
      targetName, targetImg, type, cr, sizeKey,
      crLabel: crLabel(cr), sizeLabel: sizeName(sizeKey),
      componentTiers,
      essence,
      recommendation,
      hasComponents: componentTiers.some(t => t.items.length > 0),
      harvestList,
      hasHarvestList: harvestList.length > 0,
      finalDC: lastEntry?.harvestDC ?? 0,
      assessor: this.assessor,
      harvester: this.harvester,
      helpers: this.helpers,
      helperBonus, helperBonusClass, helperCap,
      availableForAssessor, availableForHarvester, availableHelpers,
      sameActor
    };
  }

  // ---------------------- UI Listeners ----------------------

  activateListeners(html) {
  super.activateListeners(html);

  // --- Assessor Selection ---
  html.on("click", "[data-action='set-assessor']", ev => {
    const el = ev.currentTarget;
    const actorId = el.dataset.actorId;

    // Allow same actor to be harvester (for disadvantage case)
    this.assessor = { actorId, name: el.dataset.actorName, img: el.dataset.actorImg };

    // Remove from helpers only
    this.helpers = this.helpers.filter(h => h.actorId !== actorId);
    this.render(true);
  });

  html.on("click", "[data-action='remove-assessor']", () => {
    this.assessor = null;
    this.render(true);
  });

  // --- Harvester Selection ---
  html.on("click", "[data-action='set-harvester']", ev => {
    const el = ev.currentTarget;
    const actorId = el.dataset.actorId;

    // Allow same actor to be assessor (for disadvantage case)
    this.harvester = { actorId, name: el.dataset.actorName, img: el.dataset.actorImg };

    // Remove from helpers only
    this.helpers = this.helpers.filter(h => h.actorId !== actorId);
    this.render(true);
  });

  html.on("click", "[data-action='remove-harvester']", () => {
    this.harvester = null;
    this.render(true);
  });

  // --- Helper Add/Remove ---
  html.on("click", "[data-action='add-helper']", ev => {
    const el = ev.currentTarget;
    const actorId = el.dataset.actorId;

    // Prevent using same actor if they’re already assessor or harvester
    if (this.assessor?.actorId === actorId || this.harvester?.actorId === actorId)
      return ui.notifications.warn("That actor already has a role.");
    if (this.helpers.some(h => h.actorId === actorId)) return;

    const { type } = this._actorSummary(this.targetActor);
    const sizeKey = this.targetActor?.system?.traits?.size ?? "med";
    const { skillKey } = this._skillKeyForType(type);
    const { cap } = computeHelperBonus([], skillKey, sizeKey);

    if (this.helpers.length >= cap)
      return ui.notifications.warn(`You cannot assign more than ${cap} helpers for a ${sizeName(sizeKey)} creature.`);

    this.helpers.push({ actorId, name: el.dataset.actorName, img: el.dataset.actorImg });
    this.render(true);
  });

  html.on("click", "[data-action='remove-helper']", ev => {
    const li = ev.currentTarget.closest("li[data-index]");
    const i = Number(li.dataset.index);
    if (Number.isInteger(i)) this.helpers.splice(i, 1);
    this.render(true);
  });

  // --- Harvest List: add a component ---
  // Appended, never sorted: the order the harvesters pick IS the order the
  // cumulative Harvest DCs are built from. Duplicates are allowed because a
  // creature can yield more than one of the same part.
  html.on("click", "[data-action='add-component']", ev => {
    this.harvestList.push(ev.currentTarget.dataset.name);
    this.render(true);
  });

  html.on("click", "[data-action='remove-component']", ev => {
    const i = Number(ev.currentTarget.closest("[data-index]")?.dataset.index);
    if (Number.isInteger(i)) this.harvestList.splice(i, 1);
    this.render(true);
  });

  // --- Harvest List: reorder ---
  html.on("click", "[data-action='move-up']", ev => {
    const i = Number(ev.currentTarget.closest("[data-index]")?.dataset.index);
    if (i > 0) {
      [this.harvestList[i - 1], this.harvestList[i]] = [this.harvestList[i], this.harvestList[i - 1]];
      this.render(true);
    }
  });

  html.on("click", "[data-action='move-down']", ev => {
    const i = Number(ev.currentTarget.closest("[data-index]")?.dataset.index);
    if (Number.isInteger(i) && i < this.harvestList.length - 1) {
      [this.harvestList[i], this.harvestList[i + 1]] = [this.harvestList[i + 1], this.harvestList[i]];
      this.render(true);
    }
  });

  // --- Harvest List: take the recommended parts ---
  // Replaces the list rather than adding to it: the suggestion is a whole
  // plan, and its order is part of it. The list stays editable afterwards.
  html.on("click", "[data-action='use-recommended']", () => {
    const { type } = this._actorSummary(this.targetActor);
    const { total: helperBonus } = computeHelperBonus(this.helpers, this._skillKeyForType(type).skillKey,
      this.targetActor?.system?.traits?.size ?? "med");
    const sameActor = !!(this.assessor?.actorId && this.assessor.actorId === this.harvester?.actorId);
    this.harvestList = [...this._recommend(type, helperBonus, sameActor).names];
    this.render(true);
  });

  html.on("click", "[data-action='clear-list']", () => {
    this.harvestList = [];
    this.render(true);
  });

  // --- Begin Harvest ---
  html.on("click", "[data-action='start-harvest']", async ev => this._startHarvest(ev.currentTarget));
}

  // ---------------------- Harvest Request ----------------------

  /**
   * Validates locally, then hands the harvest to the one client authorised to
   * run it. The menu is open on every connected client, so executing here
   * would let each of them grant the same loot again.
   */
  async _startHarvest(button = null) {
    if (this._submitting) return;

    if (!this.targetActor)
      return ui.notifications.warn("No target creature selected.");

    if (!this.assessor || !this.harvester)
      return ui.notifications.warn("Assign both an Assessor and a Harvester first.");

    if (!this.targetToken?.uuid)
      return ui.notifications.error("This target has no token on the canvas to harvest.");

    if (!this.harvestList.length)
      return ui.notifications.warn("Add at least one component to the harvest list first.");

    const executorId = pickExecutorId(Array.from(game.users ?? []));
    if (!executorId)
      return ui.notifications.error("A GM must be connected to run a harvest.");

    const payload = {
      action: "requestHarvest",
      requesterId: game.user.id,
      tokenUuid: this.targetToken.uuid,
      assessor: { actorId: this.assessor.actorId, name: this.assessor.name },
      harvester: { actorId: this.harvester.actorId, name: this.harvester.name },
      helpers: (this.helpers ?? []).map(h => ({ actorId: h.actorId, name: h.name })),
      harvestList: [...this.harvestList]
    };

    // Latch immediately — a double-click would otherwise send twice.
    this._submitting = true;

    try {
      // Neutral finish: the harvest's own reward panel says how it went.
      await runWithProgress(button, async () => {
        if (game.user.id === executorId) {
          await HarvestMenu.executeHarvest(payload);
        } else {
          game.socket?.emit(`module.${MODULE_ID}`, payload);
          ui.notifications.info("Harvest sent to the GM.");
        }
      }, { judge: () => null });
      this.close();
    } finally {
      this._submitting = false;
    }
  }

  // ---------------------- Harvest Execution ----------------------

  /**
   * Runs a harvest to completion. Static and payload-driven because it runs on
   * the designated GM's client, which may never have had the menu open and so
   * has none of the instance state.
   *
   * Guarded against concurrent execution per target token: two players can
   * submit the same corpse before the first request finishes.
   */
  static async executeHarvest(payload = {}) {
    const { tokenUuid, harvestList = [] } = payload;
    if (!tokenUuid) return;

    if (HarvestMenu._inFlight.has(tokenUuid)) {
      console.warn(`[${MODULE_ID}] Harvest already running for ${tokenUuid} — ignoring duplicate request.`);
      return;
    }
    HarvestMenu._inFlight.add(tokenUuid);

    try {
      await HarvestMenu._runHarvest(payload, harvestList);
    } catch (err) {
      console.error(`[${MODULE_ID}] Harvest failed:`, err);
      ui.notifications.error("The harvest failed — see the console for details.");
    } finally {
      HarvestMenu._inFlight.delete(tokenUuid);
    }
  }

  static async _runHarvest(payload, orderedNames) {
    const targetToken = await fromUuid(payload.tokenUuid);
    const targetActor = targetToken?.actor;
    if (!targetActor)
      return ui.notifications.error("The harvested creature could not be found.");

    const helpers = payload.helpers ?? [];
    // Normalised from the whole type object, exactly as the window does in
    // _actorSummary. Reading `.value` alone gave "custom" for a custom type,
    // so the window offered the real table's components while this priced
    // them against "other" and dropped them as unknown.
    const type = normaliseCreatureType(targetActor?.system?.details?.type ?? "Unknown");
    const cr   = targetActor?.system?.details?.cr ?? targetActor?.system?.details?.challenge ?? 0;
    const sizeKey = targetActor?.system?.traits?.size ?? "med";

    const loot = await loadHarvestIndex();
    if (!loot.length)
      return ui.notifications.error("Harvest Items compendium not found.");

    const assessorActor = game.actors.get(payload.assessor?.actorId);
    const harvesterActor = game.actors.get(payload.harvester?.actorId);
    if (!assessorActor || !harvesterActor)
      return ui.notifications.error("One or more assigned actors could not be found.");

    // This runs with GM permission, so a request from a player must be checked:
    // otherwise anyone could ask the GM to grant loot to an actor they do not
    // own. GMs may harvest to any actor.
    const requester = game.users.get(payload.requesterId);
    if (requester && !requester.isGM && !harvesterActor.testUserPermission(requester, "OWNER")) {
      console.warn(`[${MODULE_ID}] ${requester.name} requested a harvest to an actor they do not own — rejected.`);
      return ui.notifications.warn(`${requester.name} cannot harvest to ${harvesterActor.name}.`);
    }

    // --- Handle same-actor disadvantage ---
    const sameActor = assessorActor.id === harvesterActor.id;
    if (sameActor)
      ui.notifications.warn(`${assessorActor.name} is performing both roles — both rolls are made at disadvantage.`);

    // --- Perform Rolls ---
    const assess = await rollAssessment(assessorActor, type, { disadvantage: sameActor });
    const carve  = await rollCarving(harvesterActor, type, { disadvantage: sameActor });

    // --- Totals ---
    const harvestTotal = assess.total + carve.total;
    const skillName = skillForType(type);
    const skillKey = HARVEST_SKILL_KEY[skillName] ?? "sur";

    // --- Helper Bonus ---
    const { total: helperBonus, breakdown: helperBreakdown } =
      computeHelperBonus(helpers, skillKey, sizeKey);

    const totalRoll = harvestTotal + helperBonus;

    // --- Resolve the harvest list against the check ---
    // Each entry's Harvest DC is the running total of every component before
    // it, so the party extracts the leading run of their chosen order and
    // loses everything from the first component the corpse beat them on.
    const typeKey = String(type || "other").toLowerCase();
    const harvestList = buildHarvestList(orderedNames, typeKey, Number(cr) || 0);
    const { awarded, missed } = resolveHarvest(harvestList, totalRoll);

    const result = harvestOutcome(awarded.length, harvestList.length);
    const materials = awarded.map(e => e.name);

    // --- Drop or Grant Materials ---
    // Each part is stamped with where it came from. Crafting weighs a reagent
    // by the DC it was cut at and the creature it was cut from, and it cannot
    // recover either after the fact — a Heart in a backpack looks the same
    // whether it came off a dragon or a goblin.
    const essenceName = getEssenceByCR(Number(cr) || 0)?.name;
    const dropPoint = targetToken?.object?.center ?? null;
    // What actually made it into a pack, for the reward panel. Built from
    // the granted documents rather than the requested names, so anything
    // that failed to grant is absent from the panel too.
    const granted = [];
    for (const entry of awarded) {
      const itemName = entry.name;
      const indexEntry = findCompendiumEntry(loot, itemName, typeKey);
      if (!indexEntry) {
        console.warn(`[${MODULE_ID}] No compendium entry for "${itemName}" — skipping.`);
        continue;
      }
      try {
        const itemDoc = await game.packs.get(indexEntry.packId).getDocument(indexEntry._id);
        granted.push({
          name: itemDoc.name,
          img: itemDoc.img,
          rarity: itemDoc.system?.rarity ?? "",
          // What this part added to the Harvest DC, written the way the chat
          // card writes it. "DC 5" read as a check still to roll.
          detail: entry.componentDC ? `+${entry.componentDC} DC` : null
        });
        await grantMaterial({
          item: itemDoc,
          qty: 1,
          toActor: harvesterActor,
          dropAt: dropPoint,
          origin: {
            creatureType: typeKey,
            cr: Number(cr) || 0,
            dc: entry.componentDC ?? null,
            essence: itemName === essenceName
          }
        });
      } catch (err) {
        console.warn(`[${MODULE_ID}] Failed to grant "${itemName}":`, err);
      }
    }

    // --- Show what came away ---
    // Harvest runs GM-side, so a panel rendered only here would be seen by
    // the one person who did not do the carving. Broadcast it, the same way
    // the hub itself is opened for everyone.
    const reward = {
      title: result.label ?? "Harvested",
      subtitle: `${targetActor?.name ?? "The corpse"}${Number(cr) ? ` · CR ${crLabel(cr)}` : ""}`,
      crest: "☠",
      flavour: granted.length
        ? `${harvesterActor.name} worked the carcass over ${harvestList.length} cuts and `
          + `came away with ${granted.length}.`
        : `${harvesterActor.name} found nothing worth the knife.`,
      items: granted,
      notes: missed.length
        ? [missed.length === 1
            ? "1 deeper cut was beyond them — the carcass keeps it."
            : `${missed.length} deeper cuts were beyond them — the carcass keeps those.`]
        : []
    };
    RewardPanel.show(reward);
    game.socket?.emit(`module.${MODULE_ID}`, { action: "showReward", reward });

    // --- Build Helper Breakdown ---
    const helperList = helperBreakdown.length
      ? helperBreakdown.map(h =>
          `<li>${h.name}: +${h.contribution} (${h.proficient ? "proficient" : "half"})</li>`
        ).join("")
      : "<li>None</li>";

    // --- Build Chat Output ---
    const disadvantageNote = sameActor
      ? `<p class="warning">⚠️ ${assessorActor.name} performed both roles — both rolls at disadvantage.</p>`
      : "";

    // The harvest list in order, showing each running Harvest DC and where
    // the check ran out. This is the part that makes the ordering legible.
    const listRows = harvestList.map(e => {
      const got = !e.unknown && totalRoll >= e.harvestDC;
      const mark = e.unknown ? "⚠" : (got ? "✔" : "✘");
      const style = e.unknown ? "color:#a08a6a;"
                  : got ? "color:#80ff80;" : "color:#ff8080;opacity:.75;";
      const dc = e.unknown ? "—" : `DC ${e.harvestDC}`;
      const cost = e.unknown ? "not on this creature's table" : `+${e.componentDC}`;
      return `<tr style="${style}">
        <td>${e.order}.</td><td>${mark} ${e.name}</td>
        <td style="text-align:right;">${cost}</td>
        <td style="text-align:right;"><b>${dc}</b></td>
      </tr>`;
    }).join("");

    const chatContent = `
    <div class="rnr-harvest-summary">
      <hr>
      <h3><b>Harvest Summary</b></h3>
      ${disadvantageNote}
      <p><b>Target:</b> ${targetActor.name} (CR ${crLabel(cr)}, ${type})</p>
      <ul>
        <li><b>Assessment:</b> ${assessorActor.name} — ${skillName} (INT) — rolled ${assess.total}</li>
        <li><b>Carving:</b> ${harvesterActor.name} — ${skillName} (DEX) — rolled ${carve.total}</li>
        <li><b>Helpers:</b><ul>${helperList}</ul></li>
      </ul>
      <p><b>Harvesting check:</b> ${assess.total} + ${carve.total} + ${helperBonus} =
        <b style="color:#8ef;">${totalRoll}</b></p>
      <table style="width:100%;font-size:0.9em;">
        <tr><th colspan="2" style="text-align:left;">Harvest List</th>
            <th style="text-align:right;">Cost</th>
            <th style="text-align:right;">Harvest DC</th></tr>
        ${listRows}
      </table>
      <p><b>Outcome:</b> <span style="color:${result.includes('success') ? '#80ff80' : '#ff8080'};">${result}</span>
        — ${awarded.length} of ${harvestList.length} recovered</p>
      <p><b>Recovered:</b> ${materials.join(', ') || 'Nothing recovered'}</p>
    </div>
    `;

    // --- Create Final Chat Message ---
    console.log(`[${MODULE_ID}] Harvest summary posted`, { totalRoll, awarded: awarded.length, missed: missed.length, result });

    // Wait briefly so roll cards appear first
    await new Promise(r => setTimeout(r, 500));

    await ChatMessage.create({
      speaker: { alias: "Runes & Remnants" },
      content: chatContent
    });

    // Allow UI to update before token deletion
    await new Promise(r => setTimeout(r, 200));

    // targetToken is a TokenDocument (fromUuid returns the document) — it has
    // no .document. This always runs on a GM client, and only deletes the
    // corpse if something was actually recovered, so a total failure leaves it
    // in place for another attempt.
    if (materials.length) {
      try {
        await targetToken.delete();
      } catch (err) {
        console.warn(`[${MODULE_ID}] Could not delete harvested token:`, err);
      }
    }

    // The corpse is gone, so every client's copy of the menu now points at a
    // token that no longer exists. Close them all rather than leaving a stale
    // window someone can submit again.
    HarvestMenu.closeAll();
    game.socket?.emit(`module.${MODULE_ID}`, { action: "closeHarvest" });
  }

  /** Closes every Harvest Menu open on this client. */
  static closeAll() {
    for (const app of openWindows()) {
      if (app instanceof HarvestMenu && app.rendered) app.close();
    }
  }
}

/** Target tokens with a harvest currently executing on this client. */
HarvestMenu._inFlight = new Set();