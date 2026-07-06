#!/usr/bin/env node

/**
 * projects-push.js
 *
 * Stuurt één Telegram-bericht met alle actieve taken gegroepeerd per project.
 * Minimalistisch: cluster, taak, volgende stap.
 *
 * Gebruik: npm run push:projects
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

function truncate(text, max = 80) {
  if (!text) return "";
  const clean = text.replace(/\n/g, " ").trim();
  return clean.length > max ? clean.slice(0, max - 1) + "…" : clean;
}

function priorityFlag(priority) {
  if (!priority) return "";
  if (priority.toLowerCase() === "high") return " ⚡";
  return "";
}

function buildMessage() {
  const data = loadJSON(TASKS_PATH, { tasks: [], taskClusters: [] });
  const allTasks = Array.isArray(data.tasks) ? data.tasks : [];
  const clusters = Array.isArray(data.taskClusters) ? data.taskClusters : [];

  const activeTasks = allTasks.filter((t) => t.status === "Active");

  if (!activeTasks.length) {
    return "✅ Geen actieve taken.";
  }

  // Groepeer per cluster
  const byCluster = new Map();
  for (const task of activeTasks) {
    const cid = task.clusterId || "overig";
    if (!byCluster.has(cid)) byCluster.set(cid, []);
    byCluster.get(cid).push(task);
  }

  // Sorteer taken per cluster: high eerst, dan op nummer
  const prio = { high: 3, medium: 2, low: 1 };
  for (const tasks of byCluster.values()) {
    tasks.sort((a, b) => {
      const pa = prio[String(a.priority || "").toLowerCase()] || 0;
      const pb = prio[String(b.priority || "").toLowerCase()] || 0;
      if (pa !== pb) return pb - pa;
      return (a.no || 9999) - (b.no || 9999);
    });
  }

  // Cluster-titels opzoeken
  const clusterTitle = (id) => {
    const c = clusters.find((x) => x.id === id);
    return c?.title || id;
  };

  // Datum header
  const today = new Date().toLocaleDateString("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  const lines = [`📋 *Projecten — ${today}*`, ""];

  for (const [clusterId, tasks] of byCluster.entries()) {
    const title = clusterTitle(clusterId);
    lines.push(`▸ ${title} (${tasks.length})`);

    for (const task of tasks) {
      const flag = priorityFlag(task.priority);
      lines.push(`  #${task.no} ${task.title}${flag}`);
      if (task.nextAction) {
        lines.push(`  → ${truncate(task.nextAction)}`);
      }
    }

    lines.push("");
  }

  lines.push(`${activeTasks.length} taken actief`);

  return lines.join("\n");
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
      parse_mode: "Markdown",
      disable_web_page_preview: true,
    }),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok === false) {
    throw new Error(result.description || `Telegram HTTP ${response.status}`);
  }
}

const message = buildMessage();
console.log("\n" + message + "\n");

try {
  await sendTelegram(message);
  console.log("Verzonden naar Telegram.\n");
} catch (err) {
  console.error(`Telegram mislukt: ${errorMessage(err)}\n`);
  process.exit(1);
}
