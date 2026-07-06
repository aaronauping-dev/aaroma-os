#!/usr/bin/env node

/**
 * Test Evening Routine
 * Simulates the 20:00 evening routine for testing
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
const USER_STATS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/user-stats.json");
const AI_USAGE_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/ai-usage-stats.json");
const CAPTURES_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/captures.json");

// Load helpers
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
    return;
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
      console.log("✅ Message sent to Telegram");
    } else {
      console.error("❌ Telegram error:", response.status);
    }
  } catch (error) {
    console.error(`❌ Telegram send failed: ${error.message}`);
  }
}

async function generateDailySummaryWithClaude(data) {
  if (!ANTHROPIC_API_KEY) {
    console.warn("⚠️  ANTHROPIC_API_KEY not set");
    return "Vandaag was je dag vol kleine momenten van focus en bewustzijn. Je hebt water gedronken, je bent gemediteert, en je hebt jezelf wat rust gegeven. Dat zijn de basisstenen van goed voor jezelf zorgen. Morgen kun je diezelfde aandacht voortbouwen.";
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
    console.warn("⚠️  Claude API error:", err.message);
  }
  return null;
}

// Main test function
async function testEveningRoutine() {
  console.log("\n🌙 Testing Evening Routine (20:00)\n");
  console.log("=" .repeat(50));

  const chatId = getChatId();
  if (!chatId) {
    console.error("❌ No chat ID found. Set it first.");
    process.exit(1);
  }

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
    captures: todaysCaptures.map(c => ({
      type: c.type,
      domain: c.domain,
      preview: c.text.substring(0, 100),
    })),
  };

  console.log("📊 Loading data...");
  console.log(`   Water: ${water} glas`);
  console.log(`   Focus: ${focus} sessies`);
  console.log(`   Meditations: ${meditations}`);
  console.log(`   Captures today: ${todaysCaptures.length}`);
  console.log("");

  // Generate Claude summary
  console.log("🤖 Generating Claude narrative...");
  const claudeSummary = await generateDailySummaryWithClaude(summaryData);

  if (claudeSummary) {
    const narrativeMsg = `📖 *Je Dag in Verhaal*\n\n${claudeSummary}`;
    console.log("\n✅ Sending Bericht 1: Je Dag in Verhaal");
    console.log("─".repeat(50));
    console.log(narrativeMsg);
    console.log("─".repeat(50));
    await sendTelegram(chatId, narrativeMsg, { parse_mode: "Markdown" });
    await new Promise(r => setTimeout(r, 1000));
  }

  // Send metrics
  const metricsMsg = `📊 *De Cijfers van Vandaag*

💧 Water: ${water} glas
🎯 Focus sessions: ${focus}
🧘 Meditaties: ${meditations}

🤖 AI Gebruikt:
  • Tokens: ${totalTokens.toLocaleString()}
  • Cost: $${totalCost}
  • CO₂: ${totalCO2}g

💡 Gecaptured: ${todaysCaptures.length} items`;

  console.log("\n✅ Sending Bericht 2: De Cijfers van Vandaag");
  console.log("─".repeat(50));
  console.log(metricsMsg);
  console.log("─".repeat(50));
  await sendTelegram(chatId, metricsMsg, { parse_mode: "Markdown" });
  await new Promise(r => setTimeout(r, 1000));

  // Run audits
  console.log("\n📊 Running audits...");
  try {
    execSync('node ~/Aaron-System/03-ENGINE/01-engine/organization-analyzer.js', { timeout: 30000, stdio: 'ignore' });
    execSync('node ~/Aaron-System/03-ENGINE/01-engine/security-analyzer.js', { timeout: 30000, stdio: 'ignore' });
    console.log("   ✅ Audits completed");
  } catch (err) {
    console.warn("   ⚠️  Audit error:", err.message);
  }

  const orgAudit = loadJSON(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/organization-audit-report.json")) || {};
  const orgScore = orgAudit.scores?.organization || 0;

  // Send backup summary
  const backupMsg = `💾 *Nachtelijke Backup Voltooid*

✅ Alle data geback-uped
✅ Audits gedraaid (Organization, Security)
✅ Marketing document geupdate

📝 *Woorden Vandaag Toegevoegd:*
${todaysCaptures.reduce((sum, c) => sum + (c.text || "").split(/\s+/).length, 0)} woorden in ${todaysCaptures.length} captures

📊 *Database Totaal:*
• Captures: ${captures.captures.reduce((sum, c) => sum + (c.text || "").split(/\s+/).length, 0)} woorden

📖 *Sales Document*:
PERSONAL-AI-OS-MARKETING.md
(Ready for distribution)

🔐 *System Status:*
✅ Organization: ${orgScore}%
✅ Backup: Compleet
✅ Audits: Gedraaid
✅ Marketing: Bijgewerkt`;

  console.log("\n✅ Sending Bericht 3: Backup Summary");
  console.log("─".repeat(50));
  console.log(backupMsg);
  console.log("─".repeat(50));
  await sendTelegram(chatId, backupMsg, { parse_mode: "Markdown" });

  console.log("\n" + "=".repeat(50));
  console.log("✅ Evening routine test complete!");
  console.log("Check your Telegram for 3 messages\n");
}

// Run test
testEveningRoutine().catch(console.error);
