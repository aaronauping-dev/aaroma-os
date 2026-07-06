#!/usr/bin/env node

/**
 * today-overview.js
 *
 * Local-only overview of today's running focus, open tasks, and logged activity.
 * Reads 01-DATA only. No Notion/cloud calls.
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const DATA_ROOT = path.join(HOME, "Desktop/Aaron-System/01-DATA/data");
const TASKS_PATH = path.join(DATA_ROOT, "tasks.json");
const HEALTH_PATH = path.join(DATA_ROOT, "health-log.json");
const CAPTURES_PATH = path.join(DATA_ROOT, "captures.json");
const EDITING_PATH = path.join(DATA_ROOT, "learning/editing-journey.json");

const today = new Date().toISOString().split("T")[0];

function loadJSON(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function isToday(value) {
  if (!value) return false;
  return String(value).slice(0, 10) === today;
}

function taskLine(task) {
  const area = task.area ? ` · ${task.area}` : "";
  const priority = task.priority ? ` · ${task.priority}` : "";
  return `- ${task.title}${area}${priority}`;
}

const taskData = loadJSON(TASKS_PATH, { tasks: [], activeFocusTaskId: null });
const tasks = Array.isArray(taskData.tasks) ? taskData.tasks : [];
const openTasks = tasks.filter((task) => !["done", "dropped", "ignored"].includes(task.status));
const activeFocus =
  openTasks.find((task) => task.id === taskData.activeFocusTaskId) ||
  openTasks.find((task) => task.kind === "focus" && task.status === "next");
const inboxTasks = openTasks.filter((task) => task.kind !== "focus" && task.status === "inbox");
const nextTasks = openTasks.filter((task) => task.kind !== "focus" && task.status === "next");
const createdToday = tasks.filter((task) => isToday(task.createdAt));

const health = loadJSON(HEALTH_PATH, { tracking: {} });
const healthToday = [];
for (const [type, entries] of Object.entries(health.tracking || {})) {
  if (!Array.isArray(entries)) continue;
  for (const entry of entries) {
    if (isToday(entry.date || entry.timestamp)) {
      healthToday.push({ type, ...entry });
    }
  }
}

const captures = loadJSON(CAPTURES_PATH, { captures: [] });
const capturesToday = (captures.captures || []).filter((capture) => isToday(capture.captured));

const editing = loadJSON(EDITING_PATH, { sessions: [] });
const editingToday = (editing.sessions || []).filter((session) => isToday(session.date));

console.log(`\nToday (${today})\n`);

console.log("Active focus:");
console.log(activeFocus ? taskLine(activeFocus) : "- none");

console.log("\nNext tasks:");
if (nextTasks.length) nextTasks.forEach((task) => console.log(taskLine(task)));
else console.log("- none");

console.log("\nInbox tasks:");
if (inboxTasks.length) inboxTasks.forEach((task) => console.log(taskLine(task)));
else console.log("- none");

console.log("\nCreated today:");
if (createdToday.length) createdToday.forEach((task) => console.log(taskLine(task)));
else console.log("- none");

console.log("\nHealth logged today:");
if (healthToday.length) {
  healthToday.forEach((entry) => {
    const note = entry.note ? ` · ${entry.note}` : "";
    console.log(`- ${entry.type}${note}`);
  });
} else {
  console.log("- none");
}

console.log("\nCaptures today:");
if (capturesToday.length) {
  capturesToday.forEach((capture) => console.log(`- ${capture.text}`));
} else {
  console.log("- none");
}

console.log("\nEditing today:");
if (editingToday.length) {
  editingToday.forEach((session) => console.log(`- ${session.hours}u · ${session.topic}`));
} else {
  console.log("- none");
}

console.log("");
