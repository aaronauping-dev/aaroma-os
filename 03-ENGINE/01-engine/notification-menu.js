#!/usr/bin/env node

/**
 * notification-menu.js
 *
 * Sends a Telegram reply-keyboard menu for toggling notifications.
 * Buttons send normal text messages, which n8n stores in Notion and the
 * local inbox worker processes.
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import os from "os";
import fetch from "node-fetch";
import { loadNotifications, statusText } from "./notifications.js";
import { errorMessage } from "./secret-utils.js";

const HOME = process.env.HOME || os.homedir();
const CHAT_ID_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/telegram-chat-id.json");
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";

// AAN/UIT-SCHAKELAAR voor het knoppen-menu onder je typveld.
// false = menu staat UIT. Het script verwijdert dan juist het plakkende
//         toetsenbord uit Telegram (en stuurt geen nieuwe knoppen).
// true  = menu staat AAN (oorspronkelijk gedrag, knoppen verschijnen weer).
// Tijdelijk uitgezet op 2026-06-09 tijdens herbouw van het taken-systeem.
const MENU_ENABLED = false;

function loadChatId() {
  try {
    return String(JSON.parse(fs.readFileSync(CHAT_ID_PATH, "utf-8")) || "").trim();
  } catch {
    return "";
  }
}

// Verwijdert het plakkende knoppen-menu uit de Telegram-chat.
async function removeMenu() {
  if (!TELEGRAM_BOT_TOKEN) throw new Error("Missing TELEGRAM_BOT_TOKEN in .env");
  const chatId = loadChatId();
  if (!chatId) throw new Error("Missing telegram chat id");

  const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: "Knoppen-menu staat tijdelijk uit.",
      disable_web_page_preview: true,
      reply_markup: { remove_keyboard: true },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    throw new Error(data.description || `Telegram HTTP ${response.status}`);
  }
}

async function sendMenu() {
  if (!TELEGRAM_BOT_TOKEN) throw new Error("Missing TELEGRAM_BOT_TOKEN in .env");
  const chatId = loadChatId();
  if (!chatId) throw new Error("Missing telegram chat id");

  const config = loadNotifications();
  const enabled = Object.values(config.reminders || {}).filter((item) => item.enabled).length;
  const total = Object.values(config.reminders || {}).length;
  const text = [
    "Notifications",
    `${config.quietMode ? "Quiet mode aan" : `${enabled}/${total} actief`}`,
    "",
    "Gebruik de knoppen onder je typveld.",
  ].join("\n");

  const keyboard = [
    ["Status"],
    ["Ene ding aan", "Ene ding uit"],
    ["Beweging aan", "Beweging uit"],
    ["Editing aan", "Editing uit"],
    ["Avond aan", "Avond uit"],
    ["Alles stil", "Defaults"],
  ];

  const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
      reply_markup: {
        keyboard,
        resize_keyboard: true,
        is_persistent: true,
        one_time_keyboard: false,
        input_field_placeholder: "Kies notification aan/uit...",
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    throw new Error(data.description || `Telegram HTTP ${response.status}`);
  }
}

if (MENU_ENABLED) {
  try {
    await sendMenu();
    console.log("Notification menu sent to Telegram.");
  } catch (error) {
    console.error(`Telegram send failed: ${errorMessage(error)}`);
    process.exit(1);
  }
} else {
  try {
    await removeMenu();
    console.log("Notification menu is UIT — plakkend toetsenbord verwijderd uit Telegram.");
  } catch (error) {
    console.error(`Telegram send failed: ${errorMessage(error)}`);
    process.exit(1);
  }
}
