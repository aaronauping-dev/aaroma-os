/**
 * backfill-bot-sessions.mjs  (eenmalig)
 *
 * Rond 3–4 juni brak de link van de AI-tracker (overstap naar maandbestanden).
 * Marvin antwoordde wél, maar ~22 interacties werden niet gelogd. Uit
 * conversation-history.json blijkt: 3 jun +6, 4 jun +9, 9 jun +7.
 *
 * Dit script schrijft die 22 als GESCHATTE sessies bij in ai-usage-2026-06.json
 * (duidelijk gelabeld estimated:true), met de gemiddelden van je echte gemeten
 * sessies. Maakt eerst een backup en draait niet twee keer.
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const FILE = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/ai-usage-2026-06.json");

const GAPS = { "2026-06-03": 6, "2026-06-04": 9, "2026-06-09": 7 };

const data = JSON.parse(fs.readFileSync(FILE, "utf-8"));
const sessions = data.sessions || [];

if (sessions.some((s) => s.metadata && s.metadata.estimated)) {
  console.log("Backfill al uitgevoerd (estimated-sessies aanwezig) — geen actie.");
  process.exit(0);
}

// Backup
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
fs.writeFileSync(FILE.replace(/\.json$/, `.pre-backfill-${stamp}.json`), JSON.stringify(data, null, 2));

// Gemiddelden uit de echte (gemeten) sessies
const measured = sessions.filter((s) => !(s.metadata && s.metadata.estimated));
const n = measured.length || 1;
const avg = (f) => measured.reduce((a, s) => a + f(s), 0) / n;
const A = {
  duration: avg((s) => s.duration_seconds || 0),
  inTok: avg((s) => s.input_tokens || 0),
  outTok: avg((s) => s.output_tokens || 0),
  totTok: avg((s) => s.total_tokens || 0),
  costIn: avg((s) => s.cost?.input || 0),
  costOut: avg((s) => s.cost?.output || 0),
  costTot: avg((s) => s.cost?.total || 0),
  enApi: avg((s) => s.energy?.api_wh || 0),
  enDev: avg((s) => s.energy?.device_wh || 0),
  enTot: avg((s) => s.energy?.total_wh || 0),
  coApi: avg((s) => s.carbon?.api_baseline_g || 0),
  coGrid: avg((s) => s.carbon?.local_grid_g || 0),
  coTot: avg((s) => s.carbon?.total_g || 0),
};

const r = (x, d = 5) => Math.round(x * 10 ** d) / 10 ** d;
let added = 0;
for (const [day, count] of Object.entries(GAPS)) {
  for (let i = 0; i < count; i++) {
    const ts = `${day}T${String(10 + i).padStart(2, "0")}:00:00.000Z`;
    sessions.push({
      timestamp: ts,
      duration_seconds: Math.round(A.duration),
      model: "haiku",
      input_tokens: Math.round(A.inTok),
      output_tokens: Math.round(A.outTok),
      total_tokens: Math.round(A.totTok),
      location: "home",
      cost: { input: r(A.costIn), output: r(A.costOut), total: r(A.costTot) },
      energy: { api_wh: r(A.enApi), device_wh: r(A.enDev), total_wh: r(A.enTot) },
      carbon: { api_baseline_g: r(A.coApi), local_grid_g: r(A.coGrid), total_g: r(A.coTot) },
      metadata: {
        agent: "telegram_bot",
        command: "(geschat — backfill uit conversation-history)",
        success: true,
        estimated: true,
        source: "backfill-conversation-history-2026-06-11",
      },
    });
    added++;
  }
}

// Totals + by_model + by_location herberekenen uit ALLE sessies
const totals = { sessions: sessions.length, tokens: 0, cost: 0, carbon_g: 0, energy_wh: 0, duration_seconds: 0 };
const byModel = {}, byLoc = {};
for (const s of sessions) {
  totals.tokens += s.total_tokens || 0;
  totals.cost += s.cost?.total || 0;
  totals.carbon_g += s.carbon?.total_g || 0;
  totals.energy_wh += s.energy?.total_wh || 0;
  totals.duration_seconds += s.duration_seconds || 0;
  const m = s.model || "haiku";
  byModel[m] = byModel[m] || { sessions: 0, tokens: 0, cost: 0, carbon_g: 0 };
  byModel[m].sessions++; byModel[m].tokens += s.total_tokens || 0; byModel[m].cost += s.cost?.total || 0; byModel[m].carbon_g += s.carbon?.total_g || 0;
  const l = s.location || "home";
  byLoc[l] = byLoc[l] || { sessions: 0, tokens: 0, cost: 0, carbon_g: 0 };
  byLoc[l].sessions++; byLoc[l].tokens += s.total_tokens || 0; byLoc[l].cost += s.cost?.total || 0; byLoc[l].carbon_g += s.carbon?.total_g || 0;
}
totals.cost = r(totals.cost, 4); totals.carbon_g = r(totals.carbon_g, 4); totals.energy_wh = r(totals.energy_wh, 4);

data.sessions = sessions;
data.totals = totals;
data.by_model = byModel;
data.by_location = byLoc;
data.last_updated = new Date().toISOString();
data.backfill_note = "22 sessies (3/4/9 jun) geschat bijgeschreven; tracker-link was toen verbroken. estimated:true.";

fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
console.log(`✓ ${added} geschatte sessies bijgeschreven. Totaal nu: ${sessions.length} sessies.`);
console.log(`  Tokens: ${totals.tokens.toLocaleString()} · CO₂: ${totals.carbon_g} g · kosten: $${totals.cost}`);
