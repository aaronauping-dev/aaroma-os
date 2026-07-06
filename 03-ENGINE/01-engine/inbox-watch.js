#!/usr/bin/env node

/**
 * inbox-watch.js
 *
 * Lightweight local loop that processes the Notion Inbox every few seconds.
 * This makes Telegram menu buttons feel responsive while keeping the
 * cloud->Notion->Mac architecture intact.
 */

import { spawn } from "child_process";

const INTERVAL_MS = Number(process.env.INBOX_WATCH_INTERVAL_MS || 15000);
let running = false;

function runOnce() {
  if (running) return;
  running = true;

  const child = spawn(process.execPath, ["notion-inbox-worker.js", "--process", "--notify"], {
    cwd: new URL(".", import.meta.url).pathname,
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout.on("data", (chunk) => {
    const text = String(chunk).trim();
    if (text && !text.includes("No new inbox items found")) console.log(text);
  });

  child.stderr.on("data", (chunk) => {
    const text = String(chunk).trim();
    if (text) console.error(text);
  });

  child.on("close", () => {
    running = false;
  });
}

console.log("Watching Notion Inbox.");
console.log(`Processing every ${Math.round(INTERVAL_MS / 1000)} seconds.`);
console.log("Leave this window open. Stop with Ctrl+C.\n");

runOnce();
setInterval(runOnce, INTERVAL_MS);
