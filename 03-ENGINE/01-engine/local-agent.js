#!/usr/bin/env node

/**
 * local-agent.js
 *
 * One local service for Aaron-System.
 * Starts the local API/dashboard server, reminders, and the Notion Inbox watcher.
 *
 * It deliberately does NOT start telegram-bot-v2.js.
 * Telegram intake stays: Telegram -> n8n Cloud -> Notion -> this local agent.
 */

import "dotenv/config";
import { execSync, spawn } from "child_process";
import { appendAgentActivity } from "./agent-activity.js";

const children = new Map();

function processExists(pattern) {
  try {
    execSync(`pgrep -f "${pattern}"`, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function start(name, args, pattern = args[0]) {
  if (children.has(name)) return;

  if (processExists(pattern)) {
    console.log(`${name} already running. Reusing existing process.`);
    return;
  }

  console.log(`Starting ${name}...`);
  const child = spawn(process.execPath, args, {
    cwd: new URL(".", import.meta.url).pathname,
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  children.set(name, child);

  child.stdout.on("data", (chunk) => {
    const text = String(chunk).trim();
    if (text) console.log(`[${name}] ${text}`);
  });

  child.stderr.on("data", (chunk) => {
    const text = String(chunk).trim();
    if (text) console.error(`[${name}] ${text}`);
  });

  child.on("close", (code) => {
    children.delete(name);
    if (code === 0) {
      console.log(`${name} stopped normally.`);
    } else {
      console.log(`${name} crashed with code ${code}. Not auto-restarting.`);
      console.log(`Restart manually with: node ${args[0]}`);
    }
  });
}

function shutdown() {
  console.log("Stopping Aaron Local Agent...");
  appendAgentActivity({
    agent: "local-agent",
    sessionType: "service-lifecycle",
    summary: "Local Agent gestopt.",
    changed: ["Lokale achtergrondservice is gestopt"],
    files: [],
    next: "Als dashboard/API of Notion watcher nodig zijn, start Local Agent opnieuw.",
    bibliotecaSynced: false,
  });
  for (const child of children.values()) {
    child.kill("SIGTERM");
  }
  setTimeout(() => process.exit(0), 500);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log("╔════════════════════════════════════════════════════════╗");
console.log("║   📍 AARON'S LOCAL AGENT — Local Services             ║");
console.log("║                                                        ║");
console.log("║   • Starts dashboard/API (localhost:3000)             ║");
console.log("║   • Starts reminder service                           ║");
console.log("║   • Watches Notion inbox (if configured)              ║");
console.log("║   • NO Telegram messages from this service            ║");
console.log("║   • Local processing only                             ║");
console.log("║                                                        ║");
console.log("║   Telegram Bot (Marvin) runs separately               ║");
console.log("║   Stop with: Ctrl+C                                   ║");
console.log("╚════════════════════════════════════════════════════════╝\n");

appendAgentActivity({
  agent: "local-agent",
  sessionType: "service-lifecycle",
  summary: "Local Agent gestart.",
  changed: [
    "Dashboard/API wordt beheerd",
    "Reminder service wordt beheerd",
    "Notion inbox watcher wordt gestart als configuratie aanwezig is",
  ],
  files: [],
  next: "Marvin kan via de API schrijven zodra dashboard-server.js draait; reminders worden door de Local Agent bijgehouden.",
  bibliotecaSynced: false,
});

start("dashboard", ["dashboard-server.js"], "dashboard-server.js");
start("reminder-service", ["reminder-service.js"], "reminder-service.js");

if (process.env.NOTION_API_KEY && process.env.NOTION_UNIVERSAL_INBOX_DATABASE_ID) {
  start("inbox-watch", ["inbox-watch.js"], "inbox-watch.js");
} else {
  console.log("Notion inbox watcher skipped: Notion config is not set in .env.");
}

if (children.size === 0) {
  console.log("No child services needed right now. Local Agent will stay idle.");
}

setInterval(() => {
  // Keep the LaunchAgent process alive even when all services are already running elsewhere.
}, 60 * 60 * 1000);
