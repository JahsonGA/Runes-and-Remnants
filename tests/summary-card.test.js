import { describe, it, expect } from "vitest";
import { summaryCard } from "../src/ui/summary-card.js";

const base = {
  heading: "Crafting Summary",
  facts: [["Item", "Longsword"], ["Crafter", "Ayla"]],
  check: "17 vs DC 15 (+2)",
  tableTitle: "Materials",
  tableHead: ["", "Result"],
  rows: [{ name: "Bone", detail: "", status: "spent", ok: true }],
  outcome: { label: "Success", good: true, note: "It holds." }
};

describe("summaryCard", () => {
  it("uses the harvest summary's styling hook", () => {
    expect(summaryCard(base)).toContain('class="rnr-harvest-summary"');
  });

  it("shows heading, facts, check, rows and outcome", () => {
    const html = summaryCard(base);
    for (const t of ["Crafting Summary", "Longsword", "Ayla", "17 vs DC 15", "Bone", "spent", "Success", "It holds."]) {
      expect(html).toContain(t);
    }
  });

  it("colours the outcome by whether it went well", () => {
    expect(summaryCard(base)).toContain("#80ff80");
    expect(summaryCard({ ...base, outcome: { label: "Failure", good: false } })).toContain("#ff8080");
  });

  it("escapes names, so an item called <b> cannot inject markup", () => {
    const html = summaryCard({ ...base, facts: [["Item", "<img src=x>"]] });
    expect(html).not.toContain("<img src=x>");
    expect(html).toContain("&lt;img");
  });

  it("omits the table when there is nothing in it", () => {
    expect(summaryCard({ ...base, rows: [] })).not.toContain("<table");
  });
});
