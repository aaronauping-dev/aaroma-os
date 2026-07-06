#!/usr/bin/env node

/**
 * reminder-service.js
 *
 * Controleert notifications.json elke minuut
 * Stuurt Telegram reminders op de juiste tijd
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import os from "os";
import fetch from "node-fetch";
import { execSync } from "child_process";
import { sendEmail } from "./email-service.js";
import { buildHygieneTipMessage } from "./hygiene-tip.js";
import { errorMessage } from "./secret-utils.js";

const HOME = process.env.HOME || os.homedir();
const NOTIFICATIONS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/notifications.json");
const CHAT_ID_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/telegram-chat-id.json");
const USER_STATS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/user-stats.json");
const AI_USAGE_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/ai-usage-stats.json");
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || "";
const CHECK_INTERVAL = 60 * 1000; // Check elke 60 seconden
const CAPTURES_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/captures.json");
const TASKS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/tasks.json");

// Dagelijks duwtje: hoeveel projecten staan er in de Inbox om te ordenen?
// Geeft null terug als er niets te ordenen valt (dan sturen we niets).
function buildInboxMessage() {
  const data = loadJSON(TASKS_PATH);
  const tasks = (data && Array.isArray(data.tasks)) ? data.tasks : [];
  const inbox = tasks.filter((t) => t.status === "Inbox");
  if (!inbox.length) return null;
  const sample = inbox.slice(0, 3).map((t) => `• #${t.no} ${t.title}`).join("\n");
  return `📥 <b>Inbox opruimen</b>\n\nJe hebt ${inbox.length} ${inbox.length === 1 ? "project" : "projecten"} in de Inbox om te ordenen.\n\n${sample}${inbox.length > 3 ? `\n…en ${inbox.length - 3} meer` : ""}\n\nTik /inbox om ze te zien, dan /move <nr> <status> per stuk. Eén tegelijk is genoeg.`;
}

// Lokale datum als YYYY-MM-DD (zelfde formaat als de bot /werkdag /leefdag schrijft).
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Het soort dag dat Aaron vanochtend koos: "werk" | "leef" | null (nog niet gezegd).
const DAY_STATE_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/day-state.json");
function getDayType() {
  const s = loadJSON(DAY_STATE_PATH);
  if (!s || s.date !== todayStr()) return null;
  return s.type || null;
}

// Onthoudt per dag welke momenten al verstuurd zijn. Zo halen we na slaap een
// gemist moment in zónder iets dubbel te sturen, ook na een herstart.
const STATE_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/reminder-state.json");
function saveState(s) {
  try { fs.writeFileSync(STATE_PATH, JSON.stringify(s, null, 2)); } catch { /* niet kritisch */ }
}

