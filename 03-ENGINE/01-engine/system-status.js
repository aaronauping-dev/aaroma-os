#!/usr/bin/env node

/**
 * Aaron-System status overview.
 *
 * Read-only check for the local services, scheduled LaunchAgents, logs and
 * common script drift. Designed for Aaron first, developers second.
 */

import fs from "fs";
import path from "path";
import os from "os";
import { spawnSync } from "child_process";

const HOME = process.env.HOME || os.homedir();
const BASE_DIR = path.join(HOME, "Desktop", "Aaron-System");
const ENGINE_DIR = path.join(BASE_DIR, "03-ENGINE", "01-engine");
const SCRIPTS_DIR = path.join(BASE_DIR, "03-ENGINE", "scripts");
const LAUNCH_AGENTS_DIR = path.join(HOME, "Library", "LaunchAgents");

const SERVICES = [
  { name: "Dashboard/API", pattern: "dashboard-server.js", url: "http://localhost:3000/api/actions" },
  { name: "Marvin Telegram bot", pattern: "telegram-bot-v2.js" },
  { name: "Reminder service", pattern: "reminder-service.js" },
  { name: "Local Agent", pattern: "local-agent.js" },
  { name: "Notion inbox watcher", pattern: "inbox-watch.js" },
];

const LAUNCH_AGENTS = [
  "com.aaron.system.local-agent",
  "com.aaron.reminder-service",
  "com.aaron.daily-backup",
  "com.aaron.icm-sync",
  "com.aaron.localstorage-export",
  "com.aaron.security-daily",
  "com.aaron.summary.morning",
  "com.aaron.summary.evening",
  "com.aaroma.local-processor",
  "com.aaroma.local-analyst",
];

const LOGS = [
  path.join(ENGINE_DIR, "logs", "reminder-service.log"),
  path.join(ENGINE_DIR, "logs", "reminder-service.err"),
  path.join(ENGINE_DIR, "logs", "security-daily.log"),
  "/tmp/aaron-daily-maintenance.log",
  "/tmp/aaron-daily-maintenance.err",
  "/tmp/aaron-icm-sync.log",
  "/tmp/aaron-icm-sync.err",
  "/tmp/aaron-localstorage-export.log",
  "/tmp/aaron-localstorage-export.err",
  "/tmp/aaron-system-dashboard.log",
  "/tmp/aaron-system-telegram-bot.log",
];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    timeout: options.timeout || 3000,
  });
  return {
    ok: result.status === 0,
    status: result.status,
    stdout: String(result.stdout || "").trim(),
    stderr: String(result.stderr || "").trim(),
  };
}

function exists(filePath) {
  try {
    return fs.existsSync(filePath);
  } catch {
    return false;
  }
}

function stat(filePath) {
  try {
    return fs.statSync(filePath);
  } catch {
    return null;
  }
}

function checkProcess(pattern) {
  const result = run("pgrep", ["-fl", pattern]);
  if (!result.ok && /Cannot get process list|Operation not permitted|sysmon/i.test(result.stderr)) {
    return { running: null, detail: "process list blocked by macOS permissions" };
  }
  if (!result.stdout) return { running: false, detail: "" };
  const lines = result.stdout.split("\n").filter((line) => !line.includes("system-status.js"));
  return { running: lines.length > 0, detail: lines.join(" | ") };
}

function checkUrl(url) {
  if (!url) return null;
  const result = run("curl", ["-fsS", url], { timeout: 5000 });
  return result.ok && Boolean(result.stdout);
}

function launchAgentStatus(label) {
  const result = run("launchctl", ["list", label]);
  if (!result.ok && /Operation not permitted|not allowed|denied/i.test(result.stderr)) {
    return { loaded: null, pid: "-", lastExit: "-", detail: "launchctl blocked by macOS permissions" };
  }
  if (!result.stdout) return { loaded: false, pid: "-", lastExit: "-" };

  const pid = result.stdout.match(/"PID"\s*=\s*(\d+);/)?.[1] || "-";
  const lastExit = result.stdout.match(/"LastExitStatus"\s*=\s*(-?\d+);/)?.[1] || "0";
  return { loaded: true, pid, lastExit: decodeLaunchExit(lastExit) };
}

