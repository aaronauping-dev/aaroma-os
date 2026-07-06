#!/usr/bin/env node

/**
 * build-travel-kit.js
 *
 * Creates a small, cloud-safe snapshot for Aaron's mobile n8n/Notion layer.
 * This does not publish anything. It writes local files that can later be
 * pushed to Notion by a separate, explicit sync step.
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const ROOT = path.join(HOME, "Desktop", "Aaron-System");
const DATA_DIR = path.join(ROOT, "01-DATA", "data");
const OUT_JSON = path.join(DATA_DIR, "travel-kit.json");
const OUT_MD = path.join(DATA_DIR, "travel-kit.md");

const TASKS_PATH = path.join(DATA_DIR, "tasks.json");
const CAPTURES_PATH = path.join(DATA_DIR, "captures.json");
const MANTRAS_PATH = path.join(DATA_DIR, "mantras.json");
const PROFILE_PATH = path.join(ROOT, "01-DATA", "biblioteca-data.json");

const ACTIVE_STATUSES = new Set(["Active", "Slow build"]);
const CLOUD_SAFE_CAPTURE_DOMAINS = new Set(["Aaroma", "Business", "Content", "Video", "System", "Tech", "Research"]);
const MAX_TASKS = 12;
const MAX_CAPTURES = 8;

function loadJSON(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function text(value, max = 600) {
  const cleaned = String(value || "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}...` : cleaned;
}

function dateValue(value) {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d.getTime() : 0;
}

function pickActiveTasks(tasksData) {
  const tasks = Array.isArray(tasksData.tasks) ? tasksData.tasks : [];
  return tasks
    .filter((task) => ACTIVE_STATUSES.has(task.status))
    .sort((a, b) => {
      const priorityRank = { high: 3, medium: 2, low: 1 };
      const pa = priorityRank[String(a.priority || "").toLowerCase()] || 0;
      const pb = priorityRank[String(b.priority || "").toLowerCase()] || 0;
      if (pa !== pb) return pb - pa;
      return dateValue(b.updatedAt || b.createdAt || b.capturedAt) - dateValue(a.updatedAt || a.createdAt || a.capturedAt);
    })
    .slice(0, MAX_TASKS)
    .map((task) => ({
      id: task.id,
      title: text(task.title, 140),
      status: task.status || "Inbox",
      area: task.area || "",
      domains: Array.isArray(task.domains) ? task.domains.slice(0, 3) : [],
      energy: task.energy || "",
      priority: task.priority || "",
      nextAction: text(task.nextAction || task.note, 180),
      dueDate: task.dueDate || task.nextActionDate || "",
    }));
}

function pickRecentCaptures(capturesData) {
  const captures = Array.isArray(capturesData.captures) ? capturesData.captures : [];
  return captures
    .slice()
    .filter((capture) => CLOUD_SAFE_CAPTURE_DOMAINS.has(capture.domain || ""))
    .sort((a, b) => dateValue(b.captured || b.createdAt) - dateValue(a.captured || a.createdAt))
    .slice(0, MAX_CAPTURES)
    .map((capture) => ({
      captured: capture.captured || capture.createdAt || "",
      type: capture.type || "",
      domain: capture.domain || "",
      text: text(capture.text, 220),
    }));
}

function buildProfileSummary(profile) {
  return {
    brand: "Aaroma",
    role: "Private chef, photographer, video creator, solo operator",
    communicationStyle: text(profile.communicationStyle || "Direct, warm, concrete, Dutch/English mix.", 500),
    currentFocus: profile.currentFocus_June2026 || {},
    supportRules: text(profile.howToBestSupport || "Keep Aaron focused. Push back warmly when he overbuilds.", 700),
    cloudBoundary:
      "This is a small travel kit. Do not treat it as the full Aaron-System or source of truth.",
  };
}

function toMarkdown(kit) {
  const taskLines = kit.activeTasks.length
    ? kit.activeTasks.map((task) => `- [${task.status}] ${task.title}${task.nextAction ? ` — ${task.nextAction}` : ""}`).join("\n")
    : "- Geen actieve taken gevonden.";

  const captureLines = kit.recentCaptures.length
    ? kit.recentCaptures.map((capture) => `- ${capture.domain || "inbox"}: ${capture.text}`).join("\n")
    : "- Geen recente captures gevonden.";

  return `# Aaron Travel Kit

Laatste update: ${kit.updatedAt}

Doel: kleine mobiele context voor n8n/Notion/Telegram wanneer de Mac uit staat.

## Regels

- Dit is niet de bron van waarheid.
- Gebruik dit alleen voor onderweg.
- Nieuwe input gaat naar Notion Universal Inbox met review.
- Gevoelige details blijven lokaal in Aaron-System.

## Profiel

${kit.profile.role}

${kit.profile.communicationStyle}

## Focus

${JSON.stringify(kit.focus, null, 2)}

## Actieve taken

${taskLines}

## Recente captures

${captureLines}
`;
}

function main() {
  const tasks = loadJSON(TASKS_PATH, {});
  const captures = loadJSON(CAPTURES_PATH, {});
  const mantras = loadJSON(MANTRAS_PATH, {});
  const profile = loadJSON(PROFILE_PATH, {});

  const kit = {
    schema: "aaron-travel-kit/v1",
    updatedAt: new Date().toISOString(),
    source: "Aaron-System local export",
    profile: buildProfileSummary(profile),
    focus: {
      current: mantras.currentFocus || null,
      daily: mantras.daily || [],
      weekly: mantras.weekly || [],
    },
    activeTasks: pickActiveTasks(tasks),
    recentCaptures: pickRecentCaptures(captures),
    instructionsForJarvis: [
      "Use this as lightweight context only.",
      "If Aaron asks for full system truth, say the Mac source of truth is needed.",
      "For new notes/tasks, save to Universal Inbox and mark Needs Review.",
      "Keep answers short, concrete, and in Aaron's Dutch/English style.",
    ],
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(kit, null, 2));
  fs.writeFileSync(OUT_MD, toMarkdown(kit));

  console.log("Travel Kit gebouwd.");
  console.log(`  JSON: ${OUT_JSON}`);
  console.log(`  Markdown: ${OUT_MD}`);
  console.log(`  Taken: ${kit.activeTasks.length}`);
  console.log(`  Captures: ${kit.recentCaptures.length}`);
}

main();
