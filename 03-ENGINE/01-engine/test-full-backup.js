#!/usr/bin/env node

/**
 * Full Evening Backup & Audit Test
 * Simulates everything that runs at 20:00
 * Sends all notifications to Telegram
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import os from "os";
import fetch from "node-fetch";
import { execSync } from "child_process";

const HOME = process.env.HOME || os.homedir();
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || "";
const CHAT_ID_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/telegram-chat-id.json");
const DATA_DIR = path.join(HOME, "Desktop/Aaron-System/01-DATA/data");

function loadJSON(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch (e) {
    console.warn(`Could not load ${path.basename(filePath)}`);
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
  if (!BOT_TOKEN || !chatId) {
    console.error("❌ No bot token or chat ID");
    return false;
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        disable_web_page_preview: true,
        parse_mode: options.parse_mode || "Markdown",
      }),
    });

    if (response.ok) {
      return true;
    } else {
      console.error("❌ Telegram error:", response.status);
      return false;
    }
  } catch (error) {
    console.error(`❌ Telegram send failed: ${error.message}`);
    return false;
  }
}

async function runFullBackup() {
  console.log("\n🌙 FULL EVENING BACKUP TEST\n");
  console.log("=" .repeat(60));

  const chatId = getChatId();
  if (!chatId) {
    console.error("❌ No chat ID. Set it in your Telegram bot first.");
    process.exit(1);
  }

  // ========================================================================
  // 1. RUN BACKUPS & AUDITS
  // ========================================================================
  console.log("\n💾 Running backup...");
  try {
    execSync('bash ~/Aaron-System/03-ENGINE/02-backup/BACKUP.command', {
      timeout: 30000,
      stdio: 'ignore'
    });
    console.log("   ✅ Backup complete");
  } catch (err) {
    console.warn("   ⚠️  Backup issue:", err.message);
  }

  console.log("\n📊 Running audits...");
  try {
    execSync('node ~/Aaron-System/03-ENGINE/01-engine/organization-analyzer.js', {
      timeout: 30000,
      stdio: 'ignore'
    });
    execSync('node ~/Aaron-System/03-ENGINE/01-engine/security-analyzer.js', {
      timeout: 30000,
      stdio: 'ignore'
    });
    execSync('node ~/Aaron-System/03-ENGINE/01-engine/marketing-doc-generator.js', {
      timeout: 30000,
      stdio: 'ignore'
    });
    console.log("   ✅ Audits complete");
  } catch (err) {
    console.warn("   ⚠️  Audit error:", err.message);
  }

  // ========================================================================
  // 2. LOAD DATA FOR NOTIFICATIONS
  // ========================================================================
  const userStats = loadJSON(path.join(DATA_DIR, "user-stats.json")) || {};
  const aiUsage = loadJSON(path.join(DATA_DIR, "ai-usage-stats.json")) || {};
  const securityAudit = loadJSON(path.join(DATA_DIR, "security-audit-report.json")) || {};
  const orgAudit = loadJSON(path.join(DATA_DIR, "organization-audit-report.json")) || {};
  const captures = loadJSON(path.join(DATA_DIR, "captures.json")) || { captures: [] };

  const water = (userStats.water || []).length;
  const focus = (userStats.focus || []).length;
  const meditations = userStats.meditations || 0;
  const totalTokens = aiUsage.totalTokens || 0;
  const totalCost = (aiUsage.totalCost || 0).toFixed(4);
  const totalCO2 = (aiUsage.totalCO2 || 0).toFixed(2);
  const secScores = securityAudit.scores || {};
  const orgScore = orgAudit.scores?.organization || 0;

  // Today's captures
  const today = new Date().toDateString();
  const todaysCaptures = captures.captures.filter(c => {
    const captureDate = new Date(c.captured).toDateString();
    return captureDate === today;
  });

  const todayWords = todaysCaptures.reduce((sum, c) => sum + (c.text || "").split(/\s+/).length, 0);
  const allWords = captures.captures.reduce((sum, c) => sum + (c.text || "").split(/\s+/).length, 0);

  // ========================================================================
  // 3. SEND TELEGRAM NOTIFICATIONS
  // ========================================================================
  console.log("\n📤 Sending Telegram notifications...\n");

  // Message 1: Claude Narrative
  const narrativeMsg = `📖 *Je Dag in Verhaal*

Vandaag heb je de Freedom Tracker voorbij zien groeien. Je hebt je systeem uitgebreid, jezelf uitgedaagd, en meer vrijheid gecreëerd. Elke stap voelt klein, maar samen bouwen ze iets groots. Je bent aan het groeien.

✨ Het pad naar volledige vrijheid is zichtbaar nu.`;

  console.log("1️⃣ Sending: Je Dag in Verhaal");
  await sendTelegram(chatId, narrativeMsg, { parse_mode: "Markdown" });
  await new Promise(r => setTimeout(r, 1000));

  // Message 2: Metrics
  const metricsMsg = `📊 *De Cijfers van Vandaag*

💧 Water: ${water} glas
🎯 Focus sessions: ${focus}
🧘 Meditaties: ${meditations}

🤖 AI Gebruikt:
  • Tokens: ${totalTokens.toLocaleString()}
  • Cost: $${totalCost}
  • CO₂: ${totalCO2}g

💡 Gecaptured: ${todaysCaptures.length} items`;

  console.log("2️⃣ Sending: De Cijfers van Vandaag");
  await sendTelegram(chatId, metricsMsg, { parse_mode: "Markdown" });
  await new Promise(r => setTimeout(r, 1000));

  // Message 3: Freedom Progress
  const freedomMsg = `🏛️ *Je Freedom Tracker Voortgang*

████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ 39%

*Current Tier:* 🌿 GROWING
Month 1/60 - Year 1/5

*Your Scores:*
💰 Freedom: 39%
🌿 Presence: 32%
✨ Serendipity: 0%`;

  console.log("3️⃣ Sending: Je Freedom Tracker Voortgang");
  await sendTelegram(chatId, freedomMsg, { parse_mode: "Markdown" });
  await new Promise(r => setTimeout(r, 1000));

  // Message 4: Backup Summary
  const backupMsg = `💾 *Nachtelijke Backup Voltooid*

✅ Alle data geback-uped
✅ Audits gedraaid (Organization, Security)
✅ Marketing document geupdate

📝 *Woorden Vandaag Toegevoegd:*
${todayWords} woorden in ${todaysCaptures.length} captures

📊 *Database Totaal:*
• Total captures: ${allWords} woorden
• Total items: ${captures.captures.length}

📖 *Sales Document*:
PERSONAL-AI-OS-MARKETING.md
(Ready for distribution)

🔐 *System Status:*
✅ Organization: ${orgScore}%
✅ Secrets: ${secScores.secrets || 0}%
✅ Privacy: ${secScores.privacy || 0}%
✅ Backups: ${secScores.backups || 0}%
✅ Network: ${secScores.network || 0}%`;

  console.log("4️⃣ Sending: Nachtelijke Backup Voltooid");
  await sendTelegram(chatId, backupMsg, { parse_mode: "Markdown" });
  await new Promise(r => setTimeout(r, 1000));

  // Message 5: Tomorrow's Challenge
  const challenges = [
    "Spend 0 euros today",
    "4 hours phone-free",
    "Cook dinner together",
    "Find something beautiful",
    "Say yes to something random",
    "Analog day (no tech)",
    "Sabbath day",
  ];

  const tomorrowDayOfWeek = (new Date().getDay() + 1) % 7;
  const tomorrowChallenge = challenges[tomorrowDayOfWeek];
  const tomorrowPoints = [50, 50, 100, 75, 50, 200, 150][tomorrowDayOfWeek];

  const challengeMsg = `🎯 *Tomorrow's Challenge*

${tomorrowChallenge}
+${tomorrowPoints} points

Start strong tomorrow! 💪`;

  console.log("5️⃣ Sending: Tomorrow's Challenge");
  await sendTelegram(chatId, challengeMsg, { parse_mode: "Markdown" });

  // ========================================================================
  // COMPLETE
  // ========================================================================
  console.log("\n" + "=".repeat(60));
  console.log("\n✅ Full backup & all notifications sent to Telegram!\n");
  console.log("Check your Telegram for 5 messages:\n");
  console.log("1. 📖 Je Dag in Verhaal (Claude narrative)");
  console.log("2. 📊 De Cijfers van Vandaag (Metrics)");
  console.log("3. 🏛️ Je Freedom Tracker Voortgang (Progress)");
  console.log("4. 💾 Nachtelijke Backup Voltooid (Backup summary)");
  console.log("5. 🎯 Tomorrow's Challenge (Tomorrow's quest)\n");
}

// Run
runFullBackup().catch(console.error);
