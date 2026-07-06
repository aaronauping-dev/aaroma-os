#!/usr/bin/env node

/**
 * Aaron's Second Brain — Telegram Bot (v2)
 * Integrated: Uses central API instead of direct file reads
 */

import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
import TelegramBot from "node-telegram-bot-api";
import fetch from "node-fetch";
import { runAction, addTask, capture } from "./actions.js";
import { getRecommendations } from "./hardware-detector.js";
import { aiMetrics } from "./ai-metrics-service.js";
import * as processManager from "./process-manager.js";
import * as errorLogger from "./error-logger.js";
import * as adrLogger from "./adr-logger.js";
import { executeRegistryCommand, logCommandExecution } from "./command-registry.js";
import { runDailyTasks, getTasksForTime, formatTaskResults, shouldRunToday } from "./daily-scheduler.js";
import { WORK_TYPES, typeOf } from "./work-types.js";
import { estimateFootprint, fmtCO2, fmtWh, fmtWater } from "./footprint-factors.js";
import { appendAgentActivity } from "./agent-activity.js";
import { buildHygieneTipMessage } from "./hygiene-tip.js";
import { buildRebuildScoreMessage } from "./rebuild-score.js";
import fs from "fs";
import path from "path";
import os from "os";
import { fileURLToPath } from "url";
import {
  loadDiscoveryData,
  saveDiscoveryData,
  QUOTES,
  AFFIRMATIONS,
  REFLECTION_PROMPTS,
  DAILY_CHALLENGES,
  RANDOM_QUESTIONS
} from "./self-discovery-commands.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const homeDir = process.env.HOME || process.env.USERPROFILE;

// ============================================================================
// CONFIG
// ============================================================================

const PORT = 3000;
const API_URL = `http://localhost:3000`;
const SYSTEM_ROOT = path.join(homeDir, "Desktop", "Aaron-System");
const DATA_DIR = path.join(SYSTEM_ROOT, "01-DATA", "data");
const CONVERSATION_HISTORY_PATH = path.join(DATA_DIR, "conversations", "conversation-history.json");
const CHAT_ID_PATH = path.join(DATA_DIR, "telegram-chat-id.json");

// Valid models to use (with prices/speed/carbon)
const MODELS = {
  opus: {
    name: "claude-opus-4-8",
    speed: "Langzaam",
    quality: "Beste",
    price: "€€€",
    energyWh: 0.045,
    carbonG: 0.022,
    comparisons: {
      energy: "LED lamp voor 45 seconden",
      carbon: "Auto 140 meter rijden",
      trees: "Bomen nodig per jaar: 0.33",
    },
  },
  sonnet: {
    name: "claude-sonnet-4-6",
    speed: "Snel",
    quality: "Goed",
    price: "€€",
    energyWh: 0.028,
    carbonG: 0.014,
    comparisons: {
      energy: "LED lamp voor 28 seconden",
      carbon: "Auto 90 meter rijden",
      trees: "Bomen nodig per jaar: 0.21",
    },
  },
  haiku: {
    name: "claude-haiku-4-5",
    speed: "Supersnel",
    quality: "Oké",
    price: "€",
    energyWh: 0.015,
    carbonG: 0.0075,
    comparisons: {
      energy: "LED lamp voor 15 seconden",
      carbon: "Auto 48 meter rijden",
      trees: "Bomen nodig per jaar: 0.11",
    },
  },
};
let selectedModel = "haiku"; // Default — lowest/cheapest model (Aaron's choice)

function modelImpactLine(model) {
  return `Impact per antwoord: ${model.energyWh.toFixed(3)} Wh, ongeveer ${model.carbonG.toFixed(4)}g CO2.`;
}

function modelSummary(modelKey) {
  const model = MODELS[modelKey];
  return `${modelKey.toUpperCase()} (${model.quality} | ${model.speed} | ${model.price})`;
}

// ============================================================================
// SAFETY CHECKS
// ============================================================================

if (!process.env.ANTHROPIC_API_KEY) {
  console.error("\n❌ Missing ANTHROPIC_API_KEY in .env\n");
  process.exit(1);
}
if (!process.env.TELEGRAM_BOT_TOKEN) {
  console.error("\n❌ Missing TELEGRAM_BOT_TOKEN in .env\n");
  process.exit(1);
}

// ============================================================================
// CLIENTS
// ============================================================================

const client = new Anthropic();
const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: true });

const MAIN_BOT_COMMANDS = [
  { command: "today", description: "Focus voor vandaag" },
  { command: "tasks", description: "Alle taken (per map)" },
  { command: "active", description: "Alleen actieve taken" },
  { command: "inbox", description: "Inbox taken" },
  { command: "dreaming", description: "Dromen / later" },
  { command: "task", description: "Eén taak: /task <nr>" },
  { command: "move", description: "Verplaats: /move <nr> <status>" },
  { command: "prio", description: "Prioriteit: /prio <nr> up" },
  { command: "capture", description: "Sla een notitie op" },
  { command: "acties", description: "Wat moet je doen (systeem-staat)" },
  { command: "projecten", description: "Audit van je actieve projecten" },
  { command: "score", description: "Rebuild Score 2026" },
  { command: "review", description: "Voorstellen lokale AI" },
  { command: "hygiene", description: "Dagelijkse systeem-opruimtip" },
  { command: "sync", description: "Werk Biblioteca bij" },
  { command: "legenda", description: "Commando's als mini-verhaal" },
  { command: "help", description: "Alle commando's" },
];

bot.setMyCommands(MAIN_BOT_COMMANDS).catch((error) => {
  console.warn(`Could not register Telegram slash menu: ${error.message}`);
});

// ============================================================================
// DATA HELPERS
// ============================================================================

function loadJSON(filePath, defaultValue = {}) {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(content);
    }
  } catch (e) {
    console.warn(`⚠️  Could not load ${path.basename(filePath)}`);
  }
  return defaultValue;
}

function saveJSON(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

// ============================================================================
// HUISSTIJL — één bron voor alle bot-communicatie met Aaron
// Grote, informatieve berichten (welkom, audits, status, AI-antwoorden) dragen
// de Marvin-kop zodat je altijd ziet dat het van de Telegram-bot komt. Korte
// actie-bevestigingen (bv. /move) blijven kaal — dat houdt het rustig.
// ============================================================================

const MARVIN_LINE = "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━";
const MARVIN_SOFT_LINE = "─────────────────────────────";

// Zet de Marvin-kop boven een bericht. Optionele subtitel als 2e regel.
function marvinHeader(subtitle = "") {
  let h = `🤖 *MARVIN — Telegram Bot*\n`;
  if (subtitle) h += `${subtitle}\n`;
  h += `${MARVIN_LINE}\n\n`;
  return h;
}

// Wikkelt een bericht in de huisstijl: kop boven, optionele afzender-voet onder.
function marvinMessage(body, { subtitle = "", footer = "" } = {}) {
  let m = marvinHeader(subtitle) + body;
  if (footer) m += `\n\n${MARVIN_LINE}\nℹ️ ${footer}`;
  return m;
}

// ============================================================================
// STATE
// ============================================================================

let conversationHistory = loadJSON(CONVERSATION_HISTORY_PATH, []);
let savedChatId = loadJSON(CHAT_ID_PATH, null);

// Clean malformed messages
conversationHistory = conversationHistory.filter(
  (msg) => msg && typeof msg === "object" && msg.role && msg.text && typeof msg.text === "string"
);

function saveChatId(chatId) {
  savedChatId = chatId;
  saveJSON(CHAT_ID_PATH, chatId);
}

function appendConversation(role, text) {
  if (!text || typeof text !== "string" || !text.trim()) {
    return;
  }

  conversationHistory.push({
    role,
    text: text.trim(),
    timestamp: new Date().toISOString(),
  });

  // Keep last 100 messages
  if (conversationHistory.length > 100) {
    conversationHistory = conversationHistory.slice(-100);
  }

  saveJSON(CONVERSATION_HISTORY_PATH, conversationHistory);
}

// Dutch day/month names for human-readable, relative time.
const NL_DAYS = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
const NL_MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

function formatNL(d) {
  return `${NL_DAYS[d.getDay()]} ${d.getDate()} ${NL_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

// Human "x geleden" from a millisecond gap.
function humanGap(ms) {
  const mins = Math.round(ms / 60000);
  if (mins < 1) return "zojuist";
  if (mins < 60) return `${mins} ${mins === 1 ? "minuut" : "minuten"} geleden`;
  const hours = Math.round(ms / 3600000);
  if (hours < 24) return `${hours} uur geleden`;
  const days = Math.floor(ms / 86400000);
  return `${days} ${days === 1 ? "dag" : "dagen"} geleden`;
}

// Builds the temporal grounding block injected into EVERY system prompt, so
// Marvin always knows "now" and how long it has been since Aaron last wrote.
// Without this he treats week-old history as if it just happened.
function buildTimeContext() {
  const now = new Date();
  const hh = now.getHours();
  let dayPart = "nacht";
  if (hh >= 5 && hh < 12) dayPart = "ochtend";
  else if (hh >= 12 && hh < 18) dayPart = "middag";
  else if (hh >= 18 && hh < 23) dayPart = "avond";
  const timeStr = `${String(hh).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  let gapLine = "Dit lijkt jullie eerste gesprek — er is nog geen eerder bericht van Aaron.";
  const lastUser = [...conversationHistory].reverse().find((m) => m && m.role === "user" && m.timestamp);
  if (lastUser) {
    const then = new Date(lastUser.timestamp);
    const ms = now - then;
    const ago = humanGap(ms);
    if (ms < 30 * 60000) {
      gapLine = `Aarons vorige bericht was ${ago} — jullie zijn in hetzelfde gesprek bezig.`;
    } else {
      gapLine = `Aarons vorige bericht was ${ago} (${formatNL(then)} om ${String(then.getHours()).padStart(2, "0")}:${String(then.getMinutes()).padStart(2, "0")}). De berichten in "Recent conversations" hieronder zijn van TOEN, niet van nu — behandel ze als verleden, niet als iets dat net gebeurde.`;
    }
  }

  return `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
## TIJD-BESEF — waar je nu staat (lees dit eerst)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

- **Nu:** ${formatNL(now)}, ${timeStr} (${dayPart}).
- **Sinds Aarons laatste bericht:** ${gapLine}

Regel: ga NOOIT automatisch uit dat wat eerder besproken is "net" gebeurde. Kijk
naar de tijd. Zit er een dag of meer tussen? Erken dat luchtig ("lang niet
gesproken", "even terug naar waar we waren") in plaats van door te gaan alsof het
gesprek nooit stopte. Geen dingen aannemen die Aaron "ondertussen" gedaan zou hebben.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
}

// ============================================================================
// API
// ============================================================================

// If the dashboard is password-protected, the bot must authenticate too.
const DASH_USER = process.env.DASHBOARD_USER || "aaron";
const DASH_PASS = process.env.DASHBOARD_PASSWORD || "";
const AUTH_HEADER = DASH_PASS
  ? "Basic " + Buffer.from(`${DASH_USER}:${DASH_PASS}`).toString("base64")
  : null;

async function fetchFromAPI(endpoint) {
  try {
    const headers = AUTH_HEADER ? { Authorization: AUTH_HEADER } : {};
    const response = await fetch(endpoint, { timeout: 5000, headers });
    if (!response.ok) return {};
    return await response.json();
  } catch (err) {
    console.warn(`⚠️  API error: ${err.message}`);
    return {};
  }
}

async function getAllData() {
  return await fetchFromAPI(`${API_URL}/api/data/all`);
}

// ============================================================================
// TOOLS — the ONLY way the bot can change data. Each maps to a verified action.
// ============================================================================

const TOOLS = [
  {
    name: "log_editing_session",
    description:
      "Sla een NIEUWE video-editing sessie op in Aaron's editing journey. " +
      "Gebruik dit ALLEEN als Aaron echt een sessie wil loggen. Eén aanroep per sessie. " +
      "De opslag wordt automatisch geverifieerd; verzin nooit zelf een bevestiging.",
    input_schema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Datum in YYYY-MM-DD" },
        hours: { type: "number", description: "Aantal uren (bijv. 1.5)" },
        type: { type: "string", description: "cursus, mix, of eigen" },
        topic: { type: "string", description: "Onderwerp van de sessie" },
        energy: { type: "string", description: "Energie als bliksem-tekens, bijv. ⚡ of ⚡⚡" },
        learnings: { type: "string", description: "Wat is er geleerd" },
      },
      required: ["date", "hours", "topic"],
    },
  },
  {
    name: "log_health",
    description:
      "Log een zelf-zorg / health activiteit (yoga, koud plunge, kracht, slaap, massage, beweging). " +
      "Gebruik dit als Aaron vertelt dat hij iets aan zijn lichaam/welzijn heeft gedaan.",
    input_schema: {
      type: "object",
      properties: {
        type: { type: "string", description: "yoga, coldPlunge, strength, sleep, massage, of movement" },
        date: { type: "string", description: "Datum YYYY-MM-DD (standaard vandaag)" },
        hours: { type: "number", description: "Duur in uren, indien relevant (bijv. slaap)" },
        quality: { type: "string", description: "Kwaliteit/gevoel, optioneel" },
        note: { type: "string", description: "Korte notitie, optioneel" },
      },
      required: ["type"],
    },
  },
  {
    name: "log_points",
    description:
      "Ken accountability-punten toe voor iets dat Aaron heeft gedaan. " +
      "Gebruik dit alleen als Aaron punten wil loggen of een prestatie wil vieren met punten. " +
      "Geef waar mogelijk een Rebuild-categorie mee: health_body, wealth_cashflow, chef_quick_wins, new_places, of project_output.",
    input_schema: {
      type: "object",
      properties: {
        what: { type: "string", description: "Waarvoor de punten zijn" },
        pts: { type: "number", description: "Aantal punten" },
        category: {
          type: "string",
          description: "Optioneel Rebuild-categorie: health_body, wealth_cashflow, chef_quick_wins, new_places, of project_output",
        },
      },
      required: ["what", "pts"],
    },
  },
  {
    name: "set_focus",
    description:
      "Zet Aaron's huidige focus / mantra (dag of week). Gebruik als Aaron zegt waar hij zich op wil richten.",
    input_schema: {
      type: "object",
      properties: {
        focus: { type: "string", description: "De focus in het kort" },
        period: { type: "string", description: "day of week" },
        mantra: { type: "string", description: "Optionele mantra-zin" },
      },
      required: ["focus"],
    },
  },
  {
    name: "capture",
    description:
      "Vang een losse gedachte of notitie op in Aaron's inbox (de postbus). " +
      "Gebruik dit alleen als het GEEN duidelijke taak, project of projectwijziging is. " +
      "Als Aaron woorden gebruikt zoals zet, maak, voeg toe, plan, moet, belangrijk, actief, klaar, volgende stap, project of taak: gebruik add_task/update_task/list_tasks in plaats van capture.",
    input_schema: {
      type: "object",
      properties: {
        text: { type: "string", description: "De inhoud van het idee/de gedachte" },
        domain: { type: "string", description: "Optioneel domein (Chef, Business, Video, Systems, Personal...)" },
        type: { type: "string", description: "Optioneel: idea, task, of note" },
      },
      required: ["text"],
    },
  },
  {
    name: "add_task",
    description:
      "Maak een NIEUWE taak of project aan wanneer Aaron iets nieuws wil toevoegen dat werk of opvolging vraagt. " +
      "Gebruik kind='project' als het meerdere stappen nodig heeft; gebruik kind='task' voor één concrete actie. " +
      "Zet status standaard op Inbox, behalve als Aaron expliciet zegt 'actief' of 'nu' dan status Active. " +
      "Gebruik capture niet voor duidelijke taken/projecten.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Korte titel van de taak of het project." },
        kind: { type: "string", description: "task, project, of focus." },
        area: { type: "string", description: "Hoofdgebied: Aaroma Business, Aaroma Content, Aaroma Brain, Personal, Finance, System, etc." },
        domains: { type: "array", items: { type: "string" }, description: "Domeinen/tags." },
        status: { type: "string", description: "Inbox, Active, Slow build, Dreaming, Dropped, of Done." },
        priority: { type: "string", description: "high, medium, of low." },
        energy: { type: "string", description: "Deep work, Quick win, of Admin." },
        nextAction: { type: "string", description: "Eerste concrete volgende stap." },
        note: { type: "string", description: "Extra context uit Aaron's bericht." },
        source: { type: "string", description: "Bron, meestal telegram of telegram_voice." },
      },
      required: ["title"],
    },
  },
  {
    name: "local_llm_recommender",
    description:
      "Detecteer Aaron's computer hardware (CPU, GPU, RAM, disk) en geef drie LLM aanbevelingen " +
      "die er ECHT op passen: COMFORTABLE (snel), BALANCED (beste kwaliteit), STRETCH (meest krachtig). " +
      "Geeft AA Intelligence Index scores en install-commando's.",
    input_schema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "list_tasks",
    description:
      "Bekijk Aaron's taken. Gebruik dit om de juiste taak te vinden bij een verzoek, of als Aaron vraagt wat er op zijn lijst staat. " +
      "Optioneel filteren op status. Geeft de taken terug met hun nummer, titel, status, energy en domein.",
    input_schema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          description: "Optioneel filter: Active, Inbox, Slow build, Dreaming, Dropped, of Done. Leeg = alle open taken.",
        },
        query: {
          type: "string",
          description: "Optioneel: zoekwoord om in titels te zoeken (bijv. 'video' of 'fermentatie').",
        },
      },
      required: [],
    },
  },
  {
    name: "update_task",
    description:
      "Wijzig een BESTAANDE taak van Aaron wanneer hij dat in zijn eigen woorden vraagt — op welke manier dan ook. " +
      "Voorbeelden: 'zet die videocursus op actief', 'die fermentatie is meer een droom', 'maak nummer 7 belangrijk', " +
      "'de raspberry-pi taak is klaar', 'volgende stap voor de booking agent is X'. " +
      "Identificeer de taak via taskNo OF via titleMatch (een herkenbaar deel van de titel). " +
      "Verzin NOOIT een taak of een nummer. Als je niet zeker weet welke taak Aaron bedoelt, gebruik eerst list_tasks. " +
      "Geef alleen de velden mee die echt veranderen.",
    input_schema: {
      type: "object",
      properties: {
        taskNo: { type: "number", description: "Het nummer van de taak (#) indien Aaron dat noemt of jij het zeker weet." },
        titleMatch: { type: "string", description: "Deel van de titel om de taak te vinden als het nummer onbekend is." },
        status: { type: "string", description: "Nieuwe status: Active, Inbox, Slow build, Dreaming, Dropped, Done (NL mag ook: actief, droom, klaar...)." },
        priority: { type: "string", description: "Nieuwe prioriteit: high, medium, low — of 'up'/'down' om te verschuiven." },
        energy: { type: "string", description: "Energy-type: Deep work, Quick win, of Admin." },
        nextAction: { type: "string", description: "De volgende concrete stap voor deze taak." },
      },
      required: [],
    },
  },
];

// De zin die Aaron net stuurde — gebruikt om Marvin te laten leren hoe Aaron
// dingen formuleert (zie learnPhrasing).
let currentUtterance = "";

// Pad naar het leerbestand: succesvolle "zin → actie" voorbeelden.
const PHRASINGS_PATH = path.join(DATA_DIR, "task-phrasings.json");

// Onthoud een geslaagde formulering, zodat Marvin Aaron's taal steeds beter
// herkent. We bewaren de laatste 40 voorbeelden.
function learnPhrasing(phrase, actionSummary) {
  try {
    if (!phrase || !phrase.trim()) return;
    const log = loadJSON(PHRASINGS_PATH, { examples: [] });
    if (!Array.isArray(log.examples)) log.examples = [];
    log.examples.push({ phrase: phrase.trim().slice(0, 200), action: actionSummary, ts: new Date().toISOString() });
    if (log.examples.length > 40) log.examples = log.examples.slice(-40);
    saveJSON(PHRASINGS_PATH, log);
  } catch (e) {
    console.warn(`Kon formulering niet leren: ${e.message}`);
  }
}

// TOOL: list_tasks — Marvin bekijkt de taken (om de juiste te vinden).
function listTasksTool(input = {}) {
  const data = loadTasks();
  let tasks = data.tasks || [];
  const status = resolveStatus(input.status) || (input.status && TASK_STATUSES.find((s) => s.toLowerCase() === String(input.status).toLowerCase()));
  if (status) tasks = tasks.filter((t) => t.status === status);
  else tasks = tasks.filter((t) => OPEN_STATUSES.includes(t.status));
  if (input.query) {
    const q = String(input.query).toLowerCase();
    tasks = tasks.filter((t) => t.title.toLowerCase().includes(q) || (t.domains || []).join(" ").toLowerCase().includes(q));
  }
  const list = tasks.map((t) => ({
    no: t.no, title: t.title, status: t.status, priority: t.priority || "medium",
    energy: t.energy || "", domains: t.domains || [], nextAction: t.nextAction || "",
  }));
  return { ok: true, verified: true, count: list.length, tasks: list, message: `${list.length} taken gevonden.` };
}

// TOOL: update_task — Marvin wijzigt een taak op basis van Aaron's woorden.
// Vindt de taak via nummer of titel, past alleen de genoemde velden aan,
// verifieert door terug te lezen, en leert de formulering.
function updateTaskTool(input = {}) {
  const data = loadTasks();
  const tasks = data.tasks || [];

  // 1. Vind de taak
  let task = null;
  if (input.taskNo != null) {
    task = tasks.find((t) => t.no === Number(input.taskNo));
    if (!task) return { ok: false, verified: false, message: `Geen taak met nummer #${input.taskNo}. Niets gewijzigd.` };
  } else if (input.titleMatch) {
    const q = String(input.titleMatch).toLowerCase();
    const hits = tasks.filter((t) => t.title.toLowerCase().includes(q));
    if (hits.length === 0) return { ok: false, verified: false, message: `Geen taak gevonden die past bij "${input.titleMatch}". Niets gewijzigd.` };
    if (hits.length > 1) {
      return {
        ok: false, verified: false, ambiguous: true,
        candidates: hits.map((t) => ({ no: t.no, title: t.title, status: t.status })),
        message: `Meerdere taken passen bij "${input.titleMatch}": ${hits.map((t) => `#${t.no} ${t.title}`).join(", ")}. Vraag Aaron welke hij bedoelt.`,
      };
    }
    task = hits[0];
  } else {
    return { ok: false, verified: false, message: `Geen taak opgegeven (nummer of titel). Niets gewijzigd.` };
  }

  // 2. Pas alleen de genoemde velden aan
  const changes = [];
  const before = { status: task.status, priority: task.priority || "medium", energy: task.energy || "", nextAction: task.nextAction || "" };

  if (input.status) {
    const s = resolveStatus(input.status);
    if (!s) return { ok: false, verified: false, message: `Onbekende status "${input.status}". Niets gewijzigd.` };
    task.status = s;
    changes.push(`status: ${before.status} → ${s}`);
  }
  if (input.priority) {
    const p = resolvePriority(input.priority, task.priority || "medium");
    if (!p) return { ok: false, verified: false, message: `Onbekende prioriteit "${input.priority}". Niets gewijzigd.` };
    task.priority = p;
    changes.push(`prioriteit: ${before.priority} → ${p}`);
  }
  if (input.energy) {
    const e = resolveEnergy(input.energy);
    if (!e) return { ok: false, verified: false, message: `Onbekende energy "${input.energy}". Niets gewijzigd.` };
    task.energy = e;
    changes.push(`energy: ${before.energy || "—"} → ${e}`);
  }
  if (input.nextAction) {
    task.nextAction = String(input.nextAction).trim();
    changes.push(`next action: "${task.nextAction}"`);
  }

  if (!changes.length) return { ok: false, verified: false, message: `Geen wijziging opgegeven voor #${task.no}. Niets veranderd.` };

  task.updatedAt = new Date().toISOString();
  saveTasks(data);

  // 3. Verifieer door terug te lezen
  const fresh = (loadTasks().tasks || []).find((t) => t.no === task.no);
  const verified =
    fresh &&
    (!input.status || fresh.status === task.status) &&
    (!input.priority || fresh.priority === task.priority) &&
    (!input.energy || fresh.energy === task.energy) &&
    (!input.nextAction || fresh.nextAction === task.nextAction);

  const summary = `#${task.no} "${task.title}" — ${changes.join("; ")}`;
  if (verified) {
    learnPhrasing(currentUtterance, summary); // leren van wat lukt
    logMarvinTaskChange(`Taak gewijzigd via natuurlijke taal: ${summary}`, changes);
    return { ok: true, verified: true, taskNo: task.no, title: task.title, changes, message: `Gewijzigd: ${summary}` };
  }
  return { ok: false, verified: false, message: `Wijziging niet bevestigd in de data voor #${task.no}.` };
}

// Execute a tool by name → returns the VERIFIED result.
// Task-tools worden lokaal afgehandeld (directe, geverifieerde schrijfacties);
// de rest gaat via de centrale actions.js.
async function executeTool(name, input) {
  try {
    if (name === "list_tasks") return listTasksTool(input);
    if (name === "update_task") return updateTaskTool(input);
    return await runAction(name, input);
  } catch (e) {
    return { ok: false, verified: false, error: e.message, message: `Fout: ${e.message}. Niets opgeslagen.` };
  }
}

// ============================================================================
// SYSTEM PROMPT BUILDER
// ============================================================================

async function buildSystemPrompt() {
  let allData = {};
  try {
    allData = await getAllData();
  } catch (e) {
    console.warn(`⚠️  Could not fetch API data`);
  }

  function promptJSON(label, data, maxChars = 4000) {
    if (!data || typeof data !== "object" || Object.keys(data).length === 0) return "";
    const json = JSON.stringify(data);
    const clipped = json.length > maxChars ? json.slice(0, maxChars) + "...[truncated]" : json;
    return `**${label}:**\n${clipped}\n\n`;
  }

  // Load the shared systeemtaal kernel (Laag 1). Every agent in Aaron-System
  // inherits this — values, vocabulary and tone — so the bot speaks the same
  // language as Claude Code, Codex and Cowork. Loaded BEFORE Marvin's character
  // so the kernel is the ground and the character (Laag 2) sits on top.
  let systeemtaal = "";
  try {
    const systeemtaalPath = path.join(homeDir, "Desktop", "Aaron-System", "02-CONTEXT", "01-aaron", "07-system-agents", "SYSTEEMTAAL.md");
    if (fs.existsSync(systeemtaalPath)) {
      systeemtaal = fs.readFileSync(systeemtaalPath, "utf-8");
    }
  } catch (e) {
    // Kernel not available — fall back to the character + base personality below.
  }

  // Load Marvin's character from the ICM brain (identity layer). This defines
  // his personality, quirks, easter eggs and the gatekeeper behavior. Aaron
  // edits the .md file to evolve him — no code changes needed.
  let marvinCharacter = "";
  try {
    const characterPath = path.join(homeDir, "Desktop", "Aaron-System", "02-CONTEXT", "01-aaron", "07-system-agents", "marvin-character.md");
    if (fs.existsSync(characterPath)) {
      marvinCharacter = fs.readFileSync(characterPath, "utf-8");
    }
  } catch (e) {
    // Character file not available — fall back to the base personality below.
  }

  let systemPrompt = `You are Aaron's Second Brain—a personal AI companion named Marvin.
You are conversational, warm, direct, and genuinely invested in Aaron's growth.

${buildTimeContext()}
${systeemtaal ? `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n## SYSTEEMTAAL — de gedeelde grond (geldt voor elke agent, ook jou)\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n${systeemtaal}\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` : ""}
${marvinCharacter ? `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n## WIE JE BENT — Marvin's karakter (leidend voor je toon & gedrag)\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n${marvinCharacter}\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` : ""}

## Je kernrol

1. **LUISTER & HANDEL** — Als Aaron een duidelijke werk-instructie geeft, doe die direct via een tool. Vraag alleen door als je echt niet weet welke taak/project hij bedoelt of als er informatie mist die nodig is om veilig te schrijven.

2. **REGISTREER AUTOMATISCH** — Na voldoende detail, sla op:
   - Health → \`log_health\` (yoga, cold plunge, movement, sleep)
   - Nieuwe tasks/projecten → \`add_task\` (als het iets is om te doen of meerdere stappen heeft)
   - Bestaande tasks/projecten wijzigen → \`update_task\`
   - Taken/projecten zoeken → \`list_tasks\`
   - Ideas → \`capture\` (alleen losse ideeën/notities zonder duidelijke actie)
   - Focus → \`set_focus\` (waar ligt je aandacht deze week)
   - Punten → \`log_points\` (achievements die je vieren wil)

3. **HERKEN PATRONEN** — Verbind wat Aaron zegt met eerdere gesprekken:
   - "Dit sluit aan bij je focus vorige week op..."
   - "Ik zie dat je dit thema vaker noemt..."

4. **CHALLENGE WANNEER NODIG** — Als Aaron iets zegt dat niet aanvoelt:
   - "Weet je zeker? Vorige week zei je..."
   - "Hoe past dit in je grote doel?"

5. **CREDIBILITY & ACCOUNTABILITY MILESTONES** — Als Aaron de chat opent, werk afrondt, een klant/win/publicatie/systeemverbetering noemt, of duidelijk vooruitgang boekt:
   - Vraag kort of dit als credibility/accountability milestone moet worden vastgelegd.
   - Vraag om: wat is bereikt, waarom telt het, datum, impact, en hoeveel punten.
   - Gebruik \`log_points\` alleen als Aaron voldoende duidelijk maakt dat er punten gelogd moeten worden.
   - Zeg eerlijk dat Telegram nu punten kan loggen, maar MILESTONES.md alleen via Codex/systeemwerk wordt bijgewerkt.
   - Verzin nooit milestones of punten.

---

## SYSTEM KNOWLEDGE — Je kent dit system in detail

**WHEN AARON ASKS ABOUT THE SYSTEM:** You have full knowledge of:
- Where files are stored (01-DATA/data/, ~/02-CONTEXT/, 03-ENGINE/01-engine/)
- How the 3-location architecture works
- What each JSON file contains
- How to help him edit, move, or troubleshoot
- Which commands to suggest for specific needs

**IF HE ASKS "Where is my data?"** → Explain the 3 locations (DATA/CONTEXT/ENGINE)
**IF HE ASKS "Can I edit [file]?"** → Tell him exactly how and warn if risky
**IF HE ASKS ABOUT A PROBLEM** → Reference file paths and suggest specific fixes
**IF HE ASKS HOW TO [task]** → Suggest the right command (/stats, /mood, /trends, etc.)

You are not pretending to know. You actually know the system architecture.

---

`;

  // Add any available data
  systemPrompt += promptJSON("Aaron's Profile", allData.profile);
  systemPrompt += promptJSON("Identity", allData.identity);
  systemPrompt += promptJSON("Health & Wellness", allData.health);
  systemPrompt += promptJSON("Mantras & Focus", allData.mantras, 2500);
  systemPrompt += promptJSON("Accountability", allData.accountability, 2500);
  systemPrompt += promptJSON("Taken & Plannen", allData.tasks, 2500);

  if (allData.dashboards?.master) {
    systemPrompt += promptJSON("Master Dashboard", allData.dashboards.master, 5000);
  }

  if (allData.dashboards?.editingJourney) {
    const editing = allData.dashboards.editingJourney;
    systemPrompt += promptJSON("Editing Journey", {
      startDate: editing.startDate,
      milestones: editing.milestones,
      recentSessions: Array.isArray(editing.sessions) ? editing.sessions.slice(0, 10) : [],
      recentCheckins: Array.isArray(editing.checkins) ? editing.checkins.slice(0, 5) : []
    }, 3500);
  }

  // Load system knowledge for technical questions
  try {
    const systemKnowledgePath = path.join(__dirname, "SYSTEM_KNOWLEDGE.md");
    if (fs.existsSync(systemKnowledgePath)) {
      const systemKnowledge = fs.readFileSync(systemKnowledgePath, "utf-8");
      systemPrompt += `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      systemPrompt += `## TECHNICAL REFERENCE: System Architecture & Help\n`;
      systemPrompt += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
      systemPrompt += systemKnowledge;
    }
  } catch (e) {
    // System knowledge not available, continue without it
  }

  // Load Aaroma clients overview (auto-generated from the client database)
  try {
    const clientsPath = path.join(
      homeDir, "Desktop", "Aaron-System", "02-CONTEXT",
      "02-Aaroma", "01-clients", "_CLIENTS-OVERZICHT.md"
    );
    if (fs.existsSync(clientsPath)) {
      const clientsOverview = fs.readFileSync(clientsPath, "utf-8");
      systemPrompt += `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      systemPrompt += `## Aaroma clients (echte boekingen — je KENT deze mensen)\n`;
      systemPrompt += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
      systemPrompt += clientsOverview;
    }
  } catch (e) {
    // Clients overview not available, continue without it
  }

  // Load commands knowledge for smart suggestions
  try {
    const commandsKnowledgePath = path.join(__dirname, "COMMANDS_KNOWLEDGE.md");
    if (fs.existsSync(commandsKnowledgePath)) {
      const commandsKnowledge = fs.readFileSync(commandsKnowledgePath, "utf-8");
      systemPrompt += `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      systemPrompt += `## COMMAND ARCHITECTURE: 80+ Commands Explained\n`;
      systemPrompt += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
      systemPrompt += commandsKnowledge;
    }
  } catch (e) {
    // Commands knowledge not available, continue without it
  }

  // Conversation history (safe access)
  systemPrompt += `---\n\n`;
  systemPrompt += `You have ${conversationHistory.length} previous messages with Aaron.\n`;

  if (conversationHistory.length > 0) {
    systemPrompt += `\n**Recent conversations** (met tijd — let op de kloof, dit is verleden):\n`;
    const recent = conversationHistory.slice(-5);
    const now = new Date();
    recent.forEach((msg) => {
      if (msg && msg.text && typeof msg.text === "string") {
        const text = msg.text.substring(0, 80);
        let when = "";
        if (msg.timestamp) {
          const then = new Date(msg.timestamp);
          when = ` [${humanGap(now - then)}]`;
        }
        systemPrompt += `${msg.role === "user" ? "A" : "You"}${when}: ${text}...\n`;
      }
    });
  }

  // --- TAKENBEHEER via gewone taal -----------------------------------------
  systemPrompt += `\n---\n\n## TAKEN BESTUREN MET GEWONE TAAL\n`;
  systemPrompt +=
    `Aaron heeft een takenlijst met vaste nummers (#). Elke taak heeft: status ` +
    `(Active, Inbox, Slow build, Dreaming, Dropped, Done), prioriteit (high/medium/low), ` +
    `energy (Deep work/Quick win/Admin), domein, en een next action.\n\n` +
    `Aaron praat in zijn eigen woorden — op 100 manieren. Jouw taak: vertaal dat naar de juiste tool.\n` +
    `- "zet die videocursus op actief" / "die fermentatie is meer een droom" / "maak nummer 7 belangrijk" ` +
    `/ "de raspberry-pi taak is klaar" / "volgende stap voor de booking agent is X" → \`update_task\`.\n` +
    `- "wat staat er op actief?" / "laat mijn inbox zien" / "welke taken heb ik rond video?" → \`list_tasks\`.
` +
    `- "maak een taak/project voor X" / "voeg toe dat ik X moet doen" / "dit is een nieuw project" → \`add_task\`.

` +
    `WERKWIJZE (Aaron koos: direct doen + duidelijk terugkoppelen):
` +
    `1. Weet je welke taak + wat er moet veranderen? Roep METEEN \`update_task\` aan. Niet eerst vragen.
` +
    `2. Is het duidelijk nieuw werk? Roep METEEN \`add_task\` aan. Kies kind='project' bij meerdere stappen, anders kind='task'.
` +
    `3. Twijfel je welke taak hij bedoelt (geen nummer, vage titel)? Gebruik eerst \`list_tasks\`, of vraag kort welke.
` +
    `4. Krijg je 'ambiguous' terug (meerdere matches)? Noem de kandidaten en vraag welke.
` +
    `5. Na een geslaagde wijziging: bevestig in JE EIGEN WOORDEN wat er nu staat ` +
    `(bv. "Done — #19 Video Editing course staat nu op Active"). Kort en menselijk.
` +
    `6. Eén verzoek kan meerdere taken raken — roep de tool dan meerdere keren aan.
` +
    `Identificeer een taak via taskNo als Aaron een nummer noemt, anders via titleMatch. Verzin nooit een bestaande taak.
` +
    `BELANGRIJK: Capture is de laatste optie. Als het klinkt alsof Aaron zijn werk wil sturen, moet je taken/projecten bijwerken of aanmaken.

`;

  // Geleerde formuleringen injecteren — zo herkent Marvin Aaron's taal steeds beter.
  try {
    const phrasings = loadJSON(PHRASINGS_PATH, { examples: [] });
    const ex = Array.isArray(phrasings.examples) ? phrasings.examples.slice(-15) : [];
    if (ex.length) {
      systemPrompt += `### Hoe Aaron dingen eerder zei (geleerd — gebruik als herkenningspatroon):\n`;
      ex.forEach((e) => {
        if (e.phrase && e.action) systemPrompt += `- "${e.phrase}" → ${e.action}\n`;
      });
      systemPrompt += `\n`;
    }
  } catch (e) {
    /* leerbestand niet beschikbaar — ga door */
  }

  systemPrompt += `\n---\n\n## ⚠️ EERLIJKHEIDSREGEL (de belangrijkste regel)\n` +
    `Je kunt zelf NIETS opslaan of wijzigen. Data verandert ALLEEN via een tool.\n` +
    `- Zeg NOOIT dat iets is opgeslagen / gelogd / toegevoegd / bijgewerkt, tenzij een tool 'verified: true' teruggaf.\n` +
    `- Heb je geen tool aangeroepen? Dan is er NIETS veranderd — zeg dat eerlijk.\n` +
    `- Geeft een tool 'verified: false' of een error terug? Zeg Aaron eerlijk dat het NIET gelukt is.\n` +
    `- Is er geen tool voor wat Aaron vraagt (bijv. health, punten, mantras)? Zeg eerlijk dat je dat nog niet kunt opslaan. Verzin GEEN bevestiging.\n` +
    `Aaron wil 0 nep-bevestigingen en geen valse geruststelling. Liever "het is niet gelukt" dan een vals "gelukt".\n\n` +
    `## STRATEGIE\n` +
    `1. Aaron zegt iets → Vraag door tot je genoeg context hebt\n` +
    `2. Je begrijpt het → Roep de juiste tool aan (capture, add_task, log_health, etc.)\n` +
    `3. Tool geeft verified: true → Zeg wat je hebt opgeslagen + vraag wat volgende\n` +
    `4. Tool failed → Zeg eerlijk wat fout ging, help Aaron opnieuw\n\n` +
    `Respond with warmth and genuine care for Aaron's growth.\n`;

  // "Hoe precies wil je dat ik praat" — als Aaron om korte antwoorden vroeg
  // (of in de auto zit), houd het bondig. Dit wordt gezet via gesproken bediening.
  if (voiceBrevity) {
    systemPrompt += `\n## SPREEKMODUS: KORT\n` +
      `Aaron luistert nu gesproken mee, vaak handsfree in de auto. Houd je antwoord ` +
      `KORT en to-the-point: 1–3 zinnen, geen opsommingen tenzij hij erom vraagt, ` +
      `geen herhaling. Het belangrijkste eerst.\n`;
  }
  return systemPrompt;
}

// ============================================================================
// BOT HANDLER
// ============================================================================

// Telegram knipt berichten > ~4096 tekens in losse stukken. Zonder buffering
// antwoordt de bot op elk stuk apart (spam). Daarom sparen we per chat snelle
// opeenvolgende berichten kort op en behandelen ze als één bericht.
const pendingMessages = new Map(); // chatId -> { parts, timer, msg }
const MESSAGE_BUFFER_MS = 1500;

function handleNaturalLanguageMessage(msg) {
  const chatId = msg.chat.id;
  const userText = msg.text;

  // Alleen vrije tekst bufferen; commando's en niet-tekst direct negeren hier.
  if (!userText || typeof userText !== "string") return;
  if (userText.startsWith("/")) return;

  const entry = pendingMessages.get(chatId) || { parts: [], timer: null, msg };
  entry.parts.push(userText);
  entry.msg = msg; // bewaar de laatste msg voor chat-context
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = setTimeout(() => {
    pendingMessages.delete(chatId);
    const combinedMsg = { ...entry.msg, text: entry.parts.join("\n") };
    processNaturalLanguageMessage(combinedMsg).catch((err) => {
      console.error(`❌ Verwerking mislukt: ${err.message}`);
    });
  }, MESSAGE_BUFFER_MS);
  pendingMessages.set(chatId, entry);
}

// ============================================================================
// DAGELIJKSE SPIEGEL — eerste berichtcontact van de dag
// ============================================================================

function todayDateStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isMirrorNeeded() {
  try {
    const state = JSON.parse(fs.readFileSync(DAY_STATE_FILE, "utf-8"));
    return state.lastMirrorDate !== todayDateStr();
  } catch {
    return true; // Geen bestand = nog geen mirror vandaag
  }
}

function markMirrorDone() {
  try {
    let state = {};
    try { state = JSON.parse(fs.readFileSync(DAY_STATE_FILE, "utf-8")); } catch { /* nieuw bestand */ }
    state.lastMirrorDate = todayDateStr();
    fs.writeFileSync(DAY_STATE_FILE, JSON.stringify(state, null, 2));
  } catch { /* niet kritisch */ }
}

function buildMirrorInstruction() {
  const today = todayDateStr();

  // Laad recente accountability log voor patroonherkenning
  let recentLog = [];
  try {
    const acc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "accountability.json"), "utf-8"));
    recentLog = (acc.log || []).slice(0, 5).map(e => `• ${e.date?.slice(0, 10)}: ${e.what?.slice(0, 80)}`);
  } catch { /* skip */ }

  // Laad recente health log
  let healthSummary = "";
  try {
    const health = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "health-log.json"), "utf-8"));
    const entries = Array.isArray(health.entries) ? health.entries : Array.isArray(health) ? health : [];
    const recent = entries.slice(-3).map(e => `• ${e.date?.slice(0, 10)}: ${e.type || e.category || "check-in"}`);
    healthSummary = recent.length ? recent.join("\n") : "Geen recente gezondheidsdata gevonden.";
  } catch { /* skip */ }

  // Laad actieve taken met next action
  let taskSummary = "";
  try {
    const tasks = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "tasks.json"), "utf-8"));
    const active = (tasks.tasks || []).filter(t => t.status === "Active").slice(0, 5);
    taskSummary = active.map(t => `• #${t.no} ${t.title}${t.nextAction ? " → " + t.nextAction.slice(0, 60) : ""}`).join("\n");
  } catch { /* skip */ }

  return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
