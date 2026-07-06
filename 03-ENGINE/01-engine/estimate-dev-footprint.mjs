/**
 * estimate-dev-footprint.mjs
 *
 * De Telegram-bot-tracker meet alleen Marvin. Het échte bouwwerk aan het systeem
 * gebeurde in Claude Code-sessies (Opus) — die staan in de transcripts onder
 * ~/.claude/projects/-Users-YOURNAME-Desktop-Aaron-System/*.jsonl en bevatten ECHTE
 * token-tellingen. Dit script telt ze op: per dag sessies, tokens, CO₂, kosten —
 * en markeert de dagen die NIET in de bot-tracker staan ("lege dagen").
 */

import fs from "fs";
import path from "path";
import os from "os";
import { estimateFootprint } from "./footprint-factors.js";

const HOME = process.env.HOME || os.homedir();
const TRANSCRIPT_DIR = path.join(HOME, ".claude/projects/-Users-YOURNAME-Desktop-Aaron-System");
const DATA_DIR = path.join(HOME, "Desktop/Aaron-System/01-DATA/data");

// Jouw eigen factoren (uit ai-usage-tracker.js / bot): CO₂ g per 1k tokens + prijs $/token.
const MODEL = {
  opus:   { carbon: 0.022, in: 15 / 1e6, out: 75 / 1e6 },
  sonnet: { carbon: 0.014, in: 3 / 1e6,  out: 15 / 1e6 },
  haiku:  { carbon: 0.0075, in: 0.80 / 1e6, out: 4 / 1e6 },
};
function modelKey(name = "") {
  if (name.includes("sonnet")) return "sonnet";
  if (name.includes("haiku")) return "haiku";
  return "opus"; // hoofdmodel van Claude Code
}

// Verzamel alle transcript-bestanden (hoofdsessies + subagents/workflows).
function allJsonl(dir) {
  let out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(allJsonl(p));
    else if (e.name.endsWith(".jsonl")) out.push(p);
  }
  return out;
}

const byDay = {}; // dag -> { sessions:Set, turns, gen, processed, carbon, cost }
function bump(day) {
  return (byDay[day] = byDay[day] || { sessions: new Set(), turns: 0, gen: 0, processed: 0, carbon: 0, cost: 0 });
}

const files = allJsonl(TRANSCRIPT_DIR);
let totalTurns = 0;

for (const file of files) {
  let lines;
  try { lines = fs.readFileSync(file, "utf-8").split("\n"); } catch { continue; }
  for (const line of lines) {
    if (!line.trim()) continue;
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (o.type !== "assistant" || !o.message || !o.message.usage) continue;
    const u = o.message.usage;
    const day = (o.timestamp || "").slice(0, 10);
    if (!day) continue;
    const m = MODEL[modelKey(o.message.model)];

    const input = u.input_tokens || 0;
    const output = u.output_tokens || 0;
    const cacheW = u.cache_creation_input_tokens || 0;
    const cacheR = u.cache_read_input_tokens || 0;
    const gen = input + output;                     // "verse" generatie (vergelijkbaar met bot-tracker)
    const processed = input + output + cacheW + cacheR; // alle verwerkte tokens (echte compute)

    // CO₂ op generatie-tokens (input+output), via de gedeelde pessimistische
    // methodiek (footprint-factors.js) — zelfde maat als de bot-cijfers.
    const carbon = estimateFootprint(gen).carbonG;
    const cost = input * m.in + cacheW * (m.in * 1.25) + cacheR * (m.in * 0.1) + output * m.out;

    const d = bump(day);
    d.sessions.add(o.sessionId || file);
    d.turns += 1;
    d.gen += gen;
    d.processed += processed;
    d.carbon += carbon;
    d.cost += cost;
    totalTurns += 1;
  }
}

// Welke dagen kent de bot-tracker (Marvin)? Die tellen NIET als "leeg".
const botDays = new Set();
for (const f of fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR) : []) {
  if (!/^ai-usage-.*\.json$/.test(f)) continue;
  try {
    const j = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf-8"));
    for (const s of j.sessions || []) if (s.timestamp) botDays.add(s.timestamp.slice(0, 10));
  } catch { /* skip */ }
}

const days = Object.keys(byDay).sort();
let T = { sessions: 0, turns: 0, gen: 0, processed: 0, carbon: 0, cost: 0 };
let emptyCarbon = 0, emptyDays = 0, emptySessions = 0;

console.log("DAG        sess turns   gen-tokens   tokens(+cache)   CO2(g)   kosten   bot?");
console.log("────────────────────────────────────────────────────────────────────────────");
for (const day of days) {
  const d = byDay[day];
  const inBot = botDays.has(day);
  T.sessions += d.sessions.size; T.turns += d.turns; T.gen += d.gen; T.processed += d.processed; T.carbon += d.carbon; T.cost += d.cost;
  if (!inBot) { emptyCarbon += d.carbon; emptyDays += 1; emptySessions += d.sessions.size; }
  console.log(
    `${day}  ${String(d.sessions.size).padStart(3)} ${String(d.turns).padStart(5)}  ${String(d.gen).padStart(11)}  ${String(d.processed).padStart(13)}  ${d.carbon.toFixed(2).padStart(7)}  $${d.cost.toFixed(2).padStart(6)}  ${inBot ? "✓" : "—(leeg)"}`
  );
}
console.log("────────────────────────────────────────────────────────────────────────────");
console.log(`TOTAAL     ${String(T.sessions).padStart(3)} ${String(T.turns).padStart(5)}  ${String(T.gen).padStart(11)}  ${String(T.processed).padStart(13)}  ${T.carbon.toFixed(2).padStart(7)}  $${T.cost.toFixed(2).padStart(6)}`);
console.log("");
console.log(`Transcript-bestanden gelezen: ${files.length}`);
console.log(`Dagen gewerkt aan het systeem (Claude Code): ${days.length}`);
console.log(`Daarvan NIET in je bot-tracker ("lege dagen"): ${emptyDays}  ·  ~${emptySessions} sessies  ·  ${emptyCarbon.toFixed(2)} g CO₂`);
console.log("");
console.log(`Echte CO₂ van het bouwen: ${T.carbon.toFixed(2)} g  (=${(T.carbon/1000).toFixed(4)} kg)`);
console.log(`Echte kosten van het bouwen: $${T.cost.toFixed(2)}`);
console.log(`Ter vergelijking — auto: ~${Math.round(T.carbon/0.12)} m rijden.`);

// Schrijf een korte samenvatting weg zodat de bot/dashboard het goedkoop kan tonen.
const summary = {
  generatedAt: new Date().toISOString(),
  source: "Claude Code transcripts (~/.claude/projects)",
  daysWorked: days.length,
  totalSessions: T.sessions,
  totalTurns: T.turns,
  genTokens: T.gen,
  carbonG: Math.round(T.carbon * 100) / 100,
  costUSD: Math.round(T.cost * 100) / 100,
  emptyDays,
  emptySessions,
  emptyCarbonG: Math.round(emptyCarbon * 100) / 100,
  perDay: days.map((day) => ({
    day,
    sessions: byDay[day].sessions.size,
    turns: byDay[day].turns,
    genTokens: byDay[day].gen,
    carbonG: Math.round(byDay[day].carbon * 100) / 100,
    inBotLog: botDays.has(day),
  })),
};
fs.writeFileSync(path.join(DATA_DIR, "dev-footprint.json"), JSON.stringify(summary, null, 2));
console.log(`\nSamenvatting weggeschreven: 01-DATA/data/dev-footprint.json`);
