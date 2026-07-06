/**
 * build-clients-overview.js
 * Reads the Aaroma client database CSV (Notion export) and writes a clean,
 * human + machine readable markdown summary that the bot injects into its context.
 *
 * Run: node build-clients-overview.js
 * Source CSV : the "Overview dinners" CSV under 02-Aaroma/01-clients (not the _all file)
 * Output     : 02-Aaroma/01-clients/_CLIENTS-OVERZICHT.md
 */
import fs from "fs";
import path from "path";

const homeDir = process.env.HOME || process.env.USERPROFILE;
const CLIENTS_DIR = path.join(
  homeDir, "Desktop", "Aaron-System", "02-CONTEXT", "02-Aaroma", "01-clients"
);
const OUT = path.join(CLIENTS_DIR, "_CLIENTS-OVERZICHT.md");
const CANONICAL_CSV = path.join(
  CLIENTS_DIR, "00-database", "Aaroma-client-database-overview-dinners.csv"
);

// Find the dinners CSV (skip the *_all and header files)
function findCsv(dir) {
  if (fs.existsSync(CANONICAL_CSV)) return CANONICAL_CSV;

  let found = null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found = found || findCsv(full);
    } else if (
      entry.name.includes("Overview dinners") &&
      entry.name.endsWith(".csv") &&
      !entry.name.includes("_all")
    ) {
      found = full;
    }
  }
  return found;
}

// Minimal CSV parser that respects quoted fields
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else {
      if (c === '"') inQuotes = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field); field = "";
        if (row.some(v => v.trim() !== "")) rows.push(row);
        row = [];
      } else field += c;
    }
  }
  if (field !== "" || row.length) { row.push(field); if (row.some(v => v.trim() !== "")) rows.push(row); }
  return rows;
}

function main() {
  const csv = findCsv(CLIENTS_DIR);
  if (!csv) { console.log("⚠️  Geen client-CSV gevonden"); return; }

  const raw = fs.readFileSync(csv, "utf-8").replace(/^﻿/, "");
  const rows = parseCSV(raw);
  const header = rows.shift().map(h => h.trim());
  const col = name => header.findIndex(h => h.toLowerCase() === name.toLowerCase());

  const iName = col("Name"), iStatus = col("status"), iDate = col("Datum"),
        iType = col("Event type"), iOmzet = col("Omzet"), iPeople = col("People"),
        iGangen = col("Gangen"), iSource = col("Source"), iRepeat = col("Would repeat"),
        iNotes = col("notes");

  const clients = rows.map(r => ({
    name: (r[iName] || "").trim(),
    status: (r[iStatus] || "").trim(),
    date: (r[iDate] || "").trim(),
    type: (r[iType] || "").trim(),
    omzet: parseFloat((r[iOmzet] || "0").replace(/[^0-9.]/g, "")) || 0,
    people: (r[iPeople] || "").trim(),
    gangen: (r[iGangen] || "").trim(),
    source: (r[iSource] || "").trim(),
    repeat: (r[iRepeat] || "").trim(),
  })).filter(c => c.name);

  const totalOmzet = clients.reduce((s, c) => s + c.omzet, 0);
  const done = clients.filter(c => /done/i.test(c.status));
  const upcoming = clients.filter(c => !/done/i.test(c.status));
  const bySource = {};
  clients.forEach(c => { if (c.source) bySource[c.source] = (bySource[c.source] || 0) + 1; });

  const fmt = n => "€" + n.toLocaleString("nl-NL", { maximumFractionDigits: 0 });
  let md = `# Aaroma — Clients overzicht (auto-gegenereerd)\n\n`;
  md += `> Snapshot uit de client-database. Regenereer met \`node build-clients-overview.js\` na wijzigingen.\n\n`;
  md += `**Totaal events:** ${clients.length}  ·  **Totale omzet:** ${fmt(totalOmzet)}  ·  `;
  md += `**Afgerond:** ${done.length}  ·  **Aankomend/in behandeling:** ${upcoming.length}\n\n`;
  md += `**Bronnen:** ${Object.entries(bySource).map(([s, n]) => `${s} (${n})`).join(", ")}\n\n`;

  md += `## Aankomend / in behandeling\n\n`;
  md += `| Naam | Datum | Type | Personen | Omzet | Bron | Status |\n|---|---|---|---|---|---|---|\n`;
  upcoming.forEach(c => {
    md += `| ${c.name} | ${c.date} | ${c.type} | ${c.people} | ${c.omzet ? fmt(c.omzet) : "—"} | ${c.source} | ${c.status} |\n`;
  });

  md += `\n## Afgerond\n\n`;
  md += `| Naam | Datum | Type | Personen | Omzet | Bron | Herhaling |\n|---|---|---|---|---|---|---|\n`;
  done.forEach(c => {
    md += `| ${c.name} | ${c.date} | ${c.type} | ${c.people} | ${c.omzet ? fmt(c.omzet) : "—"} | ${c.source} | ${c.repeat || "—"} |\n`;
  });

  fs.writeFileSync(OUT, md);
  console.log(`✓ Client-overzicht geschreven: ${clients.length} clients, omzet ${fmt(totalOmzet)}`);
  console.log(`  → ${OUT}`);
}

main();
