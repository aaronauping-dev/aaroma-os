/**
 * sync-wake-schedule.mjs  (draait als root via launchd)
 *
 * Plant macOS-wektijden ~1 minuut vóór elke reminder in notifications.json, zodat
 * de Mac net op tijd wakker is en de reminder-service het bericht OP TIJD stuurt
 * (geen "ingehaald" meer). Blijft synchroon: leest de tijden live uit je config.
 *
 * pmset vereist root → dit script hoort onder een root-LaunchDaemon te draaien.
 * Test zonder root:  DRYRUN=1 node sync-wake-schedule.mjs
 */

import fs from "fs";
import { execSync } from "child_process";

const NOTIF = "~/Aaron-System/01-DATA/data/notifications.json";
const PMSET = "/usr/bin/pmset";
const DRY = !!process.env.DRYRUN;

const pad = (n) => String(n).padStart(2, "0");

const cfg = JSON.parse(fs.readFileSync(NOTIF, "utf-8"));

// Wektijden voor één specifieke dag (respecteert eenmalige reminders).
function wakeTimesForDay(d) {
  const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const times = new Set();
  for (const r of Object.values(cfg.reminders || {})) {
    if (!r.enabled || !/^\d{1,2}:\d{2}$/.test(r.time || "")) continue;
    if (r.oneTimeDate && r.oneTimeDate !== iso) continue; // eenmalig: alleen op zijn datum
    let [h, m] = r.time.split(":").map(Number);
    m -= 1;                       // 1 minuut eerder wakker
    if (m < 0) { m = 59; h = (h + 23) % 24; }
    times.add(`${pad(h)}:${pad(m)}:00`);
  }
  return [...times].sort();
}

let count = 0;
const allTimes = new Set();
for (const off of [0, 1, 2]) {     // vandaag (resterend), morgen, overmorgen
  const d = new Date();
  d.setDate(d.getDate() + off);
  const dateMMDD = `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
  for (const t of wakeTimesForDay(d)) {
    allTimes.add(t);
    const cmd = `${PMSET} schedule wake "${dateMMDD} ${t}"`;
    if (DRY) { console.log("zou draaien:", cmd); count++; continue; }
    try { execSync(cmd); count++; } catch { /* tijd in verleden → overslaan */ }
  }
}
console.log(`[wake-sync] ${count} wake-events gepland · tijden: ${[...allTimes].sort().join(", ")}`);
