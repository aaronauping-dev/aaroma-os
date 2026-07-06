#!/usr/bin/env node

/**
 * build-project-board.js
 *
 * Bouwt een Kanban-bord (zelfde stijl als build-task-kanban.js / KANBAN.md),
 * maar met de KOLOMMEN per ROADMAP-SPOOR in plaats van per status.
 *
 * tasks.json blijft de bron van waarheid; dit bestand is een leesbare weergave.
 *
 * ── Hoe je projecten in een andere kolom zet ───────────────────────────────
 * Elk project heeft een nummer (#nr), te zien in /tasks en op het bord.
 * Wil je een project verplaatsen? Zet zijn nummer bij de juiste kolom in
 * work-types.js. Dat is de enige indeling die telt.
 *
 * Nieuwe projecten die nog niet in OVERRIDES staan, worden automatisch
 * ingedeeld op basis van hun domein (zie inferType). Klopt dat niet?
 * Pin ze dan met OVERRIDES in work-types.js.
 */

import fs from "fs";
import path from "path";
import os from "os";
import { WORK_TYPES, typeOf } from "./work-types.js";

const HOME = process.env.HOME || os.homedir();
const ROOT = path.join(HOME, "Desktop", "Aaron-System");
const TASKS_PATH = path.join(ROOT, "01-DATA", "data", "tasks.json");
const OUT_PATH = path.join(ROOT, "02-CONTEXT", "09-projects", "PROJECTS-BOARD.md");

function loadJSON(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

// Status-volgorde binnen een kolom: het actieve werk bovenaan.
const STATUS_ORDER = { Active: 1, "Slow build": 2, Inbox: 3, Dreaming: 4 };
const HIDDEN_STATUSES = ["Done", "Dropped"];

function projectSort(a, b) {
  const sa = STATUS_ORDER[a.status] || 9;
  const sb = STATUS_ORDER[b.status] || 9;
  if (sa !== sb) return sa - sb;
  const priority = { high: 3, medium: 2, low: 1 };
  const pa = priority[String(a.priority || "").toLowerCase()] || 0;
  const pb = priority[String(b.priority || "").toLowerCase()] || 0;
  if (pa !== pb) return pb - pa;
  return (a.no || 9999) - (b.no || 9999);
}

function projectCard(task) {
  const parts = [];
  const title = clean(task.title);
  const status = clean(task.status);
  const energy = clean(task.energy);
  const next = clean(task.nextAction);
  const weight = Number(task.roadmapWeight || 0);

  let line = `- [ ] #${task.no || "?"} ${title}`;
  parts.push(line);
  if (status) parts.push(`  - Status: ${status}`);
  if (weight) parts.push(`  - Gewicht: ${weight}/5`);
  if (energy) parts.push(`  - Energy: ${energy}`);
  if (next) parts.push(`  - Next: ${next}`);
  if (Array.isArray(task.subtasks) && task.subtasks.length) {
    parts.push(`  - Tijdlijn:`);
    for (const s of task.subtasks) {
      const box = s.done ? "x" : " ";
      const w = Number(s.weight || 0);
      parts.push(`    - [${box}] ${s.step}. ${clean(s.title)}${w ? ` (gewicht ${w}/5)` : ""}`);
    }
  }
  return parts.join("\n");
}

function main() {
  const data = loadJSON(TASKS_PATH, { tasks: [] });
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];

  const visible = tasks.filter((t) => !HIDDEN_STATUSES.includes(t.status));

  const lines = [
    "---",
    "kanban-plugin: board",
    "---",
    "",
    "# Aaron Projecten — roadmap",
    "",
    `Laatste update: ${new Date().toISOString()}`,
    "",
    "Bron van waarheid: `01-DATA/data/tasks.json`.",
    "Indeling van de vijf roadmap-sporen: `03-ENGINE/01-engine/work-types.js`.",
    "Dit is de enige hoofdindeling die telt voor projecten, taken, backend en frontend.",
    "Afgeronde en losgelaten projecten staan hier niet (zie KANBAN.md).",
    "",
    "Gewicht per item: 1 = Later, 2 = Useful, 3 = Active, 4 = Important this month, 5 = Goal-critical.",
    "Regel: Inbox max 5 totaal; per spoor max 5 actieve items met gewicht 3-5.",
    "",
  ];

  for (const wt of WORK_TYPES) {
    const group = visible.filter((t) => typeOf(t) === wt.key).sort(projectSort);
    lines.push(`## ${wt.title}`, "");
    if (wt.practice) lines.push(`In praktijk: ${wt.practice}`, "");
    if (!group.length) {
      lines.push("- [ ] Nog geen projecten", "");
      continue;
    }
    for (const task of group) lines.push(projectCard(task), "");
  }

  lines.push("%% kanban:settings");
  lines.push("```");
  lines.push('{"kanban-plugin":"board","list-collapse":[false,false,false,false]}');
  lines.push("```");
  lines.push("%%");
  lines.push("");

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, lines.join("\n"));
  console.log("Projectbord gebouwd.");
  console.log(`  ${OUT_PATH}`);
}

main();