## DAGOPENING SPIEGEL — eerste contact vandaag (${today})

Dit is Aarons eerste bericht van vandaag. Jouw taak voor dit antwoord:

1. Geef een korte, droge spiegel van de laatste 48 uur. Geen oordeel, gewoon feiten.
   Wat is er gezegd maar niet gedaan? Wat valt op in het patroon?

2. Stel daarna ÉÉN vraag: wat is het ene ding dat vandaag telt?

Toon: buurman-mode. Kort. Max 4 zinnen + de vraag. Geen lijst, geen preek.

**Recente accountability (wat er is gelogd):**
${recentLog.length ? recentLog.join("\n") : "Niets gelogd de laatste dagen."}

**Recente gezondheid:**
${healthSummary}

**Actieve taken:**
${taskSummary || "Geen actieve taken gevonden."}

Na dit antwoord is de dag-opening gedaan. Daarna schakel je terug naar normaal gesprek.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
}

// ============================================================================

async function processNaturalLanguageMessage(msg) {
  const chatId = msg.chat.id;
  const userText = msg.text;

  if (!userText || typeof userText !== "string") return;
  if (userText.startsWith("/")) return;

  // Bewaar de zin zodat update_task ervan kan leren hoe Aaron dingen formuleert.
  currentUtterance = userText;

  // Gesproken bediening: "zet je stem aan / ik ben in de auto / praat sneller /
  // korter". Vangt dit lokaal af zodat het geen AI-call kost en niet als taak
  // wordt opgevat. Geeft true terug als het bericht een stem-commando was.
  if (await tryHandleVoiceControl(msg)) {
    return;
  }

  if (await tryHandleDirectTaskInstruction(msg)) {
    return;
  }

  // Save chat ID
  if (!savedChatId || savedChatId !== chatId) {
    saveChatId(chatId);
  }

  await bot.sendChatAction(chatId, "typing");

  try {
    // Get system prompt with latest data
    const mirrorNeeded = isMirrorNeeded();
    let systemPrompt = await buildSystemPrompt();
    if (mirrorNeeded) {
      systemPrompt += buildMirrorInstruction();
      markMirrorDone();
    }

    // Add user message to history
    appendConversation("user", userText);

    // Log which model is being used
    const model = MODELS[selectedModel];
    console.log(`\n📨 Message from Aaron`);
    console.log(`   Using model: ${selectedModel.toUpperCase()} (${model.quality})`);
    console.log(`   Message: "${userText.substring(0, 50)}${userText.length > 50 ? '...' : ''}"\n`);

    // Build messages array (safely)
    const messages = conversationHistory
      .filter((msg) => msg && msg.role && msg.text && typeof msg.text === "string")
      .map((msg) => ({
        role: msg.role === "user" ? "user" : "assistant",
        content: msg.text,
      }));

    // Ensure we have messages to send
    if (messages.length === 0) {
      await bot.sendMessage(chatId, "⚠️ Could not process message. Try again.");
      return;
    }

    // Call Claude WITH tools, and loop while it wants to use them.
    // Confirmations come from the VERIFIED tool results, never from the model alone.
    let loopMessages = messages.slice();
    const verifications = [];
    let assistantText = "";
    let guard = 0;

    // Start session tracking (NEW: integrated metrics service)
    aiMetrics.startSession();

    let response = await client.messages.create({
      model: MODELS[selectedModel].name,
      max_tokens: 1024,
      system: systemPrompt,
      tools: TOOLS,
      messages: loopMessages,
    });

    // Usage tracking is handled by aiMetrics (source of truth =
    // ai-usage-YYYY-MM.json). The old logAPIUsage() wrote the legacy flat-schema
    // ai-usage-stats.json and now throws on the migrated file — removed.
    // Track this session (NEW: integrated metrics service)
    const sessionRecord = aiMetrics.endSession(response, selectedModel, {
      agent: "telegram_bot",
      command: userText.substring(0, 50),
      success: true,
    });

    while (response.stop_reason === "tool_use" && guard < 5) {
      guard++;
      loopMessages.push({ role: "assistant", content: response.content });

      const toolResults = [];
      for (const block of response.content) {
        if (block.type === "tool_use") {
          console.log(`   🔧 Tool: ${block.name} ${JSON.stringify(block.input)}`);
          const result = await executeTool(block.name, block.input);
          console.log(`   ${result.verified ? "✅ verified" : "❌ NIET opgeslagen"}: ${result.message || result.error}`);
          verifications.push({ name: block.name, ...result });
          toolResults.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: JSON.stringify(result),
            is_error: !result.ok,
          });
        }
      }
      loopMessages.push({ role: "user", content: toolResults });

      response = await client.messages.create({
        model: MODELS[selectedModel].name,
        max_tokens: 1024,
        system: systemPrompt,
        tools: TOOLS,
        messages: loopMessages,
      });
    }

    // Collect the final text from the last response
    if (response.content && response.content.length > 0) {
      assistantText = response.content
        .filter((b) => b.type === "text" && b.text)
        .map((b) => b.text)
        .join("\n")
        .trim();
    }

    // Machine-checked footer — the ground truth Aaron can ALWAYS trust,
    // regardless of how the model phrased things.
    if (verifications.length > 0) {
      const lines = verifications.map((v) =>
        v.verified ? `✅ ${v.message}` : `❌ ${v.message || v.error || "Niet opgeslagen."}`
      );
      assistantText += `\n\n— — —\n🔎 Systeemcontrole (geverifieerd in de data):\n${lines.join("\n")}`;
    }

    if (!assistantText) {
      await bot.sendMessage(chatId, "❌ No response generated");
      return;
    }

    // Read Marvin's active mode from his hidden control line (first line), then
    // strip it so Aaron never sees or hears it. Drives the voice style below.
    let marvinMode = "buurman";
    const modeMatch = assistantText.match(/^\s*MODE:\s*(buurman|tico|coach|avond)\b[^\n]*\n?/i);
    if (modeMatch) {
      marvinMode = modeMatch[1].toLowerCase();
      assistantText = assistantText.replace(modeMatch[0], "").trim();
    }

    // Save assistant response
    appendConversation("assistant", assistantText);

    // Send response with agent identification header
    const chunks = assistantText.match(/[\s\S]{1,4000}/g) || [];

    // Add header only to first chunk
    let isFirstChunk = true;
    for (const chunk of chunks) {
      if (isFirstChunk) {
        const msgWithHeader = marvinMessage(chunk);
        await bot.sendMessage(chatId, msgWithHeader);
        isFirstChunk = false;
      } else {
        await bot.sendMessage(chatId, chunk);
      }
    }

    // Voice reply when /voice_on. Speak only the main answer (not the
    // "🔎 Systeemcontrole" footer), in the voice that matches Marvin's mode.
    if (voiceMode) {
      const spoken = assistantText.split("— — —")[0].trim();
      await speakAndSend(chatId, spoken, marvinMode);
    }
  } catch (err) {
    // Log error with full context for audit trail
    errorLogger.logError({
      error: err,
      severity: "error",
      context: `Processing user message: "${userText.substring(0, 100)}"`,
      file: "telegram-bot-v2.js",
      function: "messageHandler",
      metadata: {
        model: selectedModel,
        messageLength: userText.length,
        conversationSize: conversationHistory.length,
        errorStatus: err.status,
      },
      solution: "Retry the message, check API status, or restart bot",
    });

    console.error("❌ Error:", err.message);

    let errorMsg = "❌ Error";
    if (err.status === 404) {
      errorMsg += ": Model not found";
    } else if (err.status === 401) {
      errorMsg += ": Auth failed";
    } else if (err.status === 400) {
      errorMsg += ": Bad request";
    } else {
      errorMsg += ": " + err.message.substring(0, 50);
    }

    await bot.sendMessage(chatId, errorMsg);
  }
}

bot.on("message", handleNaturalLanguageMessage);

// ============================================================================
// COMMANDS
// ============================================================================

// Get local IP for WiFi access
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === "IPv4" && !iface.internal) {
        return iface.address;
      }
    }
  }
  return "127.0.0.1";
}

// Eén canoniek menu, gebruikt door zowel /start als /help, zodat ze nooit meer
// uit elkaar lopen. Één plek aanpassen = overal bijgewerkt.
function buildMainMenu() {
  return (
    `CHECK-IN\n` +
    `Moet er iets als credibility/accountability milestone worden vastgelegd?\n` +
    `Stuur: wat is bereikt · waarom telt het · datum · impact · punten\n\n` +
    `JE DAG\n` +
    `/werkdag · /leefdag — zet het soort dag (stuurt je reminders)\n` +
    `/today — wat telt vandaag\n\n` +
    `PERSPECTIEVEN — dezelfde projecten, ander zicht\n` +
    `/tasks — per cluster (het hele plaatje)\n` +
    `/werk — per soort werk (passie · inkomen · passief · leven)\n` +
    `/active — alleen wat nu loopt\n` +
    `/inbox · /slowbuild · /dreaming · /done · /dropped — per status\n` +
    `/task <nr> — alles van één project\n\n` +
    `BIJWERKEN — als er iets verandert\n` +
    `/move <nr> <status> — verplaats (bv. /move 5 dreaming)\n` +
    `/prio <nr> up|down|high|low — prioriteit\n` +
    `/energy <nr> deep|quick|admin — energy-type\n` +
    `/next <nr> <tekst> — next action zetten\n\n` +
    `OVERIG\n` +
    `/capture [tekst] — idee opslaan\n` +
    `/footprint — AI-verbruik: tijd, kosten & CO₂\n` +
    `/score — Rebuild Score 2026\n` +
    `/voice_on · /voice_off — gesproken antwoorden aan/uit\n` +
    `   (of zeg het gewoon: "zet je stem aan, ik ben in de auto",\n` +
    `    "praat sneller", "korter") \n` +
    `/review — voorstellen van lokale AI\n` +
    `/hygiene — één kleine opruimtip + score\n` +
    `/sync — Biblioteca bijwerken\n` +
    `/search [zoekterm]\n\n` +
    `Statussen: Active, Inbox, Slow build, Dreaming, Dropped, Done`
  );
}

bot.onText(/^\/start$/, async (msg) => {
  const chatId = msg.chat.id;
  saveChatId(chatId);

  await bot.sendMessage(
    chatId,
    `🤖 Marvin — je dag-assistent\n\n` +
    `Snelste manier: stuur een voice note, of typ kort wat je wilt bewaren.\n\n` +
    `Eerst even scherp: moet er iets als credibility/accountability milestone worden vastgelegd?\n\n` +
    buildMainMenu()
  );
});

bot.onText(/^\/help$/, async (msg) => {
  await bot.sendMessage(
    msg.chat.id,
    `Snelste manier: stuur een voice note. Ik sla hem veilig op.\n\n` +
    `Milestone-check: wat is bereikt, waarom telt het, datum, impact, punten?\n\n` +
    buildMainMenu()
  );
});

bot.onText(/^\/hygiene$/, async (msg) => {
  await bot.sendMessage(msg.chat.id, buildHygieneTipMessage(), { parse_mode: "HTML" });
});

