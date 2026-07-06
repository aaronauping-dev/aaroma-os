#!/usr/bin/env node

/**
 * Freedom Progress Calculator
 * Measures readiness for personal freedom based on:
 * 1. Task completion rate (productivity)
 * 2. Health metrics (wellness)
 * 3. System organization (order)
 * 4. Knowledge capture (learning)
 *
 * Gets smarter with more data
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();

function loadJSON(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch (e) {
    console.warn(`Could not load ${path.basename(filePath)}`);
  }
  return null;
}

function calculateFreedomProgress() {
  console.log("\n🏛️ FREEDOM PROGRESS CALCULATOR\n");
  console.log("=".repeat(60));

  // Load all data
  const tasks = loadJSON(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/tasks.json")) || {};
  const userStats = loadJSON(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/user-stats.json")) || {};
  const captures = loadJSON(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/captures.json")) || { captures: [] };
  const health = loadJSON(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/health-log.json")) || {};
  const orgAudit = loadJSON(path.join(HOME, "Desktop/Aaron-System/01-DATA/data/organization-audit-report.json")) || {};

  // ============================================================================
  // 1. PRODUCTIVITY SCORE (Task Completion)
  // ============================================================================
  const totalTasks = Object.keys(tasks.tasks || {}).length + Object.keys(tasks.completed || {}).length;
  const completedTasks = Object.keys(tasks.completed || {}).length;
  const openTasks = Object.keys(tasks.tasks || {}).length;

  let productivityScore = 0;
  if (totalTasks > 0) {
    productivityScore = Math.round((completedTasks / totalTasks) * 100);
  }

  console.log("\n📋 PRODUCTIVITY SCORE");
  console.log(`   Total tasks: ${totalTasks}`);
  console.log(`   Completed: ${completedTasks}`);
  console.log(`   Open: ${openTasks}`);
  console.log(`   Score: ${productivityScore}%`);

  // ============================================================================
  // 2. HEALTH SCORE (Wellness Metrics)
  // ============================================================================
  let healthScore = 0;
  let healthMetrics = {};

  // Water intake
  const waterDays = (userStats.water || []).length;
  const waterScore = Math.min(waterDays * 10, 100); // 1 glas per 10 punten, max 100
  healthMetrics.water = waterScore;

  // Meditation
  const meditations = userStats.meditations || 0;
  const meditationScore = Math.min(meditations * 15, 100); // 1 meditatie per 15 punten, max 100
  healthMetrics.meditation = meditationScore;

  // Focus sessions
  const focusSessions = (userStats.focus || []).length;
  const focusScore = Math.min(focusSessions * 20, 100); // 1 sessie per 20 punten, max 100
  healthMetrics.focus = focusScore;

  // Mood (if available)
  let moodScore = 50;
  if (Array.isArray(userStats.moods) && userStats.moods.length > 0) {
    const avgMood = userStats.moods.reduce((a, b) => a + (b.score || 5), 0) / userStats.moods.length;
    moodScore = Math.round((avgMood / 10) * 100);
  }
  healthMetrics.mood = moodScore;

  // Sleep
  let sleepScore = 50;
  if (health.sleepHours && health.sleepHours.length > 0) {
    const avgSleep = health.sleepHours.reduce((a, b) => a + (b.hours || 7), 0) / health.sleepHours.length;
    sleepScore = Math.round((Math.min(avgSleep, 8) / 8) * 100);
  }
  healthMetrics.sleep = sleepScore;

  // Average health score
  healthScore = Math.round(Object.values(healthMetrics).reduce((a, b) => a + b, 0) / Object.keys(healthMetrics).length);

  console.log("\n❤️ HEALTH SCORE");
  console.log(`   Water: ${healthMetrics.water}%`);
  console.log(`   Meditation: ${healthMetrics.meditation}%`);
  console.log(`   Focus: ${healthMetrics.focus}%`);
  console.log(`   Mood: ${healthMetrics.mood}%`);
  console.log(`   Sleep: ${healthMetrics.sleep}%`);
  console.log(`   Average Health Score: ${healthScore}%`);

  // ============================================================================
  // 3. ORGANIZATION SCORE (System Health)
  // ============================================================================
  const organizationScore = orgAudit.scores?.organization || 50;

  console.log("\n🏗️ ORGANIZATION SCORE");
  console.log(`   System Order: ${organizationScore}%`);

  // ============================================================================
  // 4. KNOWLEDGE SCORE (Learning & Capture)
  // ============================================================================
  const totalCaptures = captures.captures.length;
  const knowledgeScore = Math.min(totalCaptures * 5, 100); // 1 capture per 5 punts, max 100

  console.log("\n📚 KNOWLEDGE SCORE");
  console.log(`   Ideas captured: ${totalCaptures}`);
  console.log(`   Knowledge Score: ${knowledgeScore}%`);

  // ============================================================================
  // FREEDOM READINESS SCORE
  // ============================================================================
  const freedomScore = Math.round(
    (productivityScore * 0.30) +  // 30% productivity
    (healthScore * 0.30) +         // 30% health
    (organizationScore * 0.20) +   // 20% organization
    (knowledgeScore * 0.20)        // 20% knowledge
  );

  console.log("\n" + "=".repeat(60));
  console.log("\n🏛️ FREEDOM READINESS SCORE\n");

  // Display progress bar
  const barLength = 40;
  const filledLength = Math.round((freedomScore / 100) * barLength);
  const emptyLength = barLength - filledLength;
  const bar = "█".repeat(filledLength) + "░".repeat(emptyLength);

  console.log(`   ${bar} ${freedomScore}%\n`);

  // Determine freedom stage
  let stage = "";
  let stageDescription = "";

  if (freedomScore < 25) {
    stage = "🌱 SEEDLING";
    stageDescription = "You're just beginning. Focus on daily habits.";
  } else if (freedomScore < 50) {
    stage = "🌿 GROWING";
    stageDescription = "Building momentum. Consistency is key.";
  } else if (freedomScore < 75) {
    stage = "🌳 ESTABLISHED";
    stageDescription = "Strong foundation. Ready for scaling.";
  } else if (freedomScore < 90) {
    stage = "🏛️ FREEDOM-READY";
    stageDescription = "Nearly there. Polish the final pieces.";
  } else {
    stage = "👑 FREEDOM LEADER";
    stageDescription = "You've achieved personal freedom!";
  }

  console.log(`Status: ${stage}`);
  console.log(`"${stageDescription}"\n`);

  // ============================================================================
  // WHAT'S NEXT
  // ============================================================================
  console.log("📊 COMPONENT BREAKDOWN");
  console.log(`   Productivity (30%): ${productivityScore}% → ${Math.round(productivityScore * 0.30)}`);
  console.log(`   Health (30%): ${healthScore}% → ${Math.round(healthScore * 0.30)}`);
  console.log(`   Organization (20%): ${organizationScore}% → ${Math.round(organizationScore * 0.20)}`);
  console.log(`   Knowledge (20%): ${knowledgeScore}% → ${Math.round(knowledgeScore * 0.20)}`);

  console.log("\n📈 TO IMPROVE:");
  const scores = [
    { name: "Productivity", score: productivityScore, weight: 30 },
    { name: "Health", score: healthScore, weight: 30 },
    { name: "Organization", score: organizationScore, weight: 20 },
    { name: "Knowledge", score: knowledgeScore, weight: 20 },
  ];

  const sorted = scores.sort((a, b) => a.score - b.score);
  sorted.slice(0, 2).forEach(s => {
    const improvement = 100 - s.score;
    console.log(`   • ${s.name}: +${improvement}% = +${Math.round(improvement * s.weight / 100)}% Freedom`);
  });

  console.log("\n" + "=".repeat(60) + "\n");

  // Return for programmatic use
  return {
    freedomScore,
    stage,
    productivityScore,
    healthScore,
    organizationScore,
    knowledgeScore,
    stats: {
      tasks: { total: totalTasks, completed: completedTasks, open: openTasks },
      health: healthMetrics,
      captures: totalCaptures,
    },
  };
}

// Export for use in other scripts
export { calculateFreedomProgress };

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const result = calculateFreedomProgress();
  console.log("Result:", JSON.stringify(result, null, 2));
}
