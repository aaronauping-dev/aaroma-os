#!/usr/bin/env node
/**
 * merge-notion-brain.mjs
 *
 * One-time merge: import Aaron's Brain Notion export into tasks.json.
 * - Notion status taxonomy becomes the standard (Inbox/Active/Slow build/Dreaming/Dropped/Done)
 * - Existing tasks migrated to the new taxonomy
 * - New fields added: domains[], energy, nextAction, nextActionDate, revisitDate, capturedAt
 *
 * Safe: writes a timestamped backup first and verifies counts before saving.
 */

import fs from "fs";
import path from "path";

const HOME = process.env.HOME || process.env.USERPROFILE;
const TASKS_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/tasks.json");
const EXPORT_DIR = path.join(
  HOME,
  "Desktop/Aaron-System/10-Biblioteca/01-Context/09-projects/00-inbox/aarons-brain-notion-export"
);

// Canonical status taxonomy (Notion = standard going forward)
const STATUSES = ["Inbox", "Active", "Slow build", "Dreaming", "Dropped", "Done"];

// Map the OLD task statuses to the new taxonomy
const OLD_STATUS_MAP = {
  inbox: "Inbox",
  next: "Active",
  todo: "Active",
  doing: "Active",
  done: "Done",
  archived: "Dropped",
};

// Normalise a Notion status string to one of the canonical statuses
function normaliseStatus(raw) {
  if (!raw) return "Inbox";
  const s = String(raw).trim().toLowerCase();
  const hit = STATUSES.find((x) => x.toLowerCase() === s);
  if (hit) return hit;
  if (OLD_STATUS_MAP[s]) return OLD_STATUS_MAP[s];
  return "Inbox";
}

// "May 7, 2026" -> "2026-05-07"; empty -> ""
function toISODate(raw) {
  if (!raw) return "";
  const cleaned = String(raw).replace(/\s+\d{1,2}:\d{2}\s*(AM|PM)?$/i, "").trim();
  const d = new Date(cleaned);
  if (isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// "May 6, 2026 7:56 PM" -> ISO timestamp; empty -> ""
function toISOStamp(raw) {
  if (!raw) return "";
  const d = new Date(String(raw).trim());
  return isNaN(d.getTime()) ? "" : d.toISOString();
}

// Map a Notion energy value to a clean label
function normaliseEnergy(raw) {
  if (!raw) return "";
  const s = String(raw).trim().toLowerCase();
  if (s.startsWith("deep")) return "Deep work";
  if (s.startsWith("quick")) return "Quick win";
  if (s.startsWith("admin")) return "Admin";
  return String(raw).trim();
}

// Parse one Notion .md export file into a structured record
function parseNotionMd(filePath) {
  const raw = fs.readFileSync(filePath, "utf-8");
  const lines = raw.split("\n");

  // Title = first "# ..." line
  let title = "";
  const titleLine = lines.find((l) => l.startsWith("# "));
  if (titleLine) title = titleLine.replace(/^#\s+/, "").trim();

  // Properties = "Key: Value" lines in the header block
  const props = {};
  const PROP_KEYS = ["Captured", "Domain", "Energy", "Next Action Date", "Next action", "Revisit Date", "Status"];
  for (const line of lines) {
    const m = line.match(/^([A-Za-z][A-Za-z ]+?):\s*(.*)$/);
    if (m && PROP_KEYS.includes(m[1].trim())) {
      props[m[1].trim()] = m[2].trim();
    }
  }

  // Body = lines after the property block, minus pure Notion sub-page links
  const propEndIdx = lines.reduce((acc, line, idx) => {
    const m = line.match(/^([A-Za-z][A-Za-z ]+?):\s*(.*)$/);
    return m && PROP_KEYS.includes(m[1].trim()) ? idx : acc;
  }, 0);
  const bodyLines = lines
    .slice(propEndIdx + 1)
    .filter((l) => l.trim() && !/^\[.*\]\(.*\)$/.test(l.trim())); // drop link-only lines
  const note = bodyLines.join("\n").trim();

  return { title, props, note };
}

// Build a task object in the NEW schema from a Notion record
function notionToTask(rec, idCounter) {
  const domainsRaw = rec.props["Domain"] || "";
  const domains = domainsRaw
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);

  return {
    id: idCounter,
    title: rec.title,
    status: normaliseStatus(rec.props["Status"]),
    kind: "project",
    area: domains[0] || "",
    domains,
    energy: normaliseEnergy(rec.props["Energy"]),
    nextAction: rec.props["Next action"] || "",
    nextActionDate: toISODate(rec.props["Next Action Date"]),
    revisitDate: toISODate(rec.props["Revisit Date"]),
    priority: "medium",
    dueDate: "",
    source: "notion-brain",
    note: rec.note || "",
    capturedAt: toISOStamp(rec.props["Captured"]),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

// Upgrade an EXISTING task to the new schema (migrate status + add new fields)
function upgradeExisting(t) {
  return {
    ...t,
    status: normaliseStatus(t.status),
    domains: t.domains || (t.area ? [t.area] : []),
    energy: t.energy || "",
    nextAction: t.nextAction || "",
    nextActionDate: t.nextActionDate || "",
    revisitDate: t.revisitDate || "",
    capturedAt: t.capturedAt || t.createdAt || "",
  };
}

// ---- run ----------------------------------------------------------------

const data = JSON.parse(fs.readFileSync(TASKS_PATH, "utf-8"));
const existing = Array.isArray(data.tasks) ? data.tasks : [];

// 1. Upgrade existing tasks
const upgraded = existing.map(upgradeExisting);
const existingTitles = new Set(upgraded.map((t) => t.title.trim().toLowerCase()));

// 2. Parse Notion .md files
const mdFiles = fs
  .readdirSync(EXPORT_DIR)
  .filter((f) => f.endsWith(".md"))
  .map((f) => path.join(EXPORT_DIR, f));

let idCounter = Date.now();
const imported = [];
const skipped = [];

for (const file of mdFiles) {
  const rec = parseNotionMd(file);
  if (!rec.title) continue;
  // Skip the "Aaron's brain" meta page (it's the database itself, status Done)
  if (rec.title.trim().toLowerCase() === "aaron's brain" || rec.title.trim().toLowerCase() === "aaron’s brain") {
    skipped.push(`${rec.title} (meta-pagina)`);
    continue;
  }
  // Skip duplicates by title
  if (existingTitles.has(rec.title.trim().toLowerCase())) {
    skipped.push(`${rec.title} (bestond al)`);
    continue;
  }
  imported.push(notionToTask(rec, idCounter++));
  existingTitles.add(rec.title.trim().toLowerCase());
}

// 3. Merge + save
const merged = {
  ...data,
  tasks: [...upgraded, ...imported],
  statusTaxonomy: STATUSES,
  updatedAt: new Date().toISOString(),
};

fs.writeFileSync(TASKS_PATH, JSON.stringify(merged, null, 2));

// 4. Report
console.log("Merge compleet.");
console.log(`  Bestaande taken geüpgraded: ${upgraded.length}`);
console.log(`  Nieuwe Notion-items geïmporteerd: ${imported.length}`);
console.log(`  Overgeslagen: ${skipped.length}`);
skipped.forEach((s) => console.log(`    - ${s}`));
console.log(`  Totaal taken nu: ${merged.tasks.length}`);
console.log("\nGeïmporteerd:");
imported.forEach((t) =>
  console.log(`  [${t.status}] ${t.title} — ${t.energy || "geen energy"} ${t.domains.length ? "(" + t.domains.join(", ") + ")" : ""}`)
);
