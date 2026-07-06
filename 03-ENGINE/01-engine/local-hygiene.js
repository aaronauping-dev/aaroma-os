#!/usr/bin/env node

/**
 * local-hygiene.js
 *
 * Veilige lokale hygiene-laag voor Aaron-System.
 *
 * Review-first:
 * 1. scan mappen en documenten
 * 2. schrijf alleen voorstellen + rapport
 * 3. Aaron beslist later wat wel/niet wordt aangepast
 *
 * Dit script hernoemt, verplaatst of verwijdert niets.
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import os from "os";
import { appendAgentActivity } from "./agent-activity.js";

const HOME = os.homedir();
const ROOT = path.join(HOME, "Desktop", "Aaron-System");
const DATA_DIR = path.join(ROOT, "01-DATA", "data");
const OUT_JSON = path.join(DATA_DIR, "local-hygiene-proposals.json");
const OUT_MD = path.join(DATA_DIR, "local-hygiene-report.md");
const OLLAMA = "http://localhost:11434/api/generate";

const args = process.argv.slice(2);
const USE_AI = args.includes("--ai");
const NOTIFY = args.includes("--notify");
const QUIET = args.includes("--quiet");
const MODEL = args.find((a) => a.includes(":")) || "gemma3:4b";

const SCAN_ROOTS = [
  { label: "Context", dir: path.join(ROOT, "02-CONTEXT") },
  { label: "Biblioteca", dir: path.join(ROOT, "10-Biblioteca") },
  { label: "Documentation", dir: path.join(ROOT, "04-DOCUMENTATION") },
  { label: "Commands", dir: path.join(ROOT, "COMMANDS") },
];

const LAUNCH_AGENT_FILES = [
  path.join(HOME, "Library", "LaunchAgents", "com.aaroma.local-analyst.plist"),
  path.join(HOME, "Library", "LaunchAgents", "com.aaroma.local-processor.plist"),
  path.join(HOME, "Library", "LaunchAgents", "com.aaron.system.local-agent.plist"),
];

const SKIP_DIRS = new Set([
  ".git",
  ".obsidian",
  "node_modules",
  "02-backup",
  "03-archive",
  "archive",
  "BACKUPS_2026-06-05",
]);

const COMMON_FILENAMES = new Set([
  "readme.md",
  "_over-deze-map.md",
  "agents.md",
  "package.json",
  "start.command",
]);

const TEXT_EXTENSIONS = new Set([
  ".md",
  ".txt",
  ".json",
  ".csv",
  ".command",
  ".js",
  ".sh",
  ".html",
  ".rtf",
]);

const DOCUMENT_EXTENSIONS = new Set([".md", ".txt", ".rtf", ".docx", ".pdf"]);
const MAX_FILES = 1200;
const MAX_TEXT_READS = 160;
const MAX_EXCERPT = 500;

function log(message) {
  if (!QUIET) console.log(message);
}

function rel(file) {
  return path.relative(ROOT, file) || ".";
}

function readText(file, max = MAX_EXCERPT) {
  try {
    return fs.readFileSync(file, "utf-8").replace(/\s+/g, " ").trim().slice(0, max);
  } catch {
    return "";
  }
}

function isTextFile(file) {
  return TEXT_EXTENSIONS.has(path.extname(file).toLowerCase()) || path.basename(file) === "START.command";
}

function isDocument(file) {
  return DOCUMENT_EXTENSIONS.has(path.extname(file).toLowerCase());
}

function walk(root, current = root, depth = 0, acc = []) {
  if (depth > 7 || acc.length >= MAX_FILES || !fs.existsSync(current)) return acc;

  let entries = [];
  try {
    entries = fs.readdirSync(current, { withFileTypes: true });
  } catch {
    return acc;
  }

  for (const entry of entries) {
    if (acc.length >= MAX_FILES) break;
    if (entry.name === ".DS_Store") continue;

    const full = path.join(current, entry.name);

    if (entry.isDirectory()) {
      if (entry.name.startsWith(".") && entry.name !== ".aaroma_agent") continue;
      if (SKIP_DIRS.has(entry.name)) continue;
      if (/archive|backup|duplicates-audit/i.test(entry.name)) continue;
      walk(root, full, depth + 1, acc);
      continue;
    }

    if (!entry.isFile()) continue;

    try {
      const stat = fs.statSync(full);
      acc.push({
        path: full,
        relativePath: rel(full),
        name: entry.name,
        extension: path.extname(entry.name).toLowerCase(),
        sizeKb: Math.round(stat.size / 1024),
        modifiedAt: new Date(stat.mtimeMs).toISOString(),
        ageDays: Math.floor((Date.now() - stat.mtimeMs) / 86400000),
        isText: isTextFile(full),
        isDocument: isDocument(full),
      });
    } catch {
      /* skip unreadable files */
    }
  }

  return acc;
}

