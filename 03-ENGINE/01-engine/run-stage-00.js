#!/usr/bin/env node

/**
 * Stage 00: Context Loader
 * Loads Aaron's 01-DATA and prepares it for all downstream agents
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOME = process.env.HOME;
const SYSTEM_ROOT = path.join(HOME, "Desktop", "Aaron-System");
const BIBLIOTECA_ROOT = path.join(SYSTEM_ROOT, "01-DATA");
const BIBLIOTECA_DATA = path.join(BIBLIOTECA_ROOT, "data");
const BIBLIOTECA_PATH = path.join(BIBLIOTECA_ROOT, "biblioteca-data.json");
const AGENT_DATA_PATH = path.join(SYSTEM_ROOT, "02-CONTEXT", "01-aaron", "data");
const OUTPUT_PATH = path.join(AGENT_DATA_PATH, "biblioteca-context.json");

// Ensure output directory exists
if (!fs.existsSync(AGENT_DATA_PATH)) {
  fs.mkdirSync(AGENT_DATA_PATH, { recursive: true });
}

console.log("🔄 Stage 00: Context Loader");
console.log(`📖 Reading 01-DATA from: ${BIBLIOTECA_PATH}`);

// Load 01-DATA
let biblioteca = {};
let bibliotecaLoaded = false;

if (fs.existsSync(BIBLIOTECA_PATH)) {
  try {
    const rawData = fs.readFileSync(BIBLIOTECA_PATH, "utf-8");
    biblioteca = JSON.parse(rawData);
    bibliotecaLoaded = true;
    console.log("✅ 01-DATA loaded successfully");
  } catch (error) {
    console.warn("⚠️  Could not parse 01-DATA file:", error.message);
  }
} else {
  console.warn(`⚠️  01-DATA not found at ${BIBLIOTECA_PATH}`);
}

// Load health log if exists
let healthLog = {};
const healthLogPath = path.join(BIBLIOTECA_DATA, "health-log.json");
if (fs.existsSync(healthLogPath)) {
  try {
    healthLog = JSON.parse(fs.readFileSync(healthLogPath, "utf-8"));
  } catch (error) {
    console.warn("⚠️  Could not load health log");
  }
}

// Load insight journal if exists
let insightJournal = [];
const insightPath = path.join(AGENT_DATA_PATH, "insight-journal.json");
if (fs.existsSync(insightPath)) {
  try {
    const insightData = JSON.parse(fs.readFileSync(insightPath, "utf-8"));
    insightJournal = Array.isArray(insightData) ? insightData : insightData.insights || [];
    // Get only recent insights (last 10)
    insightJournal = insightJournal.slice(-10);
  } catch (error) {
    console.warn("⚠️  Could not load insight journal");
  }
}

// Load accountability if exists
let accountability = {};
const accountabilityPath = path.join(BIBLIOTECA_DATA, "accountability.json");
if (fs.existsSync(accountabilityPath)) {
  try {
    accountability = JSON.parse(fs.readFileSync(accountabilityPath, "utf-8"));
  } catch (error) {
    console.warn("⚠️  Could not load accountability data");
  }
}

// Load message history if exists
let messageHistory = [];
const historyPath = path.join(BIBLIOTECA_DATA, "conversations", "conversation-history.json");
if (fs.existsSync(historyPath)) {
  try {
    messageHistory = JSON.parse(fs.readFileSync(historyPath, "utf-8"));
    // Get only recent messages (last 20)
    messageHistory = messageHistory.slice(-20);
  } catch (error) {
    console.warn("⚠️  Could not load message history");
  }
}

// Build unified context
const context = {
  metadata: {
    timestamp: new Date().toISOString(),
    version: "1.0",
    aaron_name: "Aaron",
    bibliotecaLoaded: bibliotecaLoaded,
    contextFreshness: "just loaded",
  },

  identity: {
    name: "Aaron",
    location: biblioteca.location || "Rotterdam, Netherlands",
    profession: biblioteca.profession || "Entrepreneur, Private Chef",
    brand: biblioteca.brand || "Aaroma",
    values: biblioteca.values || [
      "authenticity",
      "freedom",
      "nature",
      "connection",
    ],
  },

  vision: {
    immediate:
      biblioteca.immediateGoal ||
      "Building Aaroma brand + video content library",
    mediumTerm: biblioteca.mediumTermGoal || "3-6 months out",
    longTerm: biblioteca.longTermGoal || "Location independence",
    passiveIncome: biblioteca.passiveIncome || "Building sustainable systems",
    longTermVision: biblioteca.longTermVision || "Exploring",
  },

  lifestyle: {
    workRhythm: "3 days active per week",
    valuesInAction: biblioteca.valuesInAction || [],
    biggestConstraint: biblioteca.biggestConstraint || "Time",
    biggestOpportunity: biblioteca.biggestOpportunity || "Systems thinking",
  },

  domainsActive: biblioteca.domains || [
    { domain: "Aaroma", focus: "Private chef brand, passive income" },
    { domain: "Creative", focus: "Photography, video, music" },
    { domain: "Philosophy", focus: "Systems thinking, JE Van Clief learning" },
  ],

  healthAndHabits: {
    practices: healthLog.practices || [
      "yoga",
      "cold plunge",
      "strength training",
      "sleep tracking",
    ],
    currentStatus: healthLog.currentStatus || "tracking",
    lastYogaSession: healthLog.lastYogaSession || null,
    lastColdPlunge: healthLog.lastColdPlunge || null,
    lastStrengthTraining: healthLog.lastStrengthTraining || null,
  },

  recentInsights: insightJournal.map((insight) => ({
    insight: insight.insight || "",
    date: insight.timestamp || new Date().toISOString(),
    context: insight.context || "",
    agent: insight.agent || "unknown",
  })),

  accountabilityState: {
    currentPoints: accountability.currentPoints || 0,
    weeklyPoints: accountability.weeklyPoints || 0,
    recentActivities: accountability.recentActivities || [],
    rewards: accountability.rewards || [],
  },

  conversationContext: {
    lastTopics: messageHistory
      .slice(-5)
      .map((msg) => msg.summary || msg.user_message || ""),
    totalConversations: messageHistory.length,
  },

  notes: [
    "Using ICM (Interpreted Context Methodology)",
    "This context is loaded at the start of each message",
    "All downstream agents receive this context",
    "Update 01-DATA to update all agents automatically",
  ],
};

// Save to output file
try {
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(context, null, 2));
  console.log(`✅ Context saved to: ${OUTPUT_PATH}`);
  console.log(`📊 Context summary:`);
  console.log(`   - Name: ${context.identity.name}`);
  console.log(`   - Location: ${context.identity.location}`);
  console.log(`   - Values: ${context.identity.values.join(", ")}`);
  console.log(
    `   - Recent insights: ${context.recentInsights.length} captured`
  );
  console.log(`   - Current points: ${context.accountabilityState.currentPoints}`);
  console.log(`   - Conversations: ${context.conversationContext.totalConversations}`);
  console.log(`\n✨ Stage 00 Complete!`);
  console.log(`\n📋 Next: Stage 01 will read this context and route your message.`);
} catch (error) {
  console.error("❌ Error saving context:", error.message);
  process.exit(1);
}
