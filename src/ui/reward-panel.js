// =========================================================
// Runes & Remnants — the reward panel's Foundry side
//
// Separate from reward.js because a class extending a Foundry window reaches
// for Foundry globals, and that would make the shaping functions
// unimportable outside a world — taking their tests with them. Same split
// as logic.js / execute.js everywhere else in the module.
//
// Built on ApplicationV2 where Foundry has it (v12 and later). Foundry v14
// warns that the V1 Application framework is deprecated and will be removed.
// The module still declares v11 support, and v11 has only V1, so the V1
// panel stays as the fallback there. Both classes are built on first use,
// not at import, so neither base has to exist when this file loads.
// =========================================================

import { rewardData, MODULE_ID } from "./reward.js";
import { actorOwners, isRecipient } from "./reward-broadcast.js";

const TEMPLATE = `modules/${MODULE_ID}/templates/reward.html`;
const CLASSES = ["rnr-harvest", "grimdark", "rnr-reward-app"];
const TITLE = "Runes & Remnants";
const WIDTH = 460;

/**
 * What both versions share: the reward data, and resolving the caller's
 * promise exactly once however the panel was dismissed.
 *
 * The panel reports what already happened (the items are granted before it
 * opens), so closing it is not a refusal and there is nothing to cancel. A
 * caller awaiting it must never be left hanging because someone hit the
 * window's X instead of the button.
 */
function setUp(panel, data, resolve) {
  panel.rewardContext = rewardData(data);
  panel._resolve = resolve;
  panel._settled = false;
}

function settle(panel) {
  if (panel._reassert) Hooks.off("renderRunesHub", panel._reassert);
  panel._reassert = null;
  if (panel._settled) return;
  panel._settled = true;
  panel._resolve();
}

function buildV2() {
  const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

  return class RewardPanelV2 extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
      // {id} becomes a random suffix, so a second reward opened before the
      // first is dismissed gets its own window instead of replacing it.
      id: "rnr-reward-{id}",
      classes: CLASSES,
      window: { title: TITLE },
      position: { width: WIDTH, height: "auto" },
      actions: {
        // `this` is the panel: ApplicationV2 binds action handlers to it.
        "reward-accept": function () { this.close(); }
      }
    };

    static PARTS = { body: { template: TEMPLATE } };

    constructor(data = {}, resolve = () => {}) {
      super();
      setUp(this, data, resolve);
    }

    async _prepareContext() {
      return this.rewardContext;
    }

    // Runs for the button, the window's X and Escape alike.
    _onClose(options) {
      super._onClose?.(options);
      settle(this);
    }

    bringForward() {
      if (typeof this.bringToFront === "function") this.bringToFront();
      else this.bringToTop?.();
    }
  };
}

function buildV1() {
  return class RewardPanelV1 extends Application {
    constructor(data = {}, resolve = () => {}) {
      super();
      setUp(this, data, resolve);
    }

    static get defaultOptions() {
      return foundry.utils.mergeObject(super.defaultOptions, {
        id: "rnr-reward",
        title: TITLE,
        template: TEMPLATE,
        width: WIDTH,
        height: "auto",
        classes: CLASSES
      });
    }

    getData() {
      return this.rewardContext;
    }

    activateListeners(html) {
      super.activateListeners(html);
      html.on("click", "[data-action='reward-accept']", () => this.close());
    }

    async close(options) {
      settle(this);
      return super.close(options);
    }

    bringForward() {
      this.bringToTop();
    }
  };
}

let PanelClass = null;

/** The panel class for this Foundry: V2 where it exists, V1 on v11. */
export function rewardPanelClass() {
  if (!PanelClass) {
    const api = globalThis.foundry?.applications?.api;
    PanelClass = api?.ApplicationV2 && api?.HandlebarsApplicationMixin ? buildV2() : buildV1();
  }
  return PanelClass;
}

/** Show one, resolving when it is dismissed. */
function show(data = {}) {
  return new Promise(resolve => {
    const Panel = rewardPanelClass();
    const panel = new Panel(data, resolve);
    panel.render(true);

    // The hub that triggered this re-renders right after ("inventory
    // changed; the bench must catch up"), and Foundry brings the hub to the
    // front on every render, not just its first. Left alone, that steals the
    // front-most spot back and the reward lands behind the hub that granted
    // it. Listening for the hub's own render hook reacts when that render
    // actually finishes; a fixed delay did not, because Foundry's render is
    // async. "RunesHub" is named directly rather than imported, so this file
    // loads without the rest of the hub. The hook stays on while the panel is
    // open, since the hub can re-render more than once, and comes off when
    // the panel closes.
    const reassert = () => { if (panel.rendered) panel.bringForward(); };
    panel._reassert = reassert;
    Hooks.on("renderRunesHub", reassert);
  });
}

/** Callers use RewardPanel.show(reward), on either Foundry generation. */
export const RewardPanel = { show };

/**
 * Show a reward to whoever owns the actor, not the whole table.
 *
 * Crafting and enchanting are GM-authoritative: a player's request is
 * executed on the GM's client, so `game.user` here is often the GM, not the
 * player who asked. This client only renders locally when it is itself a
 * recipient (solo play, or a GM-owned test character); otherwise it relies
 * entirely on the broadcast reaching the owner's own session, where the same
 * check runs again and passes.
 */
export function showRewardToOwner(actor, reward) {
  const recipients = actorOwners(actor);

  if (isRecipient(recipients, game.user.id, game.user.isGM)) {
    RewardPanel.show(reward);
  }

  // Foundry's socket relay does not echo back to the sender, so this is what
  // reaches every other connected client — including the actual owner, who
  // was not reachable any other way from here.
  game.socket?.emit(`module.${MODULE_ID}`, {
    action: "showReward",
    reward,
    recipients
  });
}