function titleCaseWords(words) {
  return words
    .filter(Boolean)
    .slice(0, 8)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join("-");
}

function suggestFilename(file, excerpt = "") {
  const ext = file.extension || path.extname(file.name);
  const base = path.basename(file.name, ext);
  const cleaned = base
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[^\w\s-]/g, "")
    .trim();

  const dateMatch = `${base} ${excerpt}`.match(/\b(20\d{2})[-_ ]?([01]\d)[-_ ]?([0-3]\d)\b/);
  const prefix = dateMatch ? `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}-` : "";
  const words = cleaned.split(/[\s-]+/).filter((w) => w.length > 1 && !/^(copy|final|new|read|me|for|the)$/i.test(w));
  const title = titleCaseWords(words) || titleCaseWords(excerpt.split(/\W+/).filter((w) => w.length > 3));

  if (!title) return null;
  if (/^Untitled-/i.test(title)) return null;
  return `${prefix}${title}${ext.toLowerCase()}`;
}

function addProposal(proposals, proposal) {
  const id = `h${String(proposals.length + 1).padStart(3, "0")}`;
  proposals.push({
    id,
    status: "pending",
    confidence: proposal.confidence || "medium",
    createdAt: new Date().toISOString(),
    ...proposal,
  });
}

function collectStructureIssues(files, proposals) {
  const byName = new Map();
  for (const file of files) {
    const key = file.name.toLowerCase();
    const existing = byName.get(key) || [];
    existing.push(file);
    byName.set(key, existing);
  }

  for (const group of byName.values()) {
    if (group.length < 2) continue;
    if (COMMON_FILENAMES.has(group[0].name.toLowerCase())) continue;
    const meaningful = group.filter((file) => !file.relativePath.includes("10-Biblioteca/"));
    if (meaningful.length < 2) continue;
    if (meaningful.every((file) => /archive|backup|duplicates-audit/i.test(file.relativePath))) continue;
    addProposal(proposals, {
      type: "hygiene_review",
      title: `Controleer mogelijke dubbele bestandsnaam: ${group[0].name}`,
      reason: "Dezelfde bestandsnaam komt op meerdere plekken voor buiten de Biblioteca-mirror.",
      paths: meaningful.map((file) => file.relativePath).slice(0, 8),
      effort: "laag",
      impact: "voorkomt zoeken in twee bronnen",
    });
  }

  const weirdNames = files.filter((file) =>
    !/archive|backup|duplicates-audit/i.test(file.relativePath) &&
    /(^read me|\bcopy\b|\bkopie\b|final final|\buntitled\b|\bnieuw\b|\bnew document\b|screenshot|screen shot)/i.test(file.name)
  );
  for (const file of weirdNames.slice(0, 20)) {
    const excerpt = file.isText ? readText(file.path) : "";
    const suggestedName = suggestFilename(file, excerpt);
    if (suggestedName && suggestedName !== file.name) {
      addProposal(proposals, {
        type: "hygiene_rename",
        title: `Maak bestandsnaam vindbaarder: ${file.name}`,
        reason: "De huidige naam is waarschijnlijk tijdelijk of lastig terug te vinden.",
        path: file.relativePath,
        currentName: file.name,
        suggestedName,
        effort: "laag",
        impact: "sneller terugvinden",
      });
    } else {
      addProposal(proposals, {
        type: "hygiene_review",
        title: `Geef Notion-export een betekenisvolle naam: ${file.name}`,
        reason: "De inhoud geeft nog geen goede titel. Dit heeft menselijke context nodig voordat er iets wordt hernoemd.",
        path: file.relativePath,
        currentName: file.name,
        effort: "laag",
        impact: "betere vindbaarheid zonder gokken",
      });
    }
  }

  const largeDocs = files.filter((file) => file.isDocument && file.sizeKb > 5000);
  for (const file of largeDocs.slice(0, 10)) {
    addProposal(proposals, {
      type: "hygiene_review",
      title: `Controleer groot document: ${file.name}`,
      reason: "Grote documenten zijn vaak beter met een korte markdown-samenvatting ernaast.",
      path: file.relativePath,
      sizeKb: file.sizeKb,
      effort: "middel",
      impact: "betere vindbaarheid voor lokale AI en Obsidian",
    });
  }
}

