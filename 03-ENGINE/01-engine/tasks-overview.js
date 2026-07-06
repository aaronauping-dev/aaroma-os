#!/usr/bin/env node

/**
 * tasks-overview.js
 *
 * Calm local overview for Aaron's tasks.
 * Reads 01-DATA/data/tasks.json, the single owner for tasks/priorities.
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const TASKS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/tasks.json");
const OPEN_STATUSES = new Set(["Active", "Inbox", "Slow build", "Dreaming"]);

function loadTasks() {
  try {
    return JSON.parse(fs.readFileSync(TASKS_PATH, "utf-8"));
  } catch {
    return { tasks: [], taskClusters: [], activeFocusTaskId: null };
  }
}

function clusterMap(data) {
  const map = new Map();
  for (const cluster of data.taskClusters || []) map.set(cluster.id, cluster);
  return map;
}

function priorityRank(task) {
  return { high: 3, medium: 2, low: 1 }[String(task.priority || "").toLowerCase()] || 0;
}

function sortTasks(a, b) {
  if (a.status !== b.status) {
    const order = { Active: 1, "Slow build": 2, Inbox: 3, Dreaming: 4, Done: 5, Dropped: 6 };
    return (order[a.status] || 99) - (order[b.status] || 99);
  }
  const prio = priorityRank(b) - priorityRank(a);
  if (prio) return prio;
  return (a.no || 9999) - (b.no || 9999);
}

function taskLine(task) {
  const prio = task.priority === "high" ? " !!" : "";
  const energy = task.energy ? ` · ${task.energy}` : "";
  const next = task.nextAction ? `\n    -> ${task.nextAction}` : "";
  return `  #${task.no || "?"} ${task.title}${prio} [${task.status}]${energy}${next}`;
}

function statusCounts(tasks) {
  const counts = {};
  for (const task of tasks) counts[task.status] = (counts[task.status] || 0) + 1;
  return counts;
}

const data = loadTasks();
const tasks = Array.isArray(data.tasks) ? data.tasks : [];
const clusters = clusterMap(data);
const open = tasks.filter((task) => OPEN_STATUSES.has(task.status));
const activeFocus = open.find((task) => task.id === data.activeFocusTaskId);
const counts = statusCounts(tasks);

console.log("\nAaron Tasks\n");

console.log("Focus:");
console.log(activeFocus ? taskLine(activeFocus).trimStart() : "- Geen actieve focus gekozen");

console.log("\nStand:");
console.log(`- Active: ${counts.Active || 0}`);
console.log(`- Slow build: ${counts["Slow build"] || 0}`);
console.log(`- Inbox: ${counts.Inbox || 0}`);
console.log(`- Dreaming: ${counts.Dreaming || 0}`);
console.log(`- Done: ${counts.Done || 0}`);
console.log(`- Dropped: ${counts.Dropped || 0}`);

console.log("\nWerkstromen:");

const grouped = new Map();
for (const task of open) {
  const key = task.clusterId || "unclustered";
  if (!grouped.has(key)) grouped.set(key, []);
  grouped.get(key).push(task);
}

const knownClusterIds = [...clusters.keys()].filter((id) => grouped.has(id));
const orderedClusterIds = [...knownClusterIds, ...[...grouped.keys()].filter((id) => !clusters.has(id))];

for (const clusterId of orderedClusterIds) {
  const group = grouped.get(clusterId).sort(sortTasks);
  const cluster = clusters.get(clusterId);
  const title = cluster?.title || "Niet gegroepeerd";
  const activeCount = group.filter((task) => task.status === "Active").length;
  const slowCount = group.filter((task) => task.status === "Slow build").length;
  const inboxCount = group.filter((task) => task.status === "Inbox").length;
  const dreamingCount = group.filter((task) => task.status === "Dreaming").length;

  console.log(`\n${title}`);
  console.log(`  ${activeCount} active · ${slowCount} slow · ${inboxCount} inbox · ${dreamingCount} dreaming`);
  if (cluster?.purpose) console.log(`  Waarom: ${cluster.purpose}`);
  if (cluster?.nextAction) console.log(`  Eerstvolgend: ${cluster.nextAction}`);
  group.forEach((task) => console.log(taskLine(task)));
}

console.log("\nKanban:");
console.log("~/Aaron-System/02-CONTEXT/09-projects/KANBAN.md");
console.log("");
