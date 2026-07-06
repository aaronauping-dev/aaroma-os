/**
 * ai-metrics-service.js — Central AI Usage Tracking Service
 *
 * REPLACES: ai-usage-tracker.js + old system
 *
 * Features:
 * - Session tracking (duration, tokens, cost, carbon)
 * - Live 01-DATA sync
 * - Accessible from all systems (bot, agents, CLI, API)
 * - Real-time analytics
 * - Historical archiving
 * - Energy + carbon calculations
 *
 * Architecture:
 * ~/02-CONTEXT/AI-USAGE-METHODOLOGY.md (science)
 *   ↓
 * ai-metrics-service.js (this file — calculations)
 *   ↓
 * 01-DATA/data/ai-usage-{YYYY-MM}.json (current month)
 * 01-DATA/data/ai-usage-archive/ (history)
 *   ↓
 * Dashboard + APIs for live viewing
 */

import fs from "fs";
import path from "path";
import os from "os";
import { EventEmitter } from "events";

const homeDir = process.env.HOME || process.env.USERPROFILE;
const BIBLIOTECA_DIR = path.join(homeDir, "Desktop", "Aaron-System", "01-DATA", "data");
const METHODOLOGY_FILE = path.join(homeDir, "Desktop", "Aaron-System", "04-DOCUMENTATION", "AI-USAGE-METHODOLOGY.md");

// ============================================================================
// ENERGY & CARBON CONSTANTS (from methodology)
// ============================================================================

const MODEL_METRICS = {
  haiku: {
    name: "claude-haiku-4-5",
    energy_per_1m_tokens: 0.015,
    carbon_per_1m_tokens: 0.0075,
    input_cost: 0.80 / 1_000_000,
    output_cost: 4.0 / 1_000_000,
    tier: "fast",
  },
  sonnet: {
    name: "claude-sonnet-4-6",
    energy_per_1m_tokens: 0.028,
    carbon_per_1m_tokens: 0.014,
    input_cost: 3.0 / 1_000_000,
    output_cost: 15.0 / 1_000_000,
    tier: "balanced",
  },
  opus: {
    name: "claude-opus-4-8",
    energy_per_1m_tokens: 0.045,
    carbon_per_1m_tokens: 0.022,
    input_cost: 15.0 / 1_000_000,
    output_cost: 75.0 / 1_000_000,
    tier: "reasoning",
  },
};

const GRID_CARBON = {
  home: 0.0005, // Netherlands
  "on-the-road": 0.0004, // US
};

const DEVICE_POWER = {
  macbook: 0.015,
  wifi: 0.001,
  charger_loss: 0.00015,
};

// ============================================================================
// HELPERS
// ============================================================================

function loadJSON(filePath, defaultValue = {}) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch (e) {
    console.warn(`⚠️  Could not load ${path.basename(filePath)}`);
  }
  return defaultValue;
}

