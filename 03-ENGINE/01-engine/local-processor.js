#!/usr/bin/env node

/**
 * local-processor.js
 *
 * Lokaal model (Ollama) verwerkt recente captures + gesprekken en STELT acties
 * VOOR: taken, opgeschoonde captures, en een korte samenvatting.
 *
 * VEILIG BY DESIGN: dit script schrijft ALLEEN naar local-proposals.json (de
 * voorstellen-lijst). Het raakt je echte data (01-DATA) NOOIT aan. Voorstellen
 * worden pas weggeschreven als jij ze 's ochtends goedkeurt via Telegram
 * (/approve) — en dan via je bestaande geverifieerde acties.
 *
 * Gebruik:  node local-processor.js [--notify]
 * Output:   01-DATA/data/local-proposals.json  (+ Telegram bij --notify)
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import os from "os";

const HOME = os.homedir();
const DATA = path.join(HOME, "Desktop/Aaron-System/01-DATA/data");
const OLLAMA = "http://localhost:11434/api/generate";
const MODEL = process.argv.find((a) => !a.startsWith("--") && a.includes(":")) || "gemma3:4b";
const NOTIFY = process.argv.includes("--notify");

function readJSON(p, fallback) {
  try {
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch {
    return fallback;
  }
}

// ---- gather recent material ----------------------------------------------
const convo = readJSON(path.join(DATA, "conversations/conversation-history.json"), []);
const recentConvo = (Array.isArray(convo) ? convo.slice(-15) : [])
  .map((m) => `${m.role === "user" ? "Aaron" : "Marvin"}: ${String(m.text || m.content || "").replace(/\s+/g, " ").slice(0, 200)}`)
  .join("\n");

const capturesRaw = readJSON(path.join(DATA, "captures.json"), { captures: [] });
const captures = (Array.isArray(capturesRaw) ? capturesRaw : capturesRaw.captures || []).slice(-10);
const captureText = captures
  .map((c) => `- [${c.domain || "?"}/${c.status || "?"}] ${String(c.text || "").replace(/\s+/g, " ").slice(0, 200)}`)
  .join("\n");

const prompt =
  `Je bent Aarons lokale assistent. Hieronder recente gesprekken en captures.\n` +
  `Stel CONCRETE acties voor. Antwoord UITSLUITEND met geldige JSON, geen tekst eromheen:\n` +
  `{\n` +
  `  "summary": "2-3 zinnen samenvatting van wat er recent speelde",\n` +
  `  "proposals": [\n` +
  `    {"type":"task","title":"korte taak","area":"Chef|Content|Health|System|Personal"},\n` +
  `    {"type":"capture","text":"opgeschoonde notitie/idee","domain":"Chef|Content|Health|System|Personal","captureType":"note"}\n` +
  `  ]\n` +
  `}\n` +
  `Regels: max 6 voorstellen. Alleen dingen die Aaron echt noemde of die duidelijk nuttig zijn. ` +
  `Verzin geen feiten. Als er niets nuttigs is, geef een lege proposals-lijst.\n\n` +
  `=== GESPREKKEN ===\n${recentConvo || "(geen)"}\n\n=== CAPTURES ===\n${captureText || "(geen)"}\n`;

// ---- ask the local model ---------------------------------------------------
function extractJSON(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function sendTelegram(text, replyMarkup) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  let chatId;
  try {
    chatId = JSON.parse(fs.readFileSync(path.join(DATA, "telegram-chat-id.json"), "utf-8"));
  } catch {
    return;
  }
  try {
    const body = { chat_id: chatId, text: text.slice(0, 4096) };
    if (replyMarkup) body.reply_markup = replyMarkup;
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    /* stil falen — voorstellen staan al veilig op schijf */
  }
}

async function run() {
  console.log(`🤖 Lokale voorsteller (${MODEL}) — leest recente captures + gesprekken...`);
  let raw = "";
  try {
    const res = await fetch(OLLAMA, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        prompt,
        stream: false,
        options: { num_predict: 700, temperature: 0.2, num_ctx: 8192 },
      }),
    });
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    raw = (await res.json()).response || "";
  } catch (e) {
    console.error(`❌ Ollama-fout: ${e.message}. Start 'ollama serve'.`);
    process.exit(1);
  }

  const parsed = extractJSON(raw) || { summary: raw.slice(0, 300), proposals: [] };
  const proposals = Array.isArray(parsed.proposals) ? parsed.proposals.slice(0, 6) : [];

  // Geef elk voorstel een stabiel id (1..n) + status pending.
  const numbered = proposals.map((p, i) => ({ id: i + 1, status: "pending", ...p }));

  const out = {
    generatedAt: new Date().toISOString(),
    model: MODEL,
    summary: parsed.summary || "(geen samenvatting)",
    proposals: numbered,
  };

  const outPath = path.join(DATA, "local-proposals.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2), "utf-8");
  console.log(`📁 ${numbered.length} voorstellen opgeslagen: ${path.relative(HOME, outPath)}`);

  // ---- morning message ------------------------------------------------------
  let msg = `☀️ Goedemorgen Aaron — voorstellen van je lokale AI\n(${MODEL}, lokaal & gratis)\n\n`;
  msg += `📋 ${out.summary}\n\n`;
  let replyMarkup;
  if (numbered.length === 0) {
    msg += `Geen voorstellen vandaag — niets te doen.`;
  } else {
    msg += `Voorstellen (nog NIET opgeslagen) — tik een knop 👇\n\n`;
    numbered.forEach((p) => {
      if (p.type === "task") msg += `${p.id}. ✅ Taak: ${p.title} [${p.area || "?"}]\n`;
      else if (p.type === "capture") msg += `${p.id}. 📝 Capture: ${String(p.text).slice(0, 80)} [${p.domain || "?"}]\n`;
      else msg += `${p.id}. ${JSON.stringify(p)}\n`;
    });
    const kb = numbered.map((p) => [
      { text: `✅ #${p.id}`, callback_data: `pa:${p.id}` },
      { text: `❌ #${p.id}`, callback_data: `pr:${p.id}` },
    ]);
    kb.push([
      { text: "✅ Alles goedkeuren", callback_data: "pa:all" },
      { text: "❌ Alles afwijzen", callback_data: "pr:all" },
    ]);
    replyMarkup = { inline_keyboard: kb };
  }
  console.log("\n" + msg + "\n");
  if (NOTIFY) await sendTelegram(msg, replyMarkup);
}

run();
