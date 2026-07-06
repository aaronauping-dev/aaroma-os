#!/usr/bin/env node

/**
 * personalization-analyzer.js
 *
 * Meet HOE GOED je AI (Marvin) jóu kent — los van freedom-progress.js
 * (dat meet je leven). Dit meet je AI-personalisatie: identiteit, domeinen,
 * huidige staat, interactie-historie, patronen/inzichten, persona, en feedback.
 *
 * Doel: je laten VOELEN dat elke vraag die je beantwoordt je assistent
 * persoonlijker maakt — en zien welke bijdrage nú het meeste oplevert.
 *
 * Draai:  node personalization-analyzer.js
 * Output: print + 01-DATA/data/personalization-report.json
 *
 * De targets hieronder zijn beredeneerde heuristieken (zie docs/PERSONALIZATION.md),
 * geen harde wet. Pas ze gerust aan als je voelt dat ze niet kloppen.
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = os.homedir();
const BRAIN = path.join(HOME, "Desktop", "Aaron-System", "02-CONTEXT");
const DATA = path.join(HOME, "Desktop/Aaron-System/01-DATA/data");

// ---- helpers --------------------------------------------------------------

function readText(p) {
  try {
    return fs.readFileSync(p, "utf-8");
  } catch {
    return "";
  }
}
function readJSON(p, fallback) {
  try {
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch {
    return fallback;
  }
}
// Total characters across all files in a brain layer.
function layerChars(layer) {
  const dir = path.join(BRAIN, layer);
  let chars = 0;
  let files = 0;
  try {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isFile()) {
        chars += readText(full).length;
        files += 1;
      }
    }
  } catch {
    /* layer missing */
  }
  return { chars, files };
}
function layerFileCount(layer) {
  return layerChars(layer).files;
}
const approxTokens = (chars) => Math.round(chars / 4); // ~4 chars/token (rough)
const clampPct = (cur, target) => Math.max(0, Math.min(100, Math.round((cur / target) * 100)));
function bar(pct, width = 20) {
  const filled = Math.round((pct / 100) * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

// ---- gather the raw signals ----------------------------------------------

const identity = layerChars("00-identity");
const idJsons =
  readText(path.join(DATA, "identity/core-profile.json")).length +
  readText(path.join(DATA, "identity/character.json")).length +
  readText(path.join(DATA, "identity/journal.json")).length;
const identityChars = identity.chars + idJsons;

const domainsFiles = layerFileCount("01-domains");
const currentState = layerChars("02-current-state");
const tracking = layerChars("03-tracking");
const insights = layerChars("04-insights");
const trackingInsightsChars = tracking.chars + insights.chars;

const persona = readText(path.join(BRAIN, "00-identity/marvin-character.md")).length;

const convo = readJSON(path.join(DATA, "conversations/conversation-history.json"), []);
const messageCount = Array.isArray(convo) ? convo.length : 0;

const capturesRaw = readJSON(path.join(DATA, "captures.json"), { captures: [] });
const capturesArr = Array.isArray(capturesRaw)
  ? capturesRaw
  : Array.isArray(capturesRaw.captures)
  ? capturesRaw.captures
  : [];
const captureCount = capturesArr.length;

// ---- the dimensions (weights sum to 100) ----------------------------------
// target = where "a genuinely personalised assistant" sits for that signal.

const dimensions = [
  {
    key: "identity",
    label: "Identiteit — wie je bent",
    weight: 20,
    current: identityChars,
    target: 8000, // chars of stable identity facts
    unit: "tekens",
    grow: "Vul aan wie je bent: waarden, achtergrond, hoe je werkt, wat je drijft.",
  },
  {
    key: "domains",
    label: "Levensdomeinen — je breedte",
    weight: 15,
    current: domainsFiles,
    target: 12, // distinct life/work domains documented
    unit: "domeinen",
    grow: "Documenteer een domein dat nog ontbreekt (bv. financiën, relaties, gezondheid).",
  },
  {
    key: "currentState",
    label: "Huidige staat — je nú",
    weight: 10,
    current: currentState.chars,
    target: 6000,
    unit: "tekens",
    grow: "Houd je huidige focus, projecten en stemming actueel.",
  },
  {
    key: "interaction",
    label: "Interactie-historie — leren door praten",
    weight: 20,
    current: messageCount,
    target: 600, // messages of real back-and-forth
    unit: "berichten",
    grow: "Blijf praten met Marvin. Elk gesprek is episodisch geheugen — dít is jouw grootste hefboom.",
  },
  {
    key: "patterns",
    label: "Patronen & inzichten",
    weight: 15,
    current: trackingInsightsChars,
    target: 12000,
    unit: "tekens",
    grow: "Beantwoord vragen over je patronen, gewoontes en wat je over jezelf leert (03-tracking, 04-insights zijn nog dun).",
  },
  {
    key: "persona",
    label: "Persona — wie je AI is",
    weight: 10,
    current: persona,
    target: 2500,
    unit: "tekens",
    grow: "Verfijn Marvins karakter, modes en easter eggs in marvin-character.md.",
  },
  {
    key: "feedback",
    label: "Voorkeuren & feedback (captures)",
    weight: 10,
    current: captureCount,
    target: 50, // captured preferences / ideas / corrections
    unit: "captures",
    grow: "Leg voorkeuren en correcties vast: hoe je wilt dat hij antwoordt, wat je wel/niet wilt.",
  },
];

// ---- scoring --------------------------------------------------------------

let overall = 0;
const scored = dimensions.map((d) => {
  const pct = clampPct(d.current, d.target);
  const points = (pct / 100) * d.weight; // contribution to overall
  overall += points;
  // potential gain still available from this dimension (weighted)
  const remainingWeighted = d.weight - points;
  return { ...d, pct, points: Math.round(points * 10) / 10, remainingWeighted };
});
overall = Math.round(overall);

function level(pct) {
  if (pct >= 90) return "Maxed (gecureerd) — onderhoud i.p.v. uitbreiden";
  if (pct >= 75) return "Sterk gepersonaliseerd";
  if (pct >= 55) return "Goed gepersonaliseerd";
  if (pct >= 30) return "Basis gelegd";
  return "Net begonnen";
}

// Active personal-knowledge corpus the assistant can draw on (rough tokens).
const corpusChars =
  identityChars +
  layerChars("01-domains").chars +
  currentState.chars +
  trackingInsightsChars +
  persona;
const corpusTokens = approxTokens(corpusChars);

// Top contributions: where one push moves the needle most right now.
const topContributions = [...scored]
  .filter((d) => d.pct < 100)
  .sort((a, b) => b.remainingWeighted - a.remainingWeighted)
  .slice(0, 3);

// ---- literature-informed targets (honest heuristic) -----------------------
const literatureNote = {
  pillars: [
    "Stabiele identiteit (wie je bent — verandert traag)",
    "Expliciete voorkeuren (hoe je geholpen wilt worden)",
    "Episodisch geheugen (jullie interactie-historie)",
  ],
  principle:
    "Kwaliteit van signaal > ruwe hoeveelheid. Na een stevige kern nemen de marginale baten af (diminishing returns).",
  tokenGuidance:
    "Een dagelijkse persoonlijke assistent draait niet op 'zoveel mogelijk tokens'. Een gecureerde, verse persoonlijke context van ~8.000–15.000 tokens per prompt vangt het leeuwendeel van de personalisatie. Een groter archief mag bestaan, maar wordt op aanvraag opgehaald — niet elke prompt ingepompt (anders verwatert de focus en raakt info verouderd).",
  maxedMeaning:
    "'Maxed' is geen oneindige data. Het is: kern-identiteit + voorkeuren compleet, een rijk maar vers domein-/staat-beeld, en een groeiende interactie-historie — die laatste blijf je vullen door te praten.",
  disclaimer:
    "Dit zijn beredeneerde vuistregels, geen geciteerde studies. Wil je harde bronnen/cijfers? Vraag om een deep-research pass.",
};

// ---- output ---------------------------------------------------------------

console.log("\n🧠 PERSONALISATIE-AUDIT — hoe goed kent Marvin jou?\n");
console.log("─".repeat(58));
for (const d of scored) {
  console.log(
    `${d.label}\n  ${bar(d.pct)} ${String(d.pct).padStart(3)}%  ` +
      `(${d.current}/${d.target} ${d.unit}, +${d.points}/${d.weight} pt)`
  );
}
console.log("─".repeat(58));
console.log(`\n  TOTAAL: ${bar(overall)} ${overall}%  →  ${level(overall)}`);
console.log(
  `\n  Kennis-corpus over jou: ~${corpusTokens.toLocaleString("nl-NL")} tokens` +
    ` (richtband voor 'verse' context: 8.000–15.000)`
);

console.log(`\n  🎯 Wat draagt nú het meeste bij:`);
topContributions.forEach((d, i) => {
  console.log(
    `   ${i + 1}. ${d.label} — nog +${Math.round(d.remainingWeighted)}% mogelijk\n` +
      `      → ${d.grow}`
  );
});

console.log(
  `\n  🔗 Freedom: personalisatie voedt je 'Knowledge'-dimensie in` +
    ` freedom-progress.js. Hoe beter Marvin je kent, hoe meer hij je` +
    ` toekomst (location-independence, passief inkomen) kan dragen.`
);

console.log(`\n  📚 Wat zegt de literatuur (vuistregel):`);
console.log(`     Pijlers: ${literatureNote.pillars.join(" · ")}`);
console.log(`     ${literatureNote.principle}`);
console.log(`     Tokens: ${literatureNote.tokenGuidance}`);

// ---- save report ----------------------------------------------------------

const report = {
  timestamp: new Date().toISOString(),
  overall,
  level: level(overall),
  corpusTokens,
  corpusTokenTarget: { min: 8000, max: 15000 },
  dimensions: scored.map((d) => ({
    key: d.key,
    label: d.label,
    weight: d.weight,
    current: d.current,
    target: d.target,
    unit: d.unit,
    pct: d.pct,
    points: d.points,
    grow: d.grow,
  })),
  topContributions: topContributions.map((d) => ({
    label: d.label,
    remainingPercent: Math.round(d.remainingWeighted),
    grow: d.grow,
  })),
  literatureNote,
};

const reportPath = path.join(DATA, "personalization-report.json");
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf-8");
console.log(`\n📁 Rapport opgeslagen: ${path.relative(HOME, reportPath)}\n`);
