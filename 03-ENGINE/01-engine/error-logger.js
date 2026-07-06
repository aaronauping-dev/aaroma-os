/**
 * Error Logger — Structured Error Tracking
 *
 * IT Term: Structured Logging / Centralized Logging
 * Purpose: Log every error with full context so you can LEARN from mistakes
 *
 * Each error logs:
 * - What happened (error message)
 * - Where it happened (file, function, line)
 * - Context (what was the system doing)
 * - Severity (critical, error, warning)
 * - Stack trace
 * - Timestamp
 *
 * This creates an AUDIT TRAIL of everything that went wrong
 */

import fs from "fs";
import path from "path";
import os from "os";

const homeDir = process.env.HOME || process.env.USERPROFILE;
const BIBLIOTECA_DIR = path.join(homeDir, "Desktop", "Aaron-System", "01-DATA", "data");
const ERROR_LOG_DIR = path.join(BIBLIOTECA_DIR, "error-logs");
const ERROR_INDEX = path.join(BIBLIOTECA_DIR, "error-index.json");

// Ensure directory exists
if (!fs.existsSync(ERROR_LOG_DIR)) {
  fs.mkdirSync(ERROR_LOG_DIR, { recursive: true });
}

/**
 * Log an error with full context
 *
 * @param {Object} errorData - Error information
 * @param {Error|string} errorData.error - The error object or message
 * @param {string} errorData.severity - "critical" | "error" | "warning" | "info"
 * @param {string} errorData.context - What was happening when error occurred
 * @param {string} errorData.file - File where error occurred
 * @param {string} errorData.function - Function name
 * @param {string} errorData.line - Line number
 * @param {Object} errorData.metadata - Additional context (variables, state, etc.)
 * @param {string} errorData.solution - Suggested fix or workaround
 *
 * @returns {Object} The logged error entry
 */
export function logError(errorData) {
  const timestamp = new Date().toISOString();

  const entry = {
    id: generateErrorId(),
    timestamp,
    severity: errorData.severity || "error",
    message:
      errorData.error instanceof Error ? errorData.error.message : String(errorData.error),
    stack: errorData.error instanceof Error ? errorData.error.stack : undefined,
    context: errorData.context || "No context provided",
    location: {
      file: errorData.file || "unknown",
      function: errorData.function || "unknown",
      line: errorData.line || "unknown",
    },
    metadata: errorData.metadata || {},
    solution: errorData.solution || "No solution provided yet",
  };

  // Write to daily log file
  const dateStr = timestamp.split("T")[0];
  const logFilePath = path.join(ERROR_LOG_DIR, `errors-${dateStr}.jsonl`);

  try {
    fs.appendFileSync(logFilePath, JSON.stringify(entry) + "\n");
  } catch (e) {
    console.error(`⚠️  Could not write error log: ${e.message}`);
  }

  // Update index
  updateErrorIndex(entry);

  // Also log to console with color
  logToConsole(entry);

  return entry;
}

/**
 * Generate unique error ID
 */
function generateErrorId() {
  return `ERR-${Date.now()}-${Math.random().toString(36).substring(7)}`;
}

/**
 * Log to console with formatting
 */
function logToConsole(entry) {
  const severityEmoji = {
    critical: "🚨",
    error: "❌",
    warning: "⚠️",
    info: "ℹ️",
  };

  const emoji = severityEmoji[entry.severity] || "❓";

  console.error(`
${emoji} ERROR LOGGED: ${entry.id}
   Message: ${entry.message}
   Context: ${entry.context}
   Location: ${entry.location.file}:${entry.location.line} in ${entry.location.function}()
   Severity: ${entry.severity.toUpperCase()}
   Solution: ${entry.solution}
   Time: ${entry.timestamp}
`);
}

/**
 * Update error index
 */
