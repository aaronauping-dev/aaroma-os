#!/usr/bin/env node

/**
 * Status Report Generator
 * Shows Aaron how close the architecture is to "complete perfection"
 * Run anytime: node status-report.js
 */

import fs from "fs";
import path from "path";

const progressFile = "PROGRESS_TRACKER.json";

// Load progress tracker
let progress = {};
try {
  const data = fs.readFileSync(progressFile, "utf-8");
  progress = JSON.parse(data);
} catch (error) {
  console.error("❌ Could not load progress tracker:", error.message);
  process.exit(1);
}

// Calculate metrics
const stageCompletions = Object.values(progress.stages).map((s) => s.completion);
const avgStageCompletion =
  stageCompletions.length > 0
    ? (stageCompletions.reduce((a, b) => a + b) / stageCompletions.length).toFixed(0)
    : 0;

const completedStages = Object.values(progress.stages).filter(
  (s) => s.status === "complete"
).length;
const totalStages = Object.values(progress.stages).length;

const infrastructureCompletions = Object.values(progress.infrastructure).map(
  (i) => i.completion
);
const avgInfraCompletion =
  infrastructureCompletions.length > 0
    ? (infrastructureCompletions.reduce((a, b) => a + b) / infrastructureCompletions.length).toFixed(0)
    : 0;

const completedMilestones = progress.milestones.filter(
  (m) => m.status === "complete"
).length;
const totalMilestones = progress.milestones.length;

// Determine phase
let phase = "🌱 Foundation";
if (progress.completion_percentage > 30) phase = "🔨 Building";
if (progress.completion_percentage > 60) phase = "🎯 Finishing";
if (progress.completion_percentage > 85) phase = "✨ Polish";

// Progress bar
function progressBar(percent, width = 20) {
  const filled = Math.round((percent / 100) * width);
  const empty = width - filled;
  return "█".repeat(filled) + "░".repeat(empty) + ` ${percent}%`;
}

// Distance to perfection
const distanceToComplete = 100 - progress.completion_percentage;

// Generate report
console.clear();
console.log("\n");
console.log(
  "╔════════════════════════════════════════════════════════════════╗"
);
console.log(
  "║         🏗️  AARON'S PERSONAL OS - ARCHITECTURE STATUS          ║"
);
console.log(
  "╚════════════════════════════════════════════════════════════════╝"
);

console.log(`\n📊 OVERALL PROGRESS\n`);
console.log(`   Phase: ${phase}`);
console.log(`   Completion: ${progressBar(progress.completion_percentage)}\n`);

console.log(`🎯 STAGES PROGRESS (${completedStages}/${totalStages} complete)\n`);
Object.entries(progress.stages).forEach(([key, stage]) => {
  const emoji =
    stage.status === "complete"
      ? "✅"
      : stage.status === "in_progress"
        ? "🔄"
        : "⏳";
  const bar = progressBar(stage.completion, 15);
  console.log(
    `   ${emoji} ${stage.name.padEnd(20)} ${bar} ${stage.status}`
  );
});

console.log(`\n⚙️  INFRASTRUCTURE (${avgInfraCompletion}% avg)\n`);
Object.entries(progress.infrastructure).forEach(([key, infra]) => {
  const emoji = infra.status === "complete" ? "✅" : "⏳";
  const bar = progressBar(infra.completion, 12);
  console.log(`   ${emoji} ${infra.name.padEnd(25)} ${bar}`);
});

console.log(`\n🏁 MILESTONES (${completedMilestones}/${totalMilestones} complete)\n`);
progress.milestones.forEach((milestone) => {
  const emoji =
    milestone.status === "complete"
      ? "✅"
      : milestone.status === "in_progress"
        ? "🔄"
        : "⏳";
  console.log(
    `   ${emoji} ${milestone.name.padEnd(30)} → ${milestone.target_date}`
  );
});

console.log(`\n📈 DEFINITION OF DONE\n`);
const doneItems = progress.definition_of_done;
const doneCount = Object.values(doneItems).filter((v) => v === true).length;
const totalDone = Object.keys(doneItems).length;
Object.entries(doneItems).forEach(([key, done]) => {
  const emoji = done ? "✅" : "⏳";
  const label = key
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  console.log(`   ${emoji} ${label}`);
});
console.log(`\n   Progress: ${doneCount}/${totalDone} items complete\n`);

console.log(`\n🎯 TOWARD "COMPLETE PERFECTION"\n`);
console.log(`   Current: ${progress.completion_percentage}% complete`);
console.log(`   Distance: ${distanceToComplete}% remaining`);
console.log(`   Phase: ${phase}`);
console.log(`   ETA: ~${Math.ceil(distanceToComplete / 25)} weeks at current pace\n`);

// Biggest wins
console.log(`💪 BIGGEST WINS RIGHT NOW\n`);
const incompleteStages = Object.values(progress.stages).filter(
  (s) => s.status !== "complete"
);
if (incompleteStages.length > 0) {
  const nextStage = incompleteStages[0];
  console.log(`   → Complete "${nextStage.name}" (${100 - nextStage.completion}% left)`);
  console.log(`     This unlocks all downstream agents\n`);
}

// Biggest risks
console.log(`⚠️  BIGGEST RISKS\n`);
console.log(
  `   → WhatsApp integration (needs N8N configuration)`
);
console.log(
  `   → Offline mode testing (needs actual Ollama/Gemma setup)\n`
);

// Next action
console.log(`👉 YOUR NEXT ACTION\n`);
console.log(`   Build Stage 01 (Dispatcher)`);
console.log(
  `   This routes messages to the right agents.\n`
);

console.log(
  `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
);
console.log(
  `Generated: ${new Date().toISOString().split("T")[0]} | Updated: ${progress.last_updated}`
);
console.log(
  `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`
);
