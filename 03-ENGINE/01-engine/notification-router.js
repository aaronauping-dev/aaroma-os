#!/usr/bin/env node

/**
 * notification-router.js
 *
 * Routes notifications intelligently:
 * - SMALL: Direct to macOS Notification Center + dashboard
 * - MEDIUM: Dashboard + email summary
 * - LARGE: Email only
 *
 * Uses applescript to send native macOS notifications.
 */

import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const NOTIFICATIONS_LOG = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/notifications-log.json");

// Message size categories
const SMALL = "small";       // < 50 chars: quick alerts
const MEDIUM = "medium";     // 50-200 chars: reminders, small updates
const LARGE = "large";       // > 200 chars: reports, full summaries

function getSize(message) {
  if (!message) return SMALL;
  const len = String(message).length;
  if (len < 50) return SMALL;
  if (len < 200) return MEDIUM;
  return LARGE;
}

export function sendMacOSNotification(title, subtitle = "") {
  try {
    const script = `display notification "${subtitle}" with title "${title}"`;
    execSync(`osascript -e '${script}'`, { timeout: 2000 });
    return true;
  } catch (e) {
    console.error("Failed to send macOS notification:", e.message);
    return false;
  }
}

function logNotification(type, message, category) {
  try {
    let log = [];
    if (fs.existsSync(NOTIFICATIONS_LOG)) {
      log = JSON.parse(fs.readFileSync(NOTIFICATIONS_LOG, "utf-8"));
    }
    log.push({
      timestamp: new Date().toISOString(),
      type,
      message: message.substring(0, 200),
      category,
    });
    // Keep last 50 notifications
    log = log.slice(-50);
    fs.writeFileSync(NOTIFICATIONS_LOG, JSON.stringify(log, null, 2));
  } catch (e) {
    console.error("Failed to log notification:", e.message);
  }
}

export async function routeNotification(message, options = {}) {
  const {
    type = "info",
    title = "Aaron",
    subtitle = message,
    forceEmail = false,
    forceSystem = false,
  } = options;

  const category = getSize(message);

  // Always log
  logNotification(type, message, category);

  // SMALL: system notification + log
  if (category === SMALL || forceSystem) {
    console.log(`📌 [SYSTEM] ${message}`);
    sendMacOSNotification(title, subtitle);
    return;
  }

  // MEDIUM: log + email summary (batched)
  if (category === MEDIUM) {
    console.log(`📋 [MEDIUM] ${message}`);
    // Email handled by separate batch process
    return;
  }

  // LARGE: email only
  if (category === LARGE || forceEmail) {
    console.log(`📧 [EMAIL] ${message.substring(0, 100)}...`);
    // Email handled by separate batch process
    return;
  }
}

export function getNotificationsSummary() {
  try {
    if (!fs.existsSync(NOTIFICATIONS_LOG)) return [];
    return JSON.parse(fs.readFileSync(NOTIFICATIONS_LOG, "utf-8"));
  } catch {
    return [];
  }
}

export async function sendEmailSummary(recipientEmail) {
  const notifications = getNotificationsSummary();
  if (!notifications.length) {
    console.log("No notifications to send");
    return;
  }

  const grouped = {
    [SMALL]: notifications.filter(n => n.category === SMALL),
    [MEDIUM]: notifications.filter(n => n.category === MEDIUM),
    [LARGE]: notifications.filter(n => n.category === LARGE),
  };

  const lines = ["=== NOTIFICATION SUMMARY ===", ""];

  if (grouped[SMALL].length > 0) {
    lines.push("QUICK ALERTS:");
    grouped[SMALL].slice(-5).forEach(n => {
      lines.push(`  • ${new Date(n.timestamp).toLocaleTimeString()} - ${n.message}`);
    });
    lines.push("");
  }

  if (grouped[MEDIUM].length > 0) {
    lines.push("REMINDERS & UPDATES:");
    grouped[MEDIUM].slice(-5).forEach(n => {
      lines.push(`  • ${new Date(n.timestamp).toLocaleTimeString()} - ${n.message}`);
    });
    lines.push("");
  }

  if (grouped[LARGE].length > 0) {
    lines.push("DETAILED REPORTS:");
    grouped[LARGE].slice(-5).forEach(n => {
      lines.push(`  • ${new Date(n.timestamp).toLocaleTimeString()} - ${n.message}`);
    });
  }

  const emailBody = lines.join("\n");
  console.log("📧 Email summary ready (not yet implemented - set SMTP credentials in .env)");
  console.log(emailBody);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const msg = process.argv[2] || "Test notification";
  const force = process.argv[3];
  await routeNotification(msg, {
    forceSystem: force === "system",
    forceEmail: force === "email",
  });
}
