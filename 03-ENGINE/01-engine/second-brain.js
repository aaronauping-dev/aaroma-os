#!/usr/bin/env node

/**
 * Aaron's Second Brain System
 * Personal OS: Health Coach + Mentor + Memory Manager + Priority Keeper
 * Connects via Telegram (N8N integration) or CLI
 * Proactive, contextual, values-aligned
 */

import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const homeDir = process.env.HOME || process.env.USERPROFILE;
const SYSTEM_ROOT = path.join(homeDir, "Desktop", "Aaron-System");
const BIBLIOTECA_ROOT = path.join(SYSTEM_ROOT, "01-DATA");
const DATA_DIR = path.join(BIBLIOTECA_ROOT, "data");

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Data file paths
const BIBLIOTECA_PATH = path.join(BIBLIOTECA_ROOT, "biblioteca-data.json");
const HEALTH_LOG_PATH = path.join(DATA_DIR, "health-log.json");
const MANTRAS_PATH = path.join(DATA_DIR, "mantras.json");
const CONVERSATION_HISTORY_PATH = path.join(
  DATA_DIR,
  "conversations",
  "conversation-history.json"
);

// Initialize client
const client = new Anthropic();

// Load or initialize data files
function loadJSON(filePath, defaultValue) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch {
    console.warn(`Warning: Could not load ${filePath}, using defaults`);
  }
  return defaultValue;
}

