// =========================================================
// Runes & Remnants — the base class for the module's windows
//
// Foundry v14 warns that the V1 Application framework is deprecated and will
// be removed. The hub and the harvest menu are built on it, and the module
// still declares Foundry v11 support, which has nothing else. So this picks
// the base when the module loads: ApplicationV2 where Foundry has it (v12 and
// later), V1 Application on v11.
//
// Either way a subclass writes the same three things:
//   static RNR_WINDOW = { id, title, template, width, height, resizable,
//                         classes, scrollY }
//   getData()                the template's data
//   activateListeners(html)  html is jQuery over the freshly rendered content
//
// On V2 that is mapped onto one Handlebars part. Every render replaces the
// part's element, so listeners attached to it never stack up.
// =========================================================

/** Every window of this module that is open, on either framework. */
export function openWindows() {
  const v1 = Object.values(globalThis.ui?.windows ?? {});
  const v2 = Array.from(globalThis.foundry?.applications?.instances?.values?.() ?? []);
  return [...new Set([...v1, ...v2])];
}

/** Whether this Foundry has ApplicationV2 and its Handlebars mixin. */
export function hasApplicationV2() {
  const api = globalThis.foundry?.applications?.api;
  return Boolean(api?.ApplicationV2 && api?.HandlebarsApplicationMixin);
}

/** The scroll offset of every element each selector matches, in order. */
export function saveScroll(root, selectors = []) {
  return selectors.map(sel => Array.from(root?.querySelectorAll?.(sel) ?? [])
    .map(el => [el.scrollTop, el.scrollLeft]));
}

/** Put back what saveScroll took, matching elements by position. */
export function restoreScroll(root, selectors = [], saved = []) {
  selectors.forEach((sel, i) => {
    const els = root?.querySelectorAll?.(sel) ?? [];
    (saved[i] ?? []).forEach(([top, left], j) => {
      const el = els[j];
      if (!el) return;
      el.scrollTop = top;
      el.scrollLeft = left;
    });
  });
}

function buildV2() {
  const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

  return class RnrWindow extends HandlebarsApplicationMixin(ApplicationV2) {
    constructor(options = {}) {
      const w = new.target.RNR_WINDOW ?? {};
      super(foundry.utils.mergeObject({
        id: w.id,
        classes: [...(w.classes ?? [])],
        window: { title: w.title ?? "", resizable: Boolean(w.resizable) },
        position: { width: w.width ?? "auto", height: w.height ?? "auto" }
      }, options, { inplace: false }));
    }

    static get PARTS() {
      return { body: { template: this.RNR_WINDOW?.template } };
    }

    /** Subclasses override; V1 calls the same method. */
    async getData() { return {}; }

    /** Subclasses override and call super; nothing to do here. */
    activateListeners(_html) {}

    async _prepareContext(options) {
      return this.getData(options);
    }

    _attachPartListeners(partId, htmlElement, options) {
      super._attachPartListeners(partId, htmlElement, options);
      this.activateListeners(globalThis.jQuery(htmlElement));
    }

    // V2's own scroll keeping remembers only the first element a selector
    // matches. A panel has several .rnr-card regions, so keep every one, the
    // way V1's scrollY did.
    _preSyncPartState(partId, newElement, priorElement, state) {
      super._preSyncPartState(partId, newElement, priorElement, state);
      state.rnrScroll = saveScroll(priorElement, this.constructor.RNR_WINDOW?.scrollY);
    }

    _syncPartState(partId, newElement, priorElement, state) {
      super._syncPartState(partId, newElement, priorElement, state);
      restoreScroll(newElement, this.constructor.RNR_WINDOW?.scrollY, state.rnrScroll);
    }

    /** The V1 name, kept so callers need not know which base they got. */
    bringToTop() {
      this.bringToFront();
    }
  };
}

function buildV1() {
  // The stand-in only matters outside Foundry, where tests import this file
  // for the scroll helpers and never open a window.
  return class RnrWindow extends (globalThis.Application ?? class {}) {
    static get defaultOptions() {
      const w = this.RNR_WINDOW ?? {};
      return foundry.utils.mergeObject(super.defaultOptions, {
        id: w.id,
        title: w.title ?? "",
        template: w.template,
        width: w.width ?? "auto",
        height: w.height ?? "auto",
        resizable: Boolean(w.resizable),
        scrollY: w.scrollY ?? [],
        classes: [...(w.classes ?? [])]
      });
    }
  };
}

/**
 * The base class. Chosen once, when this file is first imported, because a
 * class has to name its parent as it is declared. Foundry loads modules after
 * its own globals exist, so the choice is made against the real API.
 */
export const RnrWindow = hasApplicationV2() ? buildV2() : buildV1();