function collectIcmIssues(files, proposals) {
  const contextRoot = path.join(ROOT, "02-CONTEXT");
  const expected = ["01-aaron", "02-Aaroma", "03-content", "04-tech", "09-projects"];
  const missing = expected.filter((name) => !fs.existsSync(path.join(contextRoot, name)));
  if (missing.length) {
    addProposal(proposals, {
      type: "hygiene_icm",
      title: "Controleer ontbrekende contextmappen",
      reason: "De levende contextlaag mist verwachte hoofdmappen. Niet automatisch aanmaken; eerst checken of dit bewust is.",
      path: "02-CONTEXT",
      missing,
      effort: "laag",
      impact: "houdt de contextstructuur leesbaar voor agents",
    });
  }

  const bibliotecaOnlyNotes = files.filter((file) =>
    file.relativePath.startsWith("10-Biblioteca/00-Inbox/") && file.name !== "README.md"
  );
  for (const file of bibliotecaOnlyNotes.slice(0, 12)) {
    addProposal(proposals, {
      type: "hygiene_review",
      title: `Verwerk Obsidian-inbox notitie: ${file.name}`,
      reason: "De Biblioteca-inbox wordt bewaard bij syncs, maar losse notities moeten bewust naar data/context.",
      path: file.relativePath,
      effort: "laag",
      impact: "minder losse eindjes",
    });
  }
}

function collectLaunchAgentIssues(proposals) {
  for (const file of LAUNCH_AGENT_FILES) {
    if (!fs.existsSync(file)) continue;
    const text = readText(file, 3000);
    if (!text.includes("~/Aaron-System/evolving-agent/01-engine")) continue;

    addProposal(proposals, {
      type: "hygiene_review",
      title: `Controleer LaunchAgent pad: ${path.basename(file)}`,
      reason: "Deze LaunchAgent verwijst nog naar de oude engine-locatie. De actuele code staat in 03-ENGINE/01-engine.",
      path: path.relative(HOME, file),
      currentPathHint: "Desktop/Aaron-System/evolving-agent/01-engine",
      suggestedPathHint: "Desktop/Aaron-System/03-ENGINE/01-engine",
      effort: "laag",
      impact: "periodieke lokale scans lopen weer vanaf de juiste plek",
    });
  }
}

function collectMissingScanRoots(proposals) {
  for (const root of SCAN_ROOTS) {
    if (fs.existsSync(root.dir)) continue;
    if (root.label === "ICM brain") continue;
    addProposal(proposals, {
      type: "hygiene_review",
      title: `Controleer ontbrekende scanmap: ${root.label}`,
      reason: "De hygiene-laag verwacht deze map, maar hij is niet gevonden tijdens de scan.",
      path: root.dir.replace(HOME, "~"),
      effort: "laag",
      impact: "voorkomt blinde vlekken in lokale hygiene",
    });
  }
}

async function askLocalModel(files) {
  const textFiles = files.filter((file) => file.isText).slice(0, MAX_TEXT_READS);
  const scan = textFiles
    .map((file) => {
      const excerpt = readText(file.path);
      return `### ${file.relativePath}\nNaam: ${file.name}\nLeeftijd: ${file.ageDays} dagen\nFragment: ${excerpt}`;
    })
    .join("\n\n")
    .slice(0, 45000);

  const prompt =
    `Je bent Aarons lokale hygiene-analist. Werk veilig en review-first.\n` +
    `Je mag GEEN verplaatsingen of hernoemingen uitvoeren. Geef alleen voorstellen.\n\n` +
    `Zoek naar:\n` +
    `- bestandsnamen die vindbaarder kunnen\n` +
    `- losse inbox/documenten die review nodig hebben\n` +
    `- ICM/Obsidian structuurproblemen\n` +
    `- documenten die een korte markdown-samenvatting verdienen\n\n` +
    `Antwoord uitsluitend met geldige JSON:\n` +
    `{"proposals":[{"type":"hygiene_rename|hygiene_review|hygiene_icm","title":"kort","path":"relatief pad","reason":"waarom","suggestedName":"optioneel","effort":"laag|middel|hoog","impact":"kort"}]}\n` +
    `Max 8 voorstellen. Verzin niets.\n\nSCAN:\n${scan}`;

  try {
    const res = await fetch(OLLAMA, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        prompt,
        stream: false,
        options: { num_predict: 1200, temperature: 0.2, num_ctx: 32768 },
      }),
    });
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    const raw = (await res.json()).response || "";
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start === -1 || end === -1) return [];
    const parsed = JSON.parse(raw.slice(start, end + 1));
    return Array.isArray(parsed.proposals) ? parsed.proposals.slice(0, 8) : [];
  } catch (error) {
    log(`AI-scan overgeslagen: ${error.message}`);
    return [];
  }
}

