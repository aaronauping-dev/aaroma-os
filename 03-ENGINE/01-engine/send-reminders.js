#!/usr/bin/env node

/**
 * Aaron's Reminder System
 * Sends proactive messages via Telegram
 * Learns from your responses
 * Gradually quiets down as it learns you
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOME = process.env.HOME;

// Load reminders config
const REMINDERS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/reminders.json");
const LEARNING_PATH = path.join(HOME, "02-CONTEXT/data/reminder-learning.json");

let reminders = {};
let learning = {};

try {
  reminders = JSON.parse(fs.readFileSync(REMINDERS_PATH, "utf-8"));
  console.log("✅ Reminders loaded");
} catch (error) {
  console.error("❌ Could not load reminders:", error.message);
  process.exit(1);
}

// Load or initialize learning data
if (fs.existsSync(LEARNING_PATH)) {
  try {
    learning = JSON.parse(fs.readFileSync(LEARNING_PATH, "utf-8"));
  } catch {
    learning = initializeLearning();
  }
} else {
  learning = initializeLearning();
}

function initializeLearning() {
  return {
    calibration_started: new Date().toISOString(),
    calibration_day: 1,
    responses_tracked: {},
    verbosity_adjusted: false,
    current_verbosity: 9,
    learned_preferences: {},
    ignored_categories: [],
  };
}

function getCurrentMessage(reminderType) {
  const reminder = reminders.reminders.find((r) => r.name === reminderType);
  if (!reminder) return null;

  // Pick a random message from the list
  const messages = reminder.messages;
  return messages[Math.floor(Math.random() * messages.length)];
}

function shouldSendReminder(reminderName) {
  const reminder = reminders.reminders.find((r) => r.name === reminderName);
  if (!reminder) return false;

  // If it's in ignored categories, skip it
  if (learning.ignored_categories.includes(reminderName)) {
    return false;
  }

  // If verbosity is low and this isn't a top preference, skip randomly
  if (
    learning.current_verbosity < 5 &&
    !learning.learned_preferences[reminderName]
  ) {
    return Math.random() < 0.3; // 30% chance
  }

  return true;
}

function displayReminder(reminderType, message) {
  console.log("\n");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(
    `📨 ${new Date().toLocaleTimeString()} — ${reminderType.toUpperCase()}`
  );
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`\n${message}\n`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  // In real setup, this would send via Telegram API
  // For now, just log it
}

function displayAllReminders() {
  console.log("\n🎯 REMINDER SCHEDULE (Next 24 Hours)\n");

  reminders.reminders.forEach((reminder) => {
    const message = getCurrentMessage(reminder.name);
    console.log(
      `⏰ ${reminder.time} — ${reminder.name} (${reminder.frequency})`
    );
    console.log(`   "${message}"`);
    console.log("");
  });
}

function displayCalibrationStatus() {
  console.log("\n📊 CALIBRATION STATUS\n");
  console.log(`📅 Day ${learning.calibration_day} of 7`);
  console.log(`🎚️ Verbosity Level: ${learning.current_verbosity}/10`);
  console.log(`📌 Calibration Mode: ${reminders.calibration_mode}`);
  console.log(`🧠 Learning Status: ${reminders.learning_status}`);

  if (Object.keys(learning.learned_preferences).length > 0) {
    console.log(`\n✨ What it's learned about you:`);
    Object.entries(learning.learned_preferences).forEach(([key, value]) => {
      console.log(`   • ${key}: ${value}%`);
    });
  }

  if (learning.ignored_categories.length > 0) {
    console.log(`\n⏭️ Categories you've skipped:`);
    learning.ignored_categories.forEach((cat) => {
      console.log(`   • ${cat}`);
    });
  }

  console.log("");
}

function displayNextActions() {
  console.log("🚀 NEXT ACTIONS\n");
  console.log("1️⃣  Start your Telegram bot:");
  console.log("    cd ~/Aaron-System/03-ENGINE && node telegram-bot.js\n");

  console.log("2️⃣  Respond to reminders naturally on Telegram");
  console.log("    (the bot learns from what you respond to)\n");

  console.log("3️⃣  Say 'quiet' or 'stop' if reminders get annoying");
  console.log("    (it respects your boundaries immediately)\n");

  console.log("4️⃣  In 7 days, it will be much smarter about YOU\n");
}

// Main display
console.log("\n🤖 AARON'S REMINDER SYSTEM — QUICK START\n");
console.log("════════════════════════════════════════════════\n");

displayCalibrationStatus();
displayAllReminders();
displayNextActions();

console.log("════════════════════════════════════════════════");
console.log("Ready to go. Sweet dreams. The bot will be");
console.log("waiting when you wake up. 🌙\n");
