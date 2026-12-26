import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

// Foundry v13 moved the template helpers under foundry.applications.handlebars
// and logs a warning each time a module reads the old global. v15 removes the
// globals, and then the hub's panels would fail to load at all.

const files = ["index.js"];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith(".js")) files.push(p);
  }
})("src");

const BARE = /(^|[^.\w])(loadTemplates|getTemplate|renderTemplate)\s*\(/;

describe("no deprecated template globals", () => {
  it("calls the template helpers only through their namespace", () => {
    const hits = [];
    for (const f of files) {
      fs.readFileSync(f, "utf8").split(/\r?\n/).forEach((line, i) => {
        if (/^\s*(\/\/|\*)/.test(line)) return;
        if (BARE.test(line)) hits.push(`${f}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(hits).toEqual([]);
  });
});
