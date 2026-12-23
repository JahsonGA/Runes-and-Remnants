// =========================================================
// Runes & Remnants — small motion details for the hub
//
// Two behaviours that need a little script; the rest of the set (press
// squash, skeleton shimmer, reduced motion) is CSS only, in module.css under
// "QoL motion".
//
//   runWithProgress — a busy button fills left to right while its request
//     runs, then finishes green or red. Nothing reports real progress here,
//     so the fill creeps toward 90% and snaps full when the answer arrives.
//   glidePill — a segmented switch (Gear/Alchemy, Bind/Evolve) has one
//     highlight that slides to the chosen segment, and the tab rail has one
//     underline that slides to the active tab.
//
// The hub re-renders its whole window on every click, so nothing survives
// between the old DOM and the new one. glidePill remembers where its
// highlight last sat, by key, starts the new one there, and moves it on the
// next frame.
// =========================================================

/** How long the green or red finish shows before the window refreshes. */
export const FINISH_MS = 450;

const lastPlace = new Map();

export function prefersReducedMotion(win = globalThis) {
  // The module's own Reduce motion setting counts as well as the OS one.
  if (win.document?.body?.classList?.contains("rnr-a11y-motion")) return true;
  return Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

/**
 * true = finish green, false = finish red, null = just finish.
 *
 * A request a player sends to the GM resolves with nothing: it was sent, not
 * won or lost, so it finishes without a colour.
 */
export function defaultJudge(result) {
  if (result === null || result === undefined) return null;
  return result?.success !== false;
}

/**
 * Run `task` with `button` showing progress. A second click while it runs is
 * ignored. The button keeps its label and size; only a fill moves behind it.
 *
 * @param {HTMLElement|null} button
 * @param {() => Promise<any>} task
 * @param {{ judge?: (result:any) => boolean|null, wait?: (ms:number) => Promise<void> }} [opts]
 */
export async function runWithProgress(button, task, { judge = defaultJudge, wait } = {}) {
  if (!button) return task();
  if (button.classList.contains("rnr-progress")) return undefined;

  button.classList.add("rnr-progress");
  button.setAttribute("aria-busy", "true");
  button.setAttribute("aria-disabled", "true");

  let verdict = false;
  try {
    const result = await task();
    verdict = judge(result);
    return result;
  } finally {
    button.classList.add("rnr-progress-done");
    if (verdict === true) button.classList.add("rnr-progress-ok");
    if (verdict === false) button.classList.add("rnr-progress-fail");
    button.removeAttribute("aria-busy");
    if (!prefersReducedMotion()) {
      await (wait ?? (ms => new Promise(r => setTimeout(r, ms))))(FINISH_MS);
    }
  }
}

/** Where an element sits inside its container, in the container's own pixels. */
function placeOf(el) {
  return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
}

function put(pill, at, underline) {
  const h = underline ? 2 : at.h;
  const y = underline ? at.y + at.h - h : at.y;
  pill.style.width = `${at.w}px`;
  pill.style.height = `${h}px`;
  pill.style.transform = `translate(${at.x}px, ${y}px)`;
}

/**
 * Put one sliding highlight under the active child of `container`.
 *
 * @param {HTMLElement|null} container  the segmented switch or tab rail
 * @param {string} key                  which switch this is, so its last place is remembered
 * @param {{ active?: string, underline?: boolean }} [opts]
 */
export function glidePill(container, key, { active = ".active", underline = false } = {}) {
  if (!container) return null;
  const doc = container.ownerDocument ?? globalThis.document;

  let pill = container.querySelector(":scope > .rnr-pill");
  if (!pill) {
    pill = doc.createElement("span");
    pill.className = underline ? "rnr-pill rnr-pill-underline" : "rnr-pill";
    pill.setAttribute("aria-hidden", "true");
    container.prepend(pill);
  }
  container.classList.add("rnr-glide");

  const target = container.querySelector(`:scope > ${active}`);
  if (!target) { pill.hidden = true; return pill; }
  pill.hidden = false;

  const to = placeOf(target);
  const from = lastPlace.get(key);
  lastPlace.set(key, to);

  // Start where the last one stood, with no transition, then move.
  pill.classList.remove("rnr-pill-moving");
  put(pill, from ?? to, underline);

  const moved = from && (from.x !== to.x || from.y !== to.y || from.w !== to.w);
  if (moved && !prefersReducedMotion()) {
    const raf = globalThis.requestAnimationFrame ?? (fn => setTimeout(fn, 16));
    raf(() => raf(() => {
      pill.classList.add("rnr-pill-moving");
      put(pill, to, underline);
    }));
  }

  // A resized window moves the segments; follow without animating.
  if (globalThis.ResizeObserver && !container._rnrObserved) {
    container._rnrObserved = true;
    new ResizeObserver(() => {
      const now = container.querySelector(`:scope > ${active}`);
      if (!now) return;
      pill.classList.remove("rnr-pill-moving");
      const at = placeOf(now);
      lastPlace.set(key, at);
      put(pill, at, underline);
    }).observe(container);
  }
  return pill;
}

/**
 * The first element in what Foundry hands activateListeners. That is a jQuery
 * list of the template's top-level nodes, and a template that opens with a
 * comment puts a comment and a text node first, so html[0] is not the window.
 */
export function rootElement(html) {
  const nodes = typeof html?.toArray === "function" ? html.toArray()
    : (html && typeof html.length === "number" && !html.nodeType) ? Array.from(html)
    : [html];
  return nodes.find(n => n?.nodeType === 1) ?? null;
}

/** Forget remembered places. For tests. */
export function resetGlide() {
  lastPlace.clear();
}