function decodeLaunchExit(value) {
  const raw = Number(value);
  if (!Number.isFinite(raw)) return String(value);
  if (raw > 255 && raw % 256 === 0) return `${raw / 256} (raw ${raw})`;
  return String(raw);
}

function recentLine(filePath) {
  if (!exists(filePath)) return "";
  const content = fs.readFileSync(filePath, "utf8").trim();
  if (!content) return "";
  return content.split("\n").slice(-1)[0];
}

function fileAge(filePath) {
  const s = stat(filePath);
  if (!s) return "missing";
  const minutes = Math.round((Date.now() - s.mtimeMs) / 60000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function checkScript(filePath) {
  const s = stat(filePath);
  if (!s) return { exists: false, executable: false };
  return {
    exists: true,
    executable: Boolean(s.mode & 0o111),
    runsWithNode: filePath.endsWith(".js") || filePath.endsWith(".mjs"),
  };
}

function printLine(label, value) {
  console.log(`${label.padEnd(28)} ${value}`);
}

console.log("");
console.log("Aaron-System status");
console.log("===================");
console.log(new Date().toLocaleString("nl-NL"));
console.log("");

console.log("Services");
console.log("--------");
for (const service of SERVICES) {
  const process = checkProcess(service.pattern);
  const urlOk = checkUrl(service.url);
  const bits = [process.running === null ? "unknown" : process.running ? "running" : "not running"];
  if (urlOk !== null) bits.push(urlOk ? "API responds" : "API no response");
  if (process.running === null) bits.push(process.detail);
  printLine(service.name, bits.join(" · "));
}

const processChecksBlocked = SERVICES.some((service) => checkProcess(service.pattern).running === null);
if (processChecksBlocked) {
  console.log("");
  console.log("Note: this terminal cannot read the macOS process list. Double-click");
  console.log("COMMANDS/admin/SYSTEM-STATUS.command for a normal user-facing check.");
}

console.log("");
console.log("LaunchAgents");
console.log("------------");
for (const label of LAUNCH_AGENTS) {
  const status = launchAgentStatus(label);
  const plist = path.join(LAUNCH_AGENTS_DIR, `${label}.plist`);
  const detail = status.loaded === null
    ? `unknown · ${status.detail}`
    : status.loaded
    ? `loaded · pid ${status.pid} · last exit ${status.lastExit}`
    : "not loaded";
  printLine(label, `${detail}${exists(plist) ? "" : " · plist missing"}`);
}

console.log("");
console.log("Important scripts");
console.log("-----------------");
for (const script of [
  path.join(BASE_DIR, "START.command"),
  path.join(SCRIPTS_DIR, "daily-maintenance.sh"),
  path.join(SCRIPTS_DIR, "localstorage-export.sh"),
  path.join(SCRIPTS_DIR, "sync-html-to-icm.js"),
]) {
  const info = checkScript(script);
  const name = path.relative(BASE_DIR, script);
  if (!info.exists) printLine(name, "missing");
  else if (info.runsWithNode) printLine(name, "exists · run with node");
  else printLine(name, info.executable ? "exists · executable" : "exists · not executable");
}

console.log("");
console.log("Recent logs");
console.log("-----------");
for (const logPath of LOGS) {
  if (!exists(logPath)) continue;
  const last = recentLine(logPath);
  const label = logPath.startsWith(BASE_DIR) ? path.relative(BASE_DIR, logPath) : logPath;
  printLine(label.slice(0, 28), `${fileAge(logPath)}${last ? ` · ${last.slice(0, 90)}` : ""}`);
}

console.log("");
console.log("Known cleanup checks");
console.log("--------------------");
const oldBibliotecaExport = path.join(HOME, "Desktop", "Biblioteca", "data", "localstorage-backup-latest.json");
printLine("Old Biblioteca export", exists(oldBibliotecaExport) ? "exists" : "not present");
printLine("Aaron-System root", exists(BASE_DIR) ? BASE_DIR : "missing");
printLine("Engine root", exists(ENGINE_DIR) ? ENGINE_DIR : "missing");
console.log("");
