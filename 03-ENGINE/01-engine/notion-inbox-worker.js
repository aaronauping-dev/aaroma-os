#!/usr/bin/env node

/**
 * notion-inbox-worker.js
 *
 * Local bridge from the Notion Universal Inbox to Aaron-System.
 *
 * Phase 2 role:
 * - Pull "new" items from the Notion Universal Inbox.
 * - Classify them locally with conservative rules.
 * - Auto-process only clear, low-risk items through the verified Actions API.
 * - Leave everything else triaged for Aaron/local AI review.
 *
 * Notion is the postbox. 01-DATA remains the source of truth.
 */

import "dotenv/config";
import fetch from "node-fetch";
import { runAction } from "./actions.js";
import fs from "fs";
import path from "path";
import os from "os";
import { applyNotificationCommand } from "./notifications.js";

const NOTION_VERSION = "2022-06-28";
const NOTION_API_KEY = process.env.NOTION_API_KEY || process.env.NOTION_TOKEN || "";
const DATABASE_ID =
  process.env.NOTION_UNIVERSAL_INBOX_DATABASE_ID ||
  process.env.NOTION_INBOX_DATABASE_ID ||
  "";

const PROCESS = process.argv.includes("--process");
const NOTIFY = process.argv.includes("--notify");
const HOME = process.env.HOME || os.homedir();
const CHAT_ID_PATH = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/telegram-chat-id.json");
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const LIMIT_ARG = process.argv.find((arg) => arg.startsWith("--limit="));
const LIMIT = LIMIT_ARG ? Number(LIMIT_ARG.split("=")[1]) || 10 : 10;

function requireConfig() {
  const missing = [];
  if (!NOTION_API_KEY) missing.push("NOTION_API_KEY");
  if (!DATABASE_ID) missing.push("NOTION_UNIVERSAL_INBOX_DATABASE_ID");
  if (missing.length) {
    console.error("\nMissing Notion config in evolving-agent/01-engine/.env:");
    missing.forEach((name) => console.error(`  ${name}=...`));
    console.error("\nPreview command after adding them:");
    console.error("  node notion-inbox-worker.js");
    console.error("\nProcess command:");
    console.error("  node notion-inbox-worker.js --process\n");
    process.exit(1);
  }
}