function stripHtml(text) {
  return String(text || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

// 🌅 Moment 1 — Ochtend-brief: dag-type vraag + focus + inbox, kort.
function buildMorningBrief() {
  const data = loadJSON(TASKS_PATH);
  const tasks = (data && Array.isArray(data.tasks)) ? data.tasks : [];
  const active = tasks.filter((t) => t.status === "Active");
  const inboxCount = tasks.filter((t) => t.status === "Inbox").length;

  let msg = `🌅 <b>Goedemorgen, Aaron.</b>\n\n`;
  msg += `Is het een werkdag of leefdag?\n→ /werkdag of /leefdag\n\n`;
  msg += `🎯 Je ene ding vandaag?`;
  if (active.length) msg += `\n   Suggestie: #${active[0].no} ${active[0].title}`;
  if (inboxCount) msg += `\n\n📥 ${inboxCount} in je Inbox om te ordenen (/inbox)`;
  return msg;
}

async function emailMissedMorningBrief(reminder, lateMs) {
  const lateHours = Math.round(lateMs / 36e5);
  const message = buildMorningBrief();
  const note = `Deze ochtendbrief is per e-mail ingehaald omdat de laptop/service niet draaide om ${reminder.time}.`;
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif;color:#1d1d1f;max-width:620px;line-height:1.45">
  <p style="color:#6e6e73;font-size:13px;margin-bottom:18px">${note}</p>
  ${message.replace(/\n/g, "<br>")}
  <p style="color:#6e6e73;font-size:13px;margin-top:18px">Ingehaald: ongeveer ${lateHours} uur later.</p>
</div>`;

  return await sendEmail({
    subject: `Ochtendbrief gemist — ${new Date().toLocaleDateString("nl-NL")}`,
    text: `${note}\n\n${stripHtml(message)}\n\nIngehaald: ongeveer ${lateHours} uur later.`,
    html,
  });
}

// 🌙 Moment 4 — Avond-reflectie: capture-prompt + korte audit-essentie.
function buildEveningReflection() {
  let msg = `🌙 <b>Avond, Aaron.</b>\n\n`;
  msg += `Wat heb je vandaag geleerd of gedaan?\nStuur een voice note — ik leg het vast.\n`;

  const audit = loadJSON(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/organization-audit-report.json"));
  const s = audit && audit.scores;
  if (s) {
    const parts = [];
    if (s.organization != null) parts.push(`organisatie ${s.organization}%`);
    if (s.completeness != null) parts.push(`compleet ${s.completeness}%`);
    if (parts.length) msg += `\n📊 Systeem: ${parts.join(" · ")}`;
  }
  return msg;
}

let lastSentTime = null;
let lastDailySummaryTime = null;

function loadJSON(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch (e) {
    console.warn(`⚠️  Could not load ${path.basename(filePath)}`);
  }
  return null;
}

function getChatId() {
  try {
    const data = loadJSON(CHAT_ID_PATH);
    return String(data).trim() || "";
  } catch {
    return "";
  }
}

async function sendTelegram(chatId, text, options = {}) {
  if (!BOT_TOKEN || !chatId) return;

  try {
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        disable_web_page_preview: true,
        parse_mode: options.parse_mode || "HTML",
      }),
    });
  } catch (error) {
    console.error(`❌ Telegram send failed: ${errorMessage(error)}`);
  }
}

async function generateDailySummaryWithClaude(data) {
  if (!ANTHROPIC_API_KEY) {
    console.warn("[summary] ⚠️  ANTHROPIC_API_KEY not set, skipping Claude summary");
    return null;
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5",
        max_tokens: 400,
        messages: [
          {
            role: "user",
            content: `Je bent Aaron's persoonlijke assistent. Schrijf een warm, intiem verhaal van wat Aaron vandaag heeft bereikt en geleerd. Focus ALLEEN op:
- Wat hij heeft gecaptured/ingevoerd (zijn ideeën, notities, taken)
- Hoe hij zich voelde (mood, energy, focus)
- Wat hij heeft geleerd of ontdekt
- Patronen in zijn dag

NEGEER volledig:
- Technische audit info (security, backups, system scores)
- AI token/cost metrics
- System organization

Schrijf in het Nederlands, max 150 woorden, als een warm dagboek-achtig verhaal. Begin met "Vandaag..." Zorg dat het voelt als een vriendelijke observatie van zijn dag, niet technisch.

Hier zijn zijn activiteiten:
${JSON.stringify({
  captures: data.captures,
  activities: data.activities,
}, null, 2)}`,
          },
        ],
      }),
    });

    const result = await response.json();
    if (result.content && result.content[0]) {
      return result.content[0].text;
    }
  } catch (err) {
    console.warn("[summary] ⚠️  Claude API error:", errorMessage(err));
  }
  return null;
}

function checkDailySummaries() {
  const chatId = getChatId();
  if (!chatId) return;

  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const timeKey = `${now.getHours()}-${now.getMinutes()}`;

  // Zorg dat we maar 1x per dag sturen
  if (lastDailySummaryTime === timeKey) return;

  // Ochtendsamenvating (6:00)
  if (currentTime.startsWith("06:")) {
    const userStats = loadJSON(USER_STATS_PATH) || {};
    const water = (userStats.water || []).length;
    const focus = (userStats.focus || []).length;
    const meditations = userStats.meditations || 0;

    // Load org audit
    const orgAudit = loadJSON(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/organization-audit-report.json")) || {};
    const orgScores = orgAudit.scores || {};

    const morningMsg = `☀️ *Goedemorgen, Aaron!*

📊 *System Status:*
• Organization: ${orgScores.organization || 0}%
• Consistency: ${orgScores.consistency || 0}%
• Completeness: ${orgScores.completeness || 0}%

📋 *Jouw Plan Vandaag:*
• Een ding: focus op je hoogtepunt
• Beweging: minstens 1x buiten
• Capteren: je avondreflectie

*Gisteren:*
💧 Water: ${water} glas
🎯 Focus: ${focus} sessies
🧘 Meditate: ${meditations}x

Veel sterkte! 💪`;

    sendTelegram(chatId, morningMsg);
    console.log(`[summary] ✅ Morning summary sent at ${currentTime}`);
    lastDailySummaryTime = timeKey;
  }

  // Avondsamenvating (20:00)
  if (currentTime.startsWith("20:")) {
    const userStats = loadJSON(USER_STATS_PATH) || {};
    const aiUsage = loadJSON(AI_USAGE_PATH) || {};
    const securityAudit = loadJSON(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/security-audit-report.json")) || {};
    const captures = loadJSON(CAPTURES_PATH) || { captures: [] };

    const water = (userStats.water || []).length;
    const focus = (userStats.focus || []).length;
    const meditations = userStats.meditations || 0;
    const totalTokens = aiUsage.totalTokens || 0;
    const totalCost = (aiUsage.totalCost || 0).toFixed(4);
    const totalCO2 = (aiUsage.totalCO2 || 0).toFixed(2);
    const secScores = securityAudit.scores || {};

    // Filter captures from today
    const today = new Date().toDateString();
    const todaysCaptures = captures.captures.filter(c => {
      const captureDate = new Date(c.captured).toDateString();
      return captureDate === today;
    });

    // Prepare data for Claude summary
    const summaryData = {
      activities: {
        water,
        focusSessions: focus,
        meditations,
      },
      aiUsage: {
        tokens: totalTokens,
        cost: totalCost,
        carbon: totalCO2,
      },
      captures: todaysCaptures.map(c => ({
        type: c.type,
        domain: c.domain,
        preview: c.text.substring(0, 100),
      })),
    };

    // Generate Claude summary
    (async () => {
      const claudeSummary = await generateDailySummaryWithClaude(summaryData);

      if (claudeSummary) {
        const narrativeMsg = `📖 *Je Dag in Verhaal*\n\n${claudeSummary}`;
        sendTelegram(chatId, narrativeMsg, { parse_mode: "Markdown" });
      }

      // Send metrics (WITHOUT security info - that's separate)
      const metricsMsg = `📊 *De Cijfers van Vandaag*

💧 Water: ${water} glas
🎯 Focus: ${focus} sessies
🧘 Meditatie: ${meditations}x

🤖 AI Gebruikt:
  • Tokens: ${totalTokens.toLocaleString()}
  • Cost: $${totalCost}
  • CO₂: ${totalCO2}g

💡 Gecaptured: ${todaysCaptures.length} items`;

      sendTelegram(chatId, metricsMsg, { parse_mode: "Markdown" });

      // Send Freedom Progress
      try {
        const { calculateFreedomProgress } = await import('./freedom-progress.js');
        const freedom = calculateFreedomProgress();

        const barLength = 30;
        const filledLength = Math.round((freedom.freedomScore / 100) * barLength);
        const bar = "█".repeat(filledLength) + "░".repeat(barLength - filledLength);

        const freedomMsg = `🏛️ *Je Freedom Voortgang*

${bar}
${freedom.freedomScore}% - ${freedom.stage}

*Jouw Scores:*
📋 Productivity: ${freedom.productivityScore}%
❤️ Health: ${freedom.healthScore}%
🏗️ Organization: ${freedom.organizationScore}%
📚 Knowledge: ${freedom.knowledgeScore}%`;

        sendTelegram(chatId, freedomMsg, { parse_mode: "Markdown" });
      } catch (err) {
        console.warn(`[summary] ⚠️ Freedom error: ${err.message}`);
      }
    })();

    // Trigger comprehensive backup at night
    try {
      console.log(`[summary] 💾 Starting automated backup at ${currentTime}...`);

      // 1. Run full backup
      execSync('bash ~/Aaron-System/03-ENGINE/02-backup/BACKUP.command', { timeout: 30000 });
      console.log(`[summary] ✅ Backup completed`);

      // 2. Run audits
      console.log(`[summary] 📊 Running audits...`);
      execSync('node ~/Aaron-System/03-ENGINE/01-engine/organization-analyzer.js', { timeout: 30000, stdio: 'ignore' });
      execSync('node ~/Aaron-System/03-ENGINE/01-engine/security-analyzer.js', { timeout: 30000, stdio: 'ignore' });
      console.log(`[summary] ✅ Audits completed`);

      // 3. Generate marketing document
      console.log(`[summary] 📝 Updating marketing document...`);
      execSync('node ~/Aaron-System/03-ENGINE/01-engine/marketing-doc-generator.js', { timeout: 30000, stdio: 'ignore' });
      console.log(`[summary] ✅ Marketing document updated`);

      // 3. Calculate word counts
      const todayCaptures = captures.captures.filter(c => {
        const captureDate = new Date(c.captured).toDateString();
        return captureDate === today;
      });

      const todayWords = todayCaptures.reduce((sum, c) => {
        const words = (c.text || '').split(/\s+/).length;
        return sum + words;
      }, 0);

      const allWords = captures.captures.reduce((sum, c) => {
        const words = (c.text || '').split(/\s+/).length;
        return sum + words;
      }, 0);

      // Get all data for total word count
      const allDataPath = path.join(HOME, "Desktop/Aaron-System/01-DATA/biblioteca-data.json");
      const allData = loadJSON(allDataPath) || {};
      const allDataWords = JSON.stringify(allData).split(/\s+/).length;

      const backupMsg = `💾 *Nachtelijke Backup Voltooid*

✅ Alle data geback-uped
✅ Audits gedraaid (Organization, Security)
✅ Marketing document geupdate

📝 *Woorden Vandaag Toegevoegd:*
${todayWords} woorden in ${todayCaptures.length} captures

📊 *Database Totaal:*
• Captures: ${allWords} woorden
• Alle data: ~${allDataWords} woorden
• Totaal: ${allWords + allDataWords} woorden

📖 *Sales Document*:
PERSONAL-AI-OS-MARKETING.md
(Ready for distribution)

🔐 System Status:
✅ Backup: Compleet
✅ Audits: Gedraaid
✅ Marketing: Bijgewerkt
✅ Database: Veilig`;

      sendTelegram(chatId, backupMsg, { parse_mode: "Markdown" });
      console.log(`[summary] ✅ Backup summary sent`);

    } catch (err) {
      console.warn(`[summary] ⚠️ Backup issue: ${err.message}`);
      const errorMsg = `⚠️ *Backup Issue*\n\n${err.message}`;
      sendTelegram(chatId, errorMsg);
    }

    console.log(`[summary] ✅ Evening summary sent at ${currentTime}`);
    lastDailySummaryTime = timeKey;
  }
}

function checkReminders() {
  // First check daily summaries
  // De oude 06:00/20:00 dagsamenvatting is vervangen door de dagreis hieronder
  // (ochtend-brief + avond-reflectie). Backup/audits draaien via daily-maintenance.sh (23:30).
  // checkDailySummaries(); // bewust uitgeschakeld — zie boven

  const notifications = loadJSON(NOTIFICATIONS_PATH);
  if (!notifications || !notifications.reminders) return;

  const chatId = getChatId();
  if (!chatId) return;

  const now = new Date();
  const today = todayStr();
  const dayType = getDayType(); // "werk" | "leef" | null
  const GRACE_MS = 4 * 60 * 60 * 1000; // gemiste momenten tot 4u later nog inhalen (na slaap)
  const EMAIL_FALLBACK_MS = 5 * 60 * 1000; // ochtendbrief ook mailen als hij duidelijk te laat is

  const state = loadJSON(STATE_PATH) || {};
  state.fired = state.fired || {};
  state.emailFallbackAttempted = state.emailFallbackAttempted || {};

  for (const [key, reminder] of Object.entries(notifications.reminders)) {
    if (!reminder.enabled) continue;
    if (!/^\d{1,2}:\d{2}$/.test(reminder.time || "")) continue;
    // Eenmalige reminder: alleen op zijn eigen datum afvuren, daarna nooit meer.
    if (reminder.oneTimeDate && reminder.oneTimeDate !== today) continue;
    if (state.fired[key] === today) continue; // vandaag al gestuurd/afgehandeld

    // Hoe laat is het nu t.o.v. het geplande moment van vandaag?
    const [hh, mm] = reminder.time.split(":").map(Number);
    const scheduled = new Date(now);
    scheduled.setHours(hh, mm, 0, 0);
    const lateMs = now - scheduled;

    if (lateMs < 0) continue;          // moment nog niet bereikt
    if (lateMs > GRACE_MS) {
      if (key === "morning_brief" && state.emailFallbackAttempted[key] !== today) {
        state.emailFallbackAttempted[key] = today;
        saveState(state);
        emailMissedMorningBrief(reminder, lateMs).then((sent) => {
          const latest = loadJSON(STATE_PATH) || {};
          latest.fired = latest.fired || {};
          latest.emailFallbackAttempted = latest.emailFallbackAttempted || {};
          latest.emailFallbackAttempted[key] = today;
          if (sent) {
            latest.fired[key] = today;
            console.log(`[reminder-service] 📧 Missed morning brief emailed`);
          } else {
            console.warn("[reminder-service] ⚠️  Morning brief email fallback failed");
          }
          saveState(latest);
        });
      }
      continue;   // te laat voor Telegram; ochtendbrief mag via e-mail worden ingehaald
    }

    // Werk-only momenten overslaan op een leefdag (editing-uur e.d.).
    if (reminder.days === "werk" && dayType === "leef") {
      console.log(`[reminder-service] ⏭️  Overgeslagen op leefdag: ${key}`);
      state.fired[key] = today;
      saveState(state);
      continue;
    }

    // De 5 momenten van de dagreis. Samengestelde berichten worden gebouwd;
    // de rest zijn korte vaste duwtjes.
    let message;
    switch (key) {
      // Nieuwe structuur: biologische dagritme
      case "ontbijt":
        message = "🍳 <b>Ontbijttijd.</b>\nWat ga je eten?";
        break;
      case "lunch":
        message = "🥗 <b>Lunchtijd.</b>\nEet je ook vandaag?";
        break;
      case "beweging":
        message = "🚶 <b>Beweegmoment.</b>\nKwartier lopen. Daarna verder.";
        break;
      case "snack":
        message = "🍎 <b>Snacktijd.</b>\nIets kleins eten voor je editing-blok.";
        break;
      case "editing_hour":
        message = "🎬 <b>Editing-uur.</b>\nEén video, geen perfectie — begin gewoon.";
        break;
      case "avondeten":
        message = "🍽 <b>Avondeten.</b>\nWat ga je maken?";
        break;
      case "wind_down":
        message = "🌙 <b>Afbouwen.</b>\nScherm uit, schrift dicht. Welterusten.";
        break;
      // Legacy — blijven werken als ze nog ergens geconfigureerd staan
      case "morning_brief":
        message = buildMorningBrief();
        break;
      case "evening_reflection":
        message = buildEveningReflection();
        break;
      case "movement":
        message = "🚶 <b>Even bewegen?</b>\nEen rondje buiten doet wonderen.";
        break;
      case "hygiene_tip":
        message = buildHygieneTipMessage(now);
        break;
      default:
        message = reminder.label;
    }

    if (!message) continue;

    const lateMin = Math.round(lateMs / 60000);
    if (lateMin > 2) message += `\n\n<i>(ingehaald — moment was ${reminder.time})</i>`;
    sendTelegram(chatId, message, { parse_mode: "HTML" });
    if (key === "morning_brief" && lateMs > EMAIL_FALLBACK_MS && state.emailFallbackAttempted[key] !== today) {
      state.emailFallbackAttempted[key] = today;
      emailMissedMorningBrief(reminder, lateMs).then((sent) => {
        if (sent) console.log(`[reminder-service] 📧 Late morning brief also emailed`);
        else console.warn("[reminder-service] ⚠️  Morning brief email fallback failed");
      });
    }
    state.fired[key] = today;
    saveState(state);
    console.log(`[reminder-service] ✅ Sent: ${key}${lateMin > 2 ? ` (ingehaald, ${lateMin}m laat)` : ""}`);
  }
}

// Start service
if (!BOT_TOKEN) {
  console.warn("⚠️  TELEGRAM_BOT_TOKEN missing — reminders disabled");
} else {
  console.log("[reminder-service] 🔔 Reminder service started");
  console.log(`[reminder-service] Checking every ${CHECK_INTERVAL / 1000}s`);

  checkReminders(); // Check direct
  setInterval(checkReminders, CHECK_INTERVAL);
}

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("[reminder-service] Stopped");
  process.exit(0);
});