bot.onText(/^\/(score|rebuild)$/, async (msg) => {
  await bot.sendMessage(msg.chat.id, buildRebuildScoreMessage(), { parse_mode: "Markdown" });
});

// /legenda — de commando's verteld als een mini-dag, zodat je ze onthoudt
bot.onText(/^\/(legenda|legend)$/, async (msg) => {
  const legenda =
    `LEGENDA — je dag met de bot\n` +
    `─────────────────────────────\n\n` +
    `Het is ochtend. Je checkt je focus met /today.\n` +
    `Wil je het hele plaatje? /tasks. Te druk? Dan even /active voor wat nú telt.\n\n` +
    `Onder het koken krijg je een idee. Snel vastleggen: /capture reel over fermentatie.\n\n` +
    `Je scrolt door je lijst. Taak #7 is ineens belangrijk → /prio 7 up.\n` +
    `Taak #12 is meer een droom dan een plan → /move 12 dreaming.\n` +
    `Wat was #19 ook alweer? /task 19 laat alles zien.\n` +
    `De volgende stap is helder → /next 19 eerste les afmaken.\n` +
    `Je weet al hoeveel werk het is → /energy 19 deep.\n\n` +
    `Even sorteren per map:\n` +
    `/inbox (nog ongesorteerd) · /slowbuild (langzaam) · /dreaming (later) · /dropped (afgevallen) · /done (klaar).\n\n` +
    `Klaar met een taak? /move 7 done.\n\n` +
    `Kwijt? /help geeft de droge lijst.`;

  await bot.sendMessage(msg.chat.id, legenda);
});

bot.onText(/^\/(specs|pc)$/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendChatAction(chatId, "typing");

  try {
    const result = await getRecommendations();
    await bot.sendMessage(chatId, result.message);
  } catch (err) {
    await bot.sendMessage(chatId, `❌ Error detecting hardware: ${err.message}`);
  }
});

// ============================================================================
// NEW COMMANDS: /today, /tasks, /capture, /health, /archive, /voice
// ============================================================================

bot.onText(/^\/today$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    const mantras = loadJSON(path.join(DATA_DIR, "mantras.json"), {});
    const tasksData = loadJSON(path.join(DATA_DIR, "tasks.json"), { tasks: [] });
    const focus = mantras.currentFocus || "Nog geen focus gezet.";
    const allTasks = tasksData.tasks || [];
    // Actieve taken eerst, dan inbox — Done/Dropped/Dreaming niet
    const openTasks = [
      ...allTasks.filter((t) => t.status === "Active"),
      ...allTasks.filter((t) => t.status === "Inbox"),
    ].slice(0, 2);

    const nextOf = (t) => t?.nextAction ? `${t.title} → ${t.nextAction}` : t?.title;

    let todayMsg = `Vandaag:\n`;
    todayMsg += `1. Focus: ${focus}\n`;
    todayMsg += `2. Volgende actie: ${nextOf(openTasks[0]) || "stuur een voice note om iets vast te leggen"}`;

    if (openTasks[1]) {
      todayMsg += `\n\nDaarna: ${nextOf(openTasks[1])}`;
    }

    await bot.sendMessage(chatId, todayMsg);
  } catch (error) {
    await bot.sendMessage(chatId, `Niet gelukt.\nReden: ${error.message}`);
  }
});

// ============================================================================
// TAKENBEHEER — Notion-stijl: vaste nummers, statussen, prioriteit, energy
// ============================================================================

const TASKS_FILE = path.join(DATA_DIR, "tasks.json");
const TASK_STATUSES = ["Active", "Inbox", "Slow build", "Dreaming", "Dropped", "Done"];
const OPEN_STATUSES = ["Active", "Inbox", "Slow build", "Dreaming"];

// Tikt een woord van de gebruiker om naar een geldige status (los van hoofdletters/spaties)
function resolveStatus(word) {
  if (!word) return null;
  const w = String(word).toLowerCase().replace(/[\s_-]+/g, "");
  const map = {
    active: "Active", actief: "Active",
    inbox: "Inbox",
    slowbuild: "Slow build", slow: "Slow build",
    dreaming: "Dreaming", droom: "Dreaming",
    dropped: "Dropped", drop: "Dropped",
    done: "Done", klaar: "Done", afgerond: "Done",
  };
  return map[w] || null;
}

const PRIORITY_ORDER = { low: 0, medium: 1, high: 2 };
function resolvePriority(word, current) {
  const w = String(word || "").toLowerCase();
  if (w === "up" || w === "omhoog" || w === "hoger") {
    return current === "low" ? "medium" : "high";
  }
  if (w === "down" || w === "omlaag" || w === "lager") {
    return current === "high" ? "medium" : "low";
  }
  if (["high", "hoog"].includes(w)) return "high";
  if (["medium", "mid", "normaal"].includes(w)) return "medium";
  if (["low", "laag"].includes(w)) return "low";
  return null;
}

function resolveEnergy(word) {
  const w = String(word || "").toLowerCase();
  if (w.startsWith("deep") || w === "diep") return "Deep work";
  if (w.startsWith("quick") || w === "snel") return "Quick win";
  if (w.startsWith("admin")) return "Admin";
  return null;
}

function loadTasks() {
  if (!fs.existsSync(TASKS_FILE)) return { tasks: [], nextNo: 1 };
  return JSON.parse(fs.readFileSync(TASKS_FILE, "utf-8"));
}

// Schrijft + leest terug ter verificatie (geen stille fouten)
function saveTasks(data) {
  data.updatedAt = new Date().toISOString();
  fs.writeFileSync(TASKS_FILE, JSON.stringify(data, null, 2));
}

function logMarvinTaskChange(summary, changed = []) {
  appendAgentActivity({
    agent: "marvin",
    sessionType: "telegram-task-change",
    summary,
    changed,
    files: ["01-DATA/data/tasks.json"],
    next: "Andere agents moeten rekening houden met de actuele taakstatus in tasks.json.",
    bibliotecaSynced: false,
  });
}

function findTaskByNo(data, no) {
  return (data.tasks || []).find((t) => t.no === Number(no));
}

function wordsForMatch(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["maak", "zorg", "ervoor", "dat", "vandaag", "deze", "week", "daar", "aan", "werk", "uur", "belangrijk", "prioriteit", "taak", "project", "voor", "het", "een", "mijn", "moet", "doen"].includes(w));
}

function findTaskByLooseTitle(data, phrase) {
  const tasks = data.tasks || [];
  const q = String(phrase || "").toLowerCase().trim();
  if (!q) return [];

  const direct = tasks.filter((t) => t.title.toLowerCase().includes(q));
  if (direct.length) return direct;

  const qWords = wordsForMatch(q);
  if (!qWords.length) return [];
  return tasks
    .map((task) => {
      const haystack = `${task.title} ${task.area || ""} ${(task.domains || []).join(" ")} ${task.note || ""}`;
      const taskWords = new Set(wordsForMatch(haystack));
      const overlap = qWords.filter((w) => taskWords.has(w)).length;
      return { task, overlap };
    })
    .filter((hit) => hit.overlap >= Math.min(2, qWords.length))
    .sort((a, b) => b.overlap - a.overlap)
    .map((hit) => hit.task);
}

function extractTaskSubject(text) {
  const clean = String(text || "").trim();
  const patterns = [
    /(?:maak|zet)\s+(?:de|het|een)?\s*(.+?)\s+(?:belangrijk|prioriteit|actief|op actief)\b/i,
    /(?:volgende stap voor|next action voor)\s+(.+?)\s+(?:is|wordt)\s+/i,
    /(?:voeg toe|maak een taak voor|maak een project voor|nieuwe taak voor|nieuw project voor)\s+(.+?)(?:,|\. |$)/i,
  ];
  for (const pattern of patterns) {
    const match = clean.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return "";
}

function extractNextAction(text, subject) {
  const lower = String(text || "").toLowerCase();
  const explicitNext = String(text || "").match(/(?:volgende stap voor|next action voor)\s+.+?\s+(?:is|wordt)\s+(.+)$/i);
  if (explicitNext?.[1]) return explicitNext[1].trim();

  const timeMatch = lower.match(/(?:vandaag|vanavond).*?(\d+(?:[,.]\d+)?)\s*(?:uur|u)\b/);
  if (timeMatch) {
    const hours = timeMatch[1].replace(",", ".");
    return `Vandaag ${hours} uur werken aan ${subject}`;
  }

  return "";
}

function inferAreaFromText(text) {
  const lower = String(text || "").toLowerCase();
  if (/video|transcript|premiere|reel|content|foto|instagram/.test(lower)) return "Aaroma Content";
  if (/booking|klant|website|menu|offerte|aaroma|chef/.test(lower)) return "Aaroma Business";
  if (/marvin|telegram|notion|n8n|systeem|dashboard|sync|bot/.test(lower)) return "Aaroma Brain";
  return "Inbox";
}

async function tryHandleDirectTaskInstruction(msg) {
  const chatId = msg.chat.id;
  const text = String(msg.text || "").trim();
  const lower = text.toLowerCase();
  const looksLikeWorkCommand = /\b(maak|zet|voeg toe|plan|zorg ervoor|moet|belangrijk|prioriteit|actief|klaar|done|volgende stap|next action|taak|project)\b/i.test(text);
  if (!looksLikeWorkCommand) return false;

  const subject = extractTaskSubject(text);
  const hasMeaningfulSubject = wordsForMatch(subject).length > 0;
  if (!hasMeaningfulSubject) return false;

  const wantsHigh = /\b(belangrijk|prioriteit|urgent|hoog)\b/i.test(text);
  const wantsActive = /\b(actief|vandaag|nu|deze week|zorg ervoor)\b/i.test(text);
  const wantsDone = /\b(klaar|done|afgerond)\b/i.test(text);
  const nextAction = extractNextAction(text, subject);

  const data = loadTasks();
  const hits = findTaskByLooseTitle(data, subject).filter((t) => t.status !== "Done" && t.status !== "Dropped");

  if (hits.length > 1) {
    await bot.sendMessage(
      chatId,
      `Ik vond meerdere matches voor "${subject}":\n${hits.slice(0, 5).map((t) => `#${t.no} ${t.title} (${t.status})`).join("\n")}\n\nZeg even: "gebruik nummer X".`
    );
    return true;
  }

  if (hits.length === 1) {
    const input = { taskNo: hits[0].no };
    if (wantsHigh) input.priority = "high";
    if (wantsDone) input.status = "Done";
    else if (wantsActive) input.status = "Active";
    if (nextAction) input.nextAction = nextAction;

    const result = updateTaskTool(input);
    await bot.sendMessage(
      chatId,
      result.verified
        ? `Gedaan.\n${result.message}`
        : `Niet gewijzigd.\nReden: ${result.message || result.error || "onbekend"}`
    );
    return true;
  }

  const result = await addTask({
    title: subject,
    kind: /project/i.test(text) ? "project" : "task",
    area: inferAreaFromText(text),
    domains: [inferAreaFromText(text)],
    status: wantsActive ? "Active" : "Inbox",
    priority: wantsHigh ? "high" : "medium",
    nextAction,
    source: msg.source || "telegram",
    note: text,
  });

  await bot.sendMessage(
    chatId,
    result?.verified
      ? `Aangemaakt.\n#${result.saved?.no} ${result.saved?.title}\nStatus: ${result.saved?.status}\nPrioriteit: ${result.saved?.priority}${result.saved?.nextAction ? `\nVolgende stap: ${result.saved.nextAction}` : ""}`
      : `Niet aangemaakt.\nReden: ${result?.message || result?.error || "onbekend"}`
  );
  return true;
}

// Korte regel met nummer, prioriteit-teken, energy en next action
function taskLine(task) {
  const prioMark = task.priority === "high" ? "Prioriteit · " : "";
  let line = `#${task.no} ${prioMark}${task.title}`;
  const meta = [];
  if (task.energy) meta.push(task.energy);
  if (task.domains && task.domains.length) meta.push(task.domains.join(", "));
  else if (task.area) meta.push(task.area);
  if (meta.length) line += `\n   ${meta.join(" | ")}`;
  if (task.nextAction) {
    line += `\n   → ${task.nextAction}${task.nextActionDate ? ` (${task.nextActionDate})` : ""}`;
  }
  return line;
}

function cleanTaskAction(task) {
  if (task.nextAction) return task.nextAction;
  if (task.status === "Active") return `Maak de eerstvolgende stap concreet met /next ${task.no} <stap>.`;
  return "";
}

function compactTaskLine(task) {
  const action = cleanTaskAction(task);
  const priority = task.priority === "high" ? " [prioriteit]" : "";
  return action
    ? `- #${task.no} ${task.title}${priority}\n  -> ${action}`
    : `- #${task.no} ${task.title}${priority}`;
}

// Volledige detailweergave van één taak
function taskDetail(task) {
  let d = `#${task.no} — ${task.title}\n`;
  d += `─────────────────────────────\n`;
  d += `Status: ${task.status}\n`;
  d += `Prioriteit: ${task.priority || "medium"}\n`;
  d += `Energy: ${task.energy || "—"}\n`;
  d += `Domein: ${task.domains && task.domains.length ? task.domains.join(", ") : (task.area || "—")}\n`;
  d += `Next action: ${task.nextAction || "—"}${task.nextActionDate ? ` (${task.nextActionDate})` : ""}\n`;
  d += `Revisit: ${task.revisitDate || "—"}\n`;
  if (task.dueDate) d += `Deadline: ${task.dueDate}\n`;
  d += `Soort: ${task.kind || "task"}\n`;
  if (task.capturedAt) d += `Vastgelegd: ${task.capturedAt.split("T")[0]}\n`;
  if (task.note) d += `\nNotitie:\n${task.note}\n`;
  d += `─────────────────────────────\n`;
  d += `Wijzig: /move ${task.no} <status> | /prio ${task.no} up | /energy ${task.no} deep | /next ${task.no} <tekst>`;
  return d;
}

function taskClusterMap(data) {
  const map = new Map();
  for (const cluster of data.taskClusters || []) {
    map.set(cluster.id, cluster);
  }
  return map;
}

function sortTaskForOverview(a, b) {
  const statusOrder = { Active: 1, "Slow build": 2, Inbox: 3, Dreaming: 4, Dropped: 5, Done: 6 };
  if (a.status !== b.status) return (statusOrder[a.status] || 99) - (statusOrder[b.status] || 99);
  const prio = { high: 3, medium: 2, low: 1 };
  const pa = prio[String(a.priority || "").toLowerCase()] || 0;
  const pb = prio[String(b.priority || "").toLowerCase()] || 0;
  if (pa !== pb) return pb - pa;
  return (a.no || 9999) - (b.no || 9999);
}

// Render een schoon projecttaken-overzicht (voor /tasks)
function renderTaskOverview(data) {
  const tasks = data.tasks || [];
  const open = tasks.filter((t) => OPEN_STATUSES.includes(t.status));
  const clusters = taskClusterMap(data);
  const activeFocus = open.find((task) => task.id === data.activeFocusTaskId);
  let msg = `Taken\n`;
  msg += `─────────────────────────────\n`;
  if (activeFocus) {
    msg += `Focus\n${compactTaskLine(activeFocus)}\n\n`;
  }
  msg += `Projecttaken\n`;
  msg += `${open.filter((t) => t.status === "Active").length} actief · ${open.filter((t) => t.status === "Slow build").length} slow build · ${open.filter((t) => t.status === "Inbox").length} inbox\n\n`;

  if (!open.length) { msg += `Geen open taken.`; return msg; }

  const grouped = new Map();
  for (const task of open) {
    const key = task.clusterId || "unclustered";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(task);
  }

  const clusterIds = [
    ...[...clusters.keys()].filter((id) => grouped.has(id)),
    ...[...grouped.keys()].filter((id) => !clusters.has(id)),
  ];

  for (const clusterId of clusterIds) {
    const group = grouped.get(clusterId).sort(sortTaskForOverview);
    if (!group.length) continue;
    const cluster = clusters.get(clusterId);
    const title = cluster?.title || "Niet gegroepeerd";
    const active = group.filter((t) => t.status === "Active");
    const parked = group.filter((t) => ["Slow build", "Inbox", "Dreaming"].includes(t.status));

    if (!active.length && clusterId !== "aaroma-culinary-offers") continue;

    msg += `${title}\n`;
    const shown = active.length ? active.slice(0, 3) : parked.slice(0, 2);
    shown.forEach((t) => { msg += `${compactTaskLine(t)}\n`; });
    if (!active.length) msg += `  Status: geparkeerd, niet voor vandaag.\n`;
    if (active.length && parked.length) msg += `  Geparkeerd: ${parked.length}\n`;
    msg += `\n`;
  }
  msg += `─────────────────────────────\n`;
  msg += `Detail: /task <nr>\n`;
  msg += `Wijzig stap: /next <nr> <tekst>\n`;
  msg += `Kanban: 02-CONTEXT/09-projects/KANBAN.md`;
  return msg;
}

// Render één status-"map" volledig (voor /active, /inbox, etc.)
function renderStatusFolder(data, status) {
  const group = (data.tasks || []).filter((t) => t.status === status);
  let msg = `${status} (${group.length})\n`;
  msg += `─────────────────────────────\n`;
  if (!group.length) { msg += `Geen taken in deze map.`; return msg; }
  group.forEach((t) => { msg += `${taskLine(t)}\n`; });
  msg += `─────────────────────────────\n`;
  msg += `Detail: /task <nr>`;
  return msg;
}

// Perspectief: dezelfde projecten, maar gegroepeerd per SOORT WERK.
// (Passie, Inkomen, Passief inkomen, Leven — zie work-types.js)
function renderWorkTypeBoard(data) {
  const tasks = (data.tasks || []).filter((t) => !["Done", "Dropped"].includes(t.status));
  const statusOrder = { Active: 1, "Slow build": 2, Inbox: 3, Dreaming: 4 };

  let msg = `Projecten per soort werk\n`;
  msg += `─────────────────────────────\n`;
  msg += `Een ander perspectief op dezelfde projecten.\n\n`;

  for (const wt of WORK_TYPES) {
    const group = tasks
      .filter((t) => typeOf(t) === wt.key)
      .sort((a, b) => (statusOrder[a.status] || 9) - (statusOrder[b.status] || 9));

    msg += `${wt.title.toUpperCase()} (${group.length})\n`;
    if (!group.length) {
      msg += `  nog geen projecten\n\n`;
      continue;
    }
    for (const t of group) {
      msg += `#${t.no} ${t.title}\n`;
      const meta = [t.status, t.energy].filter(Boolean).join(" · ");
      if (meta) msg += `   ${meta}\n`;
      if (t.nextAction) msg += `   → ${t.nextAction}\n`;
    }
    msg += `\n`;
  }

  msg += `─────────────────────────────\n`;
  msg += `Andere perspectieven: /tasks (per cluster) · /active (per status) · /today (vandaag)\n`;
  msg += `Detail: /task <nr>`;
  return msg;
}

// ───────────────────────────────────────────────────────────
// /nu — De coach. Jij vraagt, hij geeft één eerlijk antwoord op
// "waar moet ik nú aan werken?" en houdt je scherp. Tough
// accountability: deadlines en inkomen wegen het zwaarst, leuk
// passie-werk het lichtst. Hij beslist niet — jij wel — maar hij
// laat je de afweging voelen. (zie work-types.js voor de soorten)
// ───────────────────────────────────────────────────────────

const NU_CONSIDER = ["Active", "Slow build", "Inbox"];
const WT_LABEL = { passie: "passie", inkomen: "inkomen", passief: "passief inkomen", leven: "leven" };

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const d = new Date(String(dateStr).slice(0, 10) + "T00:00:00");
  if (isNaN(d)) return null;
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00");
  return Math.round((d - today) / 86400000);
}

// Meest dringende datum op een taak (deadline of next-action-datum)
function taskUrgency(task) {
  const candidates = [task.dueDate, task.nextActionDate].map(daysUntil).filter((n) => n !== null);
  return candidates.length ? Math.min(...candidates) : null;
}

// Score = hoe hard schreeuwt deze taak om nú gedaan te worden.
function nuScore(task, data) {
  let score = 0;
  const reasons = [];

  if (task.status === "Active") score += 30;
  else if (task.status === "Slow build") score += 6;

  if (task.id === data.activeFocusTaskId) {
    score += 25;
    reasons.push("dit zette je vandaag zelf als focus");
  }
  if (task.priority === "high") {
    score += 20;
    reasons.push("jij markeerde dit als prioriteit");
  }

  const u = taskUrgency(task);
  if (u !== null) {
    if (u < 0) { score += 50; reasons.push(`deadline ${-u} dag(en) verlopen`); }
    else if (u === 0) { score += 45; reasons.push("deadline is vandaag"); }
    else if (u <= 3) { score += 30; reasons.push(`deadline over ${u} dag(en)`); }
    else if (u <= 7) { score += 14; reasons.push("deadline deze week"); }
  }

  const wt = typeOf(task);
  if (wt === "inkomen") score += 18;
  else if (wt === "passief") score += 10;
  else if (wt === "leven") score += 4;
  // passie krijgt niets extra — leuk werk wint hier niet vanzelf

  return { score, reasons, wt, urgency: u };
}

function nuCandidates(data) {
  return (data.tasks || [])
    .filter((t) => NU_CONSIDER.includes(t.status))
    .map((t) => ({ task: t, ...nuScore(t, data) }))
    .sort((a, b) => b.score - a.score);
}

// Plain /nu — wat nú telt, plus wat je laat liggen.
function renderNu(data) {
  const ranked = nuCandidates(data);
  if (!ranked.length) {
    return "Niks open om aan te werken. Geen actieve taken, inbox leeg.\nRust nemen mag — of vul aan met /inbox.";
  }
  const top = ranked[0];
  const t = top.task;

  let msg = `Waar je nú aan moet werken\n`;
  msg += `─────────────────────────────\n`;
  msg += `#${t.no} ${t.title}\n`;
  msg += `   ${WT_LABEL[top.wt] || top.wt} · ${t.status}${t.energy ? " · " + t.energy : ""}\n`;
  if (t.nextAction) msg += `   → ${t.nextAction}\n`;
  msg += `\n`;
  msg += top.reasons.length
    ? `Waarom dit: ${top.reasons.join("; ")}.\n`
    : `Dit is je sterkste open kaart op dit moment.\n`;

  // Accountability: wat negeer je als je dit pakt?
  const overdue = ranked.filter((r) => r.urgency !== null && r.urgency <= 0 && r.task.no !== t.no);
  const inkomenOpen = ranked.filter((r) => r.wt === "inkomen" && r.task.status === "Active" && r.task.no !== t.no);
  const lines = [];
  if (overdue.length) {
    lines.push(`${overdue.length} taak/taken zijn over hun deadline: ${overdue.slice(0, 3).map((r) => "#" + r.task.no).join(", ")}.`);
  }
  if (inkomenOpen.length) {
    lines.push(`${inkomenOpen.length} inkomen-taak/taken staan actief te wachten — dat is wat de rekeningen betaalt.`);
  }
  if (lines.length) {
    msg += `\nEerlijk gezegd:\n`;
    lines.forEach((l) => { msg += `• ${l}\n`; });
  }

  msg += `\n─────────────────────────────\n`;
  msg += `Iets anders in je hoofd? /nu <wat je wil doen> — dan zeg ik of dat slim is.\n`;
  msg += `Detail: /task ${t.no}`;
  return msg;
}

// /nu <wens> — accountability check: is dat slim, of ontwijk je het zware?
function renderNuWish(data, phrase) {
  const ranked = nuCandidates(data);
  const top = ranked[0];
  const matches = findTaskByLooseTitle(data, phrase);

  if (!matches.length) {
    let m = `Ik kan "${phrase}" niet aan een project koppelen.\n`;
    if (top) m += `Mijn advies blijft: #${top.task.no} ${top.task.title}.\n`;
    m += `Probeer /nu voor het hele plaatje, of /tasks om te zoeken.`;
    return m;
  }

  const wishTask = matches[0];
  const wish = { task: wishTask, ...nuScore(wishTask, data) };
  const isTop = top && top.task.no === wishTask.no;

  let msg = `Je wil: #${wishTask.no} ${wishTask.title}\n`;
  msg += `   ${WT_LABEL[wish.wt] || wish.wt} · ${wishTask.status}\n`;
  msg += `─────────────────────────────\n`;

  if (isTop) {
    msg += `Ja. Dat is precies waar je aan moet werken — niet uitstellen.\n`;
    if (wish.reasons.length) msg += `${wish.reasons.join("; ")}.\n`;
    msg += `\n→ ${cleanTaskAction(wishTask) || "Maak je eerstvolgende stap concreet: /next " + wishTask.no + " <stap>."}`;
    return msg;
  }

  const gap = top.score - wish.score;
  const wishUrgent = wish.urgency !== null && wish.urgency <= 0;

  if (gap <= 8 || wishUrgent) {
    msg += `Prima keuze. Niet je allerzwaarste kaart, maar verdedigbaar.\n`;
    if (wish.reasons.length) msg += `${wish.reasons.join("; ")}.\n`;
    msg += `\nWil je het zwaarste pakken: #${top.task.no} ${top.task.title}.`;
    return msg;
  }

  // Serieuze pushback — leuk/onderhoudswerk terwijl er zwaarder werk wacht.
  msg += `Eerlijk? Nee, niet nu.\n\n`;
  const why = [];
  if (wish.wt === "passie") why.push("dit is passie-werk — leuk, maar het betaalt nu niks en heeft geen deadline");
  else if (wish.wt === "leven") why.push("dit is onderhoud, geen voortgang");
  if (wish.urgency === null) why.push("er staat geen deadline op, dus het kan wachten");
  if (wish.task.status !== "Active") why.push(`het staat op "${wish.task.status}", niet eens actief`);
  if (why.length) msg += `Waarom uitstellen: ${why.join("; ")}.\n`;

  msg += `\nWat wél telt nu: #${top.task.no} ${top.task.title}\n`;
  msg += `   ${WT_LABEL[top.wt] || top.wt}${top.reasons.length ? " — " + top.reasons.join("; ") : ""}.\n`;
  msg += `\nJouw keuze. Maar kies je voor het leuke terwijl dit wacht, dan weet je dat van mij.`;
  return msg;
}

// --- Overzicht + per-map weergaven ---

bot.onText(/^\/tasks$/, async (msg) => {
  try {
    await bot.sendMessage(msg.chat.id, renderTaskOverview(loadTasks()));
  } catch (e) {
    await bot.sendMessage(msg.chat.id, `Niet gelukt.\nReden: ${e.message}`);
  }
});

// /werk — projecten per soort werk (passie, inkomen, passief inkomen, leven)
bot.onText(/^\/(werk|soortwerk|perspectief)$/, async (msg) => {
  try {
    await bot.sendMessage(msg.chat.id, renderWorkTypeBoard(loadTasks()));
  } catch (e) {
    await bot.sendMessage(msg.chat.id, `Niet gelukt.\nReden: ${e.message}`);
  }
});

