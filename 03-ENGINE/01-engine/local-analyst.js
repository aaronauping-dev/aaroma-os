#!/usr/bin/env node

/**
 * local-analyst.js
 *
 * Laat een LOKAAL model (Ollama: gemma3 / mistral / qwen3) een map scannen en
 * analyseren. Volledig offline, gratis — geen cloud-API, geen sleutel, geen geld.
 *
 * Dit is de eerste stap van "langzaam lokaal worden": het routinewerk (scannen,
 * samenvatten, eerste indruk) doet een gratis lokaal model. De dure cloud bewaar
 * je voor als je echt meer nodig hebt.
 *
 * Gebruik:
 *   node local-analyst.js                         # scant ~/02-CONTEXT met gemma3:4b
 *   node local-analyst.js <map> <model>           # eigen map + model
 *   node local-analyst.js ~/02-CONTEXT mistral:7b
 *
 * Output: print + schrijft 01-DATA/data/local-scan-report.md
 *
 * Vereist: Ollama draait (http://localhost:11434). Start met: ollama serve
 */

import "dotenv/config"; // laadt .env (TELEGRAM_BOT_TOKEN) — nodig bij launchd-run
import fs from "fs";
import path from "path";
import os from "os";

const HOME = os.homedir();
const OLLAMA = "http://localhost:11434/api/generate";

// ---- args -----------------------------------------------------------------
// node local-analyst.js [map] [model] [--notify]
const rawArgs = process.argv.slice(2);
const NOTIFY = rawArgs.includes("--notify"); // stuur resultaat naar Telegram
const positional = rawArgs.filter((a) => !a.startsWith("--"));
const targetDir = positional[0]
  ? positional[0].replace(/^~/, HOME)
  : path.join(HOME, "Desktop", "Aaron-System", "02-CONTEXT");
const model = positional[1] || "gemma3:4b";

const MAX_FILES = 80; // bestanden met inhoud-fragment
const EXCERPT = 600; // tekens per bestand
const MAX_PROMPT_CHARS = 40000; // ~10k tokens content; past ruim in num_ctx 32768
const NUM_CTX = 32768; // Ollama's context-venster; default is ~2-4k → moet hoger

// ---- gather a compact view of the folder ----------------------------------
function walk(dir, depth = 0, acc = []) {
  if (depth > 3 || acc.length >= MAX_FILES) return acc;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    if (acc.length >= MAX_FILES) break;
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      walk(full, depth + 1, acc);
    } else if (/\.(md|json|txt)$/i.test(e.name)) {
      acc.push(full);
    }
  }
  return acc;
}

// Volledige structuur-kaart: ELK bestand (naam, leeftijd, grootte) — geen inhoud,
// dus goedkoop. Zo heeft het model de hele ICM-structuur "in gedachten".
function fullTree(dir, depth = 0, acc = []) {
  if (depth > 4 || acc.length >= 300) return acc;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    if (acc.length >= 300) break;
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      fullTree(full, depth + 1, acc);
    } else {
      try {
        const st = fs.statSync(full);
        const d = Math.floor((Date.now() - st.mtimeMs) / 86400000);
        acc.push(`${path.relative(targetDir, full)}  (${d}d, ${Math.round(st.size / 1024)}kb)`);
      } catch {
        /* skip */
      }
    }
  }
  return acc;
}

const files = walk(targetDir);
const tree = fullTree(targetDir);
const today = new Date().toISOString().slice(0, 10);

