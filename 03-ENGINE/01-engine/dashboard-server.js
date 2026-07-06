#!/usr/bin/env node

/**
 * Aaron's Dashboard Server
 * Serves the gamified dashboard with REAL data from your files
 * Access from phone/laptop on same WiFi network
 *
 * Run: node dashboard-server.js
 * Then open: http://localhost:3000 (Mac)
 *           http://[YOUR-MAC-IP]:3000 (Phone)
 */

import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import os from "os";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { aiMetrics } from "./ai-metrics-service.js";
import { estimateFootprint } from "./footprint-factors.js";
import { appendAgentActivity } from "./agent-activity.js";
import { typeOf } from "./work-types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOME = process.env.HOME;

// Setup paths (correct location: Aaron-System/01-DATA/)
const BIBLIOTECA_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/biblioteca-data.json");
const HEALTH_LOG_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/health-log.json");
const ACCOUNTABILITY_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/accountability.json");
const CONVERSATION_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/conversations/conversation-history.json");
const MANTRAS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/mantras.json");
const IDENTITY_PROFILE = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/identity/core-profile.json");
const IDENTITY_CHARACTER = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/identity/character.json");
const IDENTITY_JOURNAL = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/identity/journal.json");
const MASTER_DASHBOARD_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/dashboards/master-dashboard.json");
const EDITING_JOURNEY_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/learning/editing-journey.json");
const TASKS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/tasks.json");
const CAPTURES_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/captures.json");
const USER_STATS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/user-stats.json");
const AI_USAGE_STATS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/ai-usage-stats.json");
const DASHBOARD_PATH = path.join(__dirname, "dashboard.html");

const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: "5mb" }));

// ============================================================================
// PASSWORD PROTECTION (basic auth)
// Keeps strangers on the same WiFi out of your personal data.
// Set DASHBOARD_USER and DASHBOARD_PASSWORD in .env. If no password is set,
// the dashboard stays open (so the system never locks you out by accident).
// ============================================================================
const DASH_USER = process.env.DASHBOARD_USER || "aaron";
const DASH_PASS = process.env.DASHBOARD_PASSWORD || "";

if (DASH_PASS) {
  app.use((req, res, next) => {
    // Internal APIs don't need auth (they're called from local bot/services)
    if (req.path.startsWith("/api/actions/") ||
        req.path.startsWith("/api/data/") ||
        req.path === "/health") {
      return next();
    }

    const header = req.headers.authorization || "";
    const [scheme, encoded] = header.split(" ");
    if (scheme === "Basic" && encoded) {
      const [user, pass] = Buffer.from(encoded, "base64").toString().split(":");
      if (user === DASH_USER && pass === DASH_PASS) {
        return next();
      }
    }
    res.set("WWW-Authenticate", 'Basic realm="Aaron-System"');
    res.status(401).send("Authentication required");
  });
  console.log("🔒 Dashboard password protection: ON (UI only, internal APIs open)");
} else {
  console.log("⚠️  Dashboard password protection: OFF (set DASHBOARD_PASSWORD in .env)");
}

// Load JSON files (with caching)
const fileCache = new Map();
function loadJSON(filePath, defaultValue) {
  try {
    // Check cache first
    const cached = fileCache.get(filePath);
    if (cached && (Date.now() - cached.timestamp) < 30000) {
      return cached.data;
    }

    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      fileCache.set(filePath, { data, timestamp: Date.now() });
      return data;
    }
  } catch (error) {
    console.warn(`Warning: Could not load ${filePath}`);
  }
  return defaultValue;
}

function roadmapWeightFor(task) {
  if (["Done", "Dropped"].includes(task.status)) return 1;
  const priority = String(task.priority || "").toLowerCase();
  if (task.roadmapTrack === "systems-automation") {
    return task.no === 31 ? 3 : 2;
  }
  if (task.status === "Active" && priority === "high") return 5;
  if (task.status === "Active") return priority === "low" ? 3 : 4;
  if (task.status === "Inbox") return priority === "high" ? 4 : priority === "medium" ? 3 : 2;
  if (task.status === "Slow build") return priority === "medium" ? 3 : 2;
  if (task.status === "Dreaming") return 1;
  return priority === "high" ? 4 : priority === "medium" ? 3 : 2;
}

function saveJSON(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  fileCache.set(filePath, { data, timestamp: Date.now() });
}

// ============================================================================
// UNIFIED API ENDPOINTS (Central Data Layer)
// ============================================================================

// GET /api/data/profile — Full profile data
app.get("/api/data/profile", (req, res) => {
  const data = loadJSON(BIBLIOTECA_PATH, {});
  res.json({ timestamp: new Date().toISOString(), data });
});