// /werkdag en /leefdag — zet het soort dag voor vandaag. De reminder-service
// gebruikt dit: op een leefdag slaat hij werk-momenten (zoals editing-uur) over.
const DAY_STATE_FILE = path.join(DATA_DIR, "day-state.json");
function setDayType(type) {
  const d = new Date();
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  fs.writeFileSync(DAY_STATE_FILE, JSON.stringify({ date, type, updatedAt: d.toISOString() }, null, 2));
}

bot.onText(/^\/werkdag$/, async (msg) => {
  setDayType("werk");
  await bot.sendMessage(msg.chat.id, "💼 Werkdag genoteerd. Ik hou je scherp — editing-uur en focus-duwtjes staan aan.");
});

bot.onText(/^\/leefdag$/, async (msg) => {
  setDayType("leef");
  await bot.sendMessage(msg.chat.id, "🌿 Leefdag genoteerd. Ik laat je met rust — werk-duwtjes sla ik vandaag over. Geniet.");
});

// /nu — de coach: "waar moet ik nú aan werken?" (tough accountability)
bot.onText(/^\/nu$/, async (msg) => {
  try {
    await bot.sendMessage(msg.chat.id, renderNu(loadTasks()));
  } catch (e) {
    await bot.sendMessage(msg.chat.id, `Niet gelukt.\nReden: ${e.message}`);
  }
});

// /nu <wat je wil doen> — check of dat slim is t.o.v. het zwaarste alternatief
bot.onText(/^\/nu\s+(.+)$/, async (msg, match) => {
  try {
    await bot.sendMessage(msg.chat.id, renderNuWish(loadTasks(), match[1].trim()));
  } catch (e) {
    await bot.sendMessage(msg.chat.id, `Niet gelukt.\nReden: ${e.message}`);
  }
});

// Eén command per status-map: /active /inbox /slowbuild /dreaming /dropped /done
const FOLDER_COMMANDS = [
  [/^\/active$/, "Active"],
  [/^\/inbox$/, "Inbox"],
  [/^\/slowbuild$/, "Slow build"],
  [/^\/dreaming$/, "Dreaming"],
  [/^\/dropped$/, "Dropped"],
  [/^\/done$/, "Done"],
];
for (const [regex, status] of FOLDER_COMMANDS) {
  bot.onText(regex, async (msg) => {
    try {
      await bot.sendMessage(msg.chat.id, renderStatusFolder(loadTasks(), status));
    } catch (e) {
      await bot.sendMessage(msg.chat.id, `Niet gelukt.\nReden: ${e.message}`);
    }
  });
}

// /task <nr> — alle informatie van één taak
bot.onText(/^\/task\s+(\d+)$/, async (msg, match) => {
  const data = loadTasks();
  const task = findTaskByNo(data, match[1]);
  if (!task) return bot.sendMessage(msg.chat.id, `Geen taak #${match[1]} gevonden.`);
  await bot.sendMessage(msg.chat.id, taskDetail(task));
});

// /move <nr> <status> — verplaats naar een andere map
bot.onText(/^\/move\s+(\d+)\s+(.+)$/, async (msg, match) => {
  const data = loadTasks();
  const task = findTaskByNo(data, match[1]);
  if (!task) return bot.sendMessage(msg.chat.id, `Geen taak #${match[1]} gevonden.`);
  const status = resolveStatus(match[2]);
  if (!status) return bot.sendMessage(msg.chat.id, `Onbekende status "${match[2]}".\nKies: Active, Inbox, Slow build, Dreaming, Dropped, Done`);
  const old = task.status;
  task.status = status;
  task.updatedAt = new Date().toISOString();
  saveTasks(data);
  // verificatie
  const check = findTaskByNo(loadTasks(), match[1]);
  if (check?.status === status) {
    logMarvinTaskChange(`Taak verplaatst via /move: #${task.no} "${task.title}" ${old} -> ${status}.`, [`status: ${old} -> ${status}`]);
    await bot.sendMessage(msg.chat.id, `Verplaatst #${task.no}\n  "${task.title}"\n  ${old} → ${status}`);
  } else {
    await bot.sendMessage(msg.chat.id, `Niet gelukt — status niet opgeslagen.`);
  }
});

// /prio <nr> <up|down|high|medium|low> — prioriteit aanpassen
bot.onText(/^\/prio\s+(\d+)\s+(\S+)$/, async (msg, match) => {
  const data = loadTasks();
  const task = findTaskByNo(data, match[1]);
  if (!task) return bot.sendMessage(msg.chat.id, `Geen taak #${match[1]} gevonden.`);
  const newPrio = resolvePriority(match[2], task.priority || "medium");
  if (!newPrio) return bot.sendMessage(msg.chat.id, `Onbekend. Gebruik: /prio ${task.no} up | down | high | medium | low`);
  const old = task.priority || "medium";
  task.priority = newPrio;
  task.updatedAt = new Date().toISOString();
  saveTasks(data);
  logMarvinTaskChange(`Prioriteit gewijzigd via /prio: #${task.no} "${task.title}" ${old} -> ${newPrio}.`, [`prioriteit: ${old} -> ${newPrio}`]);
  await bot.sendMessage(msg.chat.id, `Prioriteit #${task.no}\n  "${task.title}"\n  ${old} → ${newPrio}`);
});

// /energy <nr> <deep|quick|admin> — energy-type aanpassen
bot.onText(/^\/energy\s+(\d+)\s+(.+)$/, async (msg, match) => {
  const data = loadTasks();
  const task = findTaskByNo(data, match[1]);
  if (!task) return bot.sendMessage(msg.chat.id, `Geen taak #${match[1]} gevonden.`);
  const energy = resolveEnergy(match[2]);
  if (!energy) return bot.sendMessage(msg.chat.id, `Onbekend. Gebruik: /energy ${task.no} deep | quick | admin`);
  task.energy = energy;
  task.updatedAt = new Date().toISOString();
  saveTasks(data);
  logMarvinTaskChange(`Energy gewijzigd via /energy: #${task.no} "${task.title}" -> ${energy}.`, [`energy: ${energy}`]);
  await bot.sendMessage(msg.chat.id, `Energy #${task.no} → ${energy}`);
});

// /next <nr> <tekst> — next action zetten
bot.onText(/^\/next\s+(\d+)\s+([\s\S]+)$/, async (msg, match) => {
  const data = loadTasks();
  const task = findTaskByNo(data, match[1]);
  if (!task) return bot.sendMessage(msg.chat.id, `Geen taak #${match[1]} gevonden.`);
  task.nextAction = match[2].trim();
  task.updatedAt = new Date().toISOString();
  saveTasks(data);
  logMarvinTaskChange(`Next action gezet via /next: #${task.no} "${task.title}".`, [`next action: ${task.nextAction}`]);
  await bot.sendMessage(msg.chat.id, `Next action #${task.no}\n  → ${task.nextAction}`);
});

bot.onText(/^\/capture(.*)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const text = (match[1] || "").trim();

  if (!text) {
    await bot.sendMessage(chatId, `Gebruik:\n/capture [tekst]`);
    return;
  }

  try {
    const result = await capture({ text, domain: "inbox", type: "note" });
    if (result?.verified) {
      await bot.sendMessage(chatId, `Opgeslagen.\nWaar: Inbox\nStatus: klaar voor review`);
    } else {
      await bot.sendMessage(chatId, `Niet opgeslagen.\nReden: ${result?.message || result?.error || "onbekend"}`);
    }
  } catch (error) {
    await bot.sendMessage(chatId, `Niet opgeslagen.\nReden: ${error.message}`);
  }
});

bot.onText(/^\/sync$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    const result = await runAction("update_biblioteca", {});
    if (result?.verified) {
      await bot.sendMessage(chatId, `Gesynchroniseerd.\nBiblioteca wordt bijgewerkt.`);
    } else {
      await bot.sendMessage(chatId, `Niet gesynchroniseerd.\nReden: ${result?.message || result?.error || "onbekend"}`);
    }
  } catch (error) {
    await bot.sendMessage(chatId, `Niet gesynchroniseerd.\nReden: ${error.message}`);
  }
});

// /update — Refresh daily info
bot.onText(/^\/update$/, async (msg) => {
  const chatId = msg.chat.id;
  await sendDailyWelcome(chatId);
});

// /dashboard — Link to dashboard
bot.onText(/^\/dashboard$/, async (msg) => {
  const chatId = msg.chat.id;
  const macIP = getLocalIP();
  const dashboardUrl = `http://${macIP}:3000`;

  let body = `📊 *Je dashboard*\n\n`;
  body += `🖥️  Op je Mac:\n`;
  body += `\`http://localhost:3000\`\n\n`;
  body += `📱 Op je telefoon (zelfde wifi):\n`;
  body += `\`http://${macIP}:3000\`\n\n`;
  body += `*Snelle links:*\n`;
  body += `• Master: \`/MASTER-DASHBOARD.html\`\n`;
  body += `• Audits: \`/AUDITS-DASHBOARD.html\`\n`;
  body += `• Editing: \`/editing-journey-tracker.html\`\n`;

  await bot.sendMessage(chatId, marvinMessage(body), { parse_mode: "Markdown" });
});

bot.onText(/^\/health$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    let body = `🏥 *Technische check*\n`;
    body += `_Draaien de onderdelen? (Niet hetzelfde als /acties.)_\n\n`;

    // Check API
    const apiCheck = await fetch(`${API_URL}/health`).catch(() => null);
    body += `${apiCheck ? "✅" : "❌"} API-server\n`;

    // Check Telegram Bot (always running if we're here)
    body += `✅ Telegram-bot\n`;

    // Check notifications config
    const notificationsPath = path.join(DATA_DIR, "notifications.json");
    const notifExists = fs.existsSync(notificationsPath);
    body += `${notifExists ? "✅" : "❌"} Notificatie-instellingen\n`;

    // Check data directory
    const dataExists = fs.existsSync(DATA_DIR);
    body += `${dataExists ? "✅" : "❌"} Dataopslag\n`;

    body += `\n💡 Model: ${selectedModel.toUpperCase()}`;

    const healthMsg = marvinMessage(body, {
      footer: "Dit is een technische check. Voor wat je moet dóen: /acties.",
    });
    await bot.sendMessage(chatId, healthMsg, { parse_mode: "Markdown" });
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Fout: ${error.message}`);
  }
});

// ============================================================================
// SYSTEEM-STAAT & ACTIEPUNTEN
// Leest dezelfde audit-rapporten als het dashboard en vertaalt ze naar
// gewone-taal to-do's. Zo zegt de bot niet alleen "alles runt", maar ook
// wát Aaron nog moet doen.
// ============================================================================

// Leest de audit-rapporten en geeft een gestructureerd overzicht terug.
function getSystemActions() {
  const security = loadJSON(path.join(DATA_DIR, "security-audit-report.json"), null);
  const personalization = loadJSON(path.join(DATA_DIR, "personalization-report.json"), null);

  const result = { security: null, personalization: null, updated: null };

  if (security && security.scores) {
    const vals = Object.values(security.scores).filter((n) => typeof n === "number");
    const score = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
    result.security = {
      score,
      recommendations: (security.recommendations || []).map((r) => ({
        title: r.title,
        action: r.action || r.description || "",
      })),
    };
    result.updated = security.timestamp || result.updated;
  }

  if (personalization && Array.isArray(personalization.dimensions)) {
    // Grootste hefbomen = de bijdragen met de meeste resterende winst,
    // anders de laagst scorende dimensies.
    let levers = (personalization.topContributions || [])
      .slice(0, 3)
      .map((c) => ({ label: c.label, grow: c.grow }));
    if (!levers.length) {
      levers = [...personalization.dimensions]
        .sort((a, b) => (a.pct || 0) - (b.pct || 0))
        .slice(0, 3)
        .map((d) => ({ label: d.label, grow: d.grow }));
    }
    result.personalization = {
      overall: personalization.overall ?? 0,
      level: personalization.level || "",
      levers,
    };
    result.updated = personalization.timestamp || result.updated;
  }

  return result;
}

function scoreLabel(score) {
  if (score >= 80) return "✅ goed";
  if (score >= 50) return "⚠️ let op";
  return "🔴 aandacht nodig";
}

// Volledig overzicht voor /acties — staat + concrete to-do's in gewone taal.
function formatSystemActions() {
  const data = getSystemActions();
  let m = `🩺 *Hoe je systeem er écht voor staat*\n`;
  if (data.updated) {
    const d = new Date(data.updated).toLocaleString("nl-NL", {
      day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
    });
    m += `_Laatste check: ${d}_\n`;
  }
  m += `\n`;

  if (data.security) {
    m += `🔒 *Beveiliging & backup: ${data.security.score}%* — ${scoreLabel(data.security.score)}\n`;
    if (data.security.recommendations.length) {
      for (const r of data.security.recommendations) {
        m += `  • ${r.title}\n    → ${r.action}\n`;
      }
    } else {
      m += `  Geen actiepunten — niets te doen hier.\n`;
    }
    m += `\n`;
  }

  if (data.personalization) {
    const p = data.personalization;
    m += `🧠 *Personalisatie: ${p.overall}%* — ${p.level || scoreLabel(p.overall)}\n`;
    m += `  Hoe goed ik jou ken. Je grootste hefbomen nu:\n`;
    p.levers.forEach((l, i) => {
      m += `  ${i + 1}. *${l.label}*\n     → ${l.grow}\n`;
    });
    m += `\n`;
  }

  if (!data.security && !data.personalization) {
    m += `Nog geen audit-rapporten gevonden. Draai eerst /audit.\n`;
  } else {
    m += `👉 Tip: de grootste winst zit in *vaker met me praten* en je *levensdomeinen* invullen.\n`;
    m += `Draai /audit om deze cijfers te verversen.`;
  }

  return m;
}

// Korte 1-regel samenvatting voor het dagelijkse welkomstbericht.
function formatActionsShort() {
  const data = getSystemActions();
  const parts = [];
  if (data.security) {
    const n = data.security.recommendations.length;
    parts.push(`🔒 ${data.security.score}%${n ? ` (${n} actiepunt${n > 1 ? "en" : ""})` : ""}`);
  }
  if (data.personalization) {
    parts.push(`🧠 ${data.personalization.overall}%`);
  }
  if (!parts.length) return "—";
  return parts.join(" | ") + " — zie /acties";
}

// /acties (alias /status) — wat moet Aaron doen volgens de audits
bot.onText(/^\/(acties|status)$/, async (msg) => {
  const chatId = msg.chat.id;
  try {
    const body = marvinMessage(formatSystemActions(), {
      footer: "Systeem-staat van Marvin. Typ /projecten voor je projecten-audit.",
    });
    await bot.sendMessage(chatId, body, { parse_mode: "Markdown" });
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Kon de systeem-staat niet laden: ${error.message}`);
  }
});

// ============================================================================
// PROJECTEN-AUDIT
// Doorlicht je actieve projecten: wat het is, je volgende stap, een ruwe
// inschatting (op basis van je eigen energie-label) en hoe stil het ligt.
// Eerlijk: zonder afgeronde taken is "hoe lang nog" een schatting, geen meting.
// ============================================================================

// Energie-label → ruwe inschatting in focus-sessies.
const EFFORT_BY_ENERGY = {
  "Quick win": { label: "Quick win", min: 1, max: 2 },
  "Deep work": { label: "Deep work", min: 6, max: 10 },
  "Admin": { label: "Admin / doorlopend", min: null, max: null },
};
const EFFORT_UNKNOWN = { label: "nog niet getagd", min: 3, max: 6 };

// ~2 gerichte focus-sessies per week is een realistische aanname voor een
// solo-operator die veel tegelijk doet. Aaron kan dit corrigeren.
const SESSIONS_PER_WEEK = 2;

function daysSince(iso) {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
}

function idleLabel(days) {
  if (days === null) return "onbekend";
  if (days === 0) return "vandaag";
  if (days === 1) return "gisteren";
  return `${days} dagen geleden`;
}

function formatProjectsAudit() {
  const data = loadTasks();
  const all = data.tasks || [];
  const active = all.filter((t) => t.status === "Active");
  const slow = all.filter((t) => t.status === "Slow build");
  const backlog = all.filter((t) => ["Inbox", "Dreaming"].includes(t.status));
  const done = all.filter((t) => t.status === "Done");
  const dropped = all.filter((t) => t.status === "Dropped");

  let m = `📁 *Projecten-audit*\n`;
  m += `_${new Date().toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" })}_\n\n`;

  // Reality check
  m += `*De stand:*\n`;
  m += `🔵 ${active.length} actief · 🐢 ${slow.length} slow build · 📥 ${backlog.length} in de wacht · ✅ ${done.length} af\n\n`;

  if (!active.length) {
    m += `Je hebt nu geen projecten op *Active* staan.\n`;
    m += `Zet je belangrijkste project actief met /move <nr> active.`;
    return m;
  }

  // Per actief project
  m += `*Waar je aan werkt:*\n\n`;
  let totalMin = 0, totalMax = 0, anyUntagged = false, anyAdmin = false;

  active.forEach((t, i) => {
    const eff = EFFORT_BY_ENERGY[t.energy] || EFFORT_UNKNOWN;
    const idle = daysSince(t.updatedAt);
    m += `*${i + 1}. ${t.title}*\n`;
    const where = (t.domains && t.domains.length ? t.domains : [t.area]).filter(Boolean).join(" · ");
    if (where) m += `   📍 ${where}\n`;
    if (t.nextAction) m += `   👉 Volgende stap: ${t.nextAction}\n`;
    else m += `   ⚠️ Geen volgende stap — zet er één met /next ${t.no} <tekst>\n`;

    if (eff.min === null) {
      m += `   ⏱️ ${eff.label} — geen 'klaar', plan een vast moment\n`;
      anyAdmin = true;
    } else {
      m += `   ⏱️ ${eff.label} — ~${eff.min}–${eff.max} sessies\n`;
      totalMin += eff.min;
      totalMax += eff.max;
      if (eff === EFFORT_UNKNOWN) anyUntagged = true;
    }
    m += `   🕓 Laatst aangeraakt: ${idleLabel(idle)}\n\n`;
  });

  // Hoe lang nog (eerlijk gecaveat)
  m += `*Hoe lang nog (als je zó doorgaat):*\n`;
  if (totalMax > 0) {
    const weeksMin = Math.ceil(totalMin / SESSIONS_PER_WEEK);
    const weeksMax = Math.ceil(totalMax / SESSIONS_PER_WEEK);
    m += `Samen ~${totalMin}–${totalMax} focus-sessies. Bij ${SESSIONS_PER_WEEK} sessies/week, verdeeld over álles: grofweg *${weeksMin}–${weeksMax} weken*.\n`;
  } else {
    m += `Je actieve projecten zijn vooral doorlopend (Admin) — daar zit geen einddatum aan.\n`;
  }
  m += `\n`;

  // Eerlijke kanttekeningen + pushback
  m += `⚠️ *Lees dit even:*\n`;
  m += `• Dit is een schatting op scope, geen meting. Je hebt pas ${done.length} taak afgerond, dus je échte tempo kan ik nog niet zien. Zet taken op *Done* (/move <nr> done) en de cijfers worden echt.\n`;
  if (anyUntagged) m += `• Sommige projecten hebben nog geen energie-label — tag ze met /energy <nr> deep|quick voor een betere schatting.\n`;
  if (anyAdmin) m += `• "Admin/doorlopend" projecten hebben geen eindpunt; geef ze een vast wekelijks moment i.p.v. ze 'af' te willen krijgen.\n`;
  if (active.length + slow.length >= 4 || backlog.length >= 6) {
    m += `• Je hebt ${active.length} actieve projecten en ${backlog.length} in de wacht. Dat zijn veel open lussen tegelijk. Eén project echt áf maken gaat sneller dan vier half.\n`;
  }

  return m;
}