function updateErrorIndex(entry) {
  let index = [];

  if (fs.existsSync(ERROR_INDEX)) {
    try {
      index = JSON.parse(fs.readFileSync(ERROR_INDEX, "utf-8"));
    } catch (e) {
      index = [];
    }
  }

  index.push({
    id: entry.id,
    timestamp: entry.timestamp,
    severity: entry.severity,
    message: entry.message,
    location: entry.location,
    context: entry.context,
  });

  // Keep last 1000 errors
  if (index.length > 1000) {
    index = index.slice(-1000);
  }

  try {
    fs.writeFileSync(ERROR_INDEX, JSON.stringify(index, null, 2));
  } catch (e) {
    console.warn(`⚠️  Could not update error index: ${e.message}`);
  }
}

/**
 * Get all errors
 */
export function getAllErrors(limit = 100) {
  if (!fs.existsSync(ERROR_INDEX)) return [];

  try {
    const errors = JSON.parse(fs.readFileSync(ERROR_INDEX, "utf-8"));
    return errors.slice(-limit);
  } catch (e) {
    return [];
  }
}

/**
 * Get errors by severity
 */
export function getErrorsBySeverity(severity) {
  const allErrors = getAllErrors(500);
  return allErrors.filter((e) => e.severity === severity);
}

/**
 * Get error statistics
 */
export function getErrorStats() {
  const allErrors = getAllErrors(500);

  const stats = {
    total: allErrors.length,
    by_severity: {},
    by_location: {},
    last_24h: 0,
    last_7d: 0,
  };

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  for (const error of allErrors) {
    // Count by severity
    if (!stats.by_severity[error.severity]) {
      stats.by_severity[error.severity] = 0;
    }
    stats.by_severity[error.severity]++;

    // Count by location
    const loc = `${error.location.file}:${error.location.line}`;
    if (!stats.by_location[loc]) {
      stats.by_location[loc] = 0;
    }
    stats.by_location[loc]++;

    // Time-based stats
    const errorTime = new Date(error.timestamp).getTime();
    if (now - errorTime < day) stats.last_24h++;
    if (now - errorTime < 7 * day) stats.last_7d++;
  }

  return stats;
}

/**
 * Generate error report (for debugging)
 */
export function generateErrorReport() {
  const stats = getErrorStats();
  const criticalErrors = getErrorsBySeverity("critical");

  let report = `# Error Report\n\n`;
  report += `**Generated:** ${new Date().toISOString()}\n\n`;

  report += `## Statistics\n\n`;
  report += `- Total Errors (last 500): ${stats.total}\n`;
  report += `- Last 24h: ${stats.last_24h}\n`;
  report += `- Last 7d: ${stats.last_7d}\n\n`;

  report += `### By Severity\n\n`;
  for (const [severity, count] of Object.entries(stats.by_severity)) {
    report += `- ${severity}: ${count}\n`;
  }

  report += `\n### Top Error Locations\n\n`;
  const topLocations = Object.entries(stats.by_location)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  for (const [loc, count] of topLocations) {
    report += `- ${loc}: ${count} errors\n`;
  }

  if (criticalErrors.length > 0) {
    report += `\n## Critical Errors (Last 24h)\n\n`;
    const recent = criticalErrors.filter((e) => {
      const hourAgo = Date.now() - 24 * 60 * 60 * 1000;
      return new Date(e.timestamp).getTime() > hourAgo;
    });

    for (const error of recent.slice(-10)) {
      report += `- **${error.id}**: ${error.message}\n`;
      report += `  Location: ${error.location.file}:${error.location.line}\n`;
      report += `  Time: ${error.timestamp}\n\n`;
    }
  }

  return report;
}

/**
 * Export errors as CSV for analysis
 */
export function exportErrorsAsCSV() {
  const allErrors = getAllErrors(1000);

  let csv =
    "ID,Timestamp,Severity,Message,File,Line,Function,Context\n";

  for (const error of allErrors) {
    const row = [
      error.id,
      error.timestamp,
      error.severity,
      `"${error.message.replace(/"/g, '""')}"`,
      error.location.file,
      error.location.line,
      error.location.function,
      `"${error.context.replace(/"/g, '""')}"`,
    ].join(",");

    csv += row + "\n";
  }

  return csv;
}

export default {
  logError,
  getAllErrors,
  getErrorsBySeverity,
  getErrorStats,
  generateErrorReport,
  exportErrorsAsCSV,
};
