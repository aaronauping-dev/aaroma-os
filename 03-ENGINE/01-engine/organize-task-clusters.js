#!/usr/bin/env node

/**
 * organize-task-clusters.js
 *
 * Adds a light grouping layer to tasks.json without deleting tasks.
 * The goal is a calmer overview: related tasks sit under one workstream.
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const TASKS_PATH = path.join(HOME, "Desktop", "Aaron-System", "01-DATA", "data", "tasks.json");

const CLUSTERS = [
  {
    id: "aaroma-brain-automations",
    title: "Aaroma Brain & automatisering",
    lane: "System",
    purpose: "De digitale machinekamer rustig en bruikbaar maken.",
    nextAction: "Alleen verder bouwen als de voorkant en takenstructuur rustig zijn.",
    taskNos: [3, 6, 13, 20, 48],
  },
  {
    id: "content-video",
    title: "Content & video",
    lane: "Content",
    purpose: "Aaroma zichtbaarheid bouwen via video, editing en transcripties.",
    nextAction: "Werk eerst aan de videocursus en transcripties; marketingvideo blijft slow build.",
    taskNos: [4, 11, 19, 21, 49, 50, 51],
  },
  {
    id: "aaroma-culinary-offers",
    title: "Aaroma culinary offers",
    lane: "Aaroma",
    purpose: "Menu-, chef- en productideeën die later aanbod of content kunnen worden.",
    nextAction: "Nog niet uitvoeren; alleen bewaren tot er een concrete klant/kans is.",
    taskNos: [7, 14, 15, 17, 46, 47],
  },
  {
    id: "relationships-collabs",
    title: "Relaties & samenwerkingen",
    lane: "People",
    purpose: "Projecten met of voor anderen, los van de hoofd-machinekamer.",
    nextAction: "Alleen oppakken als er een duidelijke afspraak of deadline komt.",
    taskNos: [5, 9, 10, 16],
  },
  {
    id: "creative-dreaming",
    title: "Creative dreaming",
    lane: "Dreaming",
    purpose: "Grote creatieve/levensideeën die inspiratie zijn, geen actieve verplichting.",
    nextAction: "Niet plannen; alleen laten rijpen.",
    taskNos: [8, 12],
  },
  {
    id: "completed-or-dropped",
    title: "Afgerond of losgelaten",
    lane: "Archive",
    purpose: "Dingen die niet meer op je actieve bord hoeven.",
    nextAction: "Niets doen.",
    taskNos: [1, 2, 18],
  },
];

const CLUSTER_BY_NO = new Map();
for (const cluster of CLUSTERS) {
  for (const no of cluster.taskNos) CLUSTER_BY_NO.set(no, cluster.id);
}

function load() {
  return JSON.parse(fs.readFileSync(TASKS_PATH, "utf-8"));
}

function save(data) {
  fs.writeFileSync(TASKS_PATH, JSON.stringify(data, null, 2));
}

function normalizeTask(task, nextNoRef) {
  if (!task.no) {
    task.no = nextNoRef.value;
    nextNoRef.value += 1;
  }

  if (task.no === 4) {
    task.title = "15 video's editen";
    task.area = "Aaroma Content";
    task.domains = ["Aaroma Content", "Video Editing"];
    task.clusterId = "content-video";
    task.nextAction = task.nextAction || "Kies de eerste 3 video's die je gaat transcriberen of editen.";
  }

  if (task.no === 6) {
    task.title = "Bonnetjes-automatisering (n8n + Telegram) — organiseren, benoemen, in Drive";
  }

  if (task.no === 3 && task.status === "Active") {
    task.status = "Slow build";
    task.nextAction = task.nextAction || "Parkeren tot de huidige bot/Travel Kit rustiger is.";
  }

  if (task.no === 11) {
    task.title = "Marketing video Aaroma.food";
  }

  if (task.no === 13) {
    task.nextAction = task.nextAction || "Maak alleen de intakevragenlijst; nog geen extra automatisering bouwen.";
  }

  if (task.no === 19) {
    task.title = "Video Editing course";
  }

  const clusterId = CLUSTER_BY_NO.get(task.no);
  if (clusterId) task.clusterId = clusterId;

  task.updatedAt = task.updatedAt || new Date().toISOString();
  return task;
}

function main() {
  const data = load();
  if (!Array.isArray(data.tasks)) data.tasks = [];

  const currentMax = data.tasks.reduce((max, task) => Math.max(max, task.no || 0), 0);
  const nextNoRef = { value: Math.max(data.nextNo || 1, currentMax + 1) };

  data.tasks = data.tasks.map((task) => normalizeTask(task, nextNoRef));
  data.nextNo = Math.max(nextNoRef.value, data.tasks.reduce((max, task) => Math.max(max, task.no || 0), 0) + 1);
  data.taskClusters = CLUSTERS.map(({ taskNos, ...cluster }) => cluster);

  const focus = data.tasks.find((task) => task.no === 21 && task.status !== "Done" && task.status !== "Dropped");
  if (focus) data.activeFocusTaskId = focus.id;

  data.updatedAt = new Date().toISOString();
  save(data);

  console.log("Taken geclusterd.");
  console.log(`  Clusters: ${CLUSTERS.length}`);
  console.log(`  Taken: ${data.tasks.length}`);
  if (focus) console.log(`  Actieve focus: #${focus.no} ${focus.title}`);
}

main();