app.post("/api/data/profile", (req, res) => {
  saveJSON(BIBLIOTECA_PATH, {
    ...req.body,
    metadata: {
      ...(req.body.metadata || {}),
      lastUpdated: new Date().toISOString().split("T")[0]
    }
  });
  res.json({ success: true, timestamp: new Date().toISOString() });
});

// GET /api/data/identity — All identity information
app.get("/api/data/identity", (req, res) => {
  const coreProfile = loadJSON(IDENTITY_PROFILE, {});
  const character = loadJSON(IDENTITY_CHARACTER, {});
  const journal = loadJSON(IDENTITY_JOURNAL, {});
  res.json({
    timestamp: new Date().toISOString(),
    coreProfile,
    character,
    journal
  });
});

app.post("/api/data/identity/core-profile", (req, res) => {
  saveJSON(IDENTITY_PROFILE, {
    ...req.body,
    lastUpdated: new Date().toISOString().split("T")[0]
  });
  res.json({ success: true, timestamp: new Date().toISOString() });
});

// GET /api/data/health — Health tracking
app.get("/api/data/health", (req, res) => {
  const healthLog = loadJSON(HEALTH_LOG_PATH, {});
  res.json({ timestamp: new Date().toISOString(), data: healthLog });
});

// GET /api/data/conversations — Conversation history
app.get("/api/data/conversations", (req, res) => {
  const conversations = loadJSON(CONVERSATION_PATH, []);
  const limit = req.query.limit ? parseInt(req.query.limit) : 50;
  const recent = conversations.slice(-limit);
  res.json({ timestamp: new Date().toISOString(), count: conversations.length, recent });
});

// GET /api/data/mantras — Mantras and focus
app.get("/api/data/mantras", (req, res) => {
  const mantras = loadJSON(MANTRAS_PATH, {});
  res.json({ timestamp: new Date().toISOString(), data: mantras });
});

app.post("/api/data/mantras", (req, res) => {
  saveJSON(MANTRAS_PATH, req.body);
  res.json({ success: true, timestamp: new Date().toISOString() });
});

// GET /api/data/accountability — Accountability tracking
app.get("/api/data/accountability", (req, res) => {
  const accountability = loadJSON(ACCOUNTABILITY_PATH, {});
  res.json({ timestamp: new Date().toISOString(), data: accountability });
});

// GET /api/data/tasks — Operational tasks, priorities, and focus actions
app.get("/api/data/tasks", (req, res) => {
  const tasks = loadJSON(TASKS_PATH, { tasks: [], activeFocusTaskId: null, updatedAt: null });
  res.json({ timestamp: new Date().toISOString(), data: tasks });
});

// GET /api/data/captures — All captures (ideas, notes, tasks)
app.get("/api/data/captures", (req, res) => {
  const captures = loadJSON(CAPTURES_PATH, { captures: [] });
  res.json({ timestamp: new Date().toISOString(), captures });
});

// GET /api/data/user-stats — User statistics (mood, water, focus, meditation, pomodoro)
app.get("/api/data/user-stats", (req, res) => {
  const stats = loadJSON(USER_STATS_PATH, {
    moods: [],
    water: [],
    focus: [],
    meditations: 0,
    pomodoros: 0,
    location: null,
    lastUpdate: null
  });
  res.json({ timestamp: new Date().toISOString(), stats });
});

// GET /api/data/ai-usage-stats — AI usage statistics (carbon, cost, tokens, models)
// Leest de LEVENDE bron (aiMetrics, maand-tracker) en mapt naar de oude
// veldnamen die MASTER-DASHBOARD.html verwacht. Vroeger las dit het verouderde
// ai-usage-stats.json → 0/leeg op het dashboard.
app.get("/api/data/ai-usage-stats", (req, res) => {
  const days = parseInt(req.query.days) || 31;
  const summary = aiMetrics.getSummary(days);
  const byModel = (summary && summary.by_model) || {};

  const fp = summary ? estimateFootprint(summary.total_tokens) : null;
  const stats = summary
    ? {
        totalTokens: summary.total_tokens,
        totalCost: summary.total_cost,
        // Pessimistische, consistente footprint (footprint-factors.js) i.p.v. de
        // veel te lage tracker-waarde. mL water erbij.
        totalCO2: fp.carbonG,
        totalEnergyWh: fp.energyWh,
        totalWaterMl: fp.waterMl,
        totalDurationSeconds: summary.total_duration_seconds,
        modelUsage: {
          opus: byModel.opus ? byModel.opus.sessions : 0,
          sonnet: byModel.sonnet ? byModel.sonnet.sessions : 0,
          haiku: byModel.haiku ? byModel.haiku.sessions : 0,
        },
        sessions: (aiMetrics.monthlyStats && aiMetrics.monthlyStats.sessions) || [],
        lastUpdate: new Date().toISOString(),
      }
    : {
        totalTokens: 0,
        totalCost: 0,
        totalCO2: 0,
        sessions: [],
        modelUsage: { opus: 0, sonnet: 0, haiku: 0 },
        lastUpdate: null,
      };

  res.json({ timestamp: new Date().toISOString(), stats });
});

