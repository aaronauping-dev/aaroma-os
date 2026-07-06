/**
 * ai-usage-tracker.js — Session-level AI usage tracking
 *
 * Tracks:
 * - Start/end time (session duration)
 * - Location (home vs on-the-road)
 * - Model, tokens, cost
 * - Carbon footprint (API + local grid)
 *
 * Sources all calculations from AI-USAGE-METHODOLOGY.md
 */

import fs from "fs";
import path from "path";
import os from "os";

const homeDir = process.env.HOME || process.env.USERPROFILE;
const DATA_DIR = path.join(homeDir, "Desktop", "Aaron-System", "01-DATA", "data");
const STATS_FILE = path.join(DATA_DIR, "ai-usage-stats.json");
const LOCATION_FILE = path.join(DATA_DIR, "user-location.json");

// ============================================================================
// ENERGY & CARBON CONSTANTS (from methodology)
// ============================================================================

const MODEL_METRICS = {
  haiku: {
    name: "claude-haiku-4-5",
    energy_per_1m_tokens: 0.015, // Wh
    carbon_per_1m_tokens: 0.0075, // g CO2 (API baseline, Anthropic cloud)
    input_cost: 0.80 / 1_000_000, // $ per token
    output_cost: 4.00 / 1_000_000, // $ per token
  },
  sonnet: {
    name: "claude-sonnet-4-6",
    energy_per_1m_tokens: 0.028,
    carbon_per_1m_tokens: 0.014,
    input_cost: 3.00 / 1_000_000,
    output_cost: 15.00 / 1_000_000,
  },
  opus: {
    name: "claude-opus-4-8",
    energy_per_1m_tokens: 0.045,
    carbon_per_1m_tokens: 0.022,
    input_cost: 15.00 / 1_000_000,
    output_cost: 75.00 / 1_000_000,
  },
};

// Grid carbon intensity (g CO2 per Wh)
const GRID_CARBON = {
  home: 0.0005, // Netherlands
  "on-the-road": 0.0004, // US average
};

// Device power draw (Wh per second during session)
const DEVICE_POWER = {
  macbook: 0.015, // 54W / 3600 sec (M1 Pro active)
  wifi: 0.001, // 4W / 3600 sec (local network)
  charger_loss: 0.00015, // 15% inefficiency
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

function getCurrentLocation() {
  // Try to read last known location
  const loc = loadJSON(LOCATION_FILE, { location: "home", timestamp: new Date().toISOString() });
  return loc.location || "home";
}

// ============================================================================
// SESSION TRACKING
// ============================================================================

export class SessionTracker {
  constructor() {
    this.sessionStart = null;
    this.sessionStartTime = null;
  }

  /**
   * Start a session
   */
  startSession() {
    this.sessionStart = Date.now();
    this.sessionStartTime = new Date().toISOString();
  }

  /**
   * End session and log it
   * @param {Object} apiResponse - Anthropic API response
   * @param {string} model - Model used (haiku/sonnet/opus)
   * @param {Object} metadata - Additional metadata (agent, command, etc.)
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

    // Extract tokens from API response
    const inputTokens = apiResponse.usage?.input_tokens || 0;
    const outputTokens = apiResponse.usage?.output_tokens || 0;
    const totalTokens = inputTokens + outputTokens;

    // Calculate energy and cost
    const metrics = MODEL_METRICS[model];
    const energyWh = (totalTokens / 1_000_000) * metrics.energy_per_1m_tokens;
    const carbonBaseline = (totalTokens / 1_000_000) * metrics.carbon_per_1m_tokens;

    // Local power consumption
    const deviceEnergyWh =
      (DEVICE_POWER.macbook + DEVICE_POWER.wifi + DEVICE_POWER.charger_loss) * durationSeconds;
    const carbonLocal = deviceEnergyWh * GRID_CARBON[location];

    // Total carbon
    const totalCarbon = carbonBaseline + carbonLocal;

    // Cost calculation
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

    // Save to stats file
    this.saveSession(session);

    // Reset session
    this.sessionStart = null;
    this.sessionStartTime = null;

    return session;
  }

  /**
   * Save session to stats file
   */
  saveSession(session) {
    const stats = loadJSON(STATS_FILE, { totalTokens: 0, totalCost: 0, sessions: [] });

    stats.sessions.push(session);
    stats.totalTokens = (stats.totalTokens || 0) + session.total_tokens;
    stats.totalCost = (stats.totalCost || 0) + session.cost.total;

    // Keep last 500 sessions in memory
    if (stats.sessions.length > 500) {
      const archived = stats.sessions.splice(0, stats.sessions.length - 500);
      console.log(`📦 Archived ${archived.length} old sessions`);
    }

    saveJSON(STATS_FILE, stats);
  }

  /**
   * Get summary for time period
   */
  static getSummary(days = 7) {
    const stats = loadJSON(STATS_FILE, { sessions: [] });
    const now = Date.now();
    const cutoff = now - days * 24 * 60 * 60 * 1000;

    const filtered = stats.sessions.filter((s) => new Date(s.timestamp).getTime() > cutoff);

    if (filtered.length === 0) {
      return null;
    }

    const summary = {
      period_days: days,
      sessions: filtered.length,
      total_duration_seconds: filtered.reduce((sum, s) => sum + s.duration_seconds, 0),
      total_tokens: filtered.reduce((sum, s) => sum + s.total_tokens, 0),
      total_cost: filtered.reduce((sum, s) => sum + s.cost.total, 0),
      total_carbon_g: filtered.reduce((sum, s) => sum + s.carbon.total_g, 0),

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
      const loc = session.location || "unknown";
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

    // Round for readability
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

    summary.total_cost = Math.round(summary.total_cost * 100) / 100;
    summary.total_carbon_g = Math.round(summary.total_carbon_g * 1000) / 1000;

    return summary;
  }

  /**
   * Set location (home or on-the-road)
   */
  static setLocation(location) {
    const data = {
      location,
      timestamp: new Date().toISOString(),
    };
    saveJSON(LOCATION_FILE, data);
  }

  /**
   * Get formatted report
   */
  static getFormattedReport(days = 7) {
    const summary = SessionTracker.getSummary(days);
    if (!summary) return "❌ No sessions found for this period";

    let report = `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
    report += `📊 AI USAGE (Last ${days} days)\n`;
    report += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;

    report += `Sessions: ${summary.sessions}\n`;
    report += `Total time: ${Math.round(summary.total_duration_seconds / 60)}m (avg ${Math.round(summary.total_duration_seconds / summary.sessions)}s per session)\n`;
    report += `Tokens: ${(summary.total_tokens / 1000).toFixed(1)}k\n`;
    report += `Cost: $${summary.total_cost.toFixed(2)}\n`;
    report += `Carbon: ${summary.total_carbon_g.toFixed(1)}g CO2\n\n`;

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
}

// ============================================================================
// SINGLETON
// ============================================================================

export const tracker = new SessionTracker();