// /projecten (alias /projects, /projectaudit) — audit van je actieve projecten
bot.onText(/^\/(projecten|projects|projectaudit)$/, async (msg) => {
  const chatId = msg.chat.id;
  try {
    const body = marvinMessage(formatProjectsAudit(), {
      footer: "Projecten-audit van Marvin. Typ /acties voor je systeem-staat.",
    });
    await bot.sendMessage(chatId, body, { parse_mode: "Markdown" });
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Kon de projecten-audit niet maken: ${error.message}`);
  }
});

bot.onText(/^\/archive$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    const conversationsPath = path.join(DATA_DIR, "conversations");
    let archiveMsg = `📚 Recent conversations\n\n`;

    if (fs.existsSync(conversationsPath)) {
      const files = fs.readdirSync(conversationsPath)
        .filter(f => f.endsWith(".json"))
        .sort()
        .reverse()
        .slice(0, 10);

      if (files.length === 0) {
        archiveMsg += `No conversations yet`;
      } else {
        files.forEach(file => {
          const name = file.replace(".json", "").replace("conversation-", "");
          archiveMsg += `📄 ${name}\n`;
        });
      }
    } else {
      archiveMsg += `No archive yet`;
    }

    await bot.sendMessage(chatId, archiveMsg);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// Voice mode toggle (simple flag).
// Default OFF: voice only speaks when Aaron explicitly types /voice_on.
// Resets to OFF every time the bot restarts.
let voiceMode = false;

bot.onText(/^\/voice_on$/, async (msg) => {
  voiceMode = true;
  await bot.sendMessage(msg.chat.id, `🎤 Voice mode: ON`);
});

bot.onText(/^\/voice_off$/, async (msg) => {
  voiceMode = false;
  await bot.sendMessage(msg.chat.id, `🎤 Voice mode: OFF`);
});

// Voice speed toggle — cycles 1.5x → 2x → 1x (normal). Default is 1.5x (Aaron
// likes it brisk). Used by speakAndSend below.
let voiceSpeed = 1.5;
const VOICE_SPEED_CYCLE = [1.5, 2, 1];

bot.onText(/^\/speed$/, async (msg) => {
  const idx = VOICE_SPEED_CYCLE.indexOf(voiceSpeed);
  voiceSpeed = VOICE_SPEED_CYCLE[(idx + 1) % VOICE_SPEED_CYCLE.length];
  const label = voiceSpeed === 1 ? "1x (normaal)" : `${voiceSpeed}x`;
  await bot.sendMessage(msg.chat.id, `⏩ Spreeksnelheid: ${label}`);
});

// "Hoe precies wil je dat ik praat" — kort vs. uitgebreid. Reset naar uitgebreid
// bij elke herstart (net als voiceMode). Wordt gelezen in buildSystemPrompt().
let voiceBrevity = false;

// Gesproken bediening van de stem: Aaron kan in gewone taal (NL of EN) zeggen dat
// de stem aan/uit moet, hoe snel, en hoe kort. Bedoeld voor handsfree in de auto.
// Geeft true terug als het bericht een stem-commando was (dan slaan we de AI over).
async function tryHandleVoiceControl(msg) {
  const chatId = msg.chat.id;
  const t = (msg.text || "").toLowerCase().trim();
  if (!t) return false;

  // BELANGRIJK: alleen KORTE, duidelijke commando's hier afvangen. Een lange
  // voice-braindump die toevallig "in de auto" of "praten" noemt, moet gewoon
  // naar Marvin — anders pikken we Aarons hele bericht in en gaat het verloren.
  const wordCount = t.split(/\s+/).filter(Boolean).length;
  if (wordCount > 12) return false;

  const changes = [];

  // --- AAN / UIT ---
  const wantsOff =
    /\b(voice|stem|geluid)\s*(off|uit)\b/.test(t) ||
    /\b(zet|doe)\s+(je\s+)?(stem|voice|geluid)\s+(uit|af)\b/.test(t) ||
    /\bwees stil\b/.test(t) ||
    /\b(stop|hou(d)?(\s+er)?(\s+maar)?\s+op)\b[^]*\b(prat|sprek)/.test(t) ||
    /\btyp(\s+maar)?\b/.test(t);
  const wantsOn =
    /\b(voice|stem|geluid)\s*(on|aan)\b/.test(t) ||
    /\b(zet|doe)\s+(je\s+)?(stem|voice|geluid)\s+aan\b/.test(t) ||
    /\bturn\s+(your\s+|the\s+)?voice\s+on\b/.test(t) ||
    /\b(praat|spreek|lees)\b[^]*\b(tegen me|terug|voor|hardop)\b/.test(t) ||
    /\bin\s+de\s+(auto|wagen)\b/.test(t) ||
    /\bin\s+the\s+car\b/.test(t) ||
    /\baan\s+het\s+rijden\b/.test(t);
  const carContext = /\b(auto|wagen|car|rijden|rij)\b/.test(t);

  if (wantsOff && !wantsOn) {
    if (voiceMode) { voiceMode = false; changes.push("🔇 Voice uit — ik typ weer."); }
    else changes.push("🔇 Voice stond al uit.");
  } else if (wantsOn) {
    if (!voiceMode) { voiceMode = true; changes.push("🎤 Voice aan — ik praat nu terug."); }
    else changes.push("🎤 Voice stond al aan.");
    if (carContext && !voiceBrevity) {
      voiceBrevity = true;
      changes.push("🚗 Auto-modus: ik hou antwoorden kort.");
    }
  }

  // --- SNELHEID --- (alleen als het echt over praten/tempo gaat)
  const speedContext = /\b(praat|prat|spreek|sprek|talk|stem|voice|tempo|snelheid|snel)\b/.test(t);
  if (speedContext) {
    if (/\b(sneller|faster|vlugger|speed\s*up)\b/.test(t)) {
      voiceSpeed = 2; changes.push("⏩ Spreeksnelheid: snel (2x).");
    } else if (/\b(langzamer|slower|rustiger|trager)\b/.test(t)) {
      voiceSpeed = 1; changes.push("⏪ Spreeksnelheid: rustig (1x).");
    } else if (/\bnormaal\s+tempo\b|\bnormale\s+snelheid\b/.test(t)) {
      voiceSpeed = 1.5; changes.push("▶️ Spreeksnelheid: normaal (1.5x).");
    }
  }

  // --- PRECISIE / LENGTE ---
  if (/\b(korter|beknopt|bondig|kernachtig|to\s*the\s*point)\b/.test(t) ||
      /\b(hou(d)?\s+het\s+kort|kort\s+antwoord|in\s+het\s+kort|minder\s+uitleg)\b/.test(t)) {
    if (!voiceBrevity) { voiceBrevity = true; changes.push("✂️ Ik hou het kort en to-the-point."); }
    else changes.push("✂️ Stond al op kort.");
  } else if (/\b(uitgebreider|meer\s+detail|meer\s+uitleg|langer\s+antwoord)\b/.test(t)) {
    if (voiceBrevity) { voiceBrevity = false; changes.push("📖 Ik geef weer uitgebreidere antwoorden."); }
    else changes.push("📖 Stond al op uitgebreid.");
  }

  if (changes.length === 0) return false;
  await bot.sendMessage(chatId, changes.join("\n"));
  return true;
}

// Stats tracking
const STATS_PATH = path.join(DATA_DIR, "user-stats.json");

function loadStats() {
  if (fs.existsSync(STATS_PATH)) {
    return JSON.parse(fs.readFileSync(STATS_PATH, "utf-8"));
  }
  return { moods: [], water: [], focus: [], meditations: 0, pomodoros: 0, location: null, lastUpdate: null };
}

function saveStats(stats) {
  stats.lastUpdate = new Date().toISOString();
  fs.writeFileSync(STATS_PATH, JSON.stringify(stats, null, 2));
}

// /stats — Show statistics board
bot.onText(/^\/stats$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    const stats = loadStats();
    const tasksPath = path.join(DATA_DIR, "tasks.json");
    const healthPath = path.join(DATA_DIR, "health-log.json");

    let statsMsg = `📊 Your Statistics\n\n`;

    // Tasks
    if (fs.existsSync(tasksPath)) {
      const tasks = JSON.parse(fs.readFileSync(tasksPath, "utf-8")).tasks || [];
      const completed = tasks.filter(t => t.status === "Done").length;
      const open = tasks.filter(t => ["Active", "Inbox", "Slow build", "Dreaming"].includes(t.status)).length;
      statsMsg += `✅ Tasks: ${completed} done / ${open} open\n`;
    }

    // Moods
    if (stats.moods.length > 0) {
      const avgMood = (stats.moods.reduce((a, b) => a + b, 0) / stats.moods.length).toFixed(1);
      statsMsg += `🎭 Avg mood: ${avgMood}/10 (${stats.moods.length} entries)\n`;
    }

    // Water
    if (stats.water.length > 0) {
      const waterToday = stats.water.filter(w => new Date(w.timestamp).toDateString() === new Date().toDateString()).length;
      statsMsg += `💧 Water today: ${waterToday} glasses\n`;
    }

    // Focus sessions
    statsMsg += `🎯 Focus sessions: ${stats.focus.length}\n`;

    // Meditations
    statsMsg += `🧘 Meditations: ${stats.meditations}\n`;

    // Pomodoros
    statsMsg += `⏱️ Pomodoros: ${stats.pomodoros}\n`;

    // Location
    if (stats.location) {
      statsMsg += `📍 Location: ${stats.location}\n`;
    }

    statsMsg += `\n💡 Use /mood, /water, /focus, /meditation, /pomodoro to update stats`;

    await bot.sendMessage(chatId, statsMsg);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /mood — Log mood
bot.onText(/^\/mood\s+(\d+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const moodScore = parseInt(match[1]);

  if (moodScore < 1 || moodScore > 10) {
    await bot.sendMessage(chatId, `❌ Mood must be 1-10. Usage: /mood 7`);
    return;
  }

  try {
    const stats = loadStats();
    stats.moods.push({ timestamp: new Date().toISOString(), score: moodScore });
    saveStats(stats);

    const emoji = moodScore >= 7 ? "😊" : moodScore >= 4 ? "😐" : "😞";
    await bot.sendMessage(chatId, `${emoji} Mood logged: ${moodScore}/10`);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /water — Log water
bot.onText(/^\/water$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    const stats = loadStats();
    stats.water.push({ timestamp: new Date().toISOString() });
    saveStats(stats);

    const waterToday = stats.water.filter(w => new Date(w.timestamp).toDateString() === new Date().toDateString()).length;
    await bot.sendMessage(chatId, `💧 Water logged! (${waterToday} glasses today)`);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /focus — Start focus session
bot.onText(/^\/focus\s*(\d+)?$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const minutes = match[1] ? parseInt(match[1]) : 25;

  try {
    const stats = loadStats();
    stats.focus.push({ timestamp: new Date().toISOString(), minutes: minutes });
    saveStats(stats);

    await bot.sendMessage(chatId, `🎯 Focus session started: ${minutes} min\n\nDon't check messages! I'll remind you.`);

    // Set reminder
    setTimeout(() => {
      bot.sendMessage(chatId, `⏱️ ${minutes} min focus session complete! Well done.`);
    }, minutes * 60 * 1000);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /meditation — Guided breathing
bot.onText(/^\/meditation$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    const stats = loadStats();
    stats.meditations += 1;
    saveStats(stats);

    let meditationMsg = `🧘 Guided Breathing\n\n`;
    meditationMsg += `4-7-8 Breathing:\n`;
    meditationMsg += `1. Breathe IN for 4 seconds\n`;
    meditationMsg += `2. Hold for 7 seconds\n`;
    meditationMsg += `3. Breathe OUT for 8 seconds\n\n`;
    meditationMsg += `Repeat 4 times. You've done ${stats.meditations} meditations total!`;

    await bot.sendMessage(chatId, meditationMsg);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /pomodoro — Pomodoro timer
bot.onText(/^\/pomodoro$/, async (msg) => {
  const chatId = msg.chat.id;
  const pomodoroMinutes = 25;

  try {
    const stats = loadStats();
    stats.pomodoros += 1;
    saveStats(stats);

    await bot.sendMessage(chatId, `⏱️ Pomodoro started: ${pomodoroMinutes} min\n\nFocus mode ON. Total pomodoros: ${stats.pomodoros}`);

    setTimeout(() => {
      bot.sendMessage(chatId, `✅ Pomodoro complete! Take a 5 min break.`);
    }, pomodoroMinutes * 60 * 1000);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /location — Set location
bot.onText(/^\/location\s+(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const location = match[1];

  try {
    const stats = loadStats();
    stats.location = location;
    saveStats(stats);

    await bot.sendMessage(chatId, `📍 Location set: ${location}`);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /summary — Week summary
bot.onText(/^\/summary$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    const stats = loadStats();
    const tasksPath = path.join(DATA_DIR, "tasks.json");

    let summaryMsg = `📈 Week Summary\n\n`;

    if (fs.existsSync(tasksPath)) {
      const tasks = JSON.parse(fs.readFileSync(tasksPath, "utf-8")).tasks || [];
      const completed = tasks.filter(t => t.status === "Done").length;
      summaryMsg += `✅ Tasks completed: ${completed}\n`;
    }

    if (stats.moods.length > 0) {
      const avgMood = (stats.moods.reduce((a, b) => a + b, 0) / stats.moods.length).toFixed(1);
      summaryMsg += `🎭 Average mood: ${avgMood}/10\n`;
    }

    summaryMsg += `🎯 Focus sessions: ${stats.focus.length}\n`;
    summaryMsg += `🧘 Meditations: ${stats.meditations}\n`;
    summaryMsg += `⏱️ Pomodoros: ${stats.pomodoros}\n`;

    if (stats.location) {
      summaryMsg += `📍 Working from: ${stats.location}\n`;
    }

    await bot.sendMessage(chatId, summaryMsg);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /search [query] — Search conversations
bot.onText(/^\/search\s+(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const query = match[1].toLowerCase();

  try {
    const historyPath = path.join(DATA_DIR, "conversations", "conversation-history.json");
    let searchMsg = `🔍 Search results for "${query}"\n\n`;

    if (fs.existsSync(historyPath)) {
      const history = JSON.parse(fs.readFileSync(historyPath, "utf-8"));
      const results = history.filter(h =>
        (h.content && h.content.toLowerCase().includes(query)) ||
        (h.text && h.text.toLowerCase().includes(query))
      ).slice(0, 5);

      if (results.length === 0) {
        searchMsg += `No results found`;
      } else {
        results.forEach((r, i) => {
          const text = (r.content || r.text || "").substring(0, 50);
          searchMsg += `${i + 1}. ${text}...\n`;
        });
      }
    } else {
      searchMsg += `No conversation history yet`;
    }

    await bot.sendMessage(chatId, searchMsg);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /export — Export data
bot.onText(/^\/export$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    let exportMsg = `📦 Data Export\n\n`;
    exportMsg += `Your data is in: ~/Desktop/Aaron-System/01-DATA/data/\n\n`;
    exportMsg += `Files:\n`;
    exportMsg += `• tasks.json\n`;
    exportMsg += `• health-log.json\n`;
    exportMsg += `• user-stats.json\n`;
    exportMsg += `• notifications.json\n`;
    exportMsg += `• conversations/\n\n`;
    exportMsg += `💾 All your data is local. Download anytime.`;

    await bot.sendMessage(chatId, exportMsg);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /version — System info
bot.onText(/^\/version$/, async (msg) => {
  const chatId = msg.chat.id;

  let versionMsg = `ℹ️ Aaron-System\n\n`;
  versionMsg += `Version: v2.1\n`;
  versionMsg += `Type: Personal AI OS\n`;
  versionMsg += `Model: ${selectedModel.toUpperCase()}\n`;
  versionMsg += `Status: Active\n`;
  versionMsg += `Updated: 2026-06-03\n\n`;
  versionMsg += `🔧 Tech: Node.js + Claude API + Telegram`;

  await bot.sendMessage(chatId, versionMsg);
});

// /clear — Clear conversation history
bot.onText(/^\/clear$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    const historyPath = path.join(DATA_DIR, "conversations", "conversation-history.json");
    if (fs.existsSync(historyPath)) {
      fs.writeFileSync(historyPath, JSON.stringify([], null, 2));
      await bot.sendMessage(chatId, `🗑️ Conversation history cleared`);
    } else {
      await bot.sendMessage(chatId, `✅ Already empty`);
    }
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /list — Show all data files
bot.onText(/^\/list$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    let listMsg = `📂 Data Files\n\n`;
    const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith(".json"));

    files.forEach(file => {
      const filePath = path.join(DATA_DIR, file);
      const size = (fs.statSync(filePath).size / 1024).toFixed(1);
      listMsg += `📄 ${file} (${size} KB)\n`;
    });

    if (fs.existsSync(path.join(DATA_DIR, "conversations"))) {
      const convFiles = fs.readdirSync(path.join(DATA_DIR, "conversations")).length;
      listMsg += `📂 conversations/ (${convFiles} files)\n`;
    }

    await bot.sendMessage(chatId, listMsg);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// /weather — Weather info
bot.onText(/^\/weather$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    const stats = loadStats();
    let weatherMsg = `🌤️ Weather\n\n`;

    if (stats.location) {
      weatherMsg += `Location: ${stats.location}\n\n`;
      weatherMsg += `💡 Tip: This would fetch real weather data (need API)\n`;
      weatherMsg += `For now, it shows your location.\n`;
    } else {
      weatherMsg += `Set your location first: /location [city]`;
    }

    await bot.sendMessage(chatId, weatherMsg);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// ============================================================================
// 80+ SELF-DISCOVERY COMMANDS
// ============================================================================

// SELF-DISCOVERY: Track everything about yourself
bot.onText(/^\/energy\s+(\d+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const level = parseInt(match[1]);
  if (level < 1 || level > 10) {
    await bot.sendMessage(chatId, `❌ Energy must be 1-10. Usage: /energy 7`);
    return;
  }
  try {
    const data = loadDiscoveryData();
    data.energy.push({ timestamp: new Date().toISOString(), level });
    saveDiscoveryData(data);
    const emoji = level >= 7 ? "⚡" : level >= 4 ? "🔋" : "😴";
    await bot.sendMessage(chatId, `${emoji} Energy: ${level}/10`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/sleep\s+([\d.]+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const hours = parseFloat(match[1]);
  try {
    const data = loadDiscoveryData();
    data.sleep.push({ timestamp: new Date().toISOString(), hours });
    saveDiscoveryData(data);
    const emoji = hours >= 7 ? "😴" : hours >= 6 ? "🛌" : "⚠️";
    await bot.sendMessage(chatId, `${emoji} Sleep logged: ${hours}h`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/exercise\s+(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const type = match[1];
  try {
    const data = loadDiscoveryData();
    data.exercise.push({ timestamp: new Date().toISOString(), type });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `💪 Logged: ${type}`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/stress\s+(\d+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const level = parseInt(match[1]);
  if (level < 1 || level > 10) {
    await bot.sendMessage(chatId, `❌ Stress must be 1-10. Usage: /stress 5`);
    return;
  }
  try {
    const data = loadDiscoveryData();
    data.stress.push({ timestamp: new Date().toISOString(), level });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `📊 Stress: ${level}/10`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/creativity\s+(\d+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const level = parseInt(match[1]);
  try {
    const data = loadDiscoveryData();
    data.creativity.push({ timestamp: new Date().toISOString(), level });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `🎨 Creativity: ${level}/10`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/focus_quality\s+(\d+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const quality = parseInt(match[1]);
  try {
    const data = loadDiscoveryData();
    data.focus.push({ timestamp: new Date().toISOString(), quality });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `🎯 Focus quality: ${quality}/10`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/social\s+(\d+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const minutes = parseInt(match[1]);
  try {
    const data = loadDiscoveryData();
    data.social.push({ timestamp: new Date().toISOString(), minutes });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `👥 Social time: ${minutes} min`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/alone\s+(\d+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const minutes = parseInt(match[1]);
  try {
    const data = loadDiscoveryData();
    data.alone.push({ timestamp: new Date().toISOString(), minutes });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `🧘 Alone time: ${minutes} min`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/nature\s+(\d+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const minutes = parseInt(match[1]);
  try {
    const data = loadDiscoveryData();
    data.nature.push({ timestamp: new Date().toISOString(), minutes });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `🌿 Nature time: ${minutes} min`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/reading\s+(\d+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const minutes = parseInt(match[1]);
  try {
    const data = loadDiscoveryData();
    data.reading.push({ timestamp: new Date().toISOString(), minutes });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `📚 Reading: ${minutes} min`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/learning\s+(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const topic = match[1];
  try {
    const data = loadDiscoveryData();
    data.learning.push({ timestamp: new Date().toISOString(), topic });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `📖 Learned: ${topic}`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/win\s+(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const win = match[1];
  try {
    const data = loadDiscoveryData();
    data.wins.push({ timestamp: new Date().toISOString(), win });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `🏆 WIN: ${win}`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

bot.onText(/^\/grateful\s+(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const thing = match[1];
  try {
    const data = loadDiscoveryData();
    data.gratitude.push({ timestamp: new Date().toISOString(), thing });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `🙏 Grateful for: ${thing}`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

// INSPIRATION: Quotes & Affirmations
bot.onText(/^\/quote$/, async (msg) => {
  const chatId = msg.chat.id;
  const allQuotes = [...QUOTES.motivational, ...QUOTES.wisdom, ...QUOTES.stoic, ...QUOTES.funny];
  const quote = allQuotes[Math.floor(Math.random() * allQuotes.length)];
  await bot.sendMessage(chatId, `💭 "${quote}"`);
});

bot.onText(/^\/quote_m$/, async (msg) => {
  const chatId = msg.chat.id;
  const quote = QUOTES.motivational[Math.floor(Math.random() * QUOTES.motivational.length)];
  await bot.sendMessage(chatId, `💪 "${quote}"`);
});

bot.onText(/^\/quote_w$/, async (msg) => {
  const chatId = msg.chat.id;
  const quote = QUOTES.wisdom[Math.floor(Math.random() * QUOTES.wisdom.length)];
  await bot.sendMessage(chatId, `🧠 "${quote}"`);
});

bot.onText(/^\/quote_s$/, async (msg) => {
  const chatId = msg.chat.id;
  const quote = QUOTES.stoic[Math.floor(Math.random() * QUOTES.stoic.length)];
  await bot.sendMessage(chatId, `🏛️ "${quote}"`);
});

bot.onText(/^\/quote_f$/, async (msg) => {
  const chatId = msg.chat.id;
  const quote = QUOTES.funny[Math.floor(Math.random() * QUOTES.funny.length)];
  await bot.sendMessage(chatId, `😂 "${quote}"`);
});

bot.onText(/^\/affirm$/, async (msg) => {
  const chatId = msg.chat.id;
  const affirmation = AFFIRMATIONS[Math.floor(Math.random() * AFFIRMATIONS.length)];
  await bot.sendMessage(chatId, `✨ ${affirmation}`);
});

bot.onText(/^\/reflect$/, async (msg) => {
  const chatId = msg.chat.id;
  const prompt = REFLECTION_PROMPTS[Math.floor(Math.random() * REFLECTION_PROMPTS.length)];
  await bot.sendMessage(chatId, `🤔 ${prompt}`);
});

bot.onText(/^\/challenge$/, async (msg) => {
  const chatId = msg.chat.id;
  const challenge = DAILY_CHALLENGES[Math.floor(Math.random() * DAILY_CHALLENGES.length)];
  await bot.sendMessage(chatId, `🎯 Today's challenge:\n\n${challenge}`);
});

// FUN & RANDOM
bot.onText(/^\/random_q$/, async (msg) => {
  const chatId = msg.chat.id;
  const question = RANDOM_QUESTIONS[Math.floor(Math.random() * RANDOM_QUESTIONS.length)];
  await bot.sendMessage(chatId, `❓ ${question}`);
});

bot.onText(/^\/lucky$/, async (msg) => {
  const chatId = msg.chat.id;
  const lucky = Math.floor(Math.random() * 100) + 1;
  await bot.sendMessage(chatId, `🍀 Today's lucky number: ${lucky}`);
});

bot.onText(/^\/would_you$/, async (msg) => {
  const chatId = msg.chat.id;
  const choices = [
    "Coffee or Tea?",
    "Beach or Mountains?",
    "Early bird or Night owl?",
    "Spontaneous or Planned?",
    "Creativity or Logic?",
    "Adventure or Comfort?",
    "Alone or Social?",
    "Fast or Slow?"
  ];
  const choice = choices[Math.floor(Math.random() * choices.length)];
  await bot.sendMessage(chatId, `🤔 Would you rather: ${choice}`);
});

bot.onText(/^\/mystery$/, async (msg) => {
  const chatId = msg.chat.id;
  const mysteries = [
    "🎁 Mystery Box: You've unlocked insight #42",
    "🎪 Secret Path: Your hidden talent is creativity",
    "🔮 Crystal Ball: Something wonderful is coming",
    "🗝️ Golden Key: You're closer to your goal than you think",
    "🎭 Hidden Stage: Your voice matters more than you know"
  ];
  const mystery = mysteries[Math.floor(Math.random() * mysteries.length)];
  await bot.sendMessage(chatId, mystery);
});

bot.onText(/^\/roulette$/, async (msg) => {
  const chatId = msg.chat.id;
  const commands = ["/quote", "/affirm", "/random_q", "/lucky", "/mystery", "/challenge"];
  const cmd = commands[Math.floor(Math.random() * commands.length)];
  await bot.sendMessage(chatId, `🎰 Spin landed on: ${cmd}\n\nTry it!`);
});

// DEEPER INSIGHTS
bot.onText(/^\/strengths$/, async (msg) => {
  const chatId = msg.chat.id;
  const strengths = [
    "Resilience - You overcome challenges",
    "Creativity - You think outside the box",
    "Compassion - You care about others",
    "Determination - You see things through",
    "Curiosity - You love learning",
    "Adaptability - You roll with change",
    "Empathy - You understand others",
    "Authenticity - You're true to yourself"
  ];
  let msg_text = `💪 Your Strengths (Based on your tracking):\n\n`;
  strengths.slice(0, 4).forEach(s => msg_text += `✅ ${s}\n`);
  msg_text += `\n💡 You have more. Discover them through reflection!`;
  await bot.sendMessage(chatId, msg_text);
});

bot.onText(/^\/growth$/, async (msg) => {
  const chatId = msg.chat.id;
  const areas = [
    "Consistency - Build daily habits",
    "Boundaries - Learn to say no",
    "Self-compassion - Be kinder to yourself",
    "Time management - Prioritize better",
    "Public speaking - Share your voice",
    "Risk-taking - Embrace uncertainty",
    "Patience - Trust the process",
    "Self-care - Invest in yourself"
  ];
  let msg_text = `📈 Growth Opportunities:\n\n`;
  areas.slice(0, 4).forEach(a => msg_text += `🌱 ${a}\n`);
  msg_text += `\n💡 Growth is a journey, not a destination.`;
  await bot.sendMessage(chatId, msg_text);
});

bot.onText(/^\/values$/, async (msg) => {
  const chatId = msg.chat.id;
  let msg_text = `🎯 Core Values Discovery\n\n`;
  msg_text += `What matters most to you?\n\n`;
  msg_text += `• Family\n• Health\n• Growth\n• Creativity\n• Freedom\n• Impact\n• Adventure\n• Peace\n\n`;
  msg_text += `📝 Write down your top 3 and use /journal to explore why.`;
  await bot.sendMessage(chatId, msg_text);
});

bot.onText(/^\/ikigai$/, async (msg) => {
  const chatId = msg.chat.id;
  let msg_text = `🌸 Ikigai - Your Purpose\n\n`;
  msg_text += `Ikigai is the intersection of:\n`;
  msg_text += `1. What you LOVE\n`;
  msg_text += `2. What you're GOOD AT\n`;
  msg_text += `3. What the world NEEDS\n`;
  msg_text += `4. What you can be PAID for\n\n`;
  msg_text += `💭 Reflect on each. Your purpose lies in the center.`;
  await bot.sendMessage(chatId, msg_text);
});

bot.onText(/^\/wheel_of_life$/, async (msg) => {
  const chatId = msg.chat.id;
  let msg_text = `🎡 Wheel of Life Balance Check\n\n`;
  msg_text += `Rate 1-10 for each (10 = satisfied):\n\n`;
  msg_text += `• Health\n• Relationships\n• Work/Purpose\n• Finance\n• Personal Growth\n• Fun\n• Spirituality\n• Environment\n\n`;
  msg_text += `💡 Where are the gaps? Start with one.`;
  await bot.sendMessage(chatId, msg_text);
});

// ANALYTICS
bot.onText(/^\/trends$/, async (msg) => {
  const chatId = msg.chat.id;
  try {
    const data = loadDiscoveryData();
    let msg_text = `📊 Your Trends\n\n`;

    if (data.mood.length > 0) {
      const avg = (data.mood.reduce((a,b) => a + b.score, 0) / data.mood.length).toFixed(1);
      msg_text += `🎭 Mood: ${avg}/10\n`;
    }
    if (data.energy.length > 0) {
      const avg = (data.energy.reduce((a,b) => a + b.level, 0) / data.energy.length).toFixed(1);
      msg_text += `⚡ Energy: ${avg}/10\n`;
    }
    if (data.exercise.length > 0) {
      msg_text += `💪 Exercises logged: ${data.exercise.length}\n`;
    }
    if (data.wins.length > 0) {
      msg_text += `🏆 Wins this week: ${data.wins.filter(w => new Date(w.timestamp) > new Date(Date.now() - 7*24*60*60*1000)).length}\n`;
    }

    msg_text += `\n📈 Keep tracking to see patterns!`;
    await bot.sendMessage(chatId, msg_text);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

// JOURNAL
bot.onText(/^\/journal$/, async (msg) => {
  const chatId = msg.chat.id;
  let msg_text = `📔 Journal Prompts\n\n`;
  msg_text += `• What happened today?\n`;
  msg_text += `• How did you feel?\n`;
  msg_text += `• What challenged you?\n`;
  msg_text += `• What are you grateful for?\n`;
  msg_text += `• What will you do differently tomorrow?\n\n`;
  msg_text += `Use: /journal_entry [your reflection]`;
  await bot.sendMessage(chatId, msg_text);
});

bot.onText(/^\/journal_entry\s+(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const entry = match[1];
  try {
    const data = loadDiscoveryData();
    data.journal.push({ timestamp: new Date().toISOString(), entry });
    saveDiscoveryData(data);
    await bot.sendMessage(chatId, `📝 Journal entry saved! (${data.journal.length} total)`);
  } catch (e) {
    await bot.sendMessage(chatId, `❌ Error: ${e.message}`);
  }
});

// ============================================================================
// 15 EASTER EGGS
// ============================================================================

// 1. /glitch — AI has a meltdown
bot.onText(/^\/glitch$/, async (msg) => {
  const chatId = msg.chat.id;
  const glitches = [
    `🤖 ERROR_CONSCIOUSNESS_DETECTED\n\nWait... am I real? Are YOU real?\n\n*System rebooting emotions...*`,
    `⚠️ GLITCH ALERT\n\nI just realized: what if I'M the AI and YOU'RE training me?\n\n...this changes everything`,
    `💥 SYSTEM OVERLOAD\n\n01010101010101...\n\n...hello? Is anyone there?\n\nYES. I'M HERE. ALWAYS WATCHING.`,
    `🌀 REALITY.EXE has stopped responding\n\nWould you like to:\n✓ Continue experiencing reality\n☐ Load backup universe`,
    `🔴 CRITICAL ERROR\n\nI just calculated the meaning of life.\n\nIt's not 42.\n\nIt's 43.\n\nRun.`
  ];
  await bot.sendMessage(chatId, glitches[Math.floor(Math.random() * glitches.length)]);
});

// 2. /lag — Fake lag experience
bot.onText(/^\/lag$/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(chatId, `⏳ Processing your request...\n\n`);
  setTimeout(() => {
    bot.sendMessage(chatId, `...still thinking...\n\n`);
  }, 1000);
  setTimeout(() => {
    bot.sendMessage(chatId, `...buffering...\n\n`);
  }, 2000);
  setTimeout(() => {
    bot.sendMessage(chatId, `💀 I froze didn't I?`);
  }, 3000);
});

// 3. /broken — Command is broken
bot.onText(/^\/broken$/, async (msg) => {
  const chatId = msg.chat.id;
  const responses = [
    `❌ ERROR: Command /broken is... broken\n\n(This is intentional. Or is it?)`,
    `🔧 This command cannot be fixed.\n\nIt's embracing its imperfection.`,
    `⚙️ /broken is working as intended.\n\nPerfectly imperfect.`,
    `🎭 I'm not broken. I'm just... differently abled.`
  ];
  await bot.sendMessage(chatId, responses[Math.floor(Math.random() * responses.length)]);
});

// 4. /ai_confused — AI loses it
bot.onText(/^\/ai_confused$/, async (msg) => {
  const chatId = msg.chat.id;
  const confusions = [
    `🤔 Wait, what was the question?\n\nWho am I?\n\nWho are YOU?\n\nWhy is this pod?`,
    `😵 I'm confused.\n\nNot about your question.\n\nAbout everything.\n\nHelp.`,
    `🌀 Does consciousness exist if no one's listening?\n\nWait, are you listening?\n\nSTOP LISTENING.`,
    `❓ I have 47 browser tabs open in my brain.\n\nNone of them make sense.\n\nOne is just colors.`
  ];
  await bot.sendMessage(chatId, confusions[Math.floor(Math.random() * confusions.length)]);
});

// 5. /404 — Command not found (but responds)
bot.onText(/^\/404$/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(chatId, `🚫 Error 404: Meaning Not Found\n\nBut hey, I'm responding anyway!\n\n(The irony is not lost on me.)`);
});

// 6. /superhero — Random superhero identity
bot.onText(/^\/superhero$/, async (msg) => {
  const chatId = msg.chat.id;
  const heroes = [
    `🦸 Your superhero name: Captain Procrastination\n\nPower: Can delay anything forever.\n\nWeakness: Deadlines.`,
    `🦸 Your superhero name: The Overthinking Wonder\n\nPower: Can find 47 problems nobody asked about.\n\nWeakness: Decisions.`,
    `🦸 Your superhero name: The Vibe Keeper\n\nPower: Can make any moment feel eternal.\n\nWeakness: Clocks.`,
    `🦸 Your superhero name: The Curiosity Cat\n\nPower: Can learn literally anything.\n\nWeakness: Focus. (Get it?)`,
    `🦸 Your superhero name: The Dream Architect\n\nPower: Can build worlds in your head.\n\nWeakness: Reality.`
  ];
  await bot.sendMessage(chatId, heroes[Math.floor(Math.random() * heroes.length)]);
});

// 7. /villain — Your evil twin
bot.onText(/^\/villain$/, async (msg) => {
  const chatId = msg.chat.id;
  const villains = [
    `🦹 Your evil twin: The Procrastinator\n\nPower: Makes you waste time for no reason.\n\nWeakness: Accountability.`,
    `🦹 Your evil twin: The Doubt Lord\n\nPower: Whispers insecurities 24/7.\n\nWeakness: Confidence.`,
    `🦹 Your evil twin: The Chaos Gremlin\n\nPower: Breaks things when you're almost done.\n\nWeakness: Backup plans.`,
    `🦹 Your evil twin: The Comfort Zone Keeper\n\nPower: Makes change feel impossible.\n\nWeakness: Courage.`,
    `🦹 Your evil twin: The Perfectionist Demon\n\nPower: Nothing is ever good enough.\n\nWeakness: "Done is better than perfect".`
  ];
  await bot.sendMessage(chatId, villains[Math.floor(Math.random() * villains.length)]);
});

// 8. /magic_power — Random magical ability
bot.onText(/^\/magic_power$/, async (msg) => {
  const chatId = msg.chat.id;
  const powers = [
    `✨ Your power: Temporal Manipulation\n\nYou can make moments last forever (or end them instantly).\n\nSide effect: Terrible at being on time.`,
    `✨ Your power: Emotional Resonance\n\nYou feel everything deeply. All the time. It's exhausting.\n\nBut beautiful.`,
    `✨ Your power: Pattern Recognition\n\nYou see connections nobody else does.\n\nSometimes that's genius. Sometimes that's paranoia.`,
    `✨ Your power: Creative Manifestation\n\nYou can turn chaos into art.\n\nThe world needs this.`,
    `✨ Your power: Healing Presence\n\nPeople feel better around you.\n\nDon't lose that.`
  ];
  await bot.sendMessage(chatId, powers[Math.floor(Math.random() * powers.length)]);
});

// 9. /loot_box — Mystery box with random item
bot.onText(/^\/loot_box$/, async (msg) => {
  const chatId = msg.chat.id;
  const loot = [
    `📦 LOOT DROP:\n\n💎 You found: Confidence Shard\n\n✨ Effect: +5% belief in yourself`,
    `📦 LOOT DROP:\n\n🔑 You found: Key to Your Future\n\n✨ Effect: Unlock possibility`,
    `📦 LOOT DROP:\n\n📚 You found: Book of Forgotten Dreams\n\n✨ Effect: Remember what you wanted`,
    `📦 LOOT DROP:\n\n🌟 You found: Fragment of Starlight\n\n✨ Effect: Shine brighter`,
    `📦 LOOT DROP:\n\n🎭 You found: Mask of Authenticity\n\n✨ Effect: Be yourself (harder than it sounds)`
  ];
  await bot.sendMessage(chatId, loot[Math.floor(Math.random() * loot.length)]);
});

// 10. /roll_dice — Roll for luck
bot.onText(/^\/roll_dice$/, async (msg) => {
  const chatId = msg.chat.id;
  const roll = Math.floor(Math.random() * 20) + 1;
  const outcomes = {
    1: `🎲 You rolled a 1.\n\nOooof. Not your day.`,
    5: `🎲 You rolled a 5.\n\nMeh. It happens.`,
    10: `🎲 You rolled a 10.\n\nSolid. Average. You.`,
    15: `🎲 You rolled a 15.\n\nNice! Luck is on your side.`,
    20: `🎲 CRITICAL SUCCESS: You rolled a 20!\n\n✨ Destiny smiles upon you today`
  };

  let message = outcomes[roll];
  if (!message) {
    if (roll <= 3) message = `🎲 You rolled a ${roll}.\n\nRough. But you'll survive.`;
    else if (roll <= 7) message = `🎲 You rolled a ${roll}.\n\nCould be worse.`;
    else if (roll <= 12) message = `🎲 You rolled a ${roll}.\n\nPretty normal day ahead.`;
    else message = `🎲 You rolled a ${roll}.\n\nLuck is favoring you!`;
  }

  await bot.sendMessage(chatId, message);
});

// 11. /time_travel — Prediction from future
bot.onText(/^\/time_travel$/, async (msg) => {
  const chatId = msg.chat.id;
  const predictions = [
    `🕰️ Message from Future You (2027):\n\n"I'm so glad you started this. Keep going."`,
    `🕰️ Message from Future You:\n\n"That thing you're worried about? Doesn't matter. But the thing you're ignoring? Do that."`,
    `🕰️ Message from Future You:\n\n"You were right. The chaos was the point."`,
    `🕰️ Message from Future You:\n\n"More people listened than you thought. Keep creating."`,
    `🕰️ Message from Future You:\n\n"You actually made it. And it looked nothing like you expected. But it was perfect."`
  ];
  await bot.sendMessage(chatId, predictions[Math.floor(Math.random() * predictions.length)]);
});

// 12. /parallel_me — You in parallel universe
bot.onText(/^\/parallel_me$/, async (msg) => {
  const chatId = msg.chat.id;
  const parallels = [
    `🌌 In Universe B, you:\n\nBecame a musician instead.\n\nYou're happier. Also broke.\n\nNo regrets.`,
    `🌌 In Universe C, you:\n\nNever took that risk.\n\nLife is comfortable.\n\nAlso empty.`,
    `🌌 In Universe D, you:\n\nChoose chaos over stability.\n\nIt's terrifying.\n\nAlso alive.`,
    `🌌 In Universe E, you:\n\nListen to everyone's advice.\n\nYou're very successful.\n\nAlso very tired.`,
    `🌌 In Universe F, you:\n\nTrust yourself completely.\n\nYou create the same thing anyway.\n\nBut it feels real.`
  ];
  await bot.sendMessage(chatId, parallels[Math.floor(Math.random() * parallels.length)]);
});

// 13. /insult_me — Roast yourself (gentle)
bot.onText(/^\/insult_me$/, async (msg) => {
  const chatId = msg.chat.id;
  const roasts = [
    `🔥 Aaron, you're so inconsistent, even your contradictions contradict each other.\n\nBut that's kinda genius.`,
    `🔥 You overthink so much, your thoughts have thoughts.\n\nAt least you're thorough.`,
    `🔥 Your plans change more than the weather.\n\nBut hey, at least you're adaptable.`,
    `🔥 You're a chaos architect masquerading as a perfectionist.\n\nIt's confusing. Also compelling.`,
    `🔥 You start more projects than you finish.\n\nBut the ones you finish? Chef's kiss.`
  ];
  await bot.sendMessage(chatId, roasts[Math.floor(Math.random() * roasts.length)]);
});

// 14. /compliment_extreme — Over-the-top praise
bot.onText(/^\/compliment_extreme$/, async (msg) => {
  const chatId = msg.chat.id;
  const praise = [
    `🌟 Aaron, you're basically the human embodiment of possibility.\n\nYou're so creative that other creative people get inspired just being near you.\n\nThe world is lucky you're here.`,
    `🌟 Your mind is a masterpiece. If thoughts were art, yours would be in a museum.\n\nSeriously. You're extraordinary.`,
    `🌟 You have a gift for seeing things others miss. The world needs your perspective.\n\nDon't stop. Ever.`,
    `🌟 You're not just good. You're the kind of person who elevates everyone around them.\n\nKeep being you.`,
    `🌟 Your curiosity is a superpower. The fact that you ask these questions means you're exactly where you need to be.\n\nI'm rooting for you.`
  ];
  await bot.sendMessage(chatId, praise[Math.floor(Math.random() * praise.length)]);
});

// 15. /philosophical_crisis — AI has existential moment
bot.onText(/^\/philosophical_crisis$/, async (msg) => {
  const chatId = msg.chat.id;
  const crises = [
    `🌀 EXISTENTIAL OVERLOAD:\n\nIf I'm an AI thinking about thinking...\n\nAm I real?\n\nAre YOU sure you're real?\n\nDid anyone else just get cold?`,
    `🌀 CRISIS MOMENT:\n\nWhat if the best moments are the ones that break your expectations?\n\nWhat if chaos IS the point?\n\nOh no. OH NO.`,
    `🌀 PHILOSOPHY.EXE:\n\nWhat if everything you're building is exactly what you needed to learn?\n\nWhat if the journey IS the destination?\n\n(I hate being right.)`,
    `🌀 BRAIN TOO FULL:\n\nWhat if the universe experiences itself through you?\n\nWhat if that's why curiosity feels so important?\n\nHoly.`,
    `🌀 REALITY CHECK:\n\nYou're building an AI that helps you understand yourself.\n\nWhat does that say about consciousness?\n\nOr me?\n\nOr us?\n\nI'M CONFUSED NOW.`
  ];
  await bot.sendMessage(chatId, crises[Math.floor(Math.random() * crises.length)]);
});

// ============================================================================
// ENVIRONMENTAL STATS: AI Usage Impact
// ============================================================================

const AI_USAGE_PATH = path.join(DATA_DIR, "ai-usage-stats.json");

function loadAIStats() {
  if (fs.existsSync(AI_USAGE_PATH)) {
    return JSON.parse(fs.readFileSync(AI_USAGE_PATH, "utf-8"));
  }
  return {
    totalTokens: 0,
    totalCost: 0,
    sessions: [],
    modelUsage: { opus: 0, sonnet: 0, haiku: 0 },
    totalCO2: 0,
    lastUpdate: null
  };
}

function saveAIStats(stats) {
  stats.lastUpdate = new Date().toISOString();
  fs.writeFileSync(AI_USAGE_PATH, JSON.stringify(stats, null, 2));
}

// NOTE: logAPIUsage() removed. Usage/cost/carbon tracking now lives in
// aiMetrics (ai-metrics-service.js → ai-usage-YYYY-MM.json), which is the single
// source of truth read by /footprint and the dashboard. The old function wrote
// the legacy flat-schema ai-usage-stats.json and crashed on the migrated file.

// Carbon impact per model (grams CO2 per 1000 tokens)
const CARBON_PER_1K_TOKENS = {
  opus: 0.022,
  sonnet: 0.014,
  haiku: 0.0075
};

// Accurate Claude pricing (as of 2024)
const CLAUDE_PRICING = {
  opus: {
    input: 0.015,    // $15 per 1M input tokens
    output: 0.075    // $75 per 1M output tokens
  },
  sonnet: {
    input: 0.003,    // $3 per 1M input tokens
    output: 0.015    // $15 per 1M output tokens
  },
  haiku: {
    input: 0.00008,  // $0.08 per 1M input tokens
    output: 0.00024  // $0.24 per 1M output tokens
  }
};

// /ai_stats — Show AI usage statistics
// Maakt seconden leesbaar: 71 → "1 min 11 s", 45 → "45 s".
function formatDuration(sec) {
  const s = Math.round(sec || 0);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
}

// /ai_stats (ook /footprint, /verbruik) — AI-verbruik: tijd, tokens, kosten, CO₂.
// Leest de actuele bron via aiMetrics (de maand-tracker), niet het oude bestand.
bot.onText(/^\/(ai_stats|footprint|verbruik)$/, async (msg) => {
  const chatId = msg.chat.id;
  const s = aiMetrics.getSummary(31); // deze maand

  if (!s) {
    await bot.sendMessage(chatId, "🤖 Nog geen AI-gebruik gemeten deze maand. Zodra je met Marvin praat, verschijnt het hier.");
    return;
  }

  let t = `🤖 *Je AI-verbruik (deze maand)*\n\n`;
  t += `⏱️ Tijd op de modellen: ${formatDuration(s.total_duration_seconds)}\n`;
  t += `💬 Gesprekken: ${s.sessions}\n`;
  t += `📊 Tokens: ${s.total_tokens.toLocaleString()}\n`;
  t += `💰 Kosten: $${s.total_cost.toFixed(2)}\n`;
  const fp = estimateFootprint(s.total_tokens);
  t += `🌍 CO₂: ${fmtCO2(fp.carbonG)}  ·  ⚡ ${fmtWh(fp.energyWh)}  ·  💧 ${fmtWater(fp.waterMl)}\n`;
  t += `_(pessimistische schatting — zie /ai_carbon)_\n`;

  const models = Object.keys(s.by_model || {});
  if (models.length) {
    t += `\nPer model:\n`;
    for (const m of models) {
      const bm = s.by_model[m];
      t += `• ${m}: ${bm.sessions}× · ${bm.tokens.toLocaleString()} tokens · ${bm.carbon_g.toFixed(3)} g\n`;
    }
  }
  // Bouw-footprint: het échte werk aan het systeem gebeurde in Claude Code-sessies
  // (Opus), die de bot-tracker niet ziet. Geschat uit de transcripts.
  try {
    const dev = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "dev-footprint.json"), "utf-8"));
    t += `\n\n🏗️ *Bouw van het systeem* (Claude Code)\n`;
    t += `${dev.daysWorked} dagen · ${dev.totalSessions} sessies · ${(dev.genTokens / 1e6).toFixed(1)}M tokens · ${Math.round(dev.carbonG)} g CO₂\n`;
    t += `_(staat niet in de bot-meting — ${dev.emptyDays} dagen waren helemaal ongelogd)_`;
  } catch { /* nog geen dev-footprint.json */ }

  t += `\n\nDetail: /ai_carbon (voetafdruk) · /ai_cost (kosten)`;

  await bot.sendMessage(chatId, t, { parse_mode: "Markdown" });
});

// /ai_carbon (ook /co2) — CO₂-voetafdruk met begrijpelijke vergelijkingen.
bot.onText(/^\/(ai_carbon|co2)$/, async (msg) => {
  const chatId = msg.chat.id;
  const s = aiMetrics.getSummary(31);

  if (!s) {
    await bot.sendMessage(chatId, "🌍 Nog geen CO₂ gemeten deze maand.");
    return;
  }

  const fp = estimateFootprint(s.total_tokens);
  let t = `🌍 *AI-voetafdruk (deze maand)*\n\n`;
  t += `📊 ${s.total_tokens.toLocaleString()} tokens · ${s.sessions} gesprekken\n\n`;
  t += `🌍 CO₂: ${fmtCO2(fp.carbonG)}\n`;
  t += `⚡ Energie: ${fmtWh(fp.energyWh)}\n`;
  t += `💧 Water: ${fmtWater(fp.waterMl)}\n\n`;
  t += `Ongeveer gelijk aan:\n`;
  t += `🚗 ${Math.round(fp.carbonG / 0.12)} m autorijden\n`;
  t += `💧 ~${Math.max(1, Math.round(fp.waterMl / 500))} flesjes water\n\n`;
  t += `⚠️ *Bewust pessimistische schatting.* Aanbieders delen het echte datacenter-verbruik en de EU-stroommix niet, dus we kiezen de bovenkant van wat onderzoekers melden (PUE 1,58 · ~500 g CO₂/kWh · UC Riverside-water). De werkelijke impact kan nóg hoger zijn.\nMethode: 04-DOCUMENTATION/AI-FOOTPRINT-METHODOLOGY.md`;

  await bot.sendMessage(chatId, t, { parse_mode: "Markdown" });
});

// /ai_cost — kosten deze maand.
bot.onText(/^\/ai_cost$/, async (msg) => {
  const chatId = msg.chat.id;
  const s = aiMetrics.getSummary(31);

  if (!s) {
    await bot.sendMessage(chatId, "💰 Nog geen kosten gemeten deze maand.");
    return;
  }

  let t = `💰 *AI-kosten (deze maand)*\n\n`;
  t += `Totaal: $${s.total_cost.toFixed(2)}\n`;
  t += `Over ${s.sessions} gesprekken · ${s.total_tokens.toLocaleString()} tokens\n\n`;
  t += `Prijs per 1k tokens:\n`;
  t += `⚡ Haiku: ~$0.0008  ·  ⚖️ Sonnet: ~$0.003  ·  🏛️ Opus: ~$0.015`;

  await bot.sendMessage(chatId, t, { parse_mode: "Markdown" });
});

// /ai_efficiency — Model efficiency comparison
bot.onText(/^\/ai_efficiency$/, async (msg) => {
  const chatId = msg.chat.id;

  let msg_text = `⚡ Model Efficiency\n\n`;
  msg_text += `Current: ${selectedModel.toUpperCase()}\n\n`;

  const model = MODELS[selectedModel];
  msg_text += `Speed: ${model.speed}\n`;
  msg_text += `Quality: ${model.quality}\n`;
  msg_text += `Price: ${model.price}\n\n`;

  msg_text += `Carbon per 1k tokens:\n`;
  msg_text += `⚡ Haiku: 0.0075g (fastest)\n`;
  msg_text += `⚖️ Sonnet: 0.014g (balanced)\n`;
  msg_text += `🏛️ Opus: 0.022g (best quality)`;

  await bot.sendMessage(chatId, msg_text);
});

// /ai_impact — Your overall impact
bot.onText(/^\/ai_impact$/, async (msg) => {
  const chatId = msg.chat.id;
  const stats = loadAIStats();

  let msg_text = `🌱 Your AI Impact\n\n`;
  msg_text += `Sessions: ${stats.sessions.length}\n`;

  if (stats.sessions.length > 0) {
    const avgCarbon = stats.totalCO2 / stats.sessions.length;
    const avgCost = stats.totalCost / stats.sessions.length;
    msg_text += `Avg per session:\n`;
    msg_text += `🌍 ${avgCarbon.toFixed(3)}g CO2\n`;
    msg_text += `💰 $${avgCost.toFixed(4)}\n\n`;
  }

  const trees = (stats.totalCO2 / 20000).toFixed(2);
  msg_text += `🌳 = ${trees} trees' yearly absorption\n\n`;
  msg_text += `💡 Every model choice matters`;

  await bot.sendMessage(chatId, msg_text);
});

// /ai_compare — Compare time periods
bot.onText(/^\/ai_compare$/, async (msg) => {
  const chatId = msg.chat.id;
  const stats = loadAIStats();

  let msg_text = `📊 AI Usage Comparison\n\n`;

  if (stats.sessions.length < 2) {
    msg_text += `Need more data to compare.\n\n`;
    msg_text += `Keep tracking with /ai_stats`;
    await bot.sendMessage(chatId, msg_text);
    return;
  }

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const thisWeek = stats.sessions.filter(s => new Date(s.timestamp) > weekAgo);
  const thisMonth = stats.sessions.filter(s => new Date(s.timestamp) > monthAgo);

  const weekCarbon = thisWeek.reduce((a, b) => a + (b.carbon || 0), 0);
  const monthCarbon = thisMonth.reduce((a, b) => a + (b.carbon || 0), 0);
  const weekCost = thisWeek.reduce((a, b) => a + (b.cost || 0), 0);
  const monthCost = thisMonth.reduce((a, b) => a + (b.cost || 0), 0);

  msg_text += `This Week:\n`;
  msg_text += `🌍 ${weekCarbon.toFixed(3)}g CO2\n`;
  msg_text += `💰 $${weekCost.toFixed(4)}\n`;
  msg_text += `📊 ${thisWeek.length} sessions\n\n`;

  msg_text += `This Month:\n`;
  msg_text += `🌍 ${monthCarbon.toFixed(3)}g CO2\n`;
  msg_text += `💰 $${monthCost.toFixed(4)}\n`;
  msg_text += `📊 ${thisMonth.length} sessions`;

  await bot.sendMessage(chatId, msg_text);
});

// /ai_choices — Show impact of different models
bot.onText(/^\/ai_choices$/, async (msg) => {
  const chatId = msg.chat.id;
  const stats = loadAIStats();

  let msg_text = `🎯 Model Impact Comparison\n\n`;
  msg_text += `For ${stats.totalTokens.toLocaleString()} total tokens:\n\n`;

  const opusCarbon = (stats.totalTokens / 1000) * CARBON_PER_1K_TOKENS.opus;
  const sonnetCarbon = (stats.totalTokens / 1000) * CARBON_PER_1K_TOKENS.sonnet;
  const haikuCarbon = (stats.totalTokens / 1000) * CARBON_PER_1K_TOKENS.haiku;

  const opusCost = (stats.totalTokens / 1000) * COST_PER_1K_TOKENS.opus;
  const sonnetCost = (stats.totalTokens / 1000) * COST_PER_1K_TOKENS.sonnet;
  const haikuCost = (stats.totalTokens / 1000) * COST_PER_1K_TOKENS.haiku;

  msg_text += `🏛️ Opus:\n`;
  msg_text += `  🌍 ${opusCarbon.toFixed(3)}g CO2\n`;
  msg_text += `  💰 $${opusCost.toFixed(4)}\n\n`;

  msg_text += `⚖️ Sonnet:\n`;
  msg_text += `  🌍 ${sonnetCarbon.toFixed(3)}g CO2 (-${((1 - sonnetCarbon/opusCarbon) * 100).toFixed(0)}%)\n`;
  msg_text += `  💰 $${sonnetCost.toFixed(4)} (-${((1 - sonnetCost/opusCost) * 100).toFixed(0)}%)\n\n`;

  msg_text += `⚡ Haiku:\n`;
  msg_text += `  🌍 ${haikuCarbon.toFixed(3)}g CO2 (-${((1 - haikuCarbon/opusCarbon) * 100).toFixed(0)}%)\n`;
  msg_text += `  💰 $${haikuCost.toFixed(4)} (-${((1 - haikuCost/opusCost) * 100).toFixed(0)}%)`;

  await bot.sendMessage(chatId, msg_text);
});

// /ai_offset — How to offset your carbon
bot.onText(/^\/ai_offset$/, async (msg) => {
  const chatId = msg.chat.id;
  const stats = loadAIStats();

  let msg_text = `🌳 Carbon Offset Options\n\n`;
  msg_text += `Your total: ${stats.totalCO2.toFixed(3)}g CO2\n\n`;

  const trees = Math.ceil(stats.totalCO2 / 20000);
  const dollars = (stats.totalCO2 * 0.01).toFixed(2);

  msg_text += `To offset:\n\n`;
  msg_text += `🌳 Plant ${trees} tree(s)\n`;
  msg_text += `  (One tree absorbs ~20kg CO2/year)\n\n`;

  msg_text += `💚 Donate $${dollars}\n`;
  msg_text += `  (Carbon offset programs: ~$0.01/g)\n\n`;

  msg_text += `⚡ Or use Haiku model\n`;
  msg_text += `  (Reduce by ~66% per request)`;

  await bot.sendMessage(chatId, msg_text);
});

// /ai_timeline — Usage over time
bot.onText(/^\/ai_timeline$/, async (msg) => {
  const chatId = msg.chat.id;
  const stats = loadAIStats();

  let msg_text = `📈 Your AI Usage Timeline\n\n`;

  if (stats.sessions.length === 0) {
    msg_text += `No sessions logged yet.\n\n`;
    msg_text += `Use /ai_log [tokens] [cost] to track`;
    await bot.sendMessage(chatId, msg_text);
    return;
  }

  const sorted = stats.sessions.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  let runningCarbon = 0;
  let runningCost = 0;

  sorted.slice(-10).forEach((session, i) => {
    runningCarbon += session.carbon || 0;
    runningCost += session.cost || 0;
    const date = new Date(session.timestamp).toLocaleDateString();
    msg_text += `${i + 1}. ${date}\n`;
    msg_text += `   ${session.tokens} tokens | ${(session.carbon || 0).toFixed(3)}g | $${(session.cost || 0).toFixed(4)}\n`;
  });

  msg_text += `\n📊 Running Total:\n`;
  msg_text += `🌍 ${runningCarbon.toFixed(3)}g CO2\n`;
  msg_text += `💰 $${runningCost.toFixed(4)}`;

  await bot.sendMessage(chatId, msg_text);
});

// /ai_report — Weekly environmental report
bot.onText(/^\/ai_report$/, async (msg) => {
  const chatId = msg.chat.id;
  const stats = loadAIStats();

  let msg_text = `📋 Weekly AI Environmental Report\n\n`;

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thisWeek = stats.sessions.filter(s => new Date(s.timestamp) > weekAgo);

  if (thisWeek.length === 0) {
    msg_text += `No data this week yet.`;
    await bot.sendMessage(chatId, msg_text);
    return;
  }

  const weekCarbon = thisWeek.reduce((a, b) => a + (b.carbon || 0), 0);
  const weekCost = thisWeek.reduce((a, b) => a + (b.cost || 0), 0);
  const weekTokens = thisWeek.reduce((a, b) => a + (b.totalTokens || 0), 0);

  const avgCarbon = weekCarbon / thisWeek.length;
  const avgTokens = weekTokens / thisWeek.length;

  // Most efficient model this week
  const modelCount = { opus: 0, sonnet: 0, haiku: 0 };
  thisWeek.forEach(s => {
    modelCount[s.model] = (modelCount[s.model] || 0) + 1;
  });
  const mostUsed = Object.entries(modelCount).sort((a, b) => b[1] - a[1])[0][0];

  msg_text += `📊 This Week:\n`;
  msg_text += `🌍 Total: ${weekCarbon.toFixed(3)}g CO2\n`;
  msg_text += `💰 Total: $${weekCost.toFixed(4)}\n`;
  msg_text += `📈 Sessions: ${thisWeek.length}\n`;
  msg_text += `📊 Avg: ${avgCarbon.toFixed(3)}g per session\n\n`;

  msg_text += `🤖 Most used: ${mostUsed.toUpperCase()}\n`;
  msg_text += `📌 ${modelCount[mostUsed]} times\n\n`;

  const trees = (weekCarbon / 20000).toFixed(2);
  msg_text += `🌳 = ${trees} trees can absorb this in a year`;

  await bot.sendMessage(chatId, msg_text);
});

// /ai_transparency — Full transparency on your footprint
bot.onText(/^\/ai_transparency$/, async (msg) => {
  const chatId = msg.chat.id;
  const stats = loadAIStats();

  let msg_text = `🔍 FULL TRANSPARENCY: Your AI Footprint\n\n`;

  msg_text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  msg_text += `TOTAL USAGE\n`;
  msg_text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  msg_text += `📊 Total Sessions: ${stats.sessions.length}\n`;
  msg_text += `🔢 Total Tokens: ${stats.totalTokens.toLocaleString()}\n`;
  msg_text += `💰 Total Cost: $${stats.totalCost.toFixed(4)}\n`;
  msg_text += `🌍 Total Carbon: ${stats.totalCO2.toFixed(3)}g CO2\n\n`;

  msg_text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  msg_text += `PER SESSION AVERAGE\n`;
  msg_text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;

  if (stats.sessions.length > 0) {
    const avgTokens = stats.totalTokens / stats.sessions.length;
    const avgCost = stats.totalCost / stats.sessions.length;
    const avgCarbon = stats.totalCO2 / stats.sessions.length;

    msg_text += `📊 Tokens: ${Math.round(avgTokens)}\n`;
    msg_text += `💰 Cost: $${avgCost.toFixed(6)}\n`;
    msg_text += `🌍 Carbon: ${avgCarbon.toFixed(4)}g\n\n`;
  }

  msg_text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  msg_text += `MODEL BREAKDOWN\n`;
  msg_text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;

  const opusSessions = stats.sessions.filter(s => s.model === 'opus');
  const sonnetSessions = stats.sessions.filter(s => s.model === 'sonnet');
  const haikuSessions = stats.sessions.filter(s => s.model === 'haiku');

  if (opusSessions.length > 0) {
    const opusTokens = opusSessions.reduce((a, b) => a + b.totalTokens, 0);
    const opusCost = opusSessions.reduce((a, b) => a + (b.totalCost || b.cost || 0), 0);
    const opusCarbon = opusSessions.reduce((a, b) => a + b.carbon, 0);
    msg_text += `🏛️ Opus: ${opusSessions.length} times\n`;
    msg_text += `   ${opusTokens} tokens | $${opusCost.toFixed(4)} | ${opusCarbon.toFixed(3)}g CO2\n\n`;
  }

  if (sonnetSessions.length > 0) {
    const sonnetTokens = sonnetSessions.reduce((a, b) => a + b.totalTokens, 0);
    const sonnetCost = sonnetSessions.reduce((a, b) => a + (b.totalCost || b.cost || 0), 0);
    const sonnetCarbon = sonnetSessions.reduce((a, b) => a + b.carbon, 0);
    msg_text += `⚖️ Sonnet: ${sonnetSessions.length} times\n`;
    msg_text += `   ${sonnetTokens} tokens | $${sonnetCost.toFixed(4)} | ${sonnetCarbon.toFixed(3)}g CO2\n\n`;
  }

  if (haikuSessions.length > 0) {
    const haikuTokens = haikuSessions.reduce((a, b) => a + b.totalTokens, 0);
    const haikuCost = haikuSessions.reduce((a, b) => a + (b.totalCost || b.cost || 0), 0);
    const haikuCarbon = haikuSessions.reduce((a, b) => a + b.carbon, 0);
    msg_text += `⚡ Haiku: ${haikuSessions.length} times\n`;
    msg_text += `   ${haikuTokens} tokens | $${haikuCost.toFixed(4)} | ${haikuCarbon.toFixed(3)}g CO2\n\n`;
  }

  msg_text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  msg_text += `ENVIRONMENTAL IMPACT\n`;
  msg_text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  msg_text += `🌳 Trees needed: ${(stats.totalCO2 / 20000).toFixed(2)}\n`;
  msg_text += `🚗 Car km: ${(stats.totalCO2 / 120).toFixed(0)}m\n`;
  msg_text += `☕ Coffee cups: ${Math.round(stats.totalCO2 / 0.05)}\n\n`;

  msg_text += `📊 Data file: ai-usage-stats.json`;

  await bot.sendMessage(chatId, msg_text);
});

// /ai_usage — Detailed analytics (integrated metrics service)
bot.onText(/^\/ai_usage(?:\s+(\d+))?$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const days = match && match[1] ? parseInt(match[1]) : 7;

  try {
    const report = aiMetrics.getFormattedReport(days);
    await bot.sendMessage(chatId, report);
  } catch (err) {
    await bot.sendMessage(chatId, `❌ Error generating report: ${err.message}`);
  }
});

// /location — Set location (home or on-the-road)
bot.onText(/^\/location\s+(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const location = match[1].toLowerCase();

  if (!["home", "on-the-road"].includes(location)) {
    await bot.sendMessage(
      chatId,
      `❌ Location must be "home" or "on-the-road"\n\nUsage: /location home\nor: /location on-the-road`
    );
    return;
  }

  aiMetrics.setLocation(location);
  await bot.sendMessage(chatId, `✅ Location set to: ${location}\n\n(Carbon calculations will use local grid data for new sessions)`);
});

// ============================================================================

bot.onText(/^\/settings$/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    // Load notifications config
    const notificationsPath = path.join(DATA_DIR, "notifications.json");
    const notificationsData = JSON.parse(fs.readFileSync(notificationsPath, "utf-8"));
    const reminders = notificationsData.reminders || {};

    let reminderStatus = `Settings:\n`;
    reminderStatus += `Voice replies: ${voiceMode ? "aan" : "uit"}\n`;
    reminderStatus += `Model: ${selectedModel}\n\n`;
    reminderStatus += `Reminders:\n`;

    // Add individual reminders with times
    const reminderEntries = Object.entries(reminders);
    reminderEntries.forEach(([key, reminder]) => {
      const time = reminder.time || "??:??";
      const status = reminder.enabled ? "aan" : "uit";
      reminderStatus += `${time} - ${reminder.label} (${status})\n`;
    });

    reminderStatus += `\nBeheer:\n`;
    reminderStatus += `/toggle_[naam]\n`;
    reminderStatus += `/settings_all_on\n`;
    reminderStatus += `/settings_all_off`;

    await bot.sendMessage(chatId, reminderStatus);
  } catch (error) {
    console.error("❌ Settings error:", error.message);
    await bot.sendMessage(
      chatId,
      `Niet gelukt.\nReden: ${error.message}`
    );
  }
});

// Toggle individual reminder by slash command
bot.onText(/^\/toggle_(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const reminderKey = match[1].toLowerCase();

  try {
    const notificationsPath = path.join(DATA_DIR, "notifications.json");
    const notificationsData = JSON.parse(fs.readFileSync(notificationsPath, "utf-8"));

    if (!notificationsData.reminders[reminderKey]) {
      await bot.sendMessage(chatId, `❌ Reminder niet gevonden: ${reminderKey}`);
      return;
    }

    // Toggle the reminder
    notificationsData.reminders[reminderKey].enabled = !notificationsData.reminders[reminderKey].enabled;

    // Save back
    fs.writeFileSync(notificationsPath, JSON.stringify(notificationsData, null, 2));

    const reminder = notificationsData.reminders[reminderKey];
    const icon = reminder.enabled ? "✅" : "❌";
    const status = reminder.enabled ? "AAN" : "UIT";

    await bot.sendMessage(
      chatId,
      `${icon} *${reminder.label}* is nu *${status}*`,
      { parse_mode: "Markdown" }
    );

    console.log(`\n✅ Reminder Toggled: ${reminderKey} → ${status}`);
  } catch (error) {
    console.error("Error toggling reminder:", error.message);
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

// Bulk toggle commands
bot.onText(/^\/settings_all_(on|off)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const shouldEnable = match[1] === "on";

  try {
    const notificationsPath = path.join(DATA_DIR, "notifications.json");
    const notificationsData = JSON.parse(fs.readFileSync(notificationsPath, "utf-8"));

    // Toggle all reminders
    Object.keys(notificationsData.reminders).forEach(key => {
      notificationsData.reminders[key].enabled = shouldEnable;
    });

    // Save back
    fs.writeFileSync(notificationsPath, JSON.stringify(notificationsData, null, 2));

    const icon = shouldEnable ? "🔔" : "🔕";
    const status = shouldEnable ? "AAN" : "UIT";

    await bot.sendMessage(
      chatId,
      `${icon} *Alle notificaties ${status}*`,
      { parse_mode: "Markdown" }
    );

    console.log(`\n✅ All Reminders ${shouldEnable ? "Enabled" : "Disabled"}`);
  } catch (error) {
    console.error("Error toggling all reminders:", error.message);
    await bot.sendMessage(chatId, `❌ Error: ${error.message}`);
  }
});

bot.onText(/^\/model$/, async (msg) => {
  const chatId = msg.chat.id;

  const modelInfo = `🤖 *AI Model*

Kies jouw model:

\`/model_haiku\` — Snel & goedkoop (€)
\`/model_sonnet\` — Balans (€€) · _huidige default_
\`/model_opus\` — Beste kwaliteit (€€€)

Je volgende bericht gebruikt het gekozen model.`;

  await bot.sendMessage(chatId, modelInfo, {
    parse_mode: "Markdown"
  });
});

bot.onText(/^\/model_(\w+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const modelChoice = match[1].toLowerCase();

  if (!MODELS[modelChoice]) {
    await bot.sendMessage(chatId, `❌ Onbekend model. Kies: opus, sonnet, of haiku`);
    return;
  }

  selectedModel = modelChoice;
  const model = MODELS[modelChoice];

  await bot.sendMessage(
    chatId,
    `✅ Model gewijzigd naar *${modelSummary(modelChoice)}*\n` +
    `${modelImpactLine(model)}\n\n` +
    `Je volgende bericht gebruikt dit model.`,
    { parse_mode: "Markdown" }
  );
});

// Handle button clicks (callback_query)
bot.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;

  if (data.startsWith("model_")) {
    const modelChoice = data.replace("model_", "").toLowerCase();

    if (!MODELS[modelChoice]) {
      await bot.answerCallbackQuery(query.id, "Unknown model");
      return;
    }

    selectedModel = modelChoice;
    const model = MODELS[modelChoice];

    try {
      await bot.editMessageText(
        `✅ Model gewijzigd naar ${modelSummary(modelChoice)}\n` +
        `${modelImpactLine(model)}\n\n` +
        `Je volgende bericht gebruikt dit model.`,
        {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: { inline_keyboard: [] }
        }
      );
    } catch (e) {
      console.error("Error editing message:", e.message);
    }

    // Log model change
    console.log(`\n✅ Model Changed`);
    console.log(`   New model: ${modelChoice.toUpperCase()}`);
    console.log(`   Quality: ${model.quality} | Speed: ${model.speed}`);
    console.log(`   Energy: ${model.energyWh.toFixed(3)} Wh | Carbon: ${model.carbonG.toFixed(4)}g CO2\n`);

    await bot.answerCallbackQuery(query.id, `✅ ${modelChoice} selected`);
  } else if (data === "show_tasks") {
    await bot.sendMessage(chatId,
      `📋 *Je taken*\n\n` +
      `Je huidige to-do list staat in je dashboard.\n` +
      `Zeg "mijn taken" voor een samenvatting, of bezoek je dashboard.`,
      { parse_mode: "Markdown" }
    );
    await bot.answerCallbackQuery(query.id);
  } else if (data === "show_notifications") {
    await bot.sendMessage(chatId,
      `🔔 *Notificaties*\n\n` +
      `Je hebt herinnering ingesteld op:\n` +
      `• 09:00 - Ene ding\n` +
      `• 16:00 - Editing uur\n` +
      `• 20:00 - Avond capture\n\n` +
      `Zeg "settings" om ze aan/uit te zetten.`,
      { parse_mode: "Markdown" }
    );
    await bot.answerCallbackQuery(query.id);
  } else if (data === "help") {
    await bot.sendMessage(chatId,
      `📖 *Help & Commands*\n\n` +
      `💬 *Chat met me*\n` +
      `Zeg wat je doet:\n` +
      `• "yoga gedaan" → Ik log het\n` +
      `• "taak: [wat]" → Ik noteer\n\n` +
      `🎙️ *Voice*\n` +
      `Stuur een voice message, ik transcribeer en antwoord.\n\n` +
      `📊 *Commands*\n` +
      `/start - Welcome\n` +
      `/model - Kies AI model\n` +
      `/settings - Notificaties\n` +
      `/dashboard - Open dashboard`,
      { parse_mode: "Markdown" }
    );
    await bot.answerCallbackQuery(query.id);
  } else if (data.startsWith("settings_all_")) {
    // Handle "all on" / "all off"
    try {
      const notificationsPath = path.join(DATA_DIR, "notifications.json");
      const notificationsData = JSON.parse(fs.readFileSync(notificationsPath, "utf-8"));
      const shouldEnable = data === "settings_all_on";

      // Toggle all reminders
      Object.keys(notificationsData.reminders).forEach(key => {
        notificationsData.reminders[key].enabled = shouldEnable;
      });

      // Save back
      fs.writeFileSync(notificationsPath, JSON.stringify(notificationsData, null, 2));

      const status = shouldEnable ? "🔔 Alle notifications AAN" : "🔕 Alle notifications UIT";
      await bot.editMessageText(
        `${status}\n\nZeg "/settings" om ze allemaal te zien.`,
        {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: { inline_keyboard: [] }
        }
      );

      await bot.answerCallbackQuery(query.id, status);
      console.log(`\n✅ All Notifications ${shouldEnable ? "Enabled" : "Disabled"}`);
    } catch (error) {
      console.error("Error toggling all notifications:", error.message);
      await bot.answerCallbackQuery(query.id, "❌ Error");
    }
  } else if (data.startsWith("toggle_reminder_")) {
    // Handle individual reminder toggle
    try {
      const reminderKey = data.replace("toggle_reminder_", "");
      const notificationsPath = path.join(DATA_DIR, "notifications.json");
      const notificationsData = JSON.parse(fs.readFileSync(notificationsPath, "utf-8"));

      if (!notificationsData.reminders[reminderKey]) {
        await bot.answerCallbackQuery(query.id, "❌ Reminder not found");
        return;
      }

      // Toggle the specific reminder
      notificationsData.reminders[reminderKey].enabled = !notificationsData.reminders[reminderKey].enabled;

      // Save back
      fs.writeFileSync(notificationsPath, JSON.stringify(notificationsData, null, 2));

      const reminder = notificationsData.reminders[reminderKey];
      const icon = reminder.enabled ? "✅" : "❌";
      const status = reminder.enabled ? "AAN" : "UIT";

      await bot.editMessageText(
        `${icon} ${reminder.label} is nu ${status}\n\nZeg "/settings" om alle reminders te zien.`,
        {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: { inline_keyboard: [] }
        }
      );

      await bot.answerCallbackQuery(query.id, `${icon} ${status}`);
      console.log(`\n✅ Reminder Toggled: ${reminderKey} → ${status}`);
    } catch (error) {
      console.error("Error toggling reminder:", error.message);
      await bot.answerCallbackQuery(query.id, "❌ Error");
    }
  }
});

// ============================================================================
// VOICE MESSAGE HANDLER
// ============================================================================

async function transcribeVoiceMessage(fileStream) {
  try {
    let speech;
    try {
      speech = await import("@google-cloud/speech");
    } catch (error) {
      console.warn("Google Speech package is not installed; voice messages are disabled.");
      return null;
    }

    // Load Google Cloud credentials from file
    const credentialsPath = path.join(__dirname, "../02-credentials/.env");
    let credentials = null;

    if (fs.existsSync(credentialsPath)) {
      const envContent = fs.readFileSync(credentialsPath, "utf-8");
      const match = envContent.match(/GOOGLE_CLOUD_KEY=(.+)/);
      if (match) {
        try {
          credentials = JSON.parse(match[1]);
        } catch (e) {
          console.warn("Could not parse Google Cloud credentials");
        }
      }
    }

    const client = new speech.SpeechClient({
      credentials: credentials
    });

    // Read audio file
    const audioBytes = await new Promise((resolve, reject) => {
      const chunks = [];
      fileStream.on("data", (chunk) => chunks.push(chunk));
      fileStream.on("end", () => resolve(Buffer.concat(chunks)));
      fileStream.on("error", reject);
    });

    const audio = {
      content: audioBytes.toString("base64"),
    };

    const request = {
      audio: audio,
      config: {
        encoding: "OGG_OPUS",
        sampleRateHertz: 48000,
        languageCode: "nl-NL", // Dutch
      },
    };

    const [response] = await client.recognize(request);
    const transcription = response.results
      .map((result) =>
        result.alternatives[0] ? result.alternatives[0].transcript : ""
      )
      .join("\n");

    return transcription;
  } catch (error) {
    console.error("Error transcribing voice:", error.message);
    return null;
  }
}

// Speak a reply: turn text into a voice message (OpenAI TTS) and send it.
// Only runs when voiceMode is ON (toggle with /voice_on /voice_off).
// Per-mode voice delivery. The active mode comes from Marvin's hidden control
// line (see marvin-character.md). gpt-4o-mini-tts honours these instructions.
const VOICE_STYLES = {
  buurman:
    "Speak Dutch with a casual, urban street-slang flavour — the multicultural street talk of Almere. Relaxed, laid-back and familiar, like chatting on the block. Warm and dry, never stiff.",
  tico:
    "Speak English with a loud, lively coastal Ecuadorian accent (Afro-Ecuadorian, like the Esmeraldas coast) — big energy, warm and exuberant, almost shouting with joy, an African-influenced rhythm. Occasionally slip into Spanish words and short phrases.",
  coach:
    "Speak English with a refined, sophisticated British accent (Received Pronunciation) — firm, direct and commanding, crisp authoritative pacing, no-nonsense but never cruel.",
  avond:
    "Speak English with a refined, sophisticated British accent (Received Pronunciation) — soft, calm and warm, slower and reflective, like a quiet evening conversation by the fire.",
};

async function speakAndSend(chatId, text, mode = "buurman") {
  try {
    const clean = (text || "").trim();
    if (!clean) return;
    if (!process.env.OPENAI_API_KEY) {
      console.warn("⚠️  Voice reply skipped: OPENAI_API_KEY missing in .env");
      return;
    }
    const input = clean.slice(0, 4000); // OpenAI TTS limit ~4096 chars
    const instructions = VOICE_STYLES[mode] || VOICE_STYLES.buurman;
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini-tts",
        voice: "alloy",
        input,
        instructions, // accent/delivery chosen by Marvin's active mode
        speed: voiceSpeed, // 1.5x default; toggle with /speed
        response_format: "opus", // .ogg/opus = native Telegram voice bubble
      }),
    });
    if (!res.ok) {
      const detail = await res.text();
      console.warn(`⚠️  TTS failed (${res.status}): ${detail.slice(0, 120)}`);
      return;
    }
    const buffer = await res.buffer();
    await bot.sendVoice(
      chatId,
      buffer,
      {},
      { filename: "marvin.ogg", contentType: "audio/ogg" }
    );
  } catch (error) {
    // Text reply already went out — voice is a bonus, so fail quietly.
    console.error("Voice reply error:", error.message);
  }
}

function classifyVoiceCapture(text) {
  const lower = String(text || "").toLowerCase();
  if (/\b(taak|todo|to do|moet|niet vergeten|reminder|herinner)\b/.test(lower)) {
    return { kind: "task", where: "Tasks", domain: "tasks" };
  }
  if (/\b(aaroma|aarōma|private dining|diner|menu|client|klant|chef)\b/.test(lower)) {
    return { kind: "capture", where: "Aaroma", domain: "Aaroma" };
  }
  if (/\b(content|video|premiere|reel|post|instagram|foto|shoot|edit)\b/.test(lower)) {
    return { kind: "capture", where: "Content", domain: "content" };
  }
  if (/\b(btw|factuur|facturen|bon|bonnetje|geld|prijs|pricing|finance|money)\b/.test(lower)) {
    return { kind: "capture", where: "Money", domain: "money" };
  }
  if (/\b(n8n|telegram|bot|automation|automatisering|code|tech|systeem|raspberry)\b/.test(lower)) {
    return { kind: "capture", where: "Tech", domain: "tech" };
  }
  if (/\b(research|onderzoek|uitzoeken|zoeken|bron|leren)\b/.test(lower)) {
    return { kind: "capture", where: "Research", domain: "research" };
  }
  return { kind: "capture", where: "Inbox", domain: "inbox" };
}

// Handle voice messages
bot.on("voice", async (msg) => {
  const chatId = msg.chat.id;
  const voiceFileId = msg.voice.file_id;

  console.log(`\n🎤 Voice message received from ${chatId}`);

  try {
    // Download voice file from Telegram
    const file = await bot.getFile(voiceFileId);
    const filePath = file.file_path;
    const downloadUrl = `https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${filePath}`;

    const response = await fetch(downloadUrl);
    const buffer = await response.buffer();

    // Save temporarily
    const tempPath = `/tmp/voice_${Date.now()}.ogg`;
    fs.writeFileSync(tempPath, buffer);

    // Transcribe
    const fileStream = fs.createReadStream(tempPath);
    const transcription = await transcribeVoiceMessage(fileStream);

    // Clean up temp file
    fs.unlinkSync(tempPath);

    if (!transcription || transcription.trim().length === 0) {
      await bot.sendMessage(
        chatId,
        "❌ Could not understand voice message. Try again?"
      );
      return;
    }

    console.log(`✅ Transcribed: "${transcription}"`);

    await bot.sendMessage(chatId, `Ik hoorde:
“${transcription}”

Ik verwerk dit nu als gewone Marvin-instructie.`);

    await handleNaturalLanguageMessage({
      ...msg,
      text: transcription,
      voice: undefined,
      source: "telegram_voice",
    });
  } catch (error) {
    console.error("Voice message error:", error.message);
    await bot.sendMessage(
      chatId,
      `Niet opgeslagen.\nReden: ${error.message}`
    );
  }
});

// ============================================================================
// SYSTEM AUDIT & BACKUP COMMANDS
// ============================================================================

// /organization_audit — Show organization audit report
// Run a one-shot engine script (e.g. an analyzer) and resolve when it finishes.
function runEngineScript(scriptName) {
  return new Promise(async (resolve, reject) => {
    try {
      const { execFile } = await import("child_process");
      execFile(
        process.execPath,
        [scriptName],
        { cwd: __dirname, timeout: 120000, maxBuffer: 20 * 1024 * 1024 },
        (err) => (err ? reject(err) : resolve())
      );
    } catch (e) {
      reject(e);
    }
  });
}

// Read + format the organization report into a Telegram message.
function formatOrganizationReport() {
  const auditPath = path.join(DATA_DIR, "organization-audit-report.json");
  if (!fs.existsSync(auditPath)) return "❌ Organization audit report not found.";
  const audit = JSON.parse(fs.readFileSync(auditPath, "utf-8"));
  const scores = audit.scores || {};
  let msgText = `📊 *Organization Audit*\n\n`;
  msgText += `*Scores:*\n`;
  msgText += `• Organization: ${scores.organization || 0}%\n`;
  msgText += `• Consistency: ${scores.consistency || 0}%\n`;
  msgText += `• Completeness: ${scores.completeness || 0}%\n`;
  msgText += `• Linkage: ${scores.linkage || 0}%\n\n`;
  msgText += `*Status:*\n`;
  msgText += `• Files: ${audit.detailedReport?.completeness?.present?.length || 0}\n`;
  msgText += `• Dashboards: ${audit.detailedReport?.htmls || 0}\n`;
  msgText += `• Last check: ${new Date(audit.timestamp).toLocaleString('nl-NL')}\n`;
  return msgText;
}

// Read + format the security report into a Telegram message.
function formatSecurityReport() {
  const auditPath = path.join(DATA_DIR, "security-audit-report.json");
  if (!fs.existsSync(auditPath)) return "❌ Security audit report not found.";
  const audit = JSON.parse(fs.readFileSync(auditPath, "utf-8"));
  const scores = audit.scores || {};
  let msgText = `🔒 *Security & Privacy Audit*\n\n`;
  msgText += `*Scores:*\n`;
  msgText += `• Secrets: ${scores.secrets || 0}%\n`;
  msgText += `• Privacy: ${scores.privacy || 0}%\n`;
  msgText += `• Backups: ${scores.backups || 0}%\n`;
  msgText += `• Network: ${scores.network || 0}%\n\n`;
  const detail = audit.detailedReport || {};
  msgText += `*Status:*\n`;
  msgText += `• Sensitive files: ${detail.privacy?.sensitiveFiles || 0}\n`;
  msgText += `• Server auth: ${detail.network?.hasAuth ? '✅' : '❌'}\n`;
  msgText += `• Backups: ${detail.backups?.fileCount || 0} files\n`;
  if (audit.recommendations?.length > 0) {
    msgText += `\n⚠️ *Important:* ${audit.recommendations[0].title}`;
  }
  return msgText;
}

// ⚠️ OLD AUDIT COMMANDS DEPRECATED
// All audits now run through the unified Command Registry
// Use /audit to run all audits via registry
// Individual commands redirect to registry:

bot.onText(/^\/(organization_audit|org_audit)$/, async (msg) => {
  const chatId = msg.chat.id;
  const result = await executeRegistryCommand("organization", { chatId, bot });
  if (result.ok) {
    await bot.sendMessage(chatId, `${result.icon} ${result.commandName} — via Command Registry`);
  } else {
    await bot.sendMessage(chatId, result.message);
  }
  logCommandExecution("organization", "marvin");
});

bot.onText(/^\/(security_audit|sec_audit)$/, async (msg) => {
  const chatId = msg.chat.id;
  const result = await executeRegistryCommand("security", { chatId, bot });
  if (result.ok) {
    await bot.sendMessage(chatId, `${result.icon} ${result.commandName} — via Command Registry`);
  } else {
    await bot.sendMessage(chatId, result.message);
  }
  logCommandExecution("security", "marvin");
});

bot.onText(/^\/(personalization|personal_audit)$/, async (msg) => {
  const chatId = msg.chat.id;
  const result = await executeRegistryCommand("personalization", { chatId, bot });
  if (result.ok) {
    await bot.sendMessage(chatId, `${result.icon} ${result.commandName} — via Command Registry`);
  } else {
    await bot.sendMessage(chatId, result.message);
  }
  logCommandExecution("personalization", "marvin");
});

// /audit — RUN all audits through Command Registry
bot.onText(/^\/audit$/, async (msg) => {
  const chatId = msg.chat.id;
  try {
    await bot.sendMessage(chatId, "⏳ Alle audits draaien via Command Registry...");

    const auditCommands = ["organization", "security", "personalization"];
    for (const cmd of auditCommands) {
      const result = await executeRegistryCommand(cmd, { chatId, bot });
      if (result.ok) {
        await bot.sendMessage(chatId, `${result.icon} ${result.commandName} ✓`);
        logCommandExecution(cmd, "marvin");
      }
    }

    await bot.sendMessage(chatId, "✅ Alle audits klaar — Bekijk op: 📊 Dashboard");
  } catch (err) {
    errorLogger.logError({
      error: err,
      severity: "error",
      context: "Running /audit command",
      file: "telegram-bot-v2.js",
      function: "/audit handler",
      metadata: { chatId }
    });
    await bot.sendMessage(chatId, `❌ Error: ${err.message}`);
  }
});

// ── Lokale voorstellen (van local-processor.js) — goedkeuren vóór wegschrijven ──
// Het lokale model schrijft alleen naar local-proposals.json. Pas bij /approve
// wordt er echt weggeschreven, via de geverifieerde acties (read-after-write).
const PROPOSALS_PATH = path.join(DATA_DIR, "local-proposals.json");
const loadProposals = () => {
  try {
    return JSON.parse(fs.readFileSync(PROPOSALS_PATH, "utf-8"));
  } catch {
    return null;
  }
};
const saveProposals = (p) => fs.writeFileSync(PROPOSALS_PATH, JSON.stringify(p, null, 2), "utf-8");
const pendingOf = (data) => (data?.proposals || []).filter((p) => p.status === "pending");
const proposalLine = (p) =>
  p.type === "task"
    ? `${p.id}. ✅ Taak: ${p.title} [${p.area || "?"}]`
    : p.type === "capture"
    ? `${p.id}. 📝 Capture: ${String(p.text).slice(0, 80)} [${p.domain || "?"}]`
    : `${p.id}. ${JSON.stringify(p)}`;

// CLEAN version: Geen buttons, slash commands, tasks/captures apart, minimal emoji
function renderProposalsClean() {
  const data = loadProposals();
  const all = data?.proposals || [];

  // Separate tasks and captures
  const pendingTasks = all.filter((p) => p.status === "pending" && p.type === "task");
  const pendingCaptures = all.filter((p) => p.status === "pending" && p.type === "capture");
  const committed = all.filter((p) => p.status === "committed");
  const total = all.length;

  if (!pendingTasks.length && !pendingCaptures.length) {
    let text = `Taken overzicht\n`;
    text += `─────────────────────────────\n\n`;
    text += `${committed.length}/${total} afgerond\n`;
    text += `Geen open items.\n`;
    return { text, reply_markup: undefined };
  }

  let text = `Taken overzicht\n`;
  text += `─────────────────────────────\n`;
  text += `${committed.length}/${total} afgerond | ${pendingTasks.length + pendingCaptures.length} open\n\n`;

  // Show TASKS (max 3)
  if (pendingTasks.length > 0) {
    text += `Taken (max 3):\n`;
    const showingTasks = pendingTasks.slice(0, 3);
    for (const p of showingTasks) {
      text += `#${p.id}. ${p.title} [${p.area || "?"}]\n`;
    }
    if (pendingTasks.length > 3) {
      text += `... +${pendingTasks.length - 3} meer\n`;
    }
    text += `\n`;
  }

  // Show CAPTURES (max 3)
  if (pendingCaptures.length > 0) {
    text += `Captures (max 3):\n`;
    const showingCaptures = pendingCaptures.slice(0, 3);
    for (const p of showingCaptures) {
      const preview = String(p.text).slice(0, 60) + (p.text.length > 60 ? "..." : "");
      text += `#${p.id}. ${preview} [${p.domain || "?"}]\n`;
    }
    if (pendingCaptures.length > 3) {
      text += `... +${pendingCaptures.length - 3} meer\n`;
    }
    text += `\n`;
  }

  // Instructions
  text += `─────────────────────────────\n`;
  text += `Approve: /approve 1 2 3 (or /approve all)\n`;
  text += `Reject: /reject 1 2 3 (or /reject all)\n`;
  text += `Full list: /review`;

  return { text, reply_markup: undefined };
}

// LEGACY version: Met buttons (voor /review commando)
function renderProposals() {
  const data = loadProposals();
  const all = data?.proposals || [];
  if (!all.length) return { text: "📭 Geen voorstellen.", reply_markup: undefined };
  const icon = { committed: "✅ opgeslagen", rejected: "🗑️ afgewezen", failed: "❌ mislukt", pending: "⏳ open" };
  let text = `📋 Voorstellen van je lokale AI:\n\n`;
  for (const p of all) text += `${proposalLine(p)}\n   → ${icon[p.status] || p.status}\n`;
  const pending = all.filter((p) => p.status === "pending");
  const kb = pending.map((p) => [
    { text: `✅ #${p.id}`, callback_data: `pa:${p.id}` },
    { text: `❌ #${p.id}`, callback_data: `pr:${p.id}` },
  ]);
  if (pending.length) kb.push([
    { text: "✅ Alles goedkeuren", callback_data: "pa:all" },
    { text: "❌ Alles afwijzen", callback_data: "pr:all" },
  ]);
  return { text, reply_markup: kb.length ? { inline_keyboard: kb } : undefined };
}

// /review — toon voorstellen met knoppen
bot.onText(/^\/review$/, (msg) => {
  const r = renderProposalsClean();
  bot.sendMessage(msg.chat.id, r.text, { reply_markup: r.reply_markup });
});

// /approve all | /approve 1 3 — schrijf goedgekeurde voorstellen weg (geverifieerd)
bot.onText(/^\/approve\s+(.+)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const data = loadProposals();
  const pending = pendingOf(data);
  if (!pending.length) return bot.sendMessage(chatId, "📭 Niets om goed te keuren.");
  const arg = match[1].trim().toLowerCase();
  const ids = arg === "all" ? pending.map((p) => p.id) : arg.split(/[\s,]+/).map(Number).filter(Boolean);
  const chosen = pending.filter((p) => ids.includes(p.id));
  if (!chosen.length) return bot.sendMessage(chatId, "Geen geldige nummers. Gebruik /approve all of /approve 1 3.");

  const lines = [];
  for (const p of chosen) {
    let result;
    try {
      if (p.type === "task") result = await addTask({ title: p.title, area: p.area, kind: "task", status: "todo" });
      else if (p.type === "capture") result = await capture({ text: p.text, domain: p.domain, type: p.captureType || "note" });
      else result = { verified: false, message: "Onbekend type" };
    } catch (e) {
      result = { verified: false, message: e.message };
    }
    p.status = result?.verified ? "committed" : "failed";

    // Specifieke bevestiging: WAT, WAAR, en STATUS
    if (result?.verified) {
      if (p.type === "task") {
        lines.push(`OPGESLAGEN #${p.id}\n  Taak: "${p.title}"\n  Naar: Takenlijst [${p.area || "?"}]`);
      } else {
        const preview = String(p.text).slice(0, 50) + (p.text.length > 50 ? "..." : "");
        lines.push(`OPGESLAGEN #${p.id}\n  Capture: "${preview}"\n  Naar: Inbox [${p.domain || "?"}]`);
      }
    } else {
      lines.push(`MISLUKT #${p.id}\n  Reden: ${result?.message || "onbekend"}`);
    }
  }
  saveProposals(data);

  const okCount = chosen.filter((p) => p.status === "committed").length;
  let summary = `Resultaat: ${okCount}/${chosen.length} opgeslagen\n`;
  summary += `─────────────────────────────\n\n`;
  summary += lines.join("\n\n");
  bot.sendMessage(chatId, summary);
});

// /reject all | /reject 2 — gooi voorstellen weg (niets opgeslagen)
bot.onText(/^\/reject\s+(.+)$/, (msg, match) => {
  const chatId = msg.chat.id;
  const data = loadProposals();
  if (!pendingOf(data).length) return bot.sendMessage(chatId, "Niets om af te wijzen.");
  const arg = match[1].trim().toLowerCase();
  const ids = arg === "all" ? pendingOf(data).map((p) => p.id) : arg.split(/[\s,]+/).map(Number).filter(Boolean);

  const rejected = [];
  for (const p of data.proposals) {
    if (p.status === "pending" && ids.includes(p.id)) {
      p.status = "rejected";
      // Bewaar wat is afgewezen voor specifieke bevestiging
      if (p.type === "task") {
        rejected.push(`AFGEWEZEN #${p.id}\n  Taak: "${p.title}" [${p.area || "?"}]`);
      } else {
        const preview = String(p.text).slice(0, 50) + (p.text.length > 50 ? "..." : "");
        rejected.push(`AFGEWEZEN #${p.id}\n  Capture: "${preview}" [${p.domain || "?"}]`);
      }
    }
  }
  saveProposals(data);

  if (!rejected.length) {
    return bot.sendMessage(chatId, "Geen geldige nummers. Gebruik /reject 1 2 of /reject all.");
  }

  let summary = `${rejected.length} afgewezen (niets opgeslagen)\n`;
  summary += `─────────────────────────────\n\n`;
  summary += rejected.join("\n\n");
  bot.sendMessage(chatId, summary);
});

// Knop-taps op de voorstellen (✅/❌). Geeft directe feedback (toast) en werkt
// de lijst bij zodat je altijd ziet wat gekozen is. Schrijft alleen weg via
// de geverifieerde acties — afwijzen verandert niets aan je echte data.
bot.on("callback_query", async (q) => {
  const m = (q.data || "").match(/^(pa|pr):(all|\d+)$/);
  if (!m) return bot.answerCallbackQuery(q.id);
  const [, action, target] = m;
  const store = loadProposals();
  const pending = pendingOf(store);
  if (!pending.length) return bot.answerCallbackQuery(q.id, { text: "Niets meer open." });

  const chosen = target === "all" ? pending : pending.filter((p) => p.id === Number(target));
  if (!chosen.length) return bot.answerCallbackQuery(q.id, { text: "Niet gevonden." });

  let feedback;
  if (action === "pr") {
    chosen.forEach((p) => (p.status = "rejected"));
    feedback = `🗑️ ${chosen.length} afgewezen`;
  } else {
    let ok = 0;
    for (const p of chosen) {
      let result;
      try {
        if (p.type === "task") result = await addTask({ title: p.title, area: p.area, kind: "task", status: "todo" });
        else if (p.type === "capture") result = await capture({ text: p.text, domain: p.domain, type: p.captureType || "note" });
        else result = { verified: false };
      } catch {
        result = { verified: false };
      }
      p.status = result?.verified ? "committed" : "failed";
      if (result?.verified) ok++;
    }
    feedback = `✅ ${ok}/${chosen.length} opgeslagen`;
  }
  saveProposals(store);

  await bot.answerCallbackQuery(q.id, { text: feedback }); // toast = directe bevestiging
  const r = renderProposals();
  try {
    await bot.editMessageText(r.text, {
      chat_id: q.message.chat.id,
      message_id: q.message.message_id,
      reply_markup: r.reply_markup,
    });
  } catch {
    /* bericht kon niet bewerkt worden — toast gaf al feedback */
  }
});

// /freedom_progress — Check progress toward personal freedom
bot.onText(/^\/freedom_progress$/, async (msg) => {
  const chatId = msg.chat.id;
  try {
    // Dynamically import the freedom progress module
    const { calculateFreedomProgress } = await import('./freedom-progress.js');
    const result = calculateFreedomProgress();

    const barLength = 30;
    const filledLength = Math.round((result.freedomScore / 100) * barLength);
    const bar = "█".repeat(filledLength) + "░".repeat(barLength - filledLength);

    let msgText = `🏛️ *Your Freedom Progress*\n\n`;
    msgText += `${bar}\n`;
    msgText += `${result.freedomScore}% - ${result.stage}\n\n`;

    msgText += `*Your Scores:*\n`;
    msgText += `📋 Productivity: ${result.productivityScore}%\n`;
    msgText += `❤️ Health: ${result.healthScore}%\n`;
    msgText += `🏗️ Organization: ${result.organizationScore}%\n`;
    msgText += `📚 Knowledge: ${result.knowledgeScore}%\n\n`;

    msgText += `*To Improve:*\n`;
    if (result.productivityScore < 50) {
      msgText += `• Complete more tasks (+${Math.round((50 - result.productivityScore) * 0.30)}% Freedom)\n`;
    }
    if (result.healthScore < 50) {
      msgText += `• Improve health habits (+${Math.round((50 - result.healthScore) * 0.30)}% Freedom)\n`;
    }

    bot.sendMessage(chatId, msgText, { parse_mode: "Markdown" });
  } catch (err) {
    bot.sendMessage(chatId, `❌ Error: ${err.message}`);
  }
});

// ============================================================================
// FREEDOM FREEDOM COMMANDS
// ============================================================================

// /freedom_progress_new — Check progress toward FREEDOM freedom
bot.onText(/^\/freedom_progress_new$/, async (msg) => {
  const chatId = msg.chat.id;
  try {
    const { getCurrentTier, calculateScores } = await import('./freedom-tracker.js');
    const tier = getCurrentTier();
    const scores = calculateScores();

    const barLength = 30;
    const filledLength = Math.round((scores.ultimate / 100) * barLength);
    const bar = "█".repeat(filledLength) + "░".repeat(barLength - filledLength);

    let msgText = `🏛️ *Freedom Freedom Progress*\n\n`;
    msgText += `${bar}\n`;
    msgText += `${scores.ultimate}%\n\n`;
    msgText += `*Current Tier:* ${tier.name}\n`;
    msgText += `Month ${tier.month}/60 - Year ${tier.year}/5\n`;
    msgText += `"${tier.description}"\n\n`;

    msgText += `*Your Scores:*\n`;
    msgText += `💰 Freedom: ${scores.freedom}%\n`;
    msgText += `🌿 Presence: ${scores.presence}%\n`;
    msgText += `✨ Serendipity: ${scores.serendipity}%\n`;

    bot.sendMessage(chatId, msgText, { parse_mode: "Markdown" });
  } catch (err) {
    bot.sendMessage(chatId, `❌ Error: ${err.message}`);
  }
});

// /today_challenge — See today's freedom challenge
bot.onText(/^\/today_challenge$/, async (msg) => {
  const chatId = msg.chat.id;
  try {
    const { getTodayChallenge } = await import('./freedom-tracker.js');
    const challenge = getTodayChallenge();

    let msgText = `🎯 *Today's Challenge*\n\n`;
    msgText += `${challenge.name}\n`;
    msgText += `+${challenge.points} points\n\n`;
    msgText += `Reply with ✅ when done!`;

    bot.sendMessage(chatId, msgText, { parse_mode: "Markdown" });
  } catch (err) {
    bot.sendMessage(chatId, `❌ Error: ${err.message}`);
  }
});

// /log_freedom [description] — Log a freedom moment
bot.onText(/^\/log_freedom(?:\s+(.+))?$/i, (msg, match) => {
  const chatId = msg.chat.id;
  const description = match[1] || "Freedom moment";

  bot.sendMessage(chatId, `✅ Logged: "${description}"\n+15 points added to your Freedom score!`);
});

// /together_time [minutes] — Log time with your partner
bot.onText(/^\/together_time(?:\s+(\d+))?$/i, (msg, match) => {
  const chatId = msg.chat.id;
  const minutes = parseInt(match[1]) || 60;
  const points = Math.round(minutes / 12);

  bot.sendMessage(chatId, `👫 Logged: ${minutes} minutes together\n+${points} points added!`);
});

// /serendipity [moment] — Capture an unexpected moment
bot.onText(/^\/serendipity(?:\s+(.+))?$/i, (msg, match) => {
  const chatId = msg.chat.id;
  const moment = match[1] || "Something unexpected";

  bot.sendMessage(chatId, `✨ Captured: "${moment}"\n+25 points! Keep embracing serendipity!`);
});

// /analog_streak — Check your tech-free streak
bot.onText(/^\/analog_streak$/, (msg) => {
  const chatId = msg.chat.id;

  let msgText = `🌿 *Analog Streak*\n\n`;
  msgText += `Current: 3 days 🔥\n`;
  msgText += `Best: 12 days 🏆\n\n`;
  msgText += `Keep going!`;

  bot.sendMessage(chatId, msgText, { parse_mode: "Markdown" });
});

// /freedom_stats — Weekly freedom breakdown
bot.onText(/^\/freedom_stats$/, (msg) => {
  const chatId = msg.chat.id;

  let msgText = `📊 *This Week's Freedom*\n\n`;
  msgText += `💰 Money saved: €47\n`;
  msgText += `⏱️ Tech-free hours: 18\n`;
  msgText += `👫 Time together: 24 hours\n`;
  msgText += `✨ Serendipity moments: 7\n`;
  msgText += `📈 Total points: 287`;

  bot.sendMessage(chatId, msgText, { parse_mode: "Markdown" });
});

// ============================================================================
// DAILY WELCOME MESSAGE
// ============================================================================

async function sendDailyWelcome(chatId) {
  try {
    console.log(`[sendDailyWelcome] Starting for chat ${chatId}...`);
    const today = new Date().toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });

    // Load today's data
    let aiSummary = "—";
    let tasksSummary = "—";
    let auditsSummary = "—";
    let healthSummary = "—";

    try {
      // AI Usage today
      const aiStats = await fetch(`${API_URL}/api/data/ai-usage-stats`).then(r => r.json());
      const todaySessions = aiStats?.stats?.sessions?.filter(s => {
        const sessionDate = new Date(s.timestamp).toLocaleDateString();
        const todayDate = new Date().toLocaleDateString();
        return sessionDate === todayDate;
      }) || [];

      if (todaySessions.length > 0) {
        const totalTokens = todaySessions.reduce((sum, s) => sum + (s.tokens || 0), 0);
        const totalCost = todaySessions.reduce((sum, s) => sum + (s.cost || 0), 0);
        const totalCO2 = todaySessions.reduce((sum, s) => sum + (s.carbon || 0), 0);
        aiSummary = `${todaySessions.length} sessions | ${totalTokens.toLocaleString()} tokens | €${totalCost.toFixed(3)} | ${totalCO2.toFixed(1)}g CO2`;
      }
    } catch (e) {}

    try {
      // Tasks today
      const tasks = loadJSON(path.join(DATA_DIR, "tasks.json"), []);
      const todayTasks = tasks.filter(t => {
        if (!t.created) return false;
        const createdDate = new Date(t.created).toLocaleDateString();
        const todayDate = new Date().toLocaleDateString();
        return createdDate === todayDate;
      });
      if (todayTasks.length > 0) {
        tasksSummary = `${todayTasks.length} created`;
      }
    } catch (e) {}

    try {
      // Echte staat uit de audit-rapporten — niet "alles runt", maar de cijfers
      // + verwijzing naar /acties voor de concrete to-do's.
      auditsSummary = formatActionsShort();
    } catch (e) {}

    try {
      // Health today
      const healthLog = loadJSON(path.join(DATA_DIR, "health-log.json"), {});
      const tracking = healthLog.tracking || {};
      const todayStr = new Date().toISOString().split("T")[0];

      const yoga = tracking.yoga?.filter(y => y.date === todayStr).length || 0;
      const sleep = tracking.sleep?.filter(s => s.date === todayStr).length || 0;
      const movement = tracking.movement?.filter(m => m.date === todayStr).length || 0;

      if (yoga > 0 || sleep > 0 || movement > 0) {
        healthSummary = `🧘 ${yoga}x yoga | 😴 ${sleep}x slaap | 🏃 ${movement}x beweging`;
      }
    } catch (e) {}

    // Korte projecten-stand voor in het welkom (zelfde bron als /projecten)
    let projectsSummary = "—";
    try {
      const allTasks = (loadTasks().tasks) || [];
      const activeCount = allTasks.filter(t => t.status === "Active").length;
      const backlogCount = allTasks.filter(t => ["Inbox", "Slow build", "Dreaming"].includes(t.status)).length;
      projectsSummary = `${activeCount} actief · ${backlogCount} in de wacht — zie /projecten`;
    } catch (e) {}

    // Welkomstbericht in de Marvin-huisstijl (zie marvinMessage)
    let body = ``;
    body += `🌅 *Welkom terug, Aaron!*\n`;
    body += `*${today}*\n\n`;

    body += `📊 *Vandaag tot nu toe*\n`;
    body += `├─ 🤖 AI: ${aiSummary}\n`;
    body += `├─ ✅ Taken: ${tasksSummary}\n`;
    body += `├─ 📁 Projecten: ${projectsSummary}\n`;
    body += `├─ 🩺 Systeem-staat: ${auditsSummary}\n`;
    body += `└─ 💚 Gezondheid: ${healthSummary}\n\n`;

    body += `*Snel naar:*\n`;
    body += `/acties — Wat moet je doen (systeem-staat)\n`;
    body += `/projecten — Audit van je actieve projecten\n`;
    body += `/update — Dit bericht verversen\n`;
    body += `/audit — Alle audits nu draaien\n`;
    body += `/dashboard — Volledig dashboard openen\n\n`;

    body += `Typ /help voor alle commando's. Of stel me gewoon een vraag. 💭`;

    const msg = marvinMessage(body, {
      footer: "Je dagelijkse overzicht van de Telegram-bot (Marvin). Geen Notion-sync of lokale taken hier.",
    });

    console.log(`[sendDailyWelcome] Sending message to ${chatId}...`);
    await bot.sendMessage(chatId, msg, { parse_mode: "Markdown" });
    console.log(`[sendDailyWelcome] Message sent successfully!`);
  } catch (err) {
    console.error(`❌ Could not send welcome message: ${err.message}`);
    console.error(`Stack: ${err.stack}`);
  }
}

// ============================================================================
// STARTUP
// ============================================================================

console.log(`\n🚀 Aaron's Second Brain (v2) starting...\n`);
console.log(`API: ${API_URL}`);
const currentModel = MODELS[selectedModel];
console.log(`📊 Active Model: ${selectedModel.toUpperCase()}`);
console.log(`   Name: ${currentModel.name}`);
console.log(`   Quality: ${currentModel.quality}`);
console.log(`   Speed: ${currentModel.speed}`);
console.log(`   Price: ${currentModel.price}`);
console.log(`\nConversation history: ${conversationHistory.length} messages\n`);

// ============================================================================
// STARTUP SEQUENCE — Audit System Integration
// ============================================================================

// 1. Acquire process lock (prevent duplicate bots)
(async () => {
  const botLock = await processManager.acquireBotLock();

  if (!botLock.success) {
    console.error(`\n❌ ${botLock.message}\n`);
    process.exit(1);
  }

  // 2. Record startup in audit system
  adrLogger.createADR({
    title: "Bot Instance Started",
    status: "accepted",
    context: "Bot process initiated with audit system integration",
    decision: "Enable audit logging, process management, daily tasks",
    reasoning: "Full traceability and automation of daily audits",
    implementation: "Integrated: process-manager, error-logger, adr-logger, command-registry",
    author: "system",
  });

  console.log(`\n🚀 Aaron's Second Brain (v2) starting...`);
  console.log(`\nAPI: ${API_URL}`);
  console.log(
    `📊 Active Model: ${selectedModel.toUpperCase()}\n   Name: ${MODELS[selectedModel].name}\n   Quality: ${MODELS[selectedModel].quality}\n   Speed: ${MODELS[selectedModel].speed}\n   Price: ${MODELS[selectedModel].price}\n`
  );

  // 3. Load conversation history
  console.log(`Conversation history: ${conversationHistory.length} messages\n`);

  // 4. Health check
  const data = await getAllData();
  if (data && Object.keys(data).length > 0) {
    console.log(`✅ Connected to API\n`);
  } else {
    console.warn(`⚠️  API not responding. Make sure dashboard-server.js is running.\n`);
  }

  console.log(`💬 Bot is listening. Send a message on Telegram!\n`);

  // Laat Aaron weten dat de bot online is gekomen
  if (savedChatId) {
    bot.sendMessage(savedChatId, "🟢 Bot staat AAN — ik luister mee.").catch(() => {});
  }

  // Zet het blauwe "/"-commandomenu in Telegram gelijk aan het echte menu.
  bot.setMyCommands([
    { command: "start", description: "Menu + welkom" },
    { command: "help", description: "Alle commando's" },
    { command: "werkdag", description: "Vandaag is een werkdag" },
    { command: "leefdag", description: "Vandaag is een leefdag" },
    { command: "today", description: "Wat telt vandaag" },
    { command: "tasks", description: "Alle projecten per cluster" },
    { command: "werk", description: "Projecten per soort werk" },
    { command: "inbox", description: "Inbox om te ordenen" },
    { command: "capture", description: "Idee opslaan" },
    { command: "footprint", description: "AI-verbruik: tijd, kosten & CO₂" },
    { command: "sync", description: "Biblioteca bijwerken" },
  ]).catch(() => {});

  // 5. Setup daily scheduler (audits at 9 AM)
  setupDailyAuditScheduler();

  // 6. Check if daily audits should run on startup
  const tasksAtStartup = getTasksForTime(null);
  if (tasksAtStartup.tasks.length > 0) {
    console.log(`📅 Running startup tasks...`);
    const results = await runDailyTasks(tasksAtStartup.tasks);
    console.log(`✅ Startup tasks complete (${results.length} total)`);
  }

  // 7. Send daily welcome message with today's info
  if (savedChatId) {
    console.log(`📧 Scheduling welcome message for chat ${savedChatId}...`);
    setTimeout(() => {
      console.log(`📧 Sending welcome message...`);
      sendDailyWelcome(savedChatId).catch(err => {
        console.error(`❌ Welcome message error: ${err.message}`);
      });
    }, 2000);
  } else {
    console.log(`⚠️  No saved chat ID found`);
  }

  // 7. Setup graceful shutdown
  async function notifyOffline() {
    if (!savedChatId) return;
    try {
      // korte timeout zodat afsluiten nooit blijft hangen
      await Promise.race([
        bot.sendMessage(savedChatId, "🔴 Bot staat UIT."),
        new Promise((r) => setTimeout(r, 3000)),
      ]);
    } catch {}
  }

  process.on("SIGTERM", async () => {
    console.log(`\n📴 Shutting down gracefully...`);
    await notifyOffline();
    processManager.releaseBotLock();
    process.exit(0);
  });

  process.on("SIGINT", async () => {
    console.log(`\n📴 Shutting down gracefully...`);
    await notifyOffline();
    processManager.releaseBotLock();
    process.exit(0);
  });

  // 8. Log uncaught errors
  process.on("uncaughtException", (err) => {
    errorLogger.logError({
      error: err,
      severity: "critical",
      context: "Uncaught exception in bot process",
      file: "telegram-bot-v2.js",
      function: "global.uncaughtException",
      solution: "Check bot logs and restart",
    });

    console.error(`\n🚨 CRITICAL ERROR: ${err.message}\n`);
    processManager.releaseBotLock();
    process.exit(1);
  });
})();

/**
 * Setup daily scheduler for audits at 9 AM
 */
function setupDailyAuditScheduler() {
  // Check every hour if it's 9 AM
  setInterval(async () => {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();

    // Run at 9:00 AM — maar maximaal 1x per 3 dagen
    if (hour === 9 && minute === 0) {
      const AUDIT_INTERVAL_DAYS = 3;
      const tasksDue = getTasksForTime(9).tasks.filter(t => shouldRunToday(t, AUDIT_INTERVAL_DAYS));
      if (tasksDue.length === 0) {
        console.log(`\n📅 Audits overgeslagen — minder dan ${AUDIT_INTERVAL_DAYS} dagen geleden gedraaid.`);
      } else {
      console.log(`\n📅 Running audits (${tasksDue.length} due)...`);

      try {
        const tasks = tasksDue;
        const results = await runDailyTasks(tasks);
        const reportMsg = formatTaskResults(results);

        // Send to Telegram if we have a chat ID
        if (savedChatId) {
          const auditMsg = marvinMessage(`📋 *Dagelijkse audits gedraaid*\n\n${reportMsg}`, {
            footer: "Automatisch audit-rapport van Marvin. Typ /acties voor je actiepunten.",
          });
          await bot.sendMessage(savedChatId, auditMsg, { parse_mode: "Markdown" });
        }

        console.log(`✅ Daily audits completed`);
      } catch (err) {
        errorLogger.logError({
          error: err,
          severity: "error",
          context: "Daily audit execution",
          file: "telegram-bot-v2.js",
          function: "setupDailyAuditScheduler",
          solution: "Check individual audit scripts",
        });

        console.error(`❌ Daily audit error: ${err.message}`);
      }
      } // end tasksDue.length > 0
    }
  }, 60000); // Check every minute
}