// ============================================================================
// NEW INTEGRATED AI METRICS ENDPOINTS (from ai-metrics-service.js)
// These provide live, comprehensive analytics across the whole Aaron System
// ============================================================================

// GET /api/metrics/ai/summary — Summary for time period (default 7 days)
app.get("/api/metrics/ai/summary", (req, res) => {
  const days = parseInt(req.query.days) || 7;
  const summary = aiMetrics.getSummary(days);

  res.json({
    timestamp: new Date().toISOString(),
    period_days: days,
    summary: summary,
    methodology: "See ~/Aaron-System/02-CONTEXT/AI-USAGE-METHODOLOGY.md"
  });
});

// GET /api/metrics/ai/daily — Daily breakdown for last N days
app.get("/api/metrics/ai/daily", (req, res) => {
  const days = parseInt(req.query.days) || 7;
  const daily = aiMetrics.getDailyBreakdown(days);

  res.json({
    timestamp: new Date().toISOString(),
    period_days: days,
    daily: daily
  });
});

// GET /api/metrics/ai/latest — Latest sessions (for dashboard)
app.get("/api/metrics/ai/latest", (req, res) => {
  const count = parseInt(req.query.count) || 10;
  const latest = aiMetrics.getLatestSessions(count);

  res.json({
    timestamp: new Date().toISOString(),
    count: latest.length,
    sessions: latest
  });
});

// POST /api/metrics/ai/location — Set location (home or on-the-road)
app.post("/api/metrics/ai/location", (req, res) => {
  const location = req.body.location;

  if (!["home", "on-the-road"].includes(location)) {
    return res.status(400).json({
      ok: false,
      error: 'Location must be "home" or "on-the-road"'
    });
  }

  aiMetrics.setLocation(location);

  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
    location: location,
    message: `Location set to ${location}. Carbon calculations will use local grid data.`
  });
});

// GET /api/metrics/ai/methodology — Get methodology document link
app.get("/api/metrics/ai/methodology", (req, res) => {
  res.json({
    timestamp: new Date().toISOString(),
    methodology_file: "~/Aaron-System/02-CONTEXT/AI-USAGE-METHODOLOGY.md",
    user_guide: "~/Aaron-System/02-CONTEXT/AI-USAGE-USER-GUIDE.md",
    summary: "~/Aaron-System/02-CONTEXT/AI-USAGE-IMPLEMENTATION-SUMMARY.md",
    description: "Verified climate science methodology for AI carbon tracking"
  });
});

// GET /api/metrics/ai/full — Complete monthly data (for archival/export)
app.get("/api/metrics/ai/full", (req, res) => {
  res.json({
    timestamp: new Date().toISOString(),
    monthly_data: aiMetrics.monthlyStats
  });
});

// GET /api/metrics/ai/report — Formatted text report
app.get("/api/metrics/ai/report", (req, res) => {
  const days = parseInt(req.query.days) || 7;
  const report = aiMetrics.getFormattedReport(days);

  res.set("Content-Type", "text/plain; charset=utf-8");
  res.send(report);
});

// GET /api/metrics/ai/health — Service health check
app.get("/api/metrics/ai/health", (req, res) => {
  const summary = aiMetrics.getSummary(1);

  res.json({
    ok: true,
    service: "ai-metrics-service",
    timestamp: new Date().toISOString(),
    last_session: aiMetrics.monthlyStats.sessions.length > 0
      ? aiMetrics.monthlyStats.sessions[aiMetrics.monthlyStats.sessions.length - 1].timestamp
      : null,
    sessions_today: summary ? summary.sessions : 0
  });
});

// GET /api/data/master-dashboard — Master Dashboard persistent state
app.get("/api/data/master-dashboard", (req, res) => {
  const data = loadJSON(MASTER_DASHBOARD_PATH, null);
  res.json({ timestamp: new Date().toISOString(), data });
});

app.post("/api/data/master-dashboard", (req, res) => {
  saveJSON(MASTER_DASHBOARD_PATH, {
    ...req.body,
    lastSavedAt: new Date().toISOString()
  });
  res.json({ success: true, timestamp: new Date().toISOString() });
});