// Gespreksgeschiedenis (recent) — zodat het model de historie meeneemt.
let historyBlock = "";
try {
  const convo = JSON.parse(
    fs.readFileSync(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/conversations/conversation-history.json"), "utf-8")
  );
  if (Array.isArray(convo) && convo.length) {
    const recent = convo
      .slice(-20)
      .map((m) => `${m.role === "user" ? "Aaron" : "Marvin"}: ${String(m.text || m.content || "").replace(/\s+/g, " ").slice(0, 120)}`)
      .join("\n");
    historyBlock = `\n=== RECENTE GESPREKSHISTORIE (laatste ${Math.min(20, convo.length)} van ${convo.length}) ===\n${recent}\n`;
  }
} catch {
  /* geen historie */
}

let context = `MAP: ${targetDir}\nVANDAAG: ${today}\nTOTAAL BESTANDEN: ${tree.length}\n\n`;
context += `=== VOLLEDIGE STRUCTUUR (alle bestanden) ===\n${tree.join("\n")}\n\n`;
context += historyBlock;
context += `\n=== INHOUD-FRAGMENTEN ===\n`;
for (const f of files) {
  if (context.length >= MAX_PROMPT_CHARS) break;
  const rel = path.relative(targetDir, f);
  let excerpt = "";
  let ageDays = "?";
  try {
    excerpt = fs.readFileSync(f, "utf-8").replace(/\s+/g, " ").slice(0, EXCERPT);
    const st = fs.statSync(f);
    ageDays = Math.floor((Date.now() - st.mtimeMs) / 86400000);
  } catch {
    /* skip */
  }
  context += `### ${rel} (gewijzigd: ${ageDays}d geleden)\n${excerpt}\n\n`;
}
context = context.slice(0, MAX_PROMPT_CHARS);

const prompt =
  `Je bent een scherpe lokale analist voor Aarons persoonlijke AI-systeem.\n\n` +
  `ARCHITECTUUR (zodat je niet de verkeerde dingen flagt):\n` +
  `- Deze map (~/02-CONTEXT) is de CONTEXT-laag: identiteit, domeinen, concepten. ` +
  `Het HOORT conceptueel te zijn — flag dus NIET "te weinig code/implementatie".\n` +
  `- De echte implementatie (code, bots, N8N) leeft elders in 03-ENGINE/ en docs/.\n` +
  `- Bij elk bestand staat hoe lang geleden het gewijzigd is; gebruik dat voor "verouderd".\n` +
  `- Je krijgt de VOLLEDIGE structuur (alle bestanden), de recente gesprekshistorie, en inhoud-fragmenten. Neem het geheel mee.\n\n` +
  `Geef in het Nederlands, bondig en CONCREET (geen algemeenheden):\n` +
  `1. Eén zin: wat is de staat van dit systeem?\n` +
  `2. Max 3 concrete verbeteringen die Aaron VANDAAG kan doen — elk gekoppeld aan een ` +
  `specifiek bestand uit de scan (noem de bestandsnaam).\n` +
  `3. Dé ene belangrijkste volgende actie.\n\n` +
  `Verzin niets dat niet in de scan staat. Wees specifiek, niet vaag.\n\n` +
  `=== SCAN ===\n${context}`;

// ---- ask the local model ---------------------------------------------------
async function run() {
  console.log(`\n🔍 Lokale analyse van: ${targetDir}`);
  console.log(`🤖 Model: ${model} (lokaal, offline, gratis)`);
  console.log(`📄 ${files.length} bestanden gescand. Even denken...\n`);

  let res;
  try {
    res = await fetch(OLLAMA, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: { num_predict: 900, temperature: 0.3, num_ctx: NUM_CTX },
      }),
    });
  } catch (e) {
    console.error(
      `❌ Kon Ollama niet bereiken op ${OLLAMA}.\n` +
        `   Start het met:  ollama serve   (of open de Ollama-app)\n   Fout: ${e.message}\n`
    );
    process.exit(1);
  }

  if (!res.ok) {
    console.error(`❌ Ollama gaf HTTP ${res.status}. Bestaat het model "${model}"? (ollama list)\n`);
    process.exit(1);
  }

  const data = await res.json();
  const analysis = (data.response || "").trim();
  console.log(analysis);

  // ---- save report ----------------------------------------------------------
  const reportPath = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/local-scan-report.md");
  const stamp = new Date().toISOString();
  const report =
    `# Lokale scan-analyse\n\n` +
    `- **Datum:** ${stamp}\n- **Map:** ${targetDir}\n- **Model:** ${model} (lokaal)\n` +
    `- **Bestanden gescand:** ${files.length}\n\n---\n\n${analysis}\n`;
  try {
    fs.writeFileSync(reportPath, report, "utf-8");
    console.log(`\n📁 Rapport opgeslagen: ${path.relative(HOME, reportPath)}\n`);
  } catch (e) {
    console.warn(`\n⚠️  Kon rapport niet opslaan: ${e.message}\n`);
  }

  // ---- optioneel: ochtend-overzicht naar Telegram --------------------------
  if (NOTIFY) {
    await sendTelegram(
      `☀️ Goedemorgen Aaron — lokale ochtend-scan\n` +
        `(${model}, lokaal & gratis · ${files.length} bestanden)\n\n${analysis}`
    );
  }
}

// Stuur een bericht naar Aarons Telegram (gratis, via de bot-token uit .env).
async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("⚠️  Telegram overgeslagen: TELEGRAM_BOT_TOKEN ontbreekt in .env");
    return;
  }
  let chatId;
  try {
    chatId = JSON.parse(
      fs.readFileSync(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/telegram-chat-id.json"), "utf-8")
    );
  } catch {
    console.warn("⚠️  Telegram overgeslagen: chat-id niet gevonden");
    return;
  }
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4096) }),
    });
    if (!r.ok) console.warn(`⚠️  Telegram HTTP ${r.status}`);
    else console.log("📨 Ochtend-overzicht naar Telegram verstuurd.");
  } catch (e) {
    console.warn(`⚠️  Telegram fout: ${e.message}`);
  }
}

run();
