#!/usr/bin/env node

/**
 * security-daily-email.js
 *
 * Runs the Security & Privacy Analyzer, then emails Aaron a plain-language
 * to-do list of what needs to be done. Built to be run once a day (9:00)
 * by a launchd job, but you can also run it by hand:
 *
 *     node security-daily-email.js
 *
 * Needs in .env: EMAIL_FROM, EMAIL_TO, GMAIL_APP_PASSWORD
 */

import "dotenv/config";
import nodemailer from "nodemailer";
import fs from "fs";
import path from "path";
import os from "os";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOME = process.env.HOME || os.homedir();
const REPORT = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/security-audit-report.json");

const EMAIL_FROM = process.env.EMAIL_FROM;
const EMAIL_TO = process.env.EMAIL_TO || EMAIL_FROM;
const GMAIL_PASSWORD = process.env.GMAIL_APP_PASSWORD;

const PRIORITY_LABEL = {
  1: "🔴 Urgent",
  2: "🟠 Belangrijk",
  3: "🟡 Binnenkort",
  4: "🟢 Goed om te weten",
};

function runAnalyzer() {
  try {
    execSync("node security-analyzer.js", { cwd: __dirname, stdio: "ignore" });
  } catch (e) {
    console.error("⚠️  Analyzer kon niet draaien:", e.message);
  }
}

function buildHtml(audit) {
  const recs = audit.recommendations || [];
  const scores = audit.scores || {};
  const date = new Date().toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });

  const scoreLine = Object.entries(scores)
    .map(([k, v]) => `${k}: ${v}/100`)
    .join(" &nbsp;·&nbsp; ");

  const lines = [];
  lines.push(`<div style="font-family:-apple-system,Helvetica,Arial,sans-serif;color:#1d1d1f;max-width:600px">`);
  lines.push(`<h2 style="margin-bottom:2px">🔒 Security check — ${date}</h2>`);
  lines.push(`<p style="color:#6e6e73;font-size:13px;margin-top:0">${scoreLine}</p>`);

  if (recs.length === 0) {
    lines.push(`<p style="font-size:16px">✅ <strong>Niks te doen vandaag.</strong> Alles staat goed.</p>`);
  } else {
    lines.push(`<p style="font-size:15px"><strong>${recs.length} ding${recs.length > 1 ? "en" : ""} om naar te kijken:</strong></p>`);
    recs.forEach((r, i) => {
      const label = PRIORITY_LABEL[r.priority] || "•";
      lines.push(`<div style="border-left:3px solid #d2d2d7;padding:8px 14px;margin:14px 0;background:#f5f5f7;border-radius:6px">`);
      lines.push(`<div style="font-size:12px;color:#6e6e73">${label}${r.impact ? " &nbsp;·&nbsp; " + r.impact : ""}</div>`);
      lines.push(`<div style="font-size:16px;font-weight:600;margin:4px 0">${i + 1}. ${r.title}</div>`);
      if (r.description) lines.push(`<div style="font-size:14px;margin:4px 0">${r.description}</div>`);
      if (r.action) lines.push(`<div style="font-size:14px;margin-top:6px"><strong>Doen:</strong> ${r.action}</div>`);
      lines.push(`</div>`);
    });
    lines.push(`<p style="font-size:13px;color:#6e6e73">Wil je deze samen afwerken? Open Claude Code en typ <code>/security-todos</code>.</p>`);
  }

  lines.push(`</div>`);
  return lines.join("\n");
}

async function main() {
  if (!GMAIL_PASSWORD || !EMAIL_FROM) {
    console.error("❌ EMAIL_FROM of GMAIL_APP_PASSWORD ontbreekt in .env");
    process.exit(1);
  }

  runAnalyzer();

  let audit;
  try {
    audit = JSON.parse(fs.readFileSync(REPORT, "utf8"));
  } catch (e) {
    console.error("❌ Kon security-rapport niet lezen:", e.message);
    process.exit(1);
  }

  const recs = audit.recommendations || [];
  const subject =
    recs.length === 0
      ? `🔒 Security: alles veilig — ${new Date().toLocaleDateString("nl-NL")}`
      : `🔒 Security: ${recs.length} to-do${recs.length > 1 ? "'s" : ""} — ${new Date().toLocaleDateString("nl-NL")}`;

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: EMAIL_FROM, pass: GMAIL_PASSWORD },
  });

  await transporter.sendMail({
    from: EMAIL_FROM,
    to: EMAIL_TO,
    subject,
    html: buildHtml(audit),
  });

  console.log(`✅ Security-mail verstuurd naar ${EMAIL_TO} (${recs.length} to-do's)`);
}

main().catch((e) => {
  console.error("❌ Mislukt:", e.message);
  process.exit(1);
});