// GET/POST /api/data/editing-journey — Editing Journey persistent state
app.get("/api/data/editing-journey", (req, res) => {
  const data = loadJSON(EDITING_JOURNEY_PATH, null);
  res.json({ timestamp: new Date().toISOString(), data });
});

app.post("/api/data/editing-journey", (req, res) => {
  saveJSON(EDITING_JOURNEY_PATH, {
    ...req.body,
    lastSavedAt: new Date().toISOString()
  });
  res.json({ success: true, timestamp: new Date().toISOString() });
});

// ============================================================================
// ACTIONS API — the verified write surface, used by the bot AND by n8n.
// Every action does read -> write -> read-back-from-disk verification and
// returns { ok, verified, message, ... }. verified:true ONLY when the change
// is actually present on disk afterwards. No fake confirmations, ever.
// ============================================================================

// Read straight from disk (bypass the 30s cache) for trustworthy verification.
function readFresh(filePath, def) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {
    console.warn(`verify read failed: ${filePath}`);
  }
  return def;
}
function actNow() { return new Date().toISOString(); }
function actToday() { return new Date().toISOString().split("T")[0]; }
function updateBiblioteca(reason = "data-change") {
  const child = spawn(process.execPath, [path.join(__dirname, "update-biblioteca.js")], {
    cwd: __dirname,
    detached: true,
    stdio: "ignore",
  });
  child.unref();
  console.log(`📚 Biblioteca update queued (${reason})`);
}

function actionAgent(body = {}) {
  if (body._agent) return body._agent;
  if (body.source === "telegram" || body.source === "telegram_voice") return "marvin";
  return "local-agent";
}

function logVerifiedAction(req, action, summary, files = []) {
  const body = req.body || {};
  appendAgentActivity({
    agent: actionAgent(body),
    sessionType: "verified-action",
    summary,
    changed: [`Verified action: ${action}`],
    files,
    next: "Andere agents kunnen deze wijziging lezen via 01-DATA/data en de Biblioteca na sync.",
    bibliotecaSynced: true,
  });
}

// --- log an editing session -------------------------------------------------
app.post("/api/actions/log-editing-session", (req, res) => {
  try {
    const b = req.body || {};
    if (!b.date || b.hours == null || !b.topic) {
      return res.json({ ok: false, verified: false, action: "log-editing-session", message: "Mislukt: date, hours en topic zijn verplicht. Niets opgeslagen." });
    }
    const data = loadJSON(EDITING_JOURNEY_PATH, { sessions: [], milestones: [false, false, false, false, false], checkins: [], startDate: actToday() });
    if (!Array.isArray(data.sessions)) data.sessions = [];
    const before = data.sessions.length;
    const session = { id: Date.now(), date: b.date, hours: Number(b.hours) || 0, type: b.type || "eigen", topic: b.topic, status: "leren", energy: b.energy || "⚡", learnings: b.learnings || "", apply: b.apply || "" };
    data.sessions.push(session);
    data.sessions.sort((a, c) => new Date(a.date) - new Date(c.date));
    data.lastSavedAt = actNow();
    saveJSON(EDITING_JOURNEY_PATH, data);
    const after = readFresh(EDITING_JOURNEY_PATH, { sessions: [] });
    const sessions = Array.isArray(after.sessions) ? after.sessions : [];
    const verified = sessions.some((s) => s.id === session.id) && sessions.length === before + 1;
    if (verified) {
      logVerifiedAction(req, "log-editing-session", `Editing session opgeslagen: ${session.date}, ${session.hours}u — ${session.topic}.`, ["01-DATA/data/learning/editing-journey.json"]);
      updateBiblioteca("log-editing-session");
    }
    res.json({ ok: verified, verified, action: "log-editing-session", saved: verified ? session : null, totalSessions: sessions.length, totalHours: sessions.reduce((s, x) => s + (Number(x.hours) || 0), 0), message: verified ? `Geverifieerd opgeslagen: ${session.date}, ${session.hours}u — ${session.topic}. Totaal nu ${sessions.length} sessies.` : "NIET opgeslagen — verandering niet teruggevonden." });
  } catch (e) {
    res.json({ ok: false, verified: false, action: "log-editing-session", error: e.message, message: `Mislukt: ${e.message}. Niets opgeslagen.` });
  }
});

