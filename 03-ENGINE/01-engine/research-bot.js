#!/usr/bin/env node
/**
 * research-bot.js — De Research Scout.
 *
 * Leest jouw onderwerpen (research-topics.json), zoekt per onderwerp recente info,
 * en zet elke bevinding als VOORSTEL in je inbox (captures.json) via de capture-actie.
 *
 * VEILIG ONTWERP: schrijft ALLEEN naar de inbox. Nooit naar domeinen, finance of
 * 01-DATA-data. Jij bent de poort — jij beslist wat je systeem in gaat.
 *
 * STATUS: foundation klaar. Eén stuk moet nog gekozen worden — zie searchTopic().
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import fetch from "node-fetch";

const HOME = process.env.HOME;
const PORT = process.env.PORT || 3000;
const API_URL = process.env.API_URL || `http://localhost:${PORT}`;
const TOPICS_PATH = path.join(HOME, "02-CONTEXT/data/research-topics.json");

const DASH_USER = process.env.DASHBOARD_USER || "aaron";
const DASH_PASS = process.env.DASHBOARD_PASSWORD || "";
const AUTH = DASH_PASS
  ? { Authorization: "Basic " + Buffer.from(`${DASH_USER}:${DASH_PASS}`).toString("base64") }
  : {};

// --- Schrijf een bevinding naar de inbox via de geverifieerde capture-actie ---
async function captureFinding(topic, text, source) {
  const r = await fetch(`${API_URL}/api/actions/capture`, {
    method: "POST",
    headers: { ...AUTH, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: `${text}\n\nBron: ${source}`,
      domain: topic.id,
      type: "research",
    }),
    timeout: 10000,
  });
  if (!r.ok) throw new Error(`capture HTTP ${r.status}`);
  return r.json(); // { ok, verified, message }
}

/**
 * searchTopic — DE ENE KEUZE DIE NOG GEMAAKT MOET WORDEN.
 *
 * Moet teruggeven: [{ text, source }] met recente bevindingen voor dit onderwerp.
 *
 * Opties om dit te wiren (kies er één, bewuste stap):
 *   A) Anthropic web_search server-tool  → vereist SDK-upgrade (huidig: 0.27.3, te oud).
 *      Risico: de Second Brain-bot gebruikt dezelfde SDK. Eerst testen.
 *   B) Een losse zoek-API (bijv. Brave Search, Tavily, SerpAPI) → 1 extra key.
 *   C) OpenAI Responses API met web search → vereist recente openai-SDK.
 *
 * Tot er gekozen is, stopt de bot eerlijk i.p.v. nep-resultaten te verzinnen.
 */
async function searchTopic(topic) {
  throw new Error(
    `Zoekmethode nog niet gekozen voor research-bot (zie searchTopic in research-bot.js). ` +
    `Onderwerp overgeslagen: ${topic.label}`
  );
  // return [{ text: "...", source: "..." }];
}

async function main() {
  let config;
  try {
    config = JSON.parse(fs.readFileSync(TOPICS_PATH, "utf-8"));
  } catch (e) {
    console.error(`❌ Kon research-topics.json niet lezen: ${e.message}`);
    process.exit(1);
  }

  const topics = (config.topics || []).filter((t) => t.active);
  console.log(`🔭 Research Scout — ${topics.length} actieve onderwerpen\n`);

  let added = 0;
  for (const topic of topics) {
    try {
      const findings = await searchTopic(topic);
      for (const f of findings) {
        const res = await captureFinding(topic, f.text, f.source);
        if (res.verified) {
          added++;
          console.log(`  ✅ ${topic.id}: bevinding in inbox`);
        } else {
          console.log(`  ❌ ${topic.id}: niet opgeslagen — ${res.message}`);
        }
      }
    } catch (e) {
      console.log(`  ⏭️  ${topic.id} overgeslagen: ${e.message}`);
    }
  }

  console.log(`\n📥 Klaar. ${added} nieuwe bevinding(en) in je inbox ter review.`);
}

main();
