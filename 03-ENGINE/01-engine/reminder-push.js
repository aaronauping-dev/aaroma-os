#!/usr/bin/env node

/**
 * reminder-push.js
 *
 * Sends one configured reminder from Aaron-System/01-DATA/data/reminders.json to Telegram.
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import os from "os";
import fetch from "node-fetch";
import { reminderEnabled, statusText, loadNotifications } from "./notifications.js";
import { errorMessage } from "./secret-utils.js";

const HOME = process.env.HOME || os.homedir();
const REMINDERS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/reminders.json");
const CHAT_ID_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/telegram-chat-id.json");
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";

function loadJSON(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function getArg(name) {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : "";
}

function pickMessage(reminder) {
  const messages = Array.isArray(reminder.messages) ? reminder.messages : [];
  if (!messages.length) return "";
  const index = Math.floor(Math.random() * messages.length);
  return messages[index];
}

async function sendTelegram(text) {
  if (!TELEGRAM_BOT_TOKEN) throw new Error("Missing TELEGRAM_BOT_TOKEN in .env");
  const chatId = String(loadJSON(CHAT_ID_PATH, "") || "").trim();
  if (!chatId) throw new Error("Missing telegram chat id");

  const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    throw new Error(data.description || `Telegram HTTP ${response.status}`);
  }
}

const config = loadJSON(REMINDERS_PATH, { reminders: [] });
const reminders = Array.isArray(config.reminders) ? config.reminders : [];

if (process.argv.includes("--list")) {
  console.log("\nConfigured reminders\n");
  reminders.forEach((reminder) => {
    console.log(`- ${reminder.name} · ${reminder.time} · ${reminder.category}`);
  });
  console.log("");
  process.exit(0);
}

const name = getArg("name");
if (!name) {
  console.error("\nUsage:");
  console.error("  node reminder-push.js --list");
  console.error("  node reminder-push.js --name=one_thing\n");
  process.exit(1);
}

const reminder = reminders.find((item) => item.name === name);
if (!reminder) {
  console.error(`\nUnknown reminder: ${name}`);
  console.error("Run: node reminder-push.js --list\n");
  process.exit(1);
}

if (!reminderEnabled(name)) {
  console.log(`\nReminder is disabled: ${name}`);
  console.log(statusText(loadNotifications()));
  process.exit(0);
}

const message = pickMessage(reminder);
if (!message) {
  console.error(`\nReminder has no messages: ${name}\n`);
  process.exit(1);
}

console.log(`\nSending reminder: ${name}`);
console.log(message);
try {
  await sendTelegram(message);
  console.log("\nSent to Telegram.\n");
} catch (error) {
  console.error(`\nTelegram send failed: ${errorMessage(error)}\n`);
  process.exit(1);
}