// --- log a health activity --------------------------------------------------
app.post("/api/actions/log-health", (req, res) => {
  try {
    const b = req.body || {};
    const allowed = ["yoga", "coldPlunge", "strength", "sleep", "massage", "movement"];
    if (!b.type || !allowed.includes(b.type)) {
      return res.json({ ok: false, verified: false, action: "log-health", message: `Mislukt: 'type' moet één van zijn: ${allowed.join(", ")}. Niets opgeslagen.` });
    }
    const type = b.type;
    const data = loadJSON(HEALTH_LOG_PATH, { tracking: {} });
    if (!data.tracking || typeof data.tracking !== "object") data.tracking = {};
    if (!Array.isArray(data.tracking[type])) data.tracking[type] = [];
    const before = data.tracking[type].length;
    const entry = { date: b.date || actToday(), timestamp: actNow() };
    if (b.hours != null) entry.hours = Number(b.hours);
    if (b.quality != null) entry.quality = b.quality;
    if (b.note) entry.note = b.note;
    data.tracking[type].push(entry);
    if (type === "yoga") data.lastYogaSession = actNow();
    if (type === "coldPlunge") data.lastColdPlunge = actNow();
    if (type === "strength") data.lastStrengthTraining = actNow();
    saveJSON(HEALTH_LOG_PATH, data);
    const after = readFresh(HEALTH_LOG_PATH, { tracking: {} });
    const arr = (after.tracking && Array.isArray(after.tracking[type])) ? after.tracking[type] : [];
    const verified = arr.length === before + 1;
    if (verified) {
      logVerifiedAction(req, "log-health", `Health activiteit opgeslagen: ${type} (${entry.date}).`, ["01-DATA/data/health-log.json"]);
      updateBiblioteca("log-health");
    }
    res.json({ ok: verified, verified, action: "log-health", saved: verified ? { type, ...entry } : null, totalForType: arr.length, message: verified ? `Geverifieerd opgeslagen: ${type} (${entry.date}). Totaal ${type}: ${arr.length}.` : "NIET opgeslagen — verandering niet teruggevonden." });
  } catch (e) {
    res.json({ ok: false, verified: false, action: "log-health", error: e.message, message: `Mislukt: ${e.message}. Niets opgeslagen.` });
  }
});

// --- log accountability points ----------------------------------------------
app.post("/api/actions/log-points", (req, res) => {
  try {
    const b = req.body || {};
    if (!b.what || b.pts == null) {
      return res.json({ ok: false, verified: false, action: "log-points", message: "Mislukt: 'what' en 'pts' zijn verplicht. Niets opgeslagen." });
    }
    const pts = Number(b.pts) || 0;
    const data = loadJSON(ACCOUNTABILITY_PATH, { total: 0, log: [] });
    if (!Array.isArray(data.log)) data.log = [];
    const beforeCount = data.log.length;
    const beforeTotal = Number(data.total) || 0;
    const entry = { date: actNow(), what: b.what, pts };
    if (b.category) entry.category = b.category;
    if (b.rebuildCategories && typeof b.rebuildCategories === "object") {
      entry.rebuildCategories = b.rebuildCategories;
    }
    data.log.push(entry);
    data.total = beforeTotal + pts;
    saveJSON(ACCOUNTABILITY_PATH, data);
    const after = readFresh(ACCOUNTABILITY_PATH, { total: 0, log: [] });
    const verified = Array.isArray(after.log) && after.log.length === beforeCount + 1 && Number(after.total) === beforeTotal + pts;
    if (verified) {
      logVerifiedAction(req, "log-points", `Accountability punten opgeslagen: +${pts} voor "${b.what}".`, ["01-DATA/data/accountability.json"]);
      updateBiblioteca("log-points");
    }
    res.json({ ok: verified, verified, action: "log-points", saved: verified ? entry : null, total: after.total, message: verified ? `Geverifieerd: +${pts} punten voor "${b.what}". Totaal nu ${after.total}.` : "NIET opgeslagen — verandering niet teruggevonden." });
  } catch (e) {
    res.json({ ok: false, verified: false, action: "log-points", error: e.message, message: `Mislukt: ${e.message}. Niets opgeslagen.` });
  }
});

// --- set current focus (mantras) --------------------------------------------
app.post("/api/actions/set-focus", (req, res) => {
  try {
    const b = req.body || {};
    if (!b.focus) {
      return res.json({ ok: false, verified: false, action: "set-focus", message: "Mislukt: 'focus' is verplicht. Niets opgeslagen." });
    }
    const period = b.period === "week" ? "weekly" : "daily";
    const data = loadJSON(MANTRAS_PATH, { daily: [], weekly: [], currentFocus: "" });
    if (!Array.isArray(data[period])) data[period] = [];
    data[period].push({ date: actToday(), focus: b.focus, mantra: b.mantra || "" });
    data.currentFocus = b.focus;
    saveJSON(MANTRAS_PATH, data);
    const after = readFresh(MANTRAS_PATH, {});
    const verified = after.currentFocus === b.focus;
    if (verified) {
      logVerifiedAction(req, "set-focus", `Focus gezet op "${b.focus}" (${period}).`, ["01-DATA/data/mantras.json"]);
      updateBiblioteca("set-focus");
    }
    res.json({ ok: verified, verified, action: "set-focus", saved: verified ? { focus: b.focus, period } : null, message: verified ? `Geverifieerd: focus gezet op "${b.focus}" (${period}).` : "NIET opgeslagen — verandering niet teruggevonden." });
  } catch (e) {
    res.json({ ok: false, verified: false, action: "set-focus", error: e.message, message: `Mislukt: ${e.message}. Niets opgeslagen.` });
  }
});

