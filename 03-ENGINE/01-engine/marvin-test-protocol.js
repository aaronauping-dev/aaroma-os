#!/usr/bin/env node

/**
 * marvin-test-protocol.js
 *
 * Layered test protocol for Marvin.
 *
 * Default mode is non-destructive:
 * - checks config, syntax, local files, API reachability and shared logs
 *
 * Use --write-test to create one real test capture through the verified Actions API.
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import fetch from "node-fetch";
import { fileURLToPath } from "url";
import { getBotProcessInfo } from "./process-manager.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const API_URL = process.env.API_URL || `http://localhost:${process.env.PORT || 3000}`;
const WRITE_TEST = process.argv.includes("--write-test");
const BOT_PID_FILE = path.join(__dirname, "bot.pid");

const results = [];

function pass(name, detail = "") {
  results.push({ ok: true, name, detail });
}

function fail(name, detail = "") {
  results.push({ ok: false, name, detail });
}

function exists(relPath) {
  return fs.existsSync(path.join(ROOT, relPath));
}

function checkFile(relPath) {
  if (exists(relPath)) pass(`file: ${relPath}`);
  else fail(`file: ${relPath}`, "missing");
}

function checkSyntax(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const result = spawnSync(process.execPath, ["--check", fullPath], { encoding: "utf8" });
  if (result.status === 0) pass(`syntax: ${relPath}`);
  else fail(`syntax: ${relPath}`, (result.stderr || result.stdout || "").trim());
}

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* endpoint may return text */
    }
    return { response, json, text };
  } finally {
    clearTimeout(timeout);
  }
}

async function checkApi() {
  try {
    const { response, json } = await fetchJson(`${API_URL}/api/actions`);
    if (response.ok && Array.isArray(json?.actions)) {
      pass("api: actions endpoint", `${json.actions.length} actions`);
    } else {
      fail("api: actions endpoint", `HTTP ${response.status}`);
    }
  } catch (error) {
    fail("api: actions endpoint", error.message);
  }
}

async function checkWritePath() {
  if (!WRITE_TEST) {
    pass("write test", "skipped; run with --write-test for real capture");
    return;
  }

  try {
    const text = `[TEST] Marvin protocol ${new Date().toISOString()}`;
    const { response, json, text: raw } = await fetchJson(`${API_URL}/api/actions/capture`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        _agent: "marvin",
        text,
        domain: "tech",
        type: "marvin-test",
      }),
    });

    if (response.ok && json?.verified) {
      pass("write: verified capture", json.message || text);
    } else {
      fail("write: verified capture", json?.message || raw || `HTTP ${response.status}`);
    }
  } catch (error) {
    fail("write: verified capture", error.message);
  }
}

function checkSharedLog() {
  const logFile = path.join(ROOT, "01-DATA", "data", "agent-activity-log.json");
  try {
    const data = JSON.parse(fs.readFileSync(logFile, "utf8"));
    const entries = Array.isArray(data.entries) ? data.entries.length : 0;
    if (entries > 0) pass("agent log: readable", `${entries} entries`);
    else fail("agent log: readable", "no entries");
  } catch (error) {
    fail("agent log: readable", error.message);
  }
}

function checkBotLock() {
  const info = getBotProcessInfo();
  if (info.running) pass("marvin process lock", `running pid ${info.pid}`);
  else {
    try {
      const pid = Number(fs.readFileSync(BOT_PID_FILE, "utf8").trim());
      process.kill(pid, 0);
      pass("marvin process", `running pid ${pid}; lock missing or stale`);
    } catch {
      fail("marvin process lock", info.pid ? `stale/not running pid ${info.pid}` : "not running");
    }
  }
}

async function main() {
  console.log("Marvin Test Protocol");
  console.log("====================");
  console.log(`Mode: ${WRITE_TEST ? "write-test" : "dry-check"}`);
  console.log(`API: ${API_URL}`);
  console.log("");

  if (process.env.TELEGRAM_BOT_TOKEN) pass("env: TELEGRAM_BOT_TOKEN", "present");
  else fail("env: TELEGRAM_BOT_TOKEN", "missing");

  if (process.env.ANTHROPIC_API_KEY) pass("env: ANTHROPIC_API_KEY", "present");
  else fail("env: ANTHROPIC_API_KEY", "missing");

  [
    "03-ENGINE/01-engine/telegram-bot-v2.js",
    "03-ENGINE/01-engine/actions.js",
    "03-ENGINE/01-engine/dashboard-server.js",
    "03-ENGINE/01-engine/agent-activity.js",
    "01-DATA/data/agent-activity-log.json",
    "02-CONTEXT/04-tech/05-local-agents/AGENT-ACTIVITY-LOG.md",
    "10-Biblioteca/START-HIER.md",
  ].forEach(checkFile);

  [
    "03-ENGINE/01-engine/telegram-bot-v2.js",
    "03-ENGINE/01-engine/actions.js",
    "03-ENGINE/01-engine/dashboard-server.js",
    "03-ENGINE/01-engine/agent-activity.js",
  ].forEach(checkSyntax);

  checkBotLock();
  checkSharedLog();
  await checkApi();
  await checkWritePath();

  const failed = results.filter((result) => !result.ok);
  for (const result of results) {
    const icon = result.ok ? "OK" : "FAIL";
    console.log(`${icon.padEnd(4)} ${result.name}${result.detail ? ` - ${result.detail}` : ""}`);
  }

  console.log("");
  console.log(failed.length ? `Result: ${failed.length} failed check(s)` : "Result: all checks passed");
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(`Protocol failed: ${error.message}`);
  process.exit(1);
});