function saveJSON(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function getMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getCurrentLocation() {
  const locFile = path.join(BIBLIOTECA_DIR, "user-location.json");
  const loc = loadJSON(locFile, { location: "home" });
  return loc.location || "home";
}

// ============================================================================
// CENTRAL METRICS SERVICE
// ============================================================================

export class AIMetricsService extends EventEmitter {
  constructor() {
    super();
    this.sessionStart = null;
    this.sessionStartTime = null;
    this.monthlyStats = null;
    this.loadMonthlyStats();
  }

  loadMonthlyStats() {
    const monthKey = getMonthKey();
    const filePath = path.join(BIBLIOTECA_DIR, `ai-usage-${monthKey}.json`);

    this.monthlyStats = loadJSON(filePath, {
      month: monthKey,
      created_at: new Date().toISOString(),
      methodology: "See AI-USAGE-METHODOLOGY.md",
      sessions: [],
      totals: {
        sessions: 0,
        tokens: 0,
        cost: 0,
        carbon_g: 0,
        energy_wh: 0,
        duration_seconds: 0,
      },
      by_model: {},
      by_location: {},
      last_updated: new Date().toISOString(),
    });
  }

  /**
   * Start tracking a session
   */
  startSession() {
    this.sessionStart = Date.now();
    this.sessionStartTime = new Date().toISOString();
  }

  /**
   * End session and log it
   * @param {Object} apiResponse - Claude API response
   * @param {string} model - Model used (haiku/sonnet/opus)
   * @param {Object} metadata - Additional data (agent, command, etc.)
   * @returns {Object} Session record
   */
  endSession(apiResponse, model, metadata = {}) {
    if (!this.sessionStart) {
      console.warn("⚠️  No session started");
      return null;
    }

    const sessionEnd = Date.now();
    const durationSeconds = (sessionEnd - this.sessionStart) / 1000;
    const timestamp = this.sessionStartTime;
    const location = getCurrentLocation();

    // Extract from API response
    const inputTokens = apiResponse.usage?.input_tokens || 0;
    const outputTokens = apiResponse.usage?.output_tokens || 0;
    const totalTokens = inputTokens + outputTokens;

    // Calculate energy and cost
    const metrics = MODEL_METRICS[model];
    const energyWh = (totalTokens / 1_000_000) * metrics.energy_per_1m_tokens;
    const carbonBaseline = (totalTokens / 1_000_000) * metrics.carbon_per_1m_tokens;

    // Local power
    const deviceEnergyWh =
      (DEVICE_POWER.macbook + DEVICE_POWER.wifi + DEVICE_POWER.charger_loss) * durationSeconds;
    const carbonLocal = deviceEnergyWh * GRID_CARBON[location];
    const totalCarbon = carbonBaseline + carbonLocal;

    // Cost
    const inputCost = inputTokens * metrics.input_cost;
    const outputCost = outputTokens * metrics.output_cost;
    const totalCost = inputCost + outputCost;

    // Build session record
    const session = {
      timestamp,
      duration_seconds: Math.round(durationSeconds),
      model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: totalTokens,
      location,

      cost: {
        input: Math.round(inputCost * 100000) / 100000,
        output: Math.round(outputCost * 100000) / 100000,
        total: Math.round(totalCost * 100000) / 100000,
      },

      energy: {
        api_wh: Math.round(energyWh * 100000) / 100000,
        device_wh: Math.round(deviceEnergyWh * 100000) / 100000,
        total_wh: Math.round((energyWh + deviceEnergyWh) * 100000) / 100000,
      },

      carbon: {
        api_baseline_g: Math.round(carbonBaseline * 100000) / 100000,
        local_grid_g: Math.round(carbonLocal * 100000) / 100000,
        total_g: Math.round(totalCarbon * 100000) / 100000,
      },

      metadata: {
        ...metadata,
        stop_reason: apiResponse.stop_reason || "end_turn",
      },
    };

    // Save to monthly file + update totals
    this.saveSession(session);

    // Emit event for live updates (01-DATA sync)
    this.emit("session_recorded", session);

    // Reset
    this.sessionStart = null;
    this.sessionStartTime = null;

    return session;
  }

  /**
   * Save session to monthly file
   */
  saveSession(session) {
    // Update totals
    this.monthlyStats.totals.sessions += 1;
    this.monthlyStats.totals.tokens += session.total_tokens;
    this.monthlyStats.totals.cost += session.cost.total;
    this.monthlyStats.totals.carbon_g += session.carbon.total_g;
    this.monthlyStats.totals.energy_wh += session.energy.total_wh;
    this.monthlyStats.totals.duration_seconds += session.duration_seconds;

    // By model
    if (!this.monthlyStats.by_model[session.model]) {
      this.monthlyStats.by_model[session.model] = {
        sessions: 0,
        tokens: 0,
        cost: 0,
        carbon_g: 0,
      };
    }
    this.monthlyStats.by_model[session.model].sessions += 1;
    this.monthlyStats.by_model[session.model].tokens += session.total_tokens;
    this.monthlyStats.by_model[session.model].cost += session.cost.total;
    this.monthlyStats.by_model[session.model].carbon_g += session.carbon.total_g;

    // By location
    if (!this.monthlyStats.by_location[session.location]) {
      this.monthlyStats.by_location[session.location] = {
        sessions: 0,
        tokens: 0,
        cost: 0,
        carbon_g: 0,
      };
    }
    this.monthlyStats.by_location[session.location].sessions += 1;
    this.monthlyStats.by_location[session.location].tokens += session.total_tokens;
    this.monthlyStats.by_location[session.location].cost += session.cost.total;
    this.monthlyStats.by_location[session.location].carbon_g += session.carbon.total_g;

    // Add session to array (keep last 500)
    this.monthlyStats.sessions.push(session);
    if (this.monthlyStats.sessions.length > 500) {
      const archived = this.monthlyStats.sessions.splice(0, this.monthlyStats.sessions.length - 500);
      this.archiveSessions(archived);
    }

    // Update timestamp
    this.monthlyStats.last_updated = new Date().toISOString();

    // Save to file
    const monthKey = getMonthKey();
    const filePath = path.join(BIBLIOTECA_DIR, `ai-usage-${monthKey}.json`);
    saveJSON(filePath, this.monthlyStats);

    // Keep backward compatibility file
    const legacyPath = path.join(BIBLIOTECA_DIR, "ai-usage-stats.json");
    saveJSON(legacyPath, this.monthlyStats);
  }

  /**
   * Archive old sessions
   */
  archiveSessions(sessions) {
    const archiveDir = path.join(BIBLIOTECA_DIR, "ai-usage-archive");
    if (!fs.existsSync(archiveDir)) fs.mkdirSync(archiveDir, { recursive: true });

    const timestamp = new Date().toISOString().slice(0, 10);
    const archivePath = path.join(archiveDir, `archive-${timestamp}.json`);

    const archiveData = {
      timestamp,
      count: sessions.length,
      sessions: sessions,
    };

    saveJSON(archivePath, archiveData);
    console.log(`📦 Archived ${sessions.length} sessions`);
  }

  /**
   * Get summary for time period
   */
  getSummary(days = 7) {
    const now = Date.now();
    const cutoff = now - days * 24 * 60 * 60 * 1000;

    const filtered = this.monthlyStats.sessions.filter(
      (s) => new Date(s.timestamp).getTime() > cutoff
    );

    if (filtered.length === 0) {
      return null;
    }

    const summary = {
      period_days: days,
      sessions: filtered.length,
      total_duration_seconds: filtered.reduce((sum, s) => sum + s.duration_seconds, 0),
      total_tokens: filtered.reduce((sum, s) => sum + s.total_tokens, 0),
      total_cost: Math.round(filtered.reduce((sum, s) => sum + s.cost.total, 0) * 100) / 100,
      total_carbon_g: Math.round(filtered.reduce((sum, s) => sum + s.carbon.total_g, 0) * 1000) / 1000,
      total_energy_wh: Math.round(filtered.reduce((sum, s) => sum + s.energy.total_wh, 0) * 1000) / 1000,

      by_model: {},
      by_location: {},
    };

    // Breakdown by model
    for (const session of filtered) {
      if (!summary.by_model[session.model]) {
        summary.by_model[session.model] = {
          sessions: 0,
          tokens: 0,
          cost: 0,
          carbon_g: 0,
        };
      }
      summary.by_model[session.model].sessions += 1;
      summary.by_model[session.model].tokens += session.total_tokens;
      summary.by_model[session.model].cost += session.cost.total;
      summary.by_model[session.model].carbon_g += session.carbon.total_g;
    }

    // Breakdown by location
    for (const session of filtered) {
      const loc = session.location || "home";
      if (!summary.by_location[loc]) {
        summary.by_location[loc] = {
          sessions: 0,
          tokens: 0,
          cost: 0,
          carbon_g: 0,
        };
      }
      summary.by_location[loc].sessions += 1;
      summary.by_location[loc].tokens += session.total_tokens;
      summary.by_location[loc].cost += session.cost.total;
      summary.by_location[loc].carbon_g += session.carbon.total_g;
    }

    // Round
    Object.keys(summary.by_model).forEach((model) => {
      summary.by_model[model].cost = Math.round(summary.by_model[model].cost * 100) / 100;
      summary.by_model[model].carbon_g =
        Math.round(summary.by_model[model].carbon_g * 1000) / 1000;
    });

    Object.keys(summary.by_location).forEach((loc) => {
      summary.by_location[loc].cost = Math.round(summary.by_location[loc].cost * 100) / 100;
      summary.by_location[loc].carbon_g =
        Math.round(summary.by_location[loc].carbon_g * 1000) / 1000;
    });

    return summary;
  }

  /**
   * Set location
   */
  setLocation(location) {
    const data = {
      location,
      timestamp: new Date().toISOString(),
    };
    saveJSON(path.join(BIBLIOTECA_DIR, "user-location.json"), data);
  }

  /**
   * Get formatted report
   */
  getFormattedReport(days = 7) {
    const summary = this.getSummary(days);
    if (!summary) return "❌ No sessions found for this period";

    let report = `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
    report += `📊 AI USAGE (Last ${days} days)\n`;
    report += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;

    report += `Sessions: ${summary.sessions}\n`;
    const avgDuration = Math.round(summary.total_duration_seconds / summary.sessions);
    report += `Total time: ${Math.round(summary.total_duration_seconds / 60)}m (avg ${avgDuration}s)\n`;
    report += `Tokens: ${(summary.total_tokens / 1000).toFixed(1)}k\n`;
    report += `Cost: $${summary.total_cost.toFixed(2)}\n`;
    report += `Carbon: ${summary.total_carbon_g.toFixed(1)}g CO2\n`;
    report += `Energy: ${summary.total_energy_wh.toFixed(2)} Wh\n\n`;

    report += `By Model:\n`;
    for (const [model, data] of Object.entries(summary.by_model)) {
      report += `├─ ${model}: ${data.sessions} sessions, $${data.cost.toFixed(2)}, ${data.carbon_g.toFixed(1)}g\n`;
    }

    report += `\nBy Location:\n`;
    for (const [loc, data] of Object.entries(summary.by_location)) {
      report += `├─ ${loc}: ${data.sessions} sessions, $${data.cost.toFixed(2)}, ${data.carbon_g.toFixed(1)}g\n`;
    }

    report += `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;

    return report;
  }

  /**
   * Get latest sessions (for dashboard)
   */
  getLatestSessions(count = 10) {
    return this.monthlyStats.sessions.slice(-count).reverse();
  }

  /**
   * Get daily breakdown
   */
  getDailyBreakdown(days = 7) {
    const now = Date.now();
    const cutoff = now - days * 24 * 60 * 60 * 1000;

    const dailyMap = {};

    for (const session of this.monthlyStats.sessions) {
      const sessionTime = new Date(session.timestamp).getTime();
      if (sessionTime < cutoff) continue;

      const day = session.timestamp.split("T")[0];
      if (!dailyMap[day]) {
        dailyMap[day] = {
          sessions: 0,
          tokens: 0,
          cost: 0,
          carbon_g: 0,
        };
      }

      dailyMap[day].sessions += 1;
      dailyMap[day].tokens += session.total_tokens;
      dailyMap[day].cost += session.cost.total;
      dailyMap[day].carbon_g += session.carbon.total_g;
    }

    // Round
    Object.keys(dailyMap).forEach((day) => {
      dailyMap[day].cost = Math.round(dailyMap[day].cost * 100) / 100;
      dailyMap[day].carbon_g = Math.round(dailyMap[day].carbon_g * 1000) / 1000;
    });

    return dailyMap;
  }
}

// ============================================================================
// SINGLETON
// ============================================================================

export const aiMetrics = new AIMetricsService();

// Listen for session events (can hook up 01-DATA sync here)
aiMetrics.on("session_recorded", (session) => {
  // This fires every time a session is recorded
  // Can be used for webhooks, notifications, etc.
});