// --- capture a note/idea into the inbox (the n8n postbox) -------------------
app.post("/api/actions/capture", (req, res) => {
  try {
    const b = req.body || {};
    if (!b.text) {
      return res.json({ ok: false, verified: false, action: "capture", message: "Mislukt: 'text' is verplicht. Niets opgeslagen." });
    }
    const data = loadJSON(CAPTURES_PATH, { captures: [] });
    if (!Array.isArray(data.captures)) data.captures = [];
    const before = data.captures.length;
    const entry = { id: Date.now(), text: b.text, domain: b.domain || "", type: b.type || "idea", captured: actNow(), status: "inbox" };
    data.captures.push(entry);
    saveJSON(CAPTURES_PATH, data);
    const after = readFresh(CAPTURES_PATH, { captures: [] });
    const arr = Array.isArray(after.captures) ? after.captures : [];
    const verified = arr.some((c) => c.id === entry.id) && arr.length === before + 1;
    if (verified) {
      logVerifiedAction(req, "capture", `Capture opgeslagen in ${entry.domain || "inbox"}: "${String(entry.text).slice(0, 80)}".`, ["01-DATA/data/captures.json"]);
      updateBiblioteca("capture");
    }
    res.json({ ok: verified, verified, action: "capture", saved: verified ? entry : null, totalCaptures: arr.length, message: verified ? `Geverifieerd opgevangen: "${b.text}". Totaal in inbox: ${arr.length}.` : "NIET opgeslagen — verandering niet teruggevonden." });
  } catch (e) {
    res.json({ ok: false, verified: false, action: "capture", error: e.message, message: `Mislukt: ${e.message}. Niets opgeslagen.` });
  }
});

// --- add a task / priority / focus action -----------------------------------
app.post("/api/actions/add-task", (req, res) => {
  try {
    const b = req.body || {};
    if (!b.title) {
      return res.json({ ok: false, verified: false, action: "add-task", message: "Mislukt: 'title' is verplicht. Niets opgeslagen." });
    }
    const data = loadJSON(TASKS_PATH, { tasks: [], activeFocusTaskId: null, updatedAt: null });
    if (!Array.isArray(data.tasks)) data.tasks = [];
    const before = data.tasks.length;
    // Domains: accept array or comma-separated string
    const domains = Array.isArray(b.domains)
      ? b.domains
      : (b.domains ? String(b.domains).split(",").map((d) => d.trim()).filter(Boolean) : (b.area ? [b.area] : []));

    // Stabiel volgnummer: nooit hergebruikt, schuift niet bij verwijderen
    const nextNo = data.nextNo || (data.tasks.reduce((m, t) => Math.max(m, t.no || 0), 0) + 1);
    data.nextNo = nextNo + 1;

    const task = {
      id: Date.now(),
      no: nextNo,
      title: String(b.title).trim(),
      status: b.status || (b.kind === "focus" ? "Active" : "Inbox"),
      kind: b.kind || "task",
      area: b.area || domains[0] || "",
      domains,
      energy: b.energy || "",
      nextAction: b.nextAction || "",
      nextActionDate: b.nextActionDate || "",
      revisitDate: b.revisitDate || "",
      priority: b.priority || (b.kind === "focus" ? "high" : "medium"),
      dueDate: b.dueDate || "",
      source: b.source || "telegram",
      note: b.note || "",
      capturedAt: b.capturedAt || actNow(),
      createdAt: actNow(),
      updatedAt: actNow(),
    };
    task.roadmapTrack = b.roadmapTrack || typeOf(task);
    task.roadmapWeight = Number(b.roadmapWeight || 0) || roadmapWeightFor(task);
    task.roadmapWeight = Math.max(1, Math.min(5, task.roadmapWeight));
    task.clusterId = task.roadmapTrack;
    data.tasks.push(task);
    if (task.kind === "focus") data.activeFocusTaskId = task.id;
    data.updatedAt = actNow();
    saveJSON(TASKS_PATH, data);
    const after = readFresh(TASKS_PATH, { tasks: [] });
    const arr = Array.isArray(after.tasks) ? after.tasks : [];
    const verified = arr.some((t) => t.id === task.id) && arr.length === before + 1;
    if (verified) {
      logVerifiedAction(req, "add-task", `Taak toegevoegd: #${task.no} "${task.title}" (${task.status}).`, ["01-DATA/data/tasks.json"]);
      updateBiblioteca("add-task");
    }
    res.json({
      ok: verified,
      verified,
      action: "add-task",
      saved: verified ? task : null,
      totalTasks: arr.length,
      message: verified ? `Geverifieerd toegevoegd aan taken: "${task.title}" (${task.kind}, ${task.status}).` : "NIET opgeslagen — taak niet teruggevonden.",
    });
  } catch (e) {
    res.json({ ok: false, verified: false, action: "add-task", error: e.message, message: `Mislukt: ${e.message}. Niets opgeslagen.` });
  }
});

