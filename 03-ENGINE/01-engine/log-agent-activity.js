#!/usr/bin/env node

import { appendAgentActivity } from "./agent-activity.js";

function getArg(name, fallback = "") {
  const prefix = `--${name}=`;
  const arg = process.argv.find((item) => item.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : fallback;
}

function splitList(value) {
  if (!value) return [];
  return value
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);
}

const agent = getArg("agent", "claude-code-codex");
const summary = getArg("summary");
if (!summary) {
  console.error("Gebruik: node log-agent-activity.js --agent=claude-code-codex --summary=\"...\"");
  process.exit(1);
}

appendAgentActivity({
  timestamp: getArg("timestamp", new Date().toISOString()),
  agent,
  summary,
  sessionType: getArg("session-type", agent),
  changed: splitList(getArg("changed")),
  files: splitList(getArg("files")),
  next: getArg("next"),
  bibliotecaSynced: getArg("biblioteca-synced", "false") === "true",
});

console.log(`Agent activity logged: ${agent} — ${summary}`);
