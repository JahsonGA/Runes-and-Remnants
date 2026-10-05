// =========================================================
// Runes & Remnants — the chat summary card
//
// One layout for every "what just happened" card, borrowed from the harvest
// summary so crafting, brewing and enchanting read the same way: a heading, a
// few labelled facts, one table, then the outcome. Styled by the existing
// .rnr-harvest-summary rules.
//
// Pure — returns HTML, touches nothing in Foundry.
// =========================================================

const esc = s => String(s ?? "").replace(/[&<>"]/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const GOOD = "#80ff80";
const BAD = "#ff8080";

/**
 * @param {object} c
 * @param {string} c.heading
 * @param {Array<[string,string]>} [c.facts]       label/value pairs
 * @param {string} [c.check]                        the roll line, e.g. "17 vs DC 15 (+2)"
 * @param {string} [c.tableTitle]
 * @param {string[]} [c.tableHead]                  two column headings
 * @param {Array<{name:string, detail:string, ok:boolean}>} [c.rows]
 * @param {{label:string, good:boolean, note?:string}} c.outcome
 * @param {string[]} [c.notes]
 */
export function summaryCard({ heading, facts = [], check = "", tableTitle = "",
                              tableHead = ["", ""], rows = [], outcome, notes = [] }) {
  const factList = facts.length
    ? `<ul>${facts.map(([k, v]) => `<li><b>${esc(k)}:</b> ${esc(v)}</li>`).join("")}</ul>`
    : "";

  const table = rows.length
    ? `<table style="width:100%;font-size:0.9em;">
        <tr><th style="text-align:left;">${esc(tableTitle)}</th>
            <th style="text-align:right;">${esc(tableHead[0])}</th>
            <th style="text-align:right;">${esc(tableHead[1])}</th></tr>
        ${rows.map(r => {
          const style = r.ok ? `color:${GOOD};` : `color:${BAD};opacity:.75;`;
          return `<tr style="${style}"><td>${r.ok ? "✔" : "✘"} ${esc(r.name)}</td>
            <td style="text-align:right;">${esc(r.detail)}</td>
            <td style="text-align:right;"><b>${esc(r.status)}</b></td></tr>`;
        }).join("")}
      </table>`
    : "";

  const colour = outcome.good ? GOOD : BAD;
  return `
    <div class="rnr-harvest-summary">
      <hr>
      <h3><b>${esc(heading)}</b></h3>
      ${factList}
      ${check ? `<p><b>Check:</b> <b style="color:#8ef;">${esc(check)}</b></p>` : ""}
      ${table}
      <p><b>Outcome:</b> <span style="color:${colour};">${esc(outcome.label)}</span>${
        outcome.note ? ` — ${esc(outcome.note)}` : ""}</p>
      ${notes.map(n => `<p>${esc(n)}</p>`).join("")}
    </div>`;
}
