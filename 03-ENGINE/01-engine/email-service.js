#!/usr/bin/env node

/**
 * email-service.js
 *
 * Sends notification summaries via Gmail.
 * Requires GMAIL_APP_PASSWORD in .env
 */

import "dotenv/config";
import nodemailer from "nodemailer";
import fs from "fs";
import path from "path";
import os from "os";
import { errorMessage } from "./secret-utils.js";

const HOME = process.env.HOME || os.homedir();
const NOTIFICATIONS_LOG = path.join(HOME, "Desktop/Aaron-System/01-DATA/data/notifications-log.json");

const EMAIL_FROM = process.env.EMAIL_FROM || "you@example.com";
const EMAIL_TO = process.env.EMAIL_TO || EMAIL_FROM;
const GMAIL_PASSWORD = process.env.GMAIL_APP_PASSWORD || "";

let transporter = null;

export function initializeEmail() {
  if (!GMAIL_PASSWORD) {
    console.warn("⚠️  GMAIL_APP_PASSWORD not set in .env");
    return false;
  }

  try {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: EMAIL_FROM,
        pass: GMAIL_PASSWORD,
      },
    });
    return true;
  } catch (e) {
    console.error("Failed to initialize email:", errorMessage(e));
    return false;
  }
}

export async function sendEmail({ subject, text, html }) {
  if (!transporter && !initializeEmail()) {
    console.warn("Email not configured");
    return false;
  }

  try {
    await transporter.sendMail({
      from: EMAIL_FROM,
      to: EMAIL_TO,
      subject,
      text,
      html,
    });
    console.log(`✅ Email sent to ${EMAIL_TO}`);
    return true;
  } catch (e) {
    console.error("Failed to send email:", errorMessage(e));
    return false;
  }
}

export async function sendNotificationSummary() {
  try {
    const notifications = JSON.parse(fs.readFileSync(NOTIFICATIONS_LOG, "utf-8")) || [];
    if (!notifications.length) {
      console.log("No notifications to send");
      return false;
    }

    const grouped = {
      small: notifications.filter(n => n.category === "small"),
      medium: notifications.filter(n => n.category === "medium"),
      large: notifications.filter(n => n.category === "large"),
    };

    const htmlLines = ["<h2>Notification Summary</h2>"];

    if (grouped.small.length > 0) {
      htmlLines.push("<h3>Quick Alerts</h3><ul>");
      grouped.small.slice(-5).forEach(n => {
        const time = new Date(n.timestamp).toLocaleTimeString();
        htmlLines.push(`<li><strong>${time}</strong> - ${n.message}</li>`);
      });
      htmlLines.push("</ul>");
    }

    if (grouped.medium.length > 0) {
      htmlLines.push("<h3>Reminders & Updates</h3><ul>");
      grouped.medium.slice(-5).forEach(n => {
        const time = new Date(n.timestamp).toLocaleTimeString();
        htmlLines.push(`<li><strong>${time}</strong> - ${n.message}</li>`);
      });
      htmlLines.push("</ul>");
    }

    if (grouped.large.length > 0) {
      htmlLines.push("<h3>Detailed Reports</h3><ul>");
      grouped.large.slice(-5).forEach(n => {
        const time = new Date(n.timestamp).toLocaleTimeString();
        htmlLines.push(`<li><strong>${time}</strong> - ${n.message}</li>`);
      });
      htmlLines.push("</ul>");
    }

    const sent = await sendEmail({
      subject: `Aaron Notifications — ${new Date().toLocaleDateString()}`,
      html: htmlLines.join("\n"),
    });
    if (!sent) return false;

    // Clear log after sending
    fs.writeFileSync(NOTIFICATIONS_LOG, JSON.stringify([], null, 2));
    return true;
  } catch (e) {
    console.error("Failed to send email:", errorMessage(e));
    return false;
  }
}

export async function testEmail() {
  if (initializeEmail()) {
    await sendNotificationSummary();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cmd = process.argv[2];
  if (cmd === "send") {
    initializeEmail();
    await sendNotificationSummary();
  } else {
    await testEmail();
  }
}
