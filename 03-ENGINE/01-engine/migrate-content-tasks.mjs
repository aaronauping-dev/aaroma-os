/**
 * migrate-content-tasks.mjs  (eenmalig)
 *
 * Brengt de 15 losse content-taken uit
 *   02-CONTEXT/01-aaron/data/content-production-tasks.json
 * over naar de ENE hoofdlijst (01-DATA/data/tasks.json) als Inbox-taken,
 * met hun soort werk al ingevuld. Maakt eerst een backup.
 *
 * Daarna hangt alles aan dezelfde lijst en orden je verder met de bot.
 */

import fs from "fs";
import path from "path";
import os from "os";

const HOME = process.env.HOME || os.homedir();
const ROOT = path.join(HOME, "Desktop", "Aaron-System");
const TASKS_PATH = path.join(ROOT, "01-DATA", "data", "tasks.json");

// De 15 content-taken, in volgorde C1..C15, met hun soort werk.
// workType is puur ter info hier; de echte indeling staat in work-types.js (OVERRIDES).
const CONTENT_TASKS = [
  { title: "Test Fujifilm XT4 + DJI Pocket gimbal", priority: "high",   due: "2026-06-12", area: "Aaroma Content", note: "Schiet 3-5 testvideo's met gimbal; let op stabilisatie en frame rate." },
  { title: "Licht, hoeken en pacing verfijnen uit testvideo's", priority: "high",   due: "2026-06-15", area: "Aaroma Content", note: "Bekijk testbeelden en leg vast wat werkt (hoeken, licht, audio)." },
  { title: "Overhead rig opzetten", priority: "medium", due: "2026-06-12", area: "Aaroma Content", note: "Overhead rig met goed licht voor macro/techniek-shots." },
  { title: "Content-kalender (90 dagen) afmaken", priority: "high",   due: "2026-06-10", area: "Aaroma Content", note: "Publicatiedatums per serie, productie-tijdlijn." },
  { title: "Notion 'Content Ideas' database maken", priority: "medium", due: "2026-06-12", area: "System", note: "Velden: Serie, Titel, Status, Due, Notes. Views: per serie, per status, kalender." },
  { title: "Notion 'Production Log' database maken", priority: "medium", due: "2026-06-12", area: "System", note: "Track: titel, serie, opname-datum, publicatie-datum, views, comments." },
  { title: "YouTube Analytics database maken", priority: "low",    due: "2026-06-12", area: "System", note: "Maandelijks: views, watch time, subscribers, top video." },
  { title: "YouTube-kanaal opzetten", priority: "high",   due: "2026-06-15", area: "Aaroma Content", note: "Kanaal maken/activeren; channel art, beschrijving, links." },
  { title: "5 YouTube-playlists maken (1 per serie)", priority: "medium", due: "2026-06-15", area: "Aaroma Content", note: "Serie 1 t/m 5 als aparte playlists." },
  { title: "Mappenstructuur voor videobestanden", priority: "medium", due: "2026-06-10", area: "System", note: "~/aaroma_content: raw-footage, projects (per serie), published, archive." },
  { title: "Analytics-tracking opzetten (JSON/Notion)", priority: "low",    due: "2026-06-20", area: "System", note: "data/content_analytics.json voor views, engagement, groei." },
  { title: "3-5 test-techniekvideo's schieten", priority: "high",   due: "2026-06-12", area: "Aaroma Content", note: "Ongeedit; test overhead + close-up, DJI Pocket beweging." },
  { title: "Volgende client-diner kiezen om te filmen", priority: "high",   due: "2026-06-20", area: "Aaroma Content", note: "Check boekingen, vraag client toestemming voor behind-the-scenes." },
  { title: "Notion-systeem visueel documenteren", priority: "medium", due: "2026-06-20", area: "System", note: "Screens van workflow: meal planning, shopping, prep." },
  { title: "3 essay-onderwerpen uitwerken", priority: "low",    due: "2026-07-01", area: "Aaroma Content", note: "Brain dump: wat maakt eten memorabel? Tempel-keuken? Ervaring + emotie + context?" },
];

function load() {
  return JSON.parse(fs.readFileSync(TASKS_PATH, "utf-8"));
}

function main() {
  const data = load();
  const tasks = data.tasks || [];

  // Veiligheid: niet dubbel migreren.
  if (tasks.some((t) => t.source === "content-migration-2026-06-09")) {
    console.log("Migratie al uitgevoerd — geen actie.");
    return;
  }

  // 1) Backup
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = TASKS_PATH.replace(/\.json$/, `.pre-content-merge-${stamp}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(data, null, 2));
  console.log("Backup gemaakt:", backupPath);

  // 2) Toevoegen
  let no = Math.max(0, ...tasks.map((t) => t.no || 0)) + 1;
  let id = Math.max(0, ...tasks.map((t) => t.id || 0)) + 1;
  const nowIso = new Date().toISOString();

  for (const c of CONTENT_TASKS) {
    const isContent = c.area === "Aaroma Content";
    tasks.push({
      id: id++,
      title: c.title,
      status: "Inbox",
      kind: "task",
      area: c.area,
      domains: isContent ? ["Aaroma Content", "Video"] : [c.area],
      energy: "",
      nextAction: "",
      nextActionDate: "",
      revisitDate: "",
      priority: c.priority,
      dueDate: c.due,
      source: "content-migration-2026-06-09",
      note: c.note,
      capturedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      no: no++,
      clusterId: "",
    });
  }

  data.tasks = tasks;
  data.nextNo = no;
  data.updatedAt = nowIso;
  fs.writeFileSync(TASKS_PATH, JSON.stringify(data, null, 2));

  console.log(`Toegevoegd: ${CONTENT_TASKS.length} content-taken (#${no - CONTENT_TASKS.length} t/m #${no - 1}).`);
  console.log(`Hoofdlijst telt nu ${tasks.length} taken.`);
}

main();
