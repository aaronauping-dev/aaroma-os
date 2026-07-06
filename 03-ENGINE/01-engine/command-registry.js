/**
 * Command Registry — Unified Command Map
 *
 * Purpose: Deduplicate similar commands, prevent double work
 * Pattern: All audit/reporting commands use same structure:
 *   1. Send "running..." message
 *   2. Execute analyzer script
 *   3. Format & send report
 *
 * This map consolidates them all into ONE place
 */

import { execSync } from "child_process";
import path from "path";
import fs from "fs";
import os from "os";
import { appendAgentActivity } from "./agent-activity.js";

const homeDir = process.env.HOME || process.env.USERPROFILE;
const DATA_DIR = path.join(homeDir, "Desktop", "Aaron-System", "01-DATA", "data");

/**
 * Command Registry Map
 * Each command follows the same pattern: analyzer script → report formatter
 */
export const COMMAND_REGISTRY = {
  organization: {
    name: "Organization Audit",
    trigger: ["organization_audit", "org_audit"],
    script: "organization-analyzer.js",
    formatter: "formatOrganizationReport",
    runningMessage: "⏳ Organisatie audit draait...",
    icon: "📊",
  },
  security: {
    name: "IT Security & Backup Audit",
    trigger: ["security_audit", "sec_audit", "backup_audit"],
    script: "it-security-audit.js",
    formatter: "formatSecurityReport",
    runningMessage: "⏳ IT Veiligheid & Backup audit draait...",
    icon: "🔒",
  },
  personalization: {
    name: "Personalization Audit",
    trigger: ["personalization", "personal_audit"],
    script: "personalization-analyzer.js",
    formatter: "formatPersonalizationReport",
    runningMessage: "⏳ Personalisatie audit draait...",
    icon: "🧠",
  },
  health: {
    name: "System Health",
    trigger: ["health", "system_health"],
    script: null, // inline execution
    formatter: "formatHealthReport",
    runningMessage: "⏳ Systeem gezondheid controleert...",
    icon: "❤️",
  },
};

/**
 * Execute a command from registry
 * Handles: script execution, error logging, formatting
 */
export async function executeRegistryCommand(commandKey, options = {}) {
  const command = COMMAND_REGISTRY[commandKey];

  if (!command) {
    return {
      ok: false,
      error: `Command "${commandKey}" not found in registry`,
      message: `❌ Commando niet gevonden`,
    };
  }

  try {
    // Run script if specified
    if (command.script) {
      const scriptPath = path.join(
        homeDir,
        "Desktop",
        "Aaron-System",
        "03-ENGINE",
        "01-engine",
        command.script
      );

      if (!fs.existsSync(scriptPath)) {
        return {
          ok: false,
          error: `Script not found: ${command.script}`,
          message: `❌ Script niet gevonden: ${command.script}`,
        };
      }

      try {
        execSync(`node "${scriptPath}"`, { timeout: 30000 });
      } catch (err) {
        return {
          ok: false,
          error: `Script execution failed: ${err.message}`,
          message: `❌ Script fout: ${err.message}`,
        };
      }
    }

    return {
      ok: true,
      commandKey,
      commandName: command.name,
      icon: command.icon,
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message,
      message: `❌ Error: ${err.message}`,
    };
  }
}

/**
 * Get all available audit commands
 */
export function getAvailableCommands() {
  return Object.entries(COMMAND_REGISTRY).map(([key, cmd]) => ({
    key,
    name: cmd.name,
    triggers: cmd.trigger,
    icon: cmd.icon,
  }));
}

/**
 * Check which commands are due to run (for daily schedule)
 */
export function getScheduledCommands() {
  return {
    daily: ["organization", "security", "personalization"],
    weekly: [],
    onStartup: ["health"],
  };
}

/**
 * Format all available commands into a menu
 */
export function formatCommandMenu() {
  let menu = `🎮 *Audit & Analysis Commands*\n\n`;

  for (const [key, cmd] of Object.entries(COMMAND_REGISTRY)) {
    menu += `${cmd.icon} \`/${cmd.trigger[0]}\` — ${cmd.name}\n`;
  }

  menu += `\n📅 Daily audits run automatically at 9 AM.\n`;
  menu += `Use \`/audit\` to run all audits on demand.\n`;

  return menu;
}

/**
 * Get command status (was it run today?)
 */
export function getCommandStatus() {
  const statusFile = path.join(DATA_DIR, "command-status.json");
  const today = new Date().toISOString().split("T")[0];

  let status = {};

  if (fs.existsSync(statusFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(statusFile, "utf-8"));
      status = data[today] || {};
    } catch (e) {
      status = {};
    }
  }

  return { date: today, commands: status };
}

/**
 * Log command execution (track what ran today)
 */
export function logCommandExecution(commandKey, agent = "local-agent") {
  const statusFile = path.join(DATA_DIR, "command-status.json");
  const today = new Date().toISOString().split("T")[0];

  let data = {};

  if (fs.existsSync(statusFile)) {
    try {
      data = JSON.parse(fs.readFileSync(statusFile, "utf-8"));
    } catch (e) {
      data = {};
    }
  }

  if (!data[today]) {
    data[today] = {};
  }

  data[today][commandKey] = {
    executed_at: new Date().toISOString(),
    status: "completed",
  };

  // Keep last 30 days only
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split("T")[0];

  const filtered = {};
  for (const [date, commands] of Object.entries(data)) {
    if (date >= thirtyDaysAgoStr) {
      filtered[date] = commands;
    }
  }

  fs.writeFileSync(statusFile, JSON.stringify(filtered, null, 2));

  appendAgentActivity({
    agent,
    sessionType: "audit-command",
    summary: `Audit/command uitgevoerd: ${commandKey}.`,
    changed: [`Command status bijgewerkt: ${commandKey}`],
    files: ["01-DATA/data/command-status.json"],
    next: "Andere agents kunnen zien welke audit of command vandaag al is uitgevoerd.",
    bibliotecaSynced: false,
  });

  return { commandKey, loggedAt: data[today][commandKey].executed_at };
}

export default {
  COMMAND_REGISTRY,
  executeRegistryCommand,
  getAvailableCommands,
  getScheduledCommands,
  formatCommandMenu,
  getCommandStatus,
  logCommandExecution,
};