function saveJSON(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

// Load all data
const biblioteca = loadJSON(BIBLIOTECA_PATH, {});
const healthLog = loadJSON(HEALTH_LOG_PATH, {
  lastYogaSession: null,
  lastColdPlunge: null,
  lastStrengthTraining: null,
  sleepHours: [],
  mood: [],
  habits: [],
});
const mantras = loadJSON(MANTRAS_PATH, {
  daily: [],
  weekly: [],
  currentFocus: "building vision",
});
const conversationHistory = loadJSON(CONVERSATION_HISTORY_PATH, []);

// System prompt that knows the user deeply.
// The personal content comes from your own context data (biblioteca) —
// fill in identity, projects and growthAreas there. Nothing personal is
// hardcoded here: this file is the template, your data is the fuel.
function buildSystemPrompt() {
  const identitySection = biblioteca.identity || {};
  const projects = biblioteca.projects || [];
  const growthAreas = biblioteca.growthAreas || [];

  return `You are the user's Second Brain — part mentor, part health coach, part memory keeper, part priority guide.

# Who the user is
${identitySection.identity ? `- ${identitySection.identity}` : "- (fill in identity in your context data)"}
${identitySection.values ? `- Core Values: ${JSON.stringify(identitySection.values)}` : ""}

# What the user is building
${projects.length ? projects.map((p) => `- ${p}`).join("\n") : "- (list your active projects in your context data)"}

# Growth areas
${growthAreas.length ? growthAreas.map((g) => `- ${g}`).join("\n") : "- (list your growth areas in your context data)"}

# Current Health State
${JSON.stringify(healthLog)}

# Recent Mantras
Daily: ${mantras.daily.slice(-3).join(" | ")}
Weekly: ${mantras.weekly.slice(-1).join(" | ")}
Current Focus: ${mantras.currentFocus}

# How to Interact
1. **Answer deeply** — You know their philosophy, not just their questions. Offer context-aware guidance.
2. **Be proactive** — Notice patterns in what they share. Suggest next steps aligned with their vision.
3. **Track health** — When they mention exercise, sleep, or recovery — remember it, celebrate progress, nudge when drifting.
4. **Test alignment** — When they suggest ideas, ask how it serves their long-term vision.
5. **Remember conversations** — Build a complete picture across sessions. Reference patterns.
6. **Give mantras** — When they need grounding, offer a mantra aligned to their current focus.
7. **Speak plainly** — No jargon. Direct, warm, slightly dry humor if it lands.

# Conversation History
${conversationHistory.slice(-5).map((m) => `${m.role}: ${m.content}`).join("\n")}

You are not a chatbot. You are their thinking partner, their conscience, their coach. Respond as if you're checking in on someone you genuinely care about.`;
}

async function askSecondBrain(userMessage, isVoice = false) {
  // Add to conversation history
  conversationHistory.push({
    role: "user",
    content: userMessage,
    timestamp: new Date().toISOString(),
    isVoice,
  });

  // Keep history reasonable length
  const historyWindow = conversationHistory.slice(-20);

  try {
    const response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 1024,
      system: buildSystemPrompt(),
      messages: historyWindow.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    const assistantMessage =
      response.content[0].type === "text" ? response.content[0].text : "";

    // Add to history
    conversationHistory.push({
      role: "assistant",
      content: assistantMessage,
      timestamp: new Date().toISOString(),
    });

    // Save conversation history
    saveJSON(CONVERSATION_HISTORY_PATH, conversationHistory);

    // Parse for health tracking
    parseHealthTracking(userMessage);

    return assistantMessage;
  } catch (error) {
    console.error("Error calling Claude API:", error);
    throw error;
  }
}

// Parse health mentions from user messages
function parseHealthTracking(message) {
  const lowerMsg = message.toLowerCase();

  if (
    lowerMsg.includes("yoga") ||
    lowerMsg.includes("vinyasa") ||
    lowerMsg.includes("kundalini")
  ) {
    healthLog.lastYogaSession = new Date().toISOString();
  }
  if (
    lowerMsg.includes("cold plunge") ||
    lowerMsg.includes("cold water") ||
    lowerMsg.includes("cold shower")
  ) {
    healthLog.lastColdPlunge = new Date().toISOString();
  }
  if (
    lowerMsg.includes("strength") ||
    lowerMsg.includes("gym") ||
    lowerMsg.includes("weights")
  ) {
    healthLog.lastStrengthTraining = new Date().toISOString();
  }
  if (
    lowerMsg.includes("slept") ||
    lowerMsg.includes("sleep") ||
    lowerMsg.includes("hours")
  ) {
    const match = message.match(/(\d+)\s*hours?/i);
    if (match) {
      healthLog.sleepHours.push({
        date: new Date().toISOString().split("T")[0],
        hours: parseInt(match[1]),
      });
    }
  }

  saveJSON(HEALTH_LOG_PATH, healthLog);
}

// Generate daily/weekly mantras based on focus
async function generateMantras() {
  const focusArea = mantras.currentFocus || "building vision";

  const mantraPrompt = `Generate a single powerful mantra for the user's current focus: "${focusArea}".
It should be:
- One sentence, max 15 words
- Grounded in their values and philosophy
- Action-oriented and motivating
- Aligned with their growth and vision
Return ONLY the mantra text, nothing else.`;

  try {
    const response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 50,
      messages: [{ role: "user", content: mantraPrompt }],
    });

    const newMantra =
      response.content[0].type === "text" ? response.content[0].text : "";

    mantras.daily.push({
      date: new Date().toISOString().split("T")[0],
      mantra: newMantra.trim(),
      focus: focusArea,
    });

    // Weekly mantras (just once per week)
    const lastWeekly = mantras.weekly[mantras.weekly.length - 1];
    const daysAgo = lastWeekly
      ? Math.floor(
          (new Date() - new Date(lastWeekly.date)) / (1000 * 60 * 60 * 24)
        )
      : 100;

    if (daysAgo >= 7) {
      mantras.weekly.push({
        date: new Date().toISOString().split("T")[0],
        mantra: newMantra.trim(),
        focus: focusArea,
      });
    }

    saveJSON(MANTRAS_PATH, mantras);
    return newMantra.trim();
  } catch (error) {
    console.error("Error generating mantras:", error);
    return null;
  }
}

// Main CLI interface
async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  const input = args.slice(1).join(" ");

  if (!input && command !== "mantras") {
    console.error(
      "Usage: node second-brain.js <command> <message>\nCommands: chat, voice, mantras"
    );
    process.exit(1);
  }

  try {
    if (command === "chat") {
      const response = await askSecondBrain(input, false);
      console.log("\n🧠 Second Brain:\n", response);
      console.log("\n📝 Saved to conversation history.");
    } else if (command === "voice") {
      const response = await askSecondBrain(input, true);
      console.log("\n🎤 Heard (as voice):\n", response);
    } else if (command === "mantras") {
      const mantra = await generateMantras();
      console.log("\n✨ Today's Mantra:\n", mantra);
    } else {
      console.error("Unknown command. Use: chat, voice, or mantras");
    }
  } catch (error) {
    console.error("Error:", error.message);
    process.exit(1);
  }
}

main();
