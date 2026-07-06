#!/usr/bin/env node

/**
 * notifications.js
 *
 * Local owner for notification settings.
 * Persistent data lives in 01-DATA/data/notifications.json.
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
export const NOTIFICATIONS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/notifications.json");

export const REMINDER_NAMES = [
  "day_type",
  "one_thing",
  "movement",
  "editing_hour",
  "evening_capture",
  "wind_down",
];

const DEFAULTS = {
  enabled: true,
  quietMode: false,
  updatedAt: null,
  reminders: {
    day_type: { enabled: false, time: "08:00", label: "Werkdag/leefdag" },
    one_thing: { enabled: true, time: "09:00", label: "Ene ding" },
    movement: { enabled: false, time: "12:00", label: "Beweging" },
    editing_hour: { enabled: true, time: "16:00", label: "Editing uur" },
    evening_capture: { enabled: true, time: "20:00", label: "Avond capture" },
    wind_down: { enabled: false, time: "22:30", label: "Afbouwen" },
  },
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function ensureShape(config) {
  const next = { ...clone(DEFAULTS), ...(config || {}) };
  next.reminders = { ...clone(DEFAULTS.reminders), ...(config?.reminders || {}) };
  for (const name of REMINDER_NAMES) {
    next.reminders[name] = { ...clone(DEFAULTS.reminders[name]), ...(config?.reminders?.[name] || {}) };
  }
  return next;
}

export function loadNotifications() {
  try {
    return ensureShape(JSON.parse(fs.readFileSync(NOTIFICATIONS_PATH, "utf-8")));
  } catch {
    return clone(DEFAULTS);
  }
}

export function saveNotifications(config) {
  const next = ensureShape(config);
  next.updatedAt = new Date().toISOString();
  fs.writeFileSync(NOTIFICATIONS_PATH, JSON.stringify(next, null, 2));
  return next;
}

export function reminderEnabled(name) {
  const config = loadNotifications();
  return Boolean(config.enabled && !config.quietMode && config.reminders?.[name]?.enabled);
}

export function statusText(config = loadNotifications()) {
  const lines = [];
  lines.push(`Notifications: ${config.enabled ? "aan" : "uit"}`);
  lines.push(`Quiet mode: ${config.quietMode ? "aan" : "uit"}`);
  lines.push("");
  for (const name of REMINDER_NAMES) {
    const reminder = config.reminders[name];
    lines.push(`${reminder.enabled ? "ON " : "OFF"} ${reminder.time} - ${reminder.label} (${name})`);
  }
  return lines.join("\n");
}

export function applyNotificationCommand(text) {
  const input = String(text || "").trim();
  const alias = {
    settings: "notify: list",
    setting: "notify: list",
    notificaties: "notify: list",
    notifications: "notify: list",
    notification: "notify: list",
    menu: "notify: list",
    status: "notify: list",
    stil: "notify: all off",
    quiet: "notify: all off",
    stop: "notify: all off",
    "alles uit": "notify: all off",
    "alles aan": "notify: all on",
    "ene ding aan": "notify: one_thing on",
    "ene ding uit": "notify: one_thing off",
    "beweging aan": "notify: movement on",
    "beweging uit": "notify: movement off",
    "editing aan": "notify: editing_hour on",
    "editing uit": "notify: editing_hour off",
    "avond aan": "notify: evening_capture on",
    "avond uit": "notify: evening_capture off",
    "alles stil": "notify: all off",
    defaults: "notify: defaults",
  };
  const normalized = alias[input.toLowerCase()] || input;
  const lower = normalized.toLowerCase();
  const config = loadNotifications();

  if (lower === "notify: list" || lower === "/notify") {
    return { changed: false, config, message: statusText(config) };
  }

  if (lower === "notify: all on") {
    config.enabled = true;
    config.quietMode = false;
    for (const name of REMINDER_NAMES) config.reminders[name].enabled = true;
    return { changed: true, config: saveNotifications(config), message: "Alle notifications staan aan.\n\n" + statusText(config) };
  }

  if (lower === "notify: all off" || lower === "notify: quiet") {
    config.quietMode = true;
    return { changed: true, config: saveNotifications(config), message: "Quiet mode staat aan. Ik push niets totdat je notifications weer aanzet." };
  }

  if (lower === "notify: defaults") {
    return { changed: true, config: saveNotifications(DEFAULTS), message: "Notification defaults hersteld.\n\n" + statusText(DEFAULTS) };
  }

  const match = lower.match(/^notify:\s*([a-z_]+)\s+(on|off)$/);
  if (match) {
    const [, name, state] = match;
    if (!REMINDER_NAMES.includes(name)) {
      return { changed: false, config, message: `Onbekende notification: ${name}\n\nGebruik: notify: list` };
    }
    config.enabled = true;
    config.quietMode = false;
    config.reminders[name].enabled = state === "on";
    const saved = saveNotifications(config);
    return {
      changed: true,
      config: saved,
      message: `${saved.reminders[name].label} staat nu ${state === "on" ? "aan" : "uit"}.`,
    };
  }

  return null;
}

if (process.argv[1]?.endsWith("notifications.js")) {
  const command = process.argv.slice(2).join(" ") || "notify: list";
  const result = applyNotificationCommand(command);
  if (!result) {
    console.log("Gebruik bijvoorbeeld:");
    console.log("  node notifications.js notify: list");
    console.log("  node notifications.js notify: movement on");
    console.log("  node notifications.js notify: all off");
  } else {
    console.log(result.message);
  }
}
