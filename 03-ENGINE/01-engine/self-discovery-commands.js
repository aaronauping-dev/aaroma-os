/**
 * Self-Discovery Commands Module
 * 80+ commands for personal insights, analytics, gamification, and self-exploration
 *
 * Commands are organized by category:
 * - SELF_DISCOVERY: Track mood, energy, sleep, exercise, stress, etc.
 * - ANALYTICS: Analyze patterns, trends, insights
 * - INSPIRATION: Quotes, affirmations, challenges, reflections
 * - GAMIFICATION: Streaks, badges, achievements, levels
 * - REFLECTION: Journaling, personal growth, values
 * - FUN: Games, random questions, mysteries
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const DATA_DIR = path.join(HOME, "Desktop/Aaron-System/01-DATA/data");
const DISCOVERY_PATH = path.join(DATA_DIR, "self-discovery.json");

// ============================================================================
// DATA MANAGEMENT
// ============================================================================

function loadDiscoveryData() {
  if (fs.existsSync(DISCOVERY_PATH)) {
    return JSON.parse(fs.readFileSync(DISCOVERY_PATH, "utf-8"));
  }
  return {
    energy: [],
    sleep: [],
    exercise: [],
    stress: [],
    creativity: [],
    focus: [],
    social: [],
    alone: [],
    nature: [],
    reading: [],
    learning: [],
    wins: [],
    gratitude: [],
    journal: [],
    reflections: [],
    goals: [],
    streaks: {},
    badges: [],
    challenges: [],
    values: [],
    strengths: [],
    lastQuote: null,
    totalPoints: 0
  };
}

function saveDiscoveryData(data) {
  data.lastUpdate = new Date().toISOString();
  fs.writeFileSync(DISCOVERY_PATH, JSON.stringify(data, null, 2));
}

// ============================================================================
// QUOTES & INSPIRATION DATABASE
// ============================================================================

const QUOTES = {
  motivational: [
    "The only way to do great work is to love what you do. – Steve Jobs",
    "It is during our darkest moments that we must focus to see the light. – Aristotle",
    "The future belongs to those who believe in the beauty of their dreams. – Eleanor Roosevelt",
    "It is only those who will risk going too far that can possibly find out how far one can go. – T.S. Eliot",
    "Don't let yesterday take up too much of today. – Will Rogers"
  ],
  wisdom: [
    "The only true wisdom is in knowing you know nothing. – Socrates",
    "Be yourself; everyone else is already taken. – Oscar Wilde",
    "The journey of a thousand miles begins with a single step. – Laozi",
    "You cannot control the wind, but you can adjust your sails. – Dolly Parton",
    "What we think, we become. – Buddha"
  ],
  stoic: [
    "You have power over your mind, not outside events. – Marcus Aurelius",
    "The impediment to action advances action. What stands in the way becomes the way. – Marcus Aurelius",
    "We cannot choose our external circumstances, but we can always choose how we respond to them. – Epictetus",
    "Freedom is not procured by a full enjoyment of what is desired, but by controlling desire. – Epictetus",
    "Wealth consists not in having great possessions, but in having few wants. – Epictetus"
  ],
  funny: [
    "I'm not arguing, I'm just explaining why I'm right. – Unknown",
    "Doing nothing is very hard to do, you never know when to stop. – Leslie Nielsen",
    "I haven't failed. I've just found 10,000 ways that won't work. – Thomas Edison",
    "Life is like a box of chocolates, you never know what you're gonna get. – Forrest Gump",
    "I used to think the brain was the most important organ. Then I thought, what is telling me that? – Emo Philips"
  ]
};

const AFFIRMATIONS = [
  "I am capable of achieving my goals.",
  "Every day brings new opportunities.",
  "I am worthy of success and happiness.",
  "My potential is limitless.",
  "I choose to focus on what I can control.",
  "I am growing and improving every day.",
  "My challenges are opportunities to learn.",
  "I am enough, just as I am.",
  "I attract positive experiences.",
  "My creativity knows no bounds."
];

const REFLECTION_PROMPTS = [
  "What made you smile today?",
  "What challenged you today and what did you learn?",
  "If today were a color, what would it be?",
  "What are you grateful for right now?",
  "What would make tomorrow even better?",
  "How did you show up for yourself today?",
  "What assumptions did you challenge today?",
  "What energy did you bring to others?",
  "What's one thing you're proud of?",
  "How did you take care of yourself today?"
];

const DAILY_CHALLENGES = [
  "Do 10 min of movement without checking your phone",
  "Have a conversation without talking about yourself",
  "Try something new for breakfast",
  "Write down 3 things you're grateful for",
  "Take a 15 min walk in nature",
  "Call or message someone you haven't talked to in a while",
  "Do a 5 min breathing exercise",
  "Create something (draw, write, cook)",
  "Learn one new thing",
  "Help someone without being asked",
  "Spend 20 min with no phone",
  "Compliment 3 people",
  "Do a cold shower or splash",
  "Stretch for 10 minutes",
  "Meditate for 10 minutes"
];

const RANDOM_QUESTIONS = [
  "What is your definition of success?",
  "What would you attempt if you knew you couldn't fail?",
  "What brings you the most joy?",
  "Who has influenced you the most and why?",
  "What habit would transform your life?",
  "What are you avoiding?",
  "What does your ideal day look like?",
  "What are your core values?",
  "When do you feel most alive?",
  "What legacy do you want to leave?",
  "What scares you and why?",
  "What makes you lose track of time?",
  "What are you better at than most people?",
  "What would your best friend say about you?",
  "What do you want to be remembered for?"
];

// ============================================================================
// COMMAND DEFINITIONS
// ============================================================================

const COMMANDS = {
  // SELF-DISCOVERY (15)
  energy: { name: "/energy [1-10]", desc: "Log energy level" },
  sleep: { name: "/sleep [hours]", desc: "Log sleep hours" },
  exercise: { name: "/exercise [type]", desc: "Log exercise" },
  stress: { name: "/stress [1-10]", desc: "Log stress level" },
  creativity: { name: "/creativity [1-10]", desc: "Log creativity level" },
  focus: { name: "/focus_quality [1-10]", desc: "Log focus quality" },
  social_time: { name: "/social [minutes]", desc: "Log social time" },
  alone_time: { name: "/alone [minutes]", desc: "Log alone time" },
  nature_time: { name: "/nature [minutes]", desc: "Log nature time" },
  reading_time: { name: "/reading [minutes]", desc: "Log reading time" },
  learning_entry: { name: "/learning [topic]", desc: "Log what you learned" },
  wins: { name: "/win [achievement]", desc: "Log a win" },
  gratitude_entry: { name: "/grateful [thing]", desc: "Log gratitude" },
  personality: { name: "/personality", desc: "Personality discovery Q" },

  // ANALYTICS (15)
  trends: { name: "/trends", desc: "Analyze your trends" },
  energy_trend: { name: "/energy_trend", desc: "Energy patterns" },
  mood_trend: { name: "/mood_trend", desc: "Mood patterns" },
  insights: { name: "/insights", desc: "AI insights on patterns" },
  best_day: { name: "/best_day", desc: "Your best day of week" },
  best_time: { name: "/best_time", desc: "Your best time of day" },
  what_makes_happy: { name: "/what_happy", desc: "What makes you happy" },
  weekly_deep: { name: "/deep_week", desc: "Deep week analysis" },
  monthly_deep: { name: "/deep_month", desc: "Deep month analysis" },
  productivity_score: { name: "/productivity", desc: "Productivity score" },
  balance_wheel: { name: "/wheel_of_life", desc: "Life balance check" },

  // INSPIRATION & REFLECTION (20)
  quote: { name: "/quote", desc: "Random quote" },
  quote_motivation: { name: "/quote_m", desc: "Motivational quote" },
  quote_wisdom: { name: "/quote_w", desc: "Wisdom quote" },
  quote_stoic: { name: "/quote_s", desc: "Stoic quote" },
  quote_funny: { name: "/quote_f", desc: "Funny quote" },
  affirmation: { name: "/affirm", desc: "Daily affirmation" },
  challenge_daily: { name: "/challenge", desc: "Daily challenge" },
  reflection: { name: "/reflect", desc: "Reflection prompt" },
  journal_today: { name: "/journal", desc: "Journal today" },
  journal_entry: { name: "/journal_entry [text]", desc: "Quick journal entry" },
  values: { name: "/values", desc: "Discover your values" },
  strengths: { name: "/strengths", desc: "List your strengths" },
  growth_areas: { name: "/growth", desc: "Growth opportunities" },

  // GAMIFICATION & ACHIEVEMENTS (15)
  streak: { name: "/streak", desc: "Check your streak" },
  badges: { name: "/badges", desc: "Your achievements" },
  achievements: { name: "/achievements", desc: "All badges earned" },
  challenge_7day: { name: "/challenge_7d", desc: "7-day challenge" },
  challenge_30day: { name: "/challenge_30d", desc: "30-day challenge" },
  points: { name: "/points", desc: "Your points" },
  level: { name: "/level", desc: "Your level" },
  milestone: { name: "/milestone", desc: "Celebrate milestone" },

  // FUN & DISCOVERY (12)
  random_q: { name: "/random_q", desc: "Random question" },
  would_you: { name: "/would_you", desc: "Would you rather" },
  pick_one: { name: "/pick_one", desc: "Forced choice" },
  mystery: { name: "/mystery", desc: "Mystery box" },
  dare: { name: "/dare", desc: "Daily dare" },
  roulette: { name: "/roulette", desc: "Random command" },
  lucky: { name: "/lucky", desc: "Lucky number" },
  personality_test: { name: "/mbti", desc: "Quick personality test" },

  // DEEPER INSIGHTS (8)
  ikigai: { name: "/ikigai", desc: "Explore your purpose" },
  shadow_self: { name: "/shadow", desc: "Dark side exploration" },
  triggers: { name: "/triggers", desc: "Emotional triggers" },
  drivers: { name: "/drivers", desc: "What drives you" },
  beliefs: { name: "/beliefs", desc: "Limiting beliefs" },
  comfort_zone: { name: "/comfort", desc: "Comfort zone check" },
  fear_audit: { name: "/fears", desc: "Fear audit" },

  // EXPERIMENTAL (5)
  ai_coach: { name: "/coach", desc: "AI life coach advice" },
  future_self: { name: "/future_letter", desc: "Letter to future self" },
  past_self: { name: "/past_letter", desc: "Message from past self" },
  next_chapter: { name: "/next_chapter", desc: "Plan next chapter" }
};

// ============================================================================
// EXPORT
// ============================================================================

export {
  loadDiscoveryData,
  saveDiscoveryData,
  QUOTES,
  AFFIRMATIONS,
  REFLECTION_PROMPTS,
  DAILY_CHALLENGES,
  RANDOM_QUESTIONS,
  COMMANDS
};