async function notion(path, options = {}) {
  const response = await fetch(`https://api.notion.com/v1${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${NOTION_API_KEY}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.message || `Notion HTTP ${response.status}`;
    throw new Error(message);
  }
  return data;
}

function loadDefaultChatId() {
  try {
    if (fs.existsSync(CHAT_ID_PATH)) {
      return String(JSON.parse(fs.readFileSync(CHAT_ID_PATH, "utf-8")) || "").trim();
    }
  } catch {
    return "";
  }
  return "";
}

async function sendTelegram(chatId, text) {
  if (!NOTIFY) return;
  if (!TELEGRAM_BOT_TOKEN) {
    console.warn("Telegram notification skipped: TELEGRAM_BOT_TOKEN missing.");
    return;
  }
  const targetChatId = String(chatId || loadDefaultChatId()).trim();
  if (!targetChatId) {
    console.warn("Telegram notification skipped: no chat id found.");
    return;
  }

  try {
    // Add clear agent identification to all messages from this service
    const identifiedText = `📍 *LOCAL AGENT — Notion Inbox Worker*\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n${text}\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nℹ️ Dit bericht komt van je lokale Notion inbox processor.`;

    const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: targetChatId,
        text: identifiedText,
        disable_web_page_preview: true,
        parse_mode: "Markdown",
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      console.warn(`Telegram notification failed: ${data.description || response.status}`);
    }
  } catch (error) {
    console.warn(`Telegram notification failed: ${error.message}`);
  }
}

function plainText(richText = []) {
  return richText.map((part) => part.plain_text || "").join("").trim();
}

function propertyText(page, name) {
  const prop = page.properties?.[name];
  if (!prop) return "";
  if (prop.type === "title") return plainText(prop.title);
  if (prop.type === "rich_text") return plainText(prop.rich_text);
  if (prop.type === "select") return prop.select?.name || "";
  if (prop.type === "date") return prop.date?.start || "";
  if (prop.type === "checkbox") return String(prop.checkbox);
  return "";
}

function textProp(value) {
  return { rich_text: [{ text: { content: String(value || "").slice(0, 1900) } }] };
}

function selectProp(value) {
  return value ? { select: { name: value } } : { select: null };
}

function dateProp(value = new Date().toISOString()) {
  return { date: { start: value } };
}

function checkboxProp(value) {
  return { checkbox: Boolean(value) };
}

async function queryNewInboxItems() {
  return await notion(`/databases/${DATABASE_ID}/query`, {
    method: "POST",
    body: JSON.stringify({
      page_size: LIMIT,
      filter: {
        or: [
          { property: "Status", select: { equals: "new" } },
          { property: "Status", select: { is_empty: true } },
        ],
      },
      sorts: [{ property: "Created", direction: "ascending" }],
    }),
  });
}

async function updateInboxItem(pageId, fields) {
  return await notion(`/pages/${pageId}`, {
    method: "PATCH",
    body: JSON.stringify({ properties: fields }),
  });
}

function classify(message) {
  const text = String(message || "")
    .replace(/\\+\s*$/g, "")
    .trim();
  const lower = text.toLowerCase();

  if (
    /^(cd|npm|node|bash|zsh|python3?|curl|git|nano|cat|sed|rg|ls|pwd|open)\b/m.test(lower) ||
    lower.includes("/aaron-system/")
  ) {
    return {
      category: "system",
      destination: "Manual Review",
      auto: false,
      ignore: true,
      reason: "Lijkt op Terminal/script-tekst, geen persoonlijke capture",
    };
  }

  const healthTypes = [
    ["coldPlunge", ["cold plunge", "koud", "ijsbad", "koude douche"]],
    ["strength", ["strength", "kracht", "push-up", "pushup", "gym", "training"]],
    ["sleep", ["sleep", "slaap", "geslapen"]],
    ["massage", ["massage"]],
    ["movement", ["wandeling", "walk", "gelopen", "beweging", "movement"]],
    ["yoga", ["yoga"]],
  ];

  for (const [type, needles] of healthTypes) {
    if (needles.some((needle) => lower.includes(needle))) {
      return {
        category: "health",
        destination: "01-DATA",
        action: "log_health",
        fields: { type, note: text },
        auto: true,
        reason: `Duidelijke health-log: ${type}`,
      };
    }
  }

  if (/^(idee|idea|onthoud|capture|voor later)\s*[:\-]/i.test(text)) {
    return {
      category: "capture",
      destination: "01-DATA",
      action: "capture",
      fields: { text, domain: "", type: "idea" },
      auto: true,
      reason: "Expliciete capture/inbox trigger",
    };
  }

  if (/(premiere|editing|edit|montage|kleurcorrectie|timeline)/i.test(text)) {
    return {
      category: "editing_learning",
      destination: "01-DATA",
      auto: false,
      reason: "Editing-log herkend, maar uren/topic moeten eerst duidelijk zijn",
    };
  }

  if (/^mantra\s*[:\-]/i.test(text)) {
    return {
      category: "reflection",
      destination: "Manual Review",
      auto: false,
      reason: "Mantra/intentie herkend; mantras.json blijft apart van taken",
    };
  }

  const focusMatch = text.match(/^(focus|prioriteit|priority)\s*[:\-]\s*(.+)$/i);
  if (focusMatch || lower.includes("focus deze week")) {
    const title = focusMatch ? focusMatch[2].trim() : text;
    return {
      category: "task",
      destination: "01-DATA",
      action: "add_task",
      fields: {
        title,
        kind: "focus",
        status: "next",
        priority: "high",
        area: guessTaskArea(title),
        source: "telegram",
        note: text,
      },
      auto: true,
      reason: "Focus is een actieve prioriteit/taak, niet een mantra",
    };
  }

  const taskMatch = text.match(/^(taak|todo|to do|doe|moet)\s*[:\-]\s*(.+)$/i);
  if (taskMatch) {
    const title = taskMatch[2].trim();
    return {
      category: "task",
      destination: "01-DATA",
      action: "add_task",
      fields: {
        title,
        kind: "task",
        status: "inbox",
        priority: "medium",
        area: guessTaskArea(title),
        source: "telegram",
        note: text,
      },
      auto: true,
      reason: "Expliciete taak trigger",
    };
  }

  if (/(bon|receipt|factuur|btw|belasting|moneybird)/i.test(text)) {
    return {
      category: "finance",
      destination: "Finance Sheet",
      auto: false,
      reason: "Finance blijft apart van 01-DATA",
    };
  }

  if (/(reel|video|content|hook|script|voiceover|caption|carousel|short)/i.test(text)) {
    return {
      category: "content",
      destination: "Content Machine",
      auto: false,
      reason: "Contentidee; later naar Content Machine routeren",
    };
  }

  if (/^(onderzoek|research)\s*[:\-]/i.test(text)) {
    return {
      category: "research",
      destination: "Research",
      auto: false,
      reason: "Researchvraag; later naar Research Queue routeren",
    };
  }

  return {
    category: "unknown",
    destination: "Manual Review",
    auto: false,
    reason: "Niet duidelijk genoeg om veilig te schrijven",
  };
}

function guessTaskArea(text) {
  const lower = String(text || "").toLowerCase();
  if (/(content|video|reel|editing|premiere|foto|photo|script)/.test(lower)) return "Content";
  if (/(aaroma|diner|menu|klant|booking|website|private dining)/.test(lower)) return "Aaroma";
  if (/(btw|belasting|bon|finance|geld|moneybird|invoice|factuur)/.test(lower)) return "Finance";
  if (/(yoga|slaap|sleep|health|sport|kracht|wandeling)/.test(lower)) return "Health";
  if (/(n8n|notion|systeem|system|codex|automation|api)/.test(lower)) return "System";
  if (/(research|onderzoek|leren|course|cursus)/.test(lower)) return "Research";
  return "Personal";
}

async function processPage(page) {
  const rawMessage = propertyText(page, "Raw Message") || propertyText(page, "Name");
  const chatId = propertyText(page, "Chat ID") || loadDefaultChatId();
  const notificationCommand = applyNotificationCommand(rawMessage);
  if (PROCESS && notificationCommand) {
    const status = notificationCommand.changed ? "processed" : "triaged";
    await updateInboxItem(page.id, {
      Category: selectProp("system"),
      Destination: selectProp("Manual Review"),
      Status: selectProp(status),
      "Needs Review": checkboxProp(false),
      "Processed By": selectProp("Local AI"),
      "Processed At": dateProp(),
      Result: textProp(notificationCommand.message),
    });
    console.log(`Notification command: ${propertyText(page, "Name") || page.id}`);
    console.log(`  ${notificationCommand.message.split("\n")[0]}`);
    await sendTelegram(chatId, notificationCommand.message);
    return;
  }

  const route = classify(rawMessage);
  const name = propertyText(page, "Name") || page.id;

  if (!PROCESS) {
    console.log(`\n- ${name}`);
    console.log(`  message: ${rawMessage}`);
    console.log(`  route: ${route.category} -> ${route.destination}`);
    console.log(`  auto: ${route.auto ? "yes" : "no"}`);
    console.log(`  reason: ${route.reason}`);
    return;
  }

  if (!route.auto) {
    if (route.ignore) {
      await updateInboxItem(page.id, {
        Category: selectProp(route.category),
        Destination: selectProp(route.destination),
        Status: selectProp("ignored"),
        "Needs Review": checkboxProp(false),
        "Processed By": selectProp("Local AI"),
        "Processed At": dateProp(),
        Result: textProp(route.reason),
      });
      console.log(`Ignored: ${name} (${route.category})`);
      return;
    }

    await updateInboxItem(page.id, {
      Category: selectProp(route.category),
      Destination: selectProp(route.destination),
      Status: selectProp("triaged"),
      "Needs Review": checkboxProp(true),
      "Processed By": selectProp("Local AI"),
      "Processed At": dateProp(),
      Result: textProp(`Gecategoriseerd, niet automatisch verwerkt. ${route.reason}`),
    });
    console.log(`Triaged: ${name} (${route.category})`);
    await sendTelegram(
      chatId,
      `Ik heb je inbox-item bekeken, maar nog niet opgeslagen.\n\n"${rawMessage}"\n\nRoute: ${route.category} -> ${route.destination}\nWaarom: ${route.reason}`
    );
    return;
  }

  const result = await runAction(route.action, route.fields);
  if (result.verified) {
    await updateInboxItem(page.id, {
      Category: selectProp(route.category),
      Destination: selectProp(route.destination),
      Status: selectProp("processed"),
      "Needs Review": checkboxProp(false),
      "Processed By": selectProp("Local AI"),
      "Processed At": dateProp(),
      Result: textProp(result.message),
    });
    console.log(`Processed: ${name}`);
    console.log(`  ${result.message}`);
    await sendTelegram(chatId, result.message);
  } else {
    await updateInboxItem(page.id, {
      Category: selectProp(route.category),
      Destination: selectProp(route.destination),
      Status: selectProp("error"),
      "Needs Review": checkboxProp(true),
      "Processed By": selectProp("Local AI"),
      "Processed At": dateProp(),
      Result: textProp(result.message || result.error || "Action failed"),
    });
    console.log(`Error: ${name}`);
    console.log(`  ${result.message || result.error}`);
    await sendTelegram(
      chatId,
      `Niet opgeslagen.\n\n"${rawMessage}"\n\n${result.message || result.error || "Onbekende fout"}`
    );
  }
}

async function main() {
  requireConfig();

  console.log(PROCESS ? "\nProcessing Notion inbox..." : "\nPreviewing Notion inbox...");
  const data = await queryNewInboxItems();
  const pages = data.results || [];

  if (!pages.length) {
    console.log("No new inbox items found.");
    return;
  }

  for (const page of pages) {
    await processPage(page);
  }

  if (!PROCESS) {
    console.log("\nPreview only. To process safe items, run:");
    console.log("  node notion-inbox-worker.js --process\n");
    console.log("To process and send Telegram confirmations, run:");
    console.log("  node notion-inbox-worker.js --process --notify\n");
  }
}

main().catch((error) => {
  console.error(`\nNotion inbox worker failed: ${error.message}\n`);
  process.exit(1);
});
