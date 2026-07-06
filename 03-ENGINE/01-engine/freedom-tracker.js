#!/usr/bin/env node

/**
 * Freedom Freedom System
 * Measures progress toward personal freedom over 5 years
 * 60 monthly tiers with different levels
 * Based on: Money saved, Tech-free time, Time with loved ones, Serendipity
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const DATA_DIR = path.join(HOME, "Desktop/Aaron-System/01-DATA/data");
const FREEDOM_PATH = path.join(DATA_DIR, "freedom-tracker.json");

// ============================================================================
// 5-YEAR TIERS (60 months)
// ============================================================================
const FREEDOM_TIERS = [
  // Year 1: SEEDLING PHASE
  { month: 1, year: 1, name: "Sprout", description: "First awareness of freedom" },
  { month: 2, year: 1, name: "Seedling", description: "Building the habit" },
  { month: 3, year: 1, name: "Germination", description: "Rooting deeper" },
  { month: 4, year: 1, name: "Breaking Through", description: "First breakthroughs" },
  { month: 5, year: 1, name: "Young Shoot", description: "Growth accelerating" },
  { month: 6, year: 1, name: "First Leaves", description: "Visible change" },
  { month: 7, year: 1, name: "Reaching Up", description: "Stretching toward freedom" },
  { month: 8, year: 1, name: "Growing Stronger", description: "Momentum building" },
  { month: 9, year: 1, name: "Deeper Roots", description: "Foundation solid" },
  { month: 10, year: 1, name: "Full Canopy Forming", description: "Shelter for self" },
  { month: 11, year: 1, name: "Year One Flowering", description: "First bloom" },
  { month: 12, year: 1, name: "Harvest Moon", description: "Year one complete" },

  // Year 2: GROWTH PHASE
  { month: 13, year: 2, name: "Second Spring", description: "Renewed growth" },
  { month: 14, year: 2, name: "Rising Higher", description: "Reaching new heights" },
  { month: 15, year: 2, name: "Branching Out", description: "Expanding freedom" },
  { month: 16, year: 2, name: "Strengthening", description: "Building resilience" },
  { month: 17, year: 2, name: "Flourishing", description: "In full growth" },
  { month: 18, year: 2, name: "Abundance", description: "Freedom multiplying" },
  { month: 19, year: 2, name: "Steady Ground", description: "Unshakeable base" },
  { month: 20, year: 2, name: "Crown Expanding", description: "Reaching wider" },
  { month: 21, year: 2, name: "Deep Strength", description: "Inner power growing" },
  { month: 22, year: 2, name: "Luminous", description: "Shining brighter" },
  { month: 23, year: 2, name: "Connected", description: "Rooted yet reaching" },
  { month: 24, year: 2, name: "Second Harvest", description: "Two years of freedom" },

  // Year 3: STABILITY PHASE
  { month: 25, year: 3, name: "Mature Growth", description: "Solid and sure" },
  { month: 26, year: 3, name: "Guardian", description: "Protecting what matters" },
  { month: 27, year: 3, name: "Sanctuary", description: "Safe space created" },
  { month: 28, year: 3, name: "Beacon", description: "Light for others" },
  { month: 29, year: 3, name: "Ancient Wisdom", description: "Knowing the way" },
  { month: 30, year: 3, name: "Sheltering", description: "Space for love" },
  { month: 31, year: 3, name: "Grounded", description: "Unmovable presence" },
  { month: 32, year: 3, name: "Nourishing", description: "Feeding what grows" },
  { month: 33, year: 3, name: "Clarity", description: "Seeing true north" },
  { month: 34, year: 3, name: "Presence", description: "Being fully here" },
  { month: 35, year: 3, name: "Harmony", description: "All in balance" },
  { month: 36, year: 3, name: "Third Harvest", description: "Three years strong" },

  // Year 4: MASTERY PHASE
  { month: 37, year: 4, name: "Master Builder", description: "Creating with intention" },
  { month: 38, year: 4, name: "Architect", description: "Designing freedom" },
  { month: 39, year: 4, name: "Visionary", description: "Seeing possibilities" },
  { month: 40, year: 4, name: "Magnetism", description: "Attracting the good" },
  { month: 41, year: 4, name: "Alchemy", description: "Transforming constraints" },
  { month: 42, year: 4, name: "Resonance", description: "In tune with life" },
  { month: 43, year: 4, name: "Ascendant", description: "Rising to potential" },
  { month: 44, year: 4, name: "Generosity", description: "Giving freely" },
  { month: 45, year: 4, name: "Wisdom Keeper", description: "Holding what's true" },
  { month: 46, year: 4, name: "Catalyst", description: "Creating change" },
  { month: 47, year: 4, name: "Legacy Builder", description: "What will remain" },
  { month: 48, year: 4, name: "Fourth Harvest", description: "Four years of freedom" },

  // Year 5: ASCENDANCE PHASE
  { month: 49, year: 5, name: "Phoenix", description: "Reborn into freedom" },
  { month: 50, year: 5, name: "Sovereign", description: "Ruler of own life" },
  { month: 51, year: 5, name: "Transcendent", description: "Beyond limitations" },
  { month: 52, year: 5, name: "Illuminated", description: "Light fully shining" },
  { month: 53, year: 5, name: "Eternal", description: "Timeless presence" },
  { month: 54, year: 5, name: "Infinite", description: "Boundless potential" },
  { month: 55, year: 5, name: "Manifest", description: "Living the dream" },
  { month: 56, year: 5, name: "Complete", description: "All pieces aligned" },
  { month: 57, year: 5, name: "Ascended", description: "Beyond the climb" },
  { month: 58, year: 5, name: "Liberated", description: "Truly free" },
  { month: 59, year: 5, name: "Eternal Freedom", description: "The vision realized" },
  { month: 60, year: 5, name: "Freedom Founder", description: "5 years of absolute freedom" },
];

// Daily challenges
const DAILY_CHALLENGES = [
  { day: 0, name: "Spend 0 euros today", points: 50, category: "freedom" },
  { day: 1, name: "4 hours phone-free", points: 50, category: "presence" },
  { day: 2, name: "Cook dinner together", points: 100, category: "love" },
  { day: 3, name: "Find something beautiful", points: 75, category: "serendipity" },
  { day: 4, name: "Say yes to something random", points: 50, category: "serendipity" },
  { day: 5, name: "Analog day (no tech)", points: 200, category: "presence" },
  { day: 6, name: "Sabbath day", points: 150, category: "rest" },
];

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

function getFreedomData() {
  const data = loadJSON(FREEDOM_PATH) || {
    started: new Date().toISOString(),
    currentMonth: 1,
    monthlyProgress: {},
    dailyLogs: [],
    streaks: { techFree: 0, presence: 0, together: 0 },
    badges: [],
    totalPoints: 0,
  };
  return data;
}

function saveFreedomData(data) {
  const dir = path.dirname(FREEDOM_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(FREEDOM_PATH, JSON.stringify(data, null, 2));
}

function calculateScores() {
  const userStats = loadJSON(path.join(DATA_DIR, "user-stats.json")) || {};
  const today = new Date().toDateString();

  // FREEDOM SCORE (Money saved, Tech-free)
  const spending = 0; // Would need expense tracking
  const techFreeHours = 0; // Would need logging
  const freedomScore = Math.min(((100 - spending) / 100) * 50 + (techFreeHours / 24) * 50, 100);

  // PRESENCE SCORE (Health metrics)
  const waterScore = Math.min((userStats.water?.length || 0) * 10, 100);
  const meditationScore = Math.min((userStats.meditations || 0) * 15, 100);
  const presenceScore = Math.round((waterScore + meditationScore) / 2);

  // SERENDIPITY SCORE (Unexpected moments)
  const captures = loadJSON(path.join(DATA_DIR, "captures.json")) || { captures: [] };
  const todaysCaptures = captures.captures.filter(c => new Date(c.captured).toDateString() === today);
  const serendipityScore = Math.min(todaysCaptures.length * 25, 100);

  return {
    freedom: freedomScore,
    presence: presenceScore,
    serendipity: serendipityScore,
    ultimate: Math.round((freedomScore * 0.40) + (presenceScore * 0.35) + (serendipityScore * 0.25)),
  };
}

function getCurrentTier() {
  const data = getFreedomData();
  const tierIndex = Math.min(data.currentMonth - 1, FREEDOM_TIERS.length - 1);
  return FREEDOM_TIERS[tierIndex];
}

function getTodayChallenge() {
  const dayOfWeek = new Date().getDay();
  return DAILY_CHALLENGES[dayOfWeek];
}

export {
  getFreedomData,
  saveFreedomData,
  calculateScores,
  getCurrentTier,
  getTodayChallenge,
  FREEDOM_TIERS,
  DAILY_CHALLENGES,
};

// CLI test
if (import.meta.url === `file://${process.argv[1]}`) {
  const tier = getCurrentTier();
  const scores = calculateScores();
  const challenge = getTodayChallenge();

  console.log("\n🏛️ FREEDOM FREEDOM STATUS\n");
  console.log(`Current Tier: ${tier.name} (Month ${tier.month}/60)`);
  console.log(`Description: "${tier.description}"`);
  console.log(`\nScores:`);
  console.log(`  Freedom: ${scores.freedom}%`);
  console.log(`  Presence: ${scores.presence}%`);
  console.log(`  Serendipity: ${scores.serendipity}%`);
  console.log(`  Ultimate: ${scores.ultimate}%`);
  console.log(`\nToday's Challenge: ${challenge.name}`);
  console.log(`Points: +${challenge.points}\n`);
}
