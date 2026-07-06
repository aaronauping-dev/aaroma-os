/**
 * work-types.js
 *
 * One shared mapping of projects to ROADMAP TRACKS.
 * Used by build-project-board.js (the Obsidian board) and by the
 * Telegram bot (/werk), so both always show the same grouping.
 *
 * Want a project in a different column? Put its number (#nr) under the
 * right key in OVERRIDES. That is the only thing you need to change.
 *
 * The tracks below are an EXAMPLE — replace them with your own.
 * The idea: 1-2 tracks that make money, 1-2 tracks that build skills or
 * visibility, and one track for your personal foundation.
 */

// The main categories. Order = display order.
export const WORK_TYPES = [
  {
    key: "income",
    no: 1,
    title: "1. Income",
    practice: "Money now: clients, bookings, invoices, paid work.",
  },
  {
    key: "brand-content",
    no: 2,
    title: "2. Brand & Content",
    practice: "Visibility: stories, portfolio, posts, your public identity.",
  },
  {
    key: "skill-building",
    no: 3,
    title: "3. Skill Building",
    practice: "Learning a sellable skill: courses, practice projects, reps.",
  },
  {
    key: "systems-automation",
    no: 4,
    title: "4. Systems & Automation",
    practice: "Your personal OS, bots, capture flows and local automation.",
  },
  {
    key: "personal-foundation",
    no: 5,
    title: "5. Personal Foundation",
    practice: "Energy, recovery, relationships, body and rhythm.",
  },
];

export const DEFAULT_TYPE = "personal-foundation";

// Manual mapping per project number. Edit this to move a project.
// Example: { 7: "brand-content", 12: "income" }
export const OVERRIDES = {};

// Automatic mapping for new projects (without an override).
// Tune these keyword patterns to your own domains.
export function inferType(task) {
  const hay = [task.area, ...(task.domains || [])].join(" ").toLowerCase();
  if (/editing|course|learning|practice|skill/.test(hay)) return "skill-building";
  if (/sales|cash|client|booking|invoice|partner|finance/.test(hay)) return "income";
  if (/content|marketing|youtube|portfolio|brand|photo|reel|essay/.test(hay)) return "brand-content";
  if (/system|notion|n8n|automation|bot|telegram|analytics|crm/.test(hay)) return "systems-automation";
  return DEFAULT_TYPE;
}

// The final column for a project: override wins, otherwise automatic.
export function typeOf(task) {
  return OVERRIDES[task.no] || inferType(task);
}
