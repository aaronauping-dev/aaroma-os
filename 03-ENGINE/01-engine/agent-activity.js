import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const ENGINE_DIR = path.dirname(__filename);
const ROOT = path.resolve(ENGINE_DIR, "..", "..");
const DATA_FILE = path.join(ROOT, "01-DATA", "data", "agent-activity-log.json");
const MD_FILE = path.join(ROOT, "02-CONTEXT", "04-tech", "05-local-agents", "AGENT-ACTIVITY-LOG.md");

const DEFAULT_LOG = {
  version: 1,
  purpose: "Shared handoff log so Local Agent, Marvin, and Claude Code/Codex know what system-related work happened.",
  agents: ["local-agent", "marvin", "claude-code-codex"],
  entries: [],
};

function readJson(file) {
  if (!fs.existsSync(file)) return { ...DEFAULT_LOG, entries: [] };
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function asList(value) {
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean);
}

function localIsoTimestamp(date = new Date()) {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const offset = `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  const local = new Date(date.getTime() + offsetMinutes * 60000).toISOString().slice(0, 19);
  return `${local}${offset}`;
}

export function renderAgentActivityMarkdown(log) {
  const recent = [...(log.entries || [])].slice(0, 12);
  const lines = [
    "# Agent Activity Log",
    "",
    "Dit is de leesbare samenvatting van wat de agents aan Aaron-System hebben gedaan.",
    "",
    "Machinebron:",
    "",
    "```text",
    "01-DATA/data/agent-activity-log.json",
    "```",
    "",
    "## Laatste activiteiten",
    "",
  ];

  for (const entry of recent) {
    lines.push(`### ${String(entry.timestamp || "").slice(0, 10)} — ${entry.agent}`);
    lines.push("");
    lines.push(`**Werk:** ${entry.summary}`);
    lines.push("");
    if (entry.changed?.length) {
      lines.push("**Wat veranderde:**");
      lines.push("");
      for (const item of entry.changed) lines.push(`- ${item}`);
      lines.push("");
    }
    if (entry.files?.length) {
      lines.push("**Bestanden:**");
      lines.push("");
      for (const file of entry.files) lines.push(`- \`${file}\``);
      lines.push("");
    }
    if (entry.next_agent_should_know) {
      lines.push("**Volgende agent moet weten:**");
      lines.push("");
      lines.push(entry.next_agent_should_know);
      lines.push("");
    }
    lines.push(`**Biblioteca gesynct:** ${entry.biblioteca_synced ? "ja" : "nee"}`);
    lines.push("");
  }

  return `${lines.join("\n").trim()}\n`;
}

export function appendAgentActivity({
  agent,
  summary,
  sessionType,
  changed = [],
  files = [],
  next,
  bibliotecaSynced = false,
  timestamp = localIsoTimestamp(),
} = {}) {
  if (!agent || !summary) return null;

  const entry = {
    timestamp,
    agent,
    session_type: sessionType || agent,
    summary,
    changed: asList(changed),
    files: asList(files),
    next_agent_should_know: next || "",
    biblioteca_synced: Boolean(bibliotecaSynced),
  };

  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.mkdirSync(path.dirname(MD_FILE), { recursive: true });

  const log = readJson(DATA_FILE);
  log.entries = [entry, ...(log.entries || [])].slice(0, 250);

  fs.writeFileSync(DATA_FILE, `${JSON.stringify(log, null, 2)}\n`);
  fs.writeFileSync(MD_FILE, renderAgentActivityMarkdown(log));

  return entry;
}
