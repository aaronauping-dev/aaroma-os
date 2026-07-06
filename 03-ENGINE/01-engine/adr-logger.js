/**
 * ADR Logger — Architecture Decision Records
 *
 * IT Term: ADR (Architecture Decision Records)
 * Purpose: Document WHY decisions were made, what the thought process was
 *
 * Every system change gets logged with:
 * - Decision made
 * - Reasoning (the thought)
 * - Implementation approach
 * - Trade-offs considered
 * - Timestamp & context
 *
 * This is the "methodology audit" - complete traceability of HOW the system evolved
 */

import fs from "fs";
import path from "path";
import os from "os";

const homeDir = process.env.HOME || process.env.USERPROFILE;
const BIBLIOTECA_DIR = path.join(homeDir, "Desktop", "Aaron-System", "01-DATA", "data");
const ADR_DIR = path.join(BIBLIOTECA_DIR, "adr-log");
const ADR_INDEX = path.join(BIBLIOTECA_DIR, "adr-index.json");

// Ensure directory exists
if (!fs.existsSync(ADR_DIR)) {
  fs.mkdirSync(ADR_DIR, { recursive: true });
}

/**
 * Log an Architecture Decision Record
 *
 * @param {Object} decision - The decision details
 * @param {string} decision.title - What was decided (e.g., "Add AI Metrics System")
 * @param {string} decision.status - "proposed" | "accepted" | "deprecated" | "superseded"
 * @param {string} decision.context - WHY was this needed? What problem?
 * @param {string} decision.decision - WHAT was decided?
 * @param {string} decision.reasoning - The thought process behind the decision
 * @param {string} decision.implementation - HOW was it implemented?
 * @param {Array} decision.tradeoffs - What was given up? What were alternatives?
 * @param {string} decision.author - Who made this decision (default: "system")
 * @param {string} decision.related_to - Link to other ADRs (optional)
 *
 * @returns {Object} The created ADR
 */
export function createADR(decision) {
  const timestamp = new Date().toISOString();
  const number = getNextADRNumber();

  const adr = {
    number,
    timestamp,
    title: decision.title || "Untitled Decision",
    status: decision.status || "proposed",
    context: decision.context || "No context provided",
    decision: decision.decision || "No decision details",
    reasoning: decision.reasoning || "No reasoning provided",
    implementation: decision.implementation || "No implementation details",
    tradeoffs: decision.tradeoffs || [],
    author: decision.author || "system",
    related_to: decision.related_to || [],
  };

  // Save individual ADR file
  const adrFileName = `ADR-${String(number).padStart(4, "0")}-${sanitizeTitle(adr.title)}.md`;
  const adrFilePath = path.join(ADR_DIR, adrFileName);

  const markdown = `# ADR-${number}: ${adr.title}

**Date:** ${timestamp}
**Status:** ${adr.status}
**Author:** ${adr.author}

## Context

${adr.context}

## Decision

${adr.decision}

## Reasoning (The Thought)

${adr.reasoning}

## Implementation Approach

${adr.implementation}

## Trade-offs

${adr.tradeoffs.length > 0 ? adr.tradeoffs.map((t) => `- ${t}`).join("\n") : "No significant trade-offs"}

## Related ADRs

${adr.related_to.length > 0 ? adr.related_to.map((r) => `- ADR-${r}`).join("\n") : "None"}

---

**Last Updated:** ${timestamp}
`;

  fs.writeFileSync(adrFilePath, markdown);

  // Update index
  updateADRIndex(adr);

  console.log(`📋 ADR-${number} created: ${adr.title}`);

  return adr;
}

/**
 * Get next ADR number
 */
function getNextADRNumber() {
  const files = fs.readdirSync(ADR_DIR).filter((f) => f.startsWith("ADR-"));
  if (files.length === 0) return 1;

  const numbers = files.map((f) => {
    const match = f.match(/ADR-(\d+)/);
    return match ? parseInt(match[1]) : 0;
  });

  return Math.max(...numbers) + 1;
}

/**
 * Sanitize title for filename
 */
function sanitizeTitle(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "-")
    .replace(/-+/g, "-")
    .substring(0, 50);
}

/**
 * Update ADR index (quick lookup)
 */
function updateADRIndex(adr) {
  let index = {};

  if (fs.existsSync(ADR_INDEX)) {
    try {
      index = JSON.parse(fs.readFileSync(ADR_INDEX, "utf-8"));
    } catch (e) {
      index = {};
    }
  }

  index[`ADR-${adr.number}`] = {
    title: adr.title,
    status: adr.status,
    timestamp: adr.timestamp,
    author: adr.author,
  };

  fs.writeFileSync(ADR_INDEX, JSON.stringify(index, null, 2));
}

/**
 * Get all ADRs
 */
export function getAllADRs() {
  if (!fs.existsSync(ADR_INDEX)) return [];

  try {
    const index = JSON.parse(fs.readFileSync(ADR_INDEX, "utf-8"));
    return Object.entries(index).map(([key, value]) => ({
      number: key,
      ...value,
    }));
  } catch (e) {
    return [];
  }
}

/**
 * Get ADR by number
 */
export function getADRByNumber(number) {
  const index = getAllADRs();
  return index.find((adr) => adr.number === `ADR-${number}`);
}

/**
 * Update ADR status
 */
export function updateADRStatus(number, newStatus) {
  const index = getAllADRs();
  const adr = index.find((a) => a.number === `ADR-${number}`);

  if (!adr) {
    console.warn(`ADR-${number} not found`);
    return null;
  }

  adr.status = newStatus;
  let indexObj = {};

  for (const a of index) {
    indexObj[a.number] = {
      title: a.title,
      status: a.status,
      timestamp: a.timestamp,
      author: a.author,
    };
  }

  fs.writeFileSync(ADR_INDEX, JSON.stringify(indexObj, null, 2));
  console.log(`✅ ADR-${number} status updated to: ${newStatus}`);

  return adr;
}

/**
 * Generate ADR summary (for documentation)
 */
export function generateADRSummary() {
  const adrs = getAllADRs();

  let summary = `# Architecture Decision Record Summary\n\n`;
  summary += `**Total ADRs:** ${adrs.length}\n\n`;

  // Group by status
  const byStatus = {};
  for (const adr of adrs) {
    if (!byStatus[adr.status]) byStatus[adr.status] = [];
    byStatus[adr.status].push(adr);
  }

  for (const [status, list] of Object.entries(byStatus)) {
    summary += `## ${status.toUpperCase()} (${list.length})\n\n`;
    for (const adr of list) {
      summary += `- **${adr.number}:** ${adr.title} (${adr.author}, ${adr.timestamp.split("T")[0]})\n`;
    }
    summary += "\n";
  }

  return summary;
}

export default {
  createADR,
  getAllADRs,
  getADRByNumber,
  updateADRStatus,
  generateADRSummary,
};
