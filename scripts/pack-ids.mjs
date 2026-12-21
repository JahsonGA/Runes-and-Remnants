// =========================================================
// Runes & Remnants — shared helpers for the pack builders
//
// Both generators (build-alchemy-items, build-plant-items) write items whose
// ids must not change between runs: a fresh id every build would break every
// link and every world item that points into the pack.
// =========================================================

const ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Stable 16-character id, so rebuilding an unchanged item writes the same bytes. */
export function idFor(text) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + text.charCodeAt(i) + i, 0x85ebca6b) >>> 0;
  }
  let id = "";
  for (let i = 0; i < 16; i++) {
    const mix = (i % 2 ? h1 : h2) >>> ((i % 8) * 3);
    id += ALPHABET[(mix + i * 7) % ALPHABET.length];
    if (i % 2) h1 = Math.imul(h1, 0x27220a95) >>> 0;
    else h2 = Math.imul(h2, 0x165667b1) >>> 0;
  }
  return id;
}

/** Escape text for an item description's HTML. */
export const esc = s => String(s ?? "").replace(/[&<>"]/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
