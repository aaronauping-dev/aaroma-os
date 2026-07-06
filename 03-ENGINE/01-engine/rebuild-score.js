import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const DATA_DIR = path.join(HOME, "Desktop", "Aaron-System", "01-DATA", "data");
const ACCOUNTABILITY_PATH = path.join(DATA_DIR, "accountability.json");
const CONFIG_PATH = path.join(DATA_DIR, "rebuild-score.json");

function loadJSON(filePath, fallback = {}) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function bar(percent, width = 14) {
  const filled = Math.round((clamp(percent, 0, 100) / 100) * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

function normalizeWeights(weights, fallbackKey) {
  const entries = Object.entries(weights || {}).filter(([, value]) => Number(value) > 0);
  if (!entries.length) return { [fallbackKey]: 1 };
  const total = entries.reduce((sum, [, value]) => sum + Number(value), 0);
  const normalized = {};
  for (const [key, value] of entries) normalized[key] = Number(value) / total;
  return normalized;
}

function inferWeights(entry, fallbackKey) {
  if (entry.rebuildCategories && typeof entry.rebuildCategories === "object") {
    return normalizeWeights(entry.rebuildCategories, fallbackKey);
  }
  if (entry.category) return { [entry.category]: 1 };

  const text = `${entry.what || ""}`.toLowerCase();

  if (/(workout|training|sport|yoga|sleep|slaap|gezond|health|lichaam|body|movement|beweging|cold plunge|water|meditat)/.test(text)) {
    return { health_body: 1 };
  }
  if (/(sollicit|yacht|boot|boat|chef job|chef jobs|proefdag|job offer|private-chef kans|lokale chef)/.test(text)) {
    return { chef_quick_wins: 0.6, wealth_cashflow: 0.25, new_places: 0.15 };
  }
  if (/(dinant|diner|catering|boek(ing|ingen)|omzet|€|inkomen|klant|client|offerte|betaald|cashflow)/.test(text)) {
    return { wealth_cashflow: 0.6, chef_quick_wins: 0.4 };
  }
  if (/(menu json|public menu|publieke aaroma|productisering|aanbieding)/.test(text)) {
    return { project_output: 0.6, wealth_cashflow: 0.4 };
  }
  if (/(video|youtube|content|editing|portfolio|short|reel|publiceer|published)/.test(text)) {
    return { project_output: 0.7, wealth_cashflow: 0.2, new_places: 0.1 };
  }
  if (/(reis|travel|locatie|andere plek|andere plekken|buitenland|boot|pi)/.test(text)) {
    return { new_places: 0.6, project_output: 0.4 };
  }
  if (/(transformation|personal|growth|values|authenticity)/.test(text)) {
    return { health_body: 0.6, project_output: 0.4 };
  }

  return { [fallbackKey]: 1 };
}

export function calculateRebuildScore() {
  const config = loadJSON(CONFIG_PATH, {});
  const accountability = loadJSON(ACCOUNTABILITY_PATH, { total: 0, log: [] });
  const categories = Array.isArray(config.categories) ? config.categories : [];
  const fallbackKey = config.fallbackCategory || "project_output";

  const byKey = {};
  for (const category of categories) {
    byKey[category.key] = {
      ...category,
      points: 0,
      entries: 0,
    };
  }

  const unassigned = [];
  for (const entry of accountability.log || []) {
    const pts = Number(entry.pts) || 0;
    const weights = inferWeights(entry, fallbackKey);
    for (const [key, weight] of Object.entries(weights)) {
      if (!byKey[key]) {
        unassigned.push({ key, entry });
        continue;
      }
      byKey[key].points += pts * weight;
      byKey[key].entries += 1;
    }
  }

  const categoryScores = categories.map((category) => {
    const item = byKey[category.key];
    const percent = item.target ? (item.points / item.target) * 100 : 0;
    return {
      ...item,
      points: round1(item.points),
      percent: round1(percent),
      cappedPercent: round1(clamp(percent, 0, 100)),
    };
  });

  const total = Number(accountability.total) || categoryScores.reduce((sum, item) => sum + item.points, 0);
  const target = Number(config.targetPoints) || 1000;
  const lowest = [...categoryScores].sort((a, b) => a.percent - b.percent)[0] || null;
  const overbuilt = categoryScores.filter((item) => item.percent > 120).sort((a, b) => b.percent - a.percent);

  return {
    name: config.name || "Rebuild Score",
    vision: config.vision || "",
    goalDefinition: config.goalDefinition || "",
    total: round1(total),
    target,
    percent: round1((total / target) * 100),
    categories: categoryScores,
    lowest,
    overbuilt,
    unassigned,
  };
}

export function buildRebuildScoreMessage() {
  const score = calculateRebuildScore();
  const lines = [];

  lines.push(`*${score.name}*`);
  lines.push(`${score.total} / ${score.target} punten (${score.percent}%)`);
  lines.push("");

  for (const category of score.categories) {
    lines.push(`${bar(category.cappedPercent)} ${category.label}`);
    lines.push(`${category.points} / ${category.target}`);
  }

  if (score.lowest) {
    lines.push("");
    lines.push(`Grootste hefboom nu: ${score.lowest.label}`);
    lines.push(score.lowest.why);
  }

  if (score.overbuilt.length) {
    lines.push("");
    lines.push(`Let op: ${score.overbuilt[0].label} loopt al hard voor.`);
    lines.push("Niet schuilen in projecten als lichaam/cashflow aandacht nodig heeft.");
  }

  lines.push("");
  lines.push("Vandaag telt vooral: lichaam, geld, chef-kans, één kleine actie.");

  return lines.join("\n");
}
