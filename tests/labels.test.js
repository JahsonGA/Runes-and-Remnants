import { describe, it, expect } from "vitest";
import { abilityName, sizeName, rarityName, crLabel, hoursLabel } from "../src/ui/labels.js";

describe("readable labels", () => {
  it("names abilities in full", () => {
    expect(abilityName("int")).toBe("Intelligence");
    expect(abilityName("CHA")).toBe("Charisma");
    expect(abilityName(undefined)).toBe("?");
  });

  it("names sizes, keeping unknown keys", () => {
    expect(sizeName("med")).toBe("Medium");
    expect(sizeName("grg")).toBe("Gargantuan");
    expect(sizeName("colossal")).toBe("colossal");
  });

  it("writes fractional CR the way the books do", () => {
    expect(crLabel(0.125)).toBe("1/8");
    expect(crLabel(0.25)).toBe("1/4");
    expect(crLabel("0.5")).toBe("1/2");
    expect(crLabel(12)).toBe("12");
  });

  it("spells out rarity and hours", () => {
    expect(rarityName("veryRare")).toBe("very rare");
    expect(rarityName("very-rare")).toBe("very rare");
    expect(hoursLabel(1)).toBe("1 hour");
    expect(hoursLabel(40)).toBe("40 hours");
  });
});
