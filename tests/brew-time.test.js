import { describe, it, expect } from "vitest";
import { analyseConcoction, brewTime, highestRarity, normaliseRarity, BREW_MINUTES } from "../src/craft/logic.js";
import { alchemySummary } from "../src/craft/summary.js";

describe("brew rarity", () => {
  it("reads the data's very-rare spelling", () => {
    expect(normaliseRarity("very-rare")).toBe("veryRare");
    expect(normaliseRarity("veryRare")).toBe("veryRare");
    expect(normaliseRarity(undefined)).toBe("common");
  });

  it("takes the rarest ingredient", () => {
    expect(highestRarity([{ rarity: "common" }, { rarity: "very-rare" }, { rarity: "rare" }])).toBe("veryRare");
    expect(highestRarity([])).toBe("common");
  });
});

describe("brew time", () => {
  it("is 10 minutes for common and uncommon work", () => {
    expect(brewTime([{ rarity: "common" }]).minutes).toBe(BREW_MINUTES.low);
    expect(brewTime([{ rarity: "uncommon" }]).timeLabel).toBe("10 minutes");
  });

  it("is 1 hour from rare upward", () => {
    expect(brewTime([{ rarity: "rare" }]).timeLabel).toBe("1 hour");
    expect(brewTime([{ rarity: "very-rare" }]).minutes).toBe(BREW_MINUTES.high);
  });

  it("follows the ingredients of a real concoction", () => {
    expect(analyseConcoction(["Wild Sageroot"]).timeLabel).toBe("10 minutes");
    const basilisk = analyseConcoction(["Basilisk Breath"]);
    expect(basilisk.rarity).toBe("veryRare");
    expect(basilisk.timeLabel).toBe("1 hour");
  });

  it("is what the confirm summary shows", () => {
    const concoction = analyseConcoction(["Basilisk Breath"]);
    const row = alchemySummary({ concoction, bench: ["Basilisk Breath"] }).rows.find(r => r.label === "Time");
    expect(row.value).toBe("1 hour");
  });
});
