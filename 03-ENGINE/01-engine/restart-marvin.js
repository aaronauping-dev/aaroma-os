#!/usr/bin/env node

/**
 * restart-marvin.js
 *
 * Safe restart for Marvin:
 * 1. stop existing Telegram bot process when known
 * 2. ensure dashboard/API is running
 * 3. start telegram-bot-v2.js detached
 * 4. print the exact logs to inspect
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import { spawn, spawnSync } from "child_process";
import fetch from "node-fetch";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BOT_PID_FILE = path.join(__dirname, "bot.pid");
const DASHBOARD_PID_FILE = path.join(__dirname, "dashboard-server.pid");
const BOT_LOCK_FILE = path.join(__dirname, ".locks", "telegram-bot.pid");
const API_URL = process.env.API_URL || `http://localhost:${process.env.PORT || 3000}`;

function readPid(file) {
  try {
    if (!fs.existsSync(file)) return null;
    const pid = Number(fs.readFileSync(file, "utf8").trim());
    return Number.isFinite(pid) ? pid : null;
  } catch {
    return null;
  }
}

function isAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function removeIfStale(file) {
  const pid = readPid(file);
  if (pid && isAlive(pid)) return false;
  if (fs.existsSync(file)) fs.unlinkSync(file);
  return true;
}

async function stopKnownBot() {
  const found = spawnSync("pgrep", ["-f", "telegram-bot-v2.js"], { encoding: "utf8" });
  const runningPids = found.status === 0
    ? found.stdout.split(/\s+/).map(Number).filter(Boolean)
    : [];
  const pids = [...new Set([readPid(BOT_PID_FILE), readPid(BOT_LOCK_FILE), ...runningPids].filter(Boolean))];
  for (const pid of pids) {
    if (!isAlive(pid)) continue;
    console.log(`Stopping Marvin PID ${pid}...`);
    process.kill(pid, "SIGTERM");
    await new Promise((resolve) => setTimeout(resolve, 1500));
    if (isAlive(pid)) {
      console.log(`PID ${pid} did not stop with SIGTERM; using SIGKILL.`);
      process.kill(pid, "SIGKILL");
    }
  }

  removeIfStale(BOT_PID_FILE);
  removeIfStale(BOT_LOCK_FILE);
}

async function apiOnline() {
  try {
    const response = await fetch(`${API_URL}/api/actions`, { timeout: 3000 });
    return response.ok;
  } catch {
    return false;
  }
}

async function ensureDashboard() {
  if (await apiOnline()) {
    console.log(`Dashboard/API already online: ${API_URL}`);
    return;
  }

  removeIfStale(DASHBOARD_PID_FILE);
  console.log("Starting dashboard/API...");
  const out = fs.openSync(path.join(__dirname, "dashboard-server.log"), "a");
  const child = spawn(process.execPath, ["dashboard-server.js"], {
    cwd: __dirname,
    env: process.env,
    detached: true,
    stdio: ["ignore", out, out],
  });
  child.unref();
  fs.writeFileSync(DASHBOARD_PID_FILE, `${child.pid}\n`);

  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 700));
    if (await apiOnline()) {
      console.log(`Dashboard/API online (PID ${child.pid}).`);
      return;
    }
  }

  console.log("Dashboard/API did not respond yet. Check dashboard-server.log.");
}

function startMarvin() {
  console.log("Starting Marvin...");
  const out = fs.openSync(path.join(__dirname, "telegram-bot.log"), "a");
  const child = spawn(process.execPath, ["telegram-bot-v2.js"], {
    cwd: __dirname,
    env: process.env,
    detached: true,
    stdio: ["ignore", out, out],
  });
  child.unref();
  fs.writeFileSync(BOT_PID_FILE, `${child.pid}\n`);
  console.log(`Marvin start requested (PID ${child.pid}).`);
  console.log("Logs:");
  console.log("- 03-ENGINE/01-engine/telegram-bot.log");
  console.log("- 03-ENGINE/01-engine/dashboard-server.log");
}

async function main() {
  await stopKnownBot();
  await ensureDashboard();
  startMarvin();
}

main().catch((error) => {
  console.error(`Restart failed: ${error.message}`);
  process.exit(1);
});
