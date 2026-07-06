#!/usr/bin/env node

/**
 * build-task-kanban.js
 *
 * Builds a Markdown Kanban board from 01-DATA/data/tasks.json.
 * tasks.json remains the source of truth; this file is a readable view.
 */

import fs from "fs";
import path from "path";
import os from "os";
import { WORK_TYPES, typeOf } from "./work-types.js";

const HOME = process.env.HOME || os.homedir();
const ROOT = path.join(HOME, "Desktop", "Aaron-System");
const TASKS_PATH = path.join(ROOT, "01-DATA", "data", "tasks.json");
const OUT_PATH = path.join(ROOT, "02-CONTEXT", "09-projects", "KANBAN.md");

const STATUSES = ["Active", "Slow build", "Inbox", "Dreaming", "Done", "Dropped"];

function loadJSON(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function clean(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

function clusterMap(data) {
  const map = new Map();
  for (const cluster of data.taskClusters || []) {
    map.set(cluster.id, cluster);
  }
  return map;
}

function workTypeMap() {
  const map = new Map();
  for (const workType of WORK_TYPES) map.set(workType.key, workType);
  return map;
}

function taskSort(a, b) {
  const priority = { high: 3, medium: 2, low: 1 };
  const pa = priority[String(a.priority || "").toLowerCase()] || 0;
  const pb = priority[String(b.priority || "").toLowerCase()] || 0;
  if (pa !== pb) return pb - pa;
  return (a.no || 9999) - (b.no || 9999);
}

function taskCard(task, clusters, workTypes) {
  const parts = [];
  const cluster = clusters.get(task.clusterId);
  const workType = workTypes.get(typeOf(task));
  const title = clean(task.title);
  const priority = task.priority === "high" ? "HIGH" : task.priority === "low" ? "LOW" : "";
  const energy = clean(task.energy);
  const next = clean(task.nextAction);
  const area = clean(task.area || (task.domains || [])[0]);
  const weight = Number(task.roadmapWeight || 0);

  let line = `- [ ] #${task.no || "?"} ${title}`;
  if (priority) line += ` (${priority})`;
  parts.push(line);
  if (workType) parts.push(`  - Roadmap: ${workType.title}`);
  if (weight) parts.push(`  - Gewicht: ${weight}/5`);
  if (cluster) parts.push(`  - Cluster: ${cluster.title}`);
  else if (area) parts.push(`  - Cluster: ${area}`);
  if (energy) parts.push(`  - Energy: ${energy}`);
  if (next) parts.push(`  - Next: ${next}`);
  return parts.join("\n");
}

function clusterOverview(data) {
  const clusters = data.taskClusters || [];
  if (!clusters.length) return "";

  const lines = ["## Clusters", ""];
  for (const cluster of clusters) {
    const count = (data.tasks || []).filter((task) => task.clusterId === cluster.id && !["Done", "Dropped"].includes(task.status)).length;
    if (!count) continue;
    lines.push(`- ${cluster.title}: ${count} open`);
    if (cluster.nextAction) lines.push(`  - Eerstvolgend: ${cluster.nextAction}`);
  }
  lines.push("");
  return lines.join("\n");
}

function main() {
  const data = loadJSON(TASKS_PATH, { tasks: [] });
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const clusters = clusterMap(data);
  const workTypes = workTypeMap();

  const lines = [
    "---",
    "kanban-plugin: board",
    "---",
    "",
    "# Aaron Kanban",
    "",
    `Laatste update: ${new Date().toISOString()}`,
    "",
    "Bron van waarheid: `01-DATA/data/tasks.json`.",
    "Dit bord is een leesbaar overzicht, geen tweede taken-database.",
    "Roadmap-spoor komt uit `03-ENGINE/01-engine/work-types.js`; gewicht staat op het item zelf.",
    "",
    clusterOverview(data),
  ];

  for (const status of STATUSES) {
    const group = tasks.filter((task) => task.status === status).sort(taskSort);
    lines.push(`## ${status}`, "");
    if (!group.length) {
      lines.push("- [ ] Geen taken", "");
      continue;
    }
    for (const task of group) lines.push(taskCard(task, clusters, workTypes), "");
  }

  lines.push("%% kanban:settings");
  lines.push("```");
  lines.push('{"kanban-plugin":"board","list-collapse":[false,false,false,false,true,true]}');
  lines.push("```");
  lines.push("%%");
  lines.push("");

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, lines.join("\n"));
  console.log("Kanban gebouwd.");
  console.log(`  ${OUT_PATH}`);
}

main();
