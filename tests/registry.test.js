import { describe, it, expect, beforeEach } from "vitest";
import { createRegistry } from "../src/registry.js";

const SHIPPED = [{ name: "Dagger", dc: 10 }, { name: "Rope", dc: 5 }];

describe("createRegistry", () => {
  let reg;
  beforeEach(() => {
    reg = createRegistry({ kind: "things", isValid: e => e.dc !== undefined });
  });

  it("starts empty and merges to exactly what shipped", () => {
    expect(reg.entries()).toEqual([]);
    expect(reg.merge(SHIPPED)).toEqual(SHIPPED);
  });

  it("adds entries after the shipped ones", () => {
    expect(reg.register([{ name: "Lantern", dc: 8 }], { source: "Expansion" })).toBe(1);
    expect(reg.merge(SHIPPED).map(e => e.name)).toEqual(["Dagger", "Rope", "Lantern"]);
  });

  it("drops junk: nulls, nameless entries, and anything failing isValid", () => {
    expect(reg.register([null, "Dagger", { dc: 3 }, { name: "No DC" }, { name: "Ok", dc: 1 }])).toBe(1);
    expect(reg.entries().map(e => e.name)).toEqual(["Ok"]);
  });

  it("tolerates a non-array without throwing", () => {
    expect(reg.register(undefined)).toBe(0);
    expect(reg.register({ name: "Single", dc: 1 })).toBe(0);
  });

  it("overrides a shipped entry by name, case-insensitively, instead of duplicating", () => {
    reg.register([{ name: "dagger", dc: 99 }]);
    const merged = reg.merge(SHIPPED);
    expect(merged.filter(e => e.name.toLowerCase() === "dagger")).toEqual([{ name: "dagger", dc: 99 }]);
    expect(merged).toHaveLength(2);
  });

  it("re-registering a name replaces it, even across owners", () => {
    reg.register([{ name: "Lantern", dc: 8 }], { owner: "a" });
    reg.register([{ name: "Lantern", dc: 12 }], { owner: "b" });
    expect(reg.entries()).toEqual([{ name: "Lantern", dc: 12 }]);
    expect(reg.owners()).toEqual(["b"]);
  });

  it("clearing one owner leaves every other owner's entries alone", () => {
    reg.register([{ name: "From GM", dc: 1 }], { owner: "world-compendiums" });
    reg.register([{ name: "From Expansion", dc: 1 }], { source: "Expansion" });
    reg.clear("world-compendiums");
    expect(reg.entries().map(e => e.name)).toEqual(["From Expansion"]);
  });

  it("owner defaults to source", () => {
    reg.register([{ name: "X", dc: 1 }], { source: "Expansion" });
    expect(reg.owners()).toEqual(["Expansion"]);
  });

  it("clear() with no owner empties it", () => {
    reg.register([{ name: "X", dc: 1 }], { owner: "a" });
    reg.register([{ name: "Y", dc: 1 }], { owner: "b" });
    reg.clear();
    expect(reg.entries()).toEqual([]);
  });

  it("replace drops everything registered before, but never what shipped", () => {
    reg.register([{ name: "Old", dc: 1 }], { owner: "a" });
    reg.register([{ name: "New", dc: 1 }], { owner: "b", replace: true });
    expect(reg.entries().map(e => e.name)).toEqual(["New"]);
    expect(reg.merge(SHIPPED)).toHaveLength(3);
  });

  it("prepare shapes accepted entries and sees the source", () => {
    const tagged = createRegistry({ kind: "t", prepare: (e, source) => ({ source, ...e }) });
    tagged.register([{ name: "A" }], { source: "Book" });
    expect(tagged.entries()).toEqual([{ source: "Book", name: "A" }]);
  });

  it("does not hand out its internal list", () => {
    reg.register([{ name: "X", dc: 1 }]);
    reg.entries().push({ name: "Smuggled", dc: 1 });
    expect(reg.entries()).toHaveLength(1);
  });
});
