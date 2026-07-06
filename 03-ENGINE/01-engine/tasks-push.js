#!/usr/bin/env node

/**
 * tasks-push.js
 *
 * Sends one clean Telegram task message.
 * Local-first: reads tasks.json and sends only the selected overview out.
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import os from "os";
import fetch from "node-fetch";
import { errorMessage } from "./secret-utils.js";

const HOME = process.env.HOME || os.homedir();
const TASKS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/tasks.json");
const CHAT_ID_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/telegram-chat-id.json");
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";

function loadJSON(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function loadChatId() {
  return String(loadJSON(CHAT_ID_PATH, "") || "").trim();
}

function clusterMap(data) {
  const map = new Map();
  for (const cluster of data.taskClusters || []) map.set(cluster.id, cluster);
  return map;
}

function sortTasks(a, b) {
  const prio = { high: 3, medium: 2, low: 1 };
  const pa = prio[String(a.priority || "").toLowerCase()] || 0;
  const pb = prio[String(b.priority || "").toLowerCase()] || 0;
  if (pa !== pb) return pb - pa;
  return (a.no || 9999) - (b.no || 9999);
}

function actionFor(task) {
  return task.nextAction || `Maak de eerstvolgende stap concreet met /next ${task.no} <stap>.`;
}

function line(task) {
  const high = task.priority === "high" ? " [prioriteit]" : "";
  return `- #${task.no} ${task.title}${high}\n  -> ${actionFor(task)}`;
}

export function buildPrompt() {
  const data = loadJSON(TASKS_PATH, { tasks: [], taskClusters: [], activeFocusTaskId: null });
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const active = tasks.filter((task) => task.status === "Active").sort(sortTasks);
  const focus = active.find((task) => task.id === data.activeFocusTaskId) || active[0];

  if (!active.length) {
    return [
      "Taken",
      "─────────────────────────────",
      "Geen actieve taken.",
      "Kies er één met /move <nr> active.",
    ].join("\n");
  }

  const clusters = clusterMap(data);
  const grouped = new Map();
  for (const task of active) {
    if (focus && task.id === focus.id) continue;
    const key = task.clusterId || "unclustered";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(task);
  }

  const parts = [
    "Taken",
    "─────────────────────────────",
    "Focus",
    line(focus),
    "",
    "Projecttaken",
  ];

  for (const [clusterId, group] of grouped) {
    const cluster = clusters.get(clusterId);
    parts.push("");
    parts.push(cluster?.title || "Niet gegroepeerd");
    group.sort(sortTasks).slice(0, 2).forEach((task) => parts.push(line(task)));
  }

  parts.push("");
  parts.push("Detail: /task <nr>");
  return parts.join("\n");
}

async function sendTelegram(text) {
  if (!TELEGRAM_BOT_TOKEN) throw new Error("Missing TELEGRAM_BOT_TOKEN in .env");
  const chatId = loadChatId();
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
  return data;
}

const prompt = buildPrompt();
console.log("\nTask prompt:\n");
console.log(prompt);

if (process.argv.includes("--preview")) {
  console.log("\nPreview only. Nothing sent.\n");
} else {
  try {
    await sendTelegram(prompt);
    console.log("\nSent to Telegram.\n");
  } catch (error) {
    console.error(`\nTelegram send failed: ${errorMessage(error)}\n`);
    process.exit(1);
  }
}
