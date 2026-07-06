/**
 * Daily Scheduler — Automated Daily Tasks
 *
 * Purpose: Run commands daily (audits, reports, etc.)
 * Behavior:
 *   - At 9 AM: Run all daily tasks
 *   - If bot already active: Send Telegram reminder + results
 *   - If bot inactive: Tasks are queued for next startup
 *   - Logs all executions
 */

import { COMMAND_REGISTRY, getScheduledCommands, logCommandExecution } from "./command-registry.js";
import fs from "fs";
import path from "path";
import os from "os";

const homeDir = process.env.HOME || process.env.USERPROFILE;
const DATA_DIR = path.join(homeDir, "Desktop", "Aaron-System", "01-DATA", "data");
const SCHEDULE_LOG = path.join(DATA_DIR, "daily-schedule.json");

/**
 * Check if a task should run
 * @param {string} taskKey
 * @param {number} intervalDays - minimum days between runs (default: 1 = daily)
 */
export function shouldRunToday(taskKey, intervalDays = 1) {
  try {
    const log = JSON.parse(fs.readFileSync(SCHEDULE_LOG, "utf-8"));

    const lastRun = log.lastRuns?.[taskKey];
    if (!lastRun) return true;

    const daysSinceLast = (Date.now() - new Date(lastRun).getTime()) / (1000 * 60 * 60 * 24);
    return daysSinceLast >= intervalDays;
  } catch (e) {
    return true;
  }
}

/**
 * Get scheduled tasks for this time
 */
export function getTasksForTime(hour = new Date().getHours()) {
  const scheduled = getScheduledCommands();

  // 9 AM: Run all daily audits
  if (hour === 9) {
    return {
      time: "09:00",
      tasks: scheduled.daily,
      type: "daily",
    };
  }

  // Startup: Run health checks
  if (hour === null) {
    // null = on-startup trigger
    return {
      time: "startup",
      tasks: scheduled.onStartup,
      type: "startup",
    };
  }

  return { time: null, tasks: [], type: null };
}

/**
 * Execute daily tasks
 */
export async function runDailyTasks(tasks, options = {}) {
  const results = [];
  const timestamp = new Date().toISOString();

  for (const taskKey of tasks) {
    const command = COMMAND_REGISTRY[taskKey];
    if (!command) continue;

    try {
      const startTime = Date.now();

      // Execute script if exists
      if (command.script) {
        const scriptPath = path.join(
          homeDir,
          "Desktop",
          "Aaron-System",
          "03-ENGINE",
          "01-engine",
          command.script
        );

        if (fs.existsSync(scriptPath)) {
          const { execSync } = await import("child_process");
          try {
            execSync(`node "${scriptPath}"`, { timeout: 30000 });
          } catch (err) {
            console.warn(`⚠️  Script error for ${taskKey}: ${err.message}`);
          }
        }
      }

      const duration = Date.now() - startTime;

      results.push({
        taskKey,
        taskName: command.name,
        status: "completed",
        duration,
        timestamp,
      });

      logCommandExecution(taskKey);
    } catch (err) {
      results.push({
        taskKey,
        taskName: command.name,
        status: "failed",
        error: err.message,
        timestamp,
      });
    }
  }

  // Log execution
  logScheduleExecution(tasks, results);

  return results;
}

/**
 * Log schedule execution
 */
export function logScheduleExecution(tasks, results) {
  try {
    let log = {};

    if (fs.existsSync(SCHEDULE_LOG)) {
      try {
        log = JSON.parse(fs.readFileSync(SCHEDULE_LOG, "utf-8"));
      } catch (e) {
        log = {};
      }
    }

    if (!log.executions) log.executions = [];
    if (!log.lastRuns) log.lastRuns = {};

    const today = new Date().toISOString();

    log.executions.push({
      timestamp: today,
      tasks: results,
    });

    for (const result of results) {
      if (result.status === "completed") {
        log.lastRuns[result.taskKey] = today;
      }
    }

    // Keep last 90 days
    log.executions = log.executions.slice(-90);

    fs.writeFileSync(SCHEDULE_LOG, JSON.stringify(log, null, 2));
  } catch (err) {
    console.warn(`⚠️  Could not log schedule: ${err.message}`);
  }
}

/**
 * Format task results for Telegram
 */
export function formatTaskResults(results) {
  let msg = `📅 *Dagelijkse Audits Voltooid*\n\n`;

  const completed = results.filter((r) => r.status === "completed");
  const failed = results.filter((r) => r.status === "failed");

  if (completed.length > 0) {
    msg += `✅ *Gereed:*\n`;
    for (const task of completed) {
      msg += `• ${task.taskName} (${task.duration}ms)\n`;
    }
  }

  if (failed.length > 0) {
    msg += `\n❌ *Fouten:*\n`;
    for (const task of failed) {
      msg += `• ${task.taskName}: ${task.error}\n`;
    }
  }

  msg += `\n⏰ ${new Date().toLocaleTimeString("nl-NL")}\n`;

  return msg;
}

/**
 * Setup cron job (requires external tool, but prepared here)
 * In production, would use node-cron or system crontab
 */
export function setupDailySchedule(callback) {
  // For now, this is prepared for integration with node-cron or similar
  // The actual scheduling happens in telegram-bot-v2.js with setInterval

  return {
    time: "09:00",
    description: "Run daily audits",
    callback,
  };
}

/**
 * Get schedule status
 */
export function getScheduleStatus() {
  try {
    const log = JSON.parse(fs.readFileSync(SCHEDULE_LOG, "utf-8"));
    const lastExecution = log.executions?.[log.executions.length - 1];

    return {
      lastExecuted: lastExecution?.timestamp || "Never",
      lastResults: lastExecution?.tasks || [],
      totalExecutions: log.executions?.length || 0,
    };
  } catch (e) {
    return {
      lastExecuted: "Never",
      lastResults: [],
      totalExecutions: 0,
    };
  }
}

export default {
  shouldRunToday,
  getTasksForTime,
  runDailyTasks,
  logScheduleExecution,
  formatTaskResults,
  setupDailySchedule,
  getScheduleStatus,
};
