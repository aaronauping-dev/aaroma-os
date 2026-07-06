import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const DATA_DIR = path.join(HOME, "Desktop", "Aaron-System", "01-DATA", "data");
const HYGIENE_PROPOSALS_PATH = path.join(DATA_DIR, "local-hygiene-proposals.json");
const TARGET_OPEN_PROPOSALS = 3;
const SCORE_FULL_AT = TARGET_OPEN_PROPOSALS;
const SCORE_ZERO_AT = 33;

function loadJSON(filePath, fallback = null) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function localDateKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function dayIndex(now = new Date()) {
  const start = new Date(now.getFullYear(), 0, 0);
  return Math.floor((now - start) / 86400000);
}

function scoreForOpenCount(openCount) {
  if (openCount <= SCORE_FULL_AT) return 100;
  if (openCount >= SCORE_ZERO_AT) return 0;
  const range = SCORE_ZERO_AT - SCORE_FULL_AT;
  return Math.round(100 - ((openCount - SCORE_FULL_AT) / range) * 100);
}

function daysSince(dateString, now = new Date()) {
  if (!dateString) return null;
  const then = new Date(dateString);
  if (Number.isNaN(then.getTime())) return null;
  return Math.max(0, Math.floor((now - then) / 86400000));
}

export function getHygieneTipData(now = new Date()) {
  const data = loadJSON(HYGIENE_PROPOSALS_PATH, {});
  const proposals = Array.isArray(data.proposals) ? data.proposals : [];
  const open = proposals.filter((p) => !p.status || ["pending", "open"].includes(String(p.status).toLowerCase()));
  const openCount = open.length;
  const score = scoreForOpenCount(openCount);
  const generatedDaysAgo = daysSince(data.generatedAt, now);
  const tip = openCount ? open[dayIndex(now) % openCount] : null;

  return {
    date: localDateKey(now),
    generatedAt: data.generatedAt || null,
    generatedDaysAgo,
    totalFiles: data.summary?.totalFiles || data.summary?.documents || null,
    openCount,
    target: TARGET_OPEN_PROPOSALS,
    score,
    tip,
  };
}

export function buildHygieneTipMessage(now = new Date()) {
  const data = getHygieneTipData(now);
  const ageLine = data.generatedDaysAgo == null
    ? "Laatste scan: onbekend"
    : data.generatedDaysAgo === 0
      ? "Laatste scan: vandaag"
      : `Laatste scan: ${data.generatedDaysAgo} dagen geleden`;

  if (!data.tip) {
    return `🧹 <b>Hygiene</b>\n\nScore: <b>${data.score}/100</b>\nOpen voorstellen: ${data.openCount}\nDoel: maximaal ${data.target}\n\nMooi. Er staat niets groots open. Hou het klein.`;
  }

  const p = data.tip;
  const paths = Array.isArray(p.paths) ? p.paths : (p.path ? [p.path] : []);
  const pathLine = paths.length
    ? `\nPad: <code>${escapeHtml(paths[0])}</code>${paths.length > 1 ? `\nOok: <code>${escapeHtml(paths[1])}</code>` : ""}`
    : "";

  return `🧹 <b>Hygiene</b>\n\n` +
    `Score: <b>${data.score}/100</b>\n` +
    `Open voorstellen: ${data.openCount} · doel: max ${data.target}\n` +
    `${ageLine}\n\n` +
    `<b>Vandaag 1 klein ding:</b>\n` +
    `${escapeHtml(p.id || "h???")} — ${escapeHtml(p.title || "Hygiene voorstel")}\n` +
    `${pathLine}\n\n` +
    `Waarom: ${escapeHtml(p.reason || "maakt je systeem rustiger en vindbaarder")}\n` +
    `Impact: ${escapeHtml(p.impact || "klein maar nuttig")}\n\n` +
    `Actie: stuur naar Codex: <code>pak ${escapeHtml(p.id || "dit voorstel")} op</code>.`;
}