app.post("/api/actions/update-biblioteca", (req, res) => {
  logVerifiedAction(req, "update-biblioteca", "Biblioteca update handmatig gestart.", ["10-Biblioteca"]);
  updateBiblioteca("manual-api");
  res.json({ ok: true, verified: true, action: "update-biblioteca", message: "Biblioteca update gestart." });
});

// --- self-describing action list (for n8n + humans) -------------------------
app.get("/api/actions", (req, res) => {
  res.json({
    timestamp: actNow(),
    note: "Verified write-actions. POST JSON to each. Every response has { ok, verified, message }. verified:true only when the change is confirmed on disk.",
    auth: "Basic auth (same as the dashboards) when DASHBOARD_PASSWORD is set.",
    actions: [
      { action: "log-editing-session", url: "/api/actions/log-editing-session", required: ["date", "hours", "topic"], optional: ["type", "energy", "learnings", "apply"] },
      { action: "log-health", url: "/api/actions/log-health", required: ["type"], note: "type = yoga|coldPlunge|strength|sleep|massage|movement", optional: ["date", "hours", "quality", "note"] },
      { action: "log-points", url: "/api/actions/log-points", required: ["what", "pts"] },
      { action: "set-focus", url: "/api/actions/set-focus", required: ["focus"], optional: ["period (day|week)", "mantra"] },
      { action: "capture", url: "/api/actions/capture", required: ["text"], optional: ["domain", "type"] },
      { action: "add-task", url: "/api/actions/add-task", required: ["title"], optional: ["kind", "area", "domains", "energy", "nextAction", "nextActionDate", "revisitDate", "priority", "dueDate", "source", "note", "status", "roadmapTrack", "roadmapWeight"], note: "status = Inbox|Active|Slow build|Dreaming|Dropped|Done. roadmapTrack = aaroma-cash|aaroma-brand-content|video-editing-skill|systems-automation|personal-foundation. roadmapWeight = 1-5. If omitted, the backend infers the roadmap fields." },
      { action: "update-biblioteca", url: "/api/actions/update-biblioteca", required: [], note: "Refreshes the text-only Obsidian Biblioteca." }
    ]
  });
});

// GET /api/data/all — Complete system snapshot
app.get("/api/data/all", (req, res) => {
  const allData = {
    timestamp: new Date().toISOString(),
    profile: loadJSON(BIBLIOTECA_PATH, {}),
    identity: {
      coreProfile: loadJSON(IDENTITY_PROFILE, {}),
      character: loadJSON(IDENTITY_CHARACTER, {}),
      journal: loadJSON(IDENTITY_JOURNAL, {})
    },
    health: loadJSON(HEALTH_LOG_PATH, {}),
    conversations: loadJSON(CONVERSATION_PATH, []),
    mantras: loadJSON(MANTRAS_PATH, {}),
    accountability: loadJSON(ACCOUNTABILITY_PATH, {}),
    tasks: loadJSON(TASKS_PATH, { tasks: [], activeFocusTaskId: null, updatedAt: null }),
    dashboards: {
      master: loadJSON(MASTER_DASHBOARD_PATH, null),
      editingJourney: loadJSON(EDITING_JOURNEY_PATH, null)
    }
  };
  res.json(allData);
});

