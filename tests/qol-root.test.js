import { describe, it, expect } from "vitest";
import { rootElement } from "../src/ui/qol.js";

// In Foundry the hub's activateListeners got [comment, text, div]: the
// template opens with a comment. Taking html[0] meant the sliding tab
// underline and mode pills never ran outside the test harness.

const comment = { nodeType: 8 };
const text = { nodeType: 3 };
const div = { nodeType: 1, id: "window" };

describe("rootElement", () => {
  it("skips the comment and text Foundry puts first", () => {
    const jq = { toArray: () => [comment, text, div], length: 3, 0: comment };
    expect(rootElement(jq)).toBe(div);
  });

  it("takes a plain array-like list too", () => {
    expect(rootElement([comment, div])).toBe(div);
  });

  it("returns an element given directly", () => {
    expect(rootElement(div)).toBe(div);
  });

  it("returns null when there is no element", () => {
    expect(rootElement([comment, text])).toBeNull();
    expect(rootElement(null)).toBeNull();
  });
});
