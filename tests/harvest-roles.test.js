import { describe, it, expect } from "vitest";
import { canPickForRole } from "../src/harvest/logic.js";

// Who shows up in the Assessor, Harvester and Helper lists. A player must not
// be offered an NPC the GM hasn't shown them: the list would leak its name and
// portrait, and its skills would roll for the party.

describe("canPickForRole", () => {
  it("lets a GM pick anyone, seen or not", () => {
    expect(canPickForRole({ canSee: false, isPC: false }, true)).toBe(true);
  });

  it("lets a player pick an actor they can see", () => {
    expect(canPickForRole({ canSee: true, isPC: false }, false)).toBe(true);
  });

  it("lets a player pick another player's character, so the party can help", () => {
    expect(canPickForRole({ canSee: false, isPC: true, hasPlayerOwner: true }, false)).toBe(true);
  });

  it("hides an NPC the player can't see", () => {
    expect(canPickForRole({ canSee: false, isPC: false }, false)).toBe(false);
  });

  it("hides a character only a GM owns, such as a spare or a GM's copy", () => {
    expect(canPickForRole({ canSee: false, isPC: true, hasPlayerOwner: false }, false)).toBe(false);
  });
});