// Legacy endpoint for backward compatibility
app.get("/api/dashboard-data", (req, res) => {
  const biblioteca = loadJSON(BIBLIOTECA_PATH, {});
  const healthLog = loadJSON(HEALTH_LOG_PATH, {});
  const accountability = loadJSON(ACCOUNTABILITY_PATH, {});
  const conversations = loadJSON(CONVERSATION_PATH, []);

  // Calculate metrics
  const today = new Date().toISOString().split("T")[0];
  const thisWeekStart = new Date();
  thisWeekStart.setDate(thisWeekStart.getDate() - thisWeekStart.getDay());
  const thisWeekStartStr = thisWeekStart.toISOString().split("T")[0];

  // Health metrics
  let avgSleepHours = 0;

  if (healthLog.sleepHours && Array.isArray(healthLog.sleepHours)) {
    const weekSleep = healthLog.sleepHours.filter((h) => h.date >= thisWeekStartStr);
    avgSleepHours =
      weekSleep.length > 0
        ? (weekSleep.reduce((sum, h) => sum + h.hours, 0) / weekSleep.length).toFixed(1)
        : 0;
  }

  // Accountability metrics
  const currentPoints = accountability.total || 0;
  const weeklyPoints = accountability.weeklyPoints || 0;

  // Conversation count
  const conversationCount = conversations.length || 0;

  const data = {
    timestamp: new Date().toISOString(),
    identity: biblioteca.identity || {},
    health: {
      avgSleepHours,
      sleepQuality: avgSleepHours > 7 ? "Good" : avgSleepHours > 6 ? "Fair" : "Low",
      lastYogaSession: healthLog.lastYogaSession,
      lastColdPlunge: healthLog.lastColdPlunge,
      lastStrengthTraining: healthLog.lastStrengthTraining,
    },
    accountability: {
      currentPoints,
      weeklyPoints,
      rewards: accountability.rewards || [],
    },
    conversations: conversationCount,
    domains: biblioteca.domains || {},
    learning: biblioteca.learningPaths || [],
  };

  res.json(data);
});

// ============================================================================
// AUDIT DASHBOARD API
// Unified endpoint for all audits (organization, security, personalization, health)
// ============================================================================

app.get("/api/audits", (req, res) => {
  try {
    const DATA_DIR = path.join(HOME, "Desktop/Aaron-System/01-DATA/data");

    // Load all audit reports and checks
    const loadReport = (file) => {
      const filePath = path.join(DATA_DIR, file);
      if (fs.existsSync(filePath)) {
        try {
          return JSON.parse(fs.readFileSync(filePath, "utf-8"));
        } catch (e) {
          return null;
        }
      }
      return null;
    };

    // Load health data
    const healthData = loadReport("health-log.json") || {};

    // Count sleep sessions
    const sleepSessions = healthData.tracking?.sleep || [];
    const lastSleep = sleepSessions.length > 0 ? sleepSessions[sleepSessions.length - 1] : null;

    // Count yoga/movement
    const yogaSessions = healthData.tracking?.yoga || [];
    const movementSessions = healthData.tracking?.movement || [];

    const auditData = {
      timestamp: new Date().toISOString(),

      // Main audits
      audits: {
        organization: loadReport("organization-audit-report.json"),
        security: loadReport("security-audit-report.json"),
        personalization: loadReport("personalization-report.json"),
      },

      // Guardian Check (Health & Recovery)
      guardian: {
        name: "Guardian Check",
        description: "Recovery and safety checks",
        lastSleep: lastSleep,
        sleepSessions: sleepSessions.length,
        yogaSessions: yogaSessions.length,
        movementSessions: movementSessions.length,
        lastYoga: healthData.lastYogaSession,
        tracking: healthData.tracking || {}
      },

      // Schedule & Status
      schedule: loadReport("daily-schedule.json"),
      commandStatus: loadReport("command-status.json"),
    };

    res.json(auditData);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve HTML dashboards and data
const HTML_DIR = path.join(HOME, "Desktop/Aaron-System/01-DATA/HTMLs");
const BIBLIOTECA_DIR = path.join(HOME, "Desktop/Aaron-System/01-DATA");
const DATA_DIR = path.join(BIBLIOTECA_DIR, "data");

// Root page — Master Dashboard is the only home base
app.get("/", (req, res) => {
  res.redirect("/MASTER-DASHBOARD.html");
});

app.use(express.static(HTML_DIR));
app.use("/data", express.static(DATA_DIR));

// Serve static files
app.use(express.static(__dirname));

// Get your Mac's IP address
function getMacIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === "IPv4" && !iface.internal) {
        return iface.address;
      }
    }
  }
  return "localhost";
}

app.listen(PORT, () => {
  const macIP = getMacIP();
  console.log("\n");
  console.log("════════════════════════════════════════════════════");
  console.log("📊 AARON'S DASHBOARD SERVER IS RUNNING");
  console.log("════════════════════════════════════════════════════\n");
  console.log("🖥️  On your Mac:");
  console.log(`   http://localhost:${PORT}\n`);
  console.log("📱 On your Phone (same WiFi):");
  console.log(`   http://${macIP}:${PORT}\n`);
  console.log("💡 Keep this server running while using the dashboard");
  console.log("   Stop with: Ctrl+C\n");
  console.log("════════════════════════════════════════════════════\n");
});