function writeReport(out) {
  const lines = [];
  lines.push("# Local hygiene report");
  lines.push("");
  lines.push(`- Datum: ${out.generatedAt}`);
  lines.push(`- Bestanden gezien: ${out.summary.totalFiles}`);
  lines.push(`- Documenten gezien: ${out.summary.documents}`);
  lines.push(`- Voorstellen open: ${out.proposals.filter((p) => p.status === "pending").length}`);
  lines.push(`- Modus: ${out.mode}`);
  lines.push("");
  lines.push("## Voorstellen");
  lines.push("");

  if (!out.proposals.length) {
    lines.push("Geen voorstellen. Niets te doen.");
  } else {
    for (const p of out.proposals) {
      lines.push(`### ${p.id} - ${p.title}`);
      lines.push(`- Type: ${p.type}`);
      if (p.path) lines.push(`- Pad: ${p.path}`);
      if (p.paths) lines.push(`- Paden: ${p.paths.join("; ")}`);
      if (p.currentName) lines.push(`- Huidige naam: ${p.currentName}`);
      if (p.suggestedName) lines.push(`- Voorstel naam: ${p.suggestedName}`);
      if (p.currentPathHint) lines.push(`- Huidig pad: ${p.currentPathHint}`);
      if (p.suggestedPathHint) lines.push(`- Voorstel pad: ${p.suggestedPathHint}`);
      if (p.missing) lines.push(`- Mist: ${p.missing.join(", ")}`);
      lines.push(`- Waarom: ${p.reason}`);
      lines.push(`- Effort/impact: ${p.effort || "?"} / ${p.impact || "?"}`);
      lines.push("");
    }
  }

  lines.push("## Veiligheidsregel");
  lines.push("");
  lines.push("Dit rapport is alleen een reviewlijst. Het script heeft niets hernoemd, verplaatst of verwijderd.");

  fs.writeFileSync(OUT_MD, `${lines.join("\n")}\n`, "utf-8");
}

async function sendTelegram(out) {
  if (!NOTIFY) return;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;

  let chatId;
  try {
    chatId = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "telegram-chat-id.json"), "utf-8"));
  } catch {
    return;
  }

  const open = out.proposals.filter((p) => p.status === "pending");
  let text = `Lokale hygiene-scan klaar\n\n`;
  text += `${out.summary.totalFiles} bestanden bekeken, ${open.length} voorstel(len).\n\n`;
  for (const p of open.slice(0, 8)) {
    text += `${p.id}. ${p.title}\n`;
    if (p.path) text += `   ${p.path}\n`;
  }
  text += `\nOpen rapport: 01-DATA/data/local-hygiene-report.md`;

  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4096) }),
    });
  } catch {
    /* voorstellen staan al veilig op schijf */
  }
}

async function main() {
  log("Lokale hygiene-scan start...");

  const files = [];
  for (const root of SCAN_ROOTS) {
    const rootFiles = [];
    walk(root.dir, root.dir, 0, rootFiles);
    files.push(...rootFiles);
    log(`- ${root.label}: ${rootFiles.length} bestanden`);
  }

  const proposals = [];
  collectStructureIssues(files, proposals);
  collectIcmIssues(files, proposals);
  collectLaunchAgentIssues(proposals);
  collectMissingScanRoots(proposals);

  if (USE_AI) {
    const aiProposals = await askLocalModel(files);
    for (const proposal of aiProposals) {
      addProposal(proposals, {
        confidence: "ai-suggested",
        ...proposal,
      });
    }
  }

  const selectedProposals = proposals.slice(0, 40);
  const out = {
    generatedAt: new Date().toISOString(),
    mode: USE_AI ? `rules + local AI (${MODEL})` : "rules only",
    safety: {
      destructiveActions: false,
      requiresAaronApproval: true,
      writesOnly: ["01-DATA/data/local-hygiene-proposals.json", "01-DATA/data/local-hygiene-report.md"],
    },
    scanRoots: SCAN_ROOTS.map((root) => root.dir),
    summary: {
      totalFiles: files.length,
      textFiles: files.filter((file) => file.isText).length,
      documents: files.filter((file) => file.isDocument).length,
      proposals: selectedProposals.length,
      proposalsFound: proposals.length,
    },
    proposals: selectedProposals,
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2), "utf-8");
  writeReport(out);
  appendAgentActivity({
    agent: "local-agent",
    sessionType: "hygiene-scan",
    summary: `Lokale hygiene-scan afgerond: ${out.summary.proposals} voorstel(len), ${out.summary.totalFiles} bestanden bekeken.`,
    changed: ["Hygiene voorstellen en rapport bijgewerkt"],
    files: ["01-DATA/data/local-hygiene-proposals.json", "01-DATA/data/local-hygiene-report.md"],
    next: "Gebruik het hygiene-rapport als reviewlijst. Het script voert zelf geen destructieve acties uit.",
    bibliotecaSynced: false,
  });
  await sendTelegram(out);

  log(`Klaar: ${out.summary.proposals} voorstel(len).`);
  log(`- ${OUT_JSON}`);
  log(`- ${OUT_MD}`);
}

main().catch((error) => {
  console.error(`Hygiene-scan mislukt: ${error.message}`);
  process.exit(1);
});
