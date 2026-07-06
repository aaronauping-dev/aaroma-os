#!/usr/bin/env node
/**
 * build-home.js — bouwt Home.html (jouw homepage) uit al je data.
 *
 * Werkt volledig offline: alle data wordt in de HTML gebakken, alle diagrammen
 * zijn inline SVG. Geen internet nodig om de pagina te openen.
 *
 * Bronnen:
 *   ~/Desktop/Aaron-System/01-DATA/* (mantras, health, gesprekken, model)
 *   ~/Aaron-System/02-CONTEXT/*                (identiteit, domeinen)
 *   03-ENGINE/00-identity/*     (core-profile, decision-data, biblioteca-library, journal)
 *
 * Draai handmatig:  node build-home.js
 * Output:           03-ENGINE/Home.html
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");          // 03-ENGINE/
const HOME = process.env.HOME || process.env.USERPROFILE;
const SYSTEM_ROOT = path.join(HOME, "Desktop", "Aaron-System");
const BIB = path.join(SYSTEM_ROOT, "01-DATA");
const BIB_DATA = path.join(BIB, "data");
const ICM = path.join(HOME, "Desktop", "Aaron-System", "02-CONTEXT");
const IDENT = path.join(ROOT, "00-identity");
const OUT = path.join(ROOT, "Home.html");

// ---- veilige lezers (geven default terug als bestand mist) ----
const readText = (p, d = "") => { try { return fs.readFileSync(p, "utf-8"); } catch { return d; } };
const readJSON = (p, d) => { try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return d; } };
const esc = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---- data inladen ----
const bib = readJSON(path.join(BIB, "biblioteca-data.json"), {});
const mantras = readJSON(path.join(BIB_DATA, "mantras.json"), { daily: [], weekly: [], focusAreas: [], currentFocus: "—" });
const health = readJSON(path.join(BIB_DATA, "health-log.json"), {});
const historyRaw = readJSON(path.join(BIB_DATA, "conversations", "conversation-history.json"), []);
const history = Array.isArray(historyRaw) ? historyRaw : [];
const modelChoice = readJSON(path.join(BIB_DATA, "model-choice.json"), "haiku");
const library = readJSON(path.join(IDENT, "biblioteca-library.json"), {});
const coreProfile = readText(path.join(IDENT, "aaron-core-profile.md"), "");
const decisionData = readText(path.join(IDENT, "aaron-decision-data.md"), "");
const journal = readText(path.join(IDENT, "journal.md"), "");

// ---- afgeleide cijfers ----
const exchanges = history.filter((m) => m && m.role === "user").length;
const gardenChats = (journal.match(/\*\*Me:\*\*/g) || []).length;
const values = Array.isArray(bib.values) ? bib.values : [];
const focusAreas = Array.isArray(mantras.focusAreas) ? mantras.focusAreas : [];
const todayMantra =
  (mantras.daily && mantras.daily.length
    ? (typeof mantras.daily.at(-1) === "string" ? mantras.daily.at(-1) : mantras.daily.at(-1).mantra)
    : null) || "Clarity of vision guides every choice; presence builds the foundation.";
const sleepArr = health.sleepHours || [];
const lastSleep = sleepArr.length ? `${sleepArr.at(-1).hours} u` : "—";
const modelNames = { haiku: "⚡ Haiku", sonnet: "⚖️ Sonnet", opus: "🧠 Opus" };

// energy givers / drainers uit het core-profile parsen
function bulletsUnder(md, heading) {
  const re = new RegExp(`##+\\s*${heading}[^\\n]*\\n([\\s\\S]*?)(?=\\n##|$)`, "i");
  const m = md.match(re);
  if (!m) return [];
  return (m[1].match(/^[-*]\s+\*\*(.+?)\*\*/gm) || []).map((l) => l.replace(/^[-*]\s+\*\*(.+?)\*\*.*/, "$1"));
}
const givers = bulletsUnder(coreProfile, "What Gives Me Energy");
const drainers = bulletsUnder(coreProfile, "What Drains Me");

// patronen + counts uit de decision-data tabel parsen
function patternsFromTable(md) {
  const out = [];
  const re = /^\|\s*([A-Za-z][^|]+?)\s*\|\s*(\d+)\s*\|/gm;
  let m;
  while ((m = re.exec(md)) !== null) {
    const name = m[1].trim();
    if (/^pattern$/i.test(name) || /^-+$/.test(name)) continue;
    out.push({ name, count: parseInt(m[2], 10) });
  }
  return out;
}
const patterns = patternsFromTable(decisionData);

// recente beslissingen (### Decision #N: titel)
function decisions(md) {
  const out = [];
  const re = /###\s*Decision\s*#\d+:\s*(.+?)\n([\s\S]*?)(?=\n###\s|\n##\s|$)/g;
  let m;
  while ((m = re.exec(md)) !== null) {
    const title = m[1].trim();
    const body = m[2];
    const grab = (label) => {
      const r = new RegExp(`\\*\\*${label}\\*\\*:?\\s*(.+)`, "i");
      const mm = body.match(r);
      return mm ? mm[1].trim() : "";
    };
    out.push({ title, lesson: grab("Lesson"), pattern: grab("Pattern"), date: grab("Date") });
  }
  return out;
}
const decisionList = decisions(decisionData);

// ---- kleine SVG-helpers (offline diagrammen) ----
const PALETTE = ["#2f4538", "#b8893b", "#7a8b6f", "#c9a227", "#5b6e57", "#9a8c72", "#3f5a48", "#d4b483"];

function donut(items, size = 170) {
  // items: [{label, value}]
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  const r = size / 2, cx = r, cy = r, rad = r - 6, inner = rad * 0.58;
  let a0 = -Math.PI / 2;
  const arcs = items.map((it, i) => {
    const frac = it.value / total;
    const a1 = a0 + frac * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const x0 = cx + rad * Math.cos(a0), y0 = cy + rad * Math.sin(a0);
    const x1 = cx + rad * Math.cos(a1), y1 = cy + rad * Math.sin(a1);
    const xi1 = cx + inner * Math.cos(a1), yi1 = cy + inner * Math.sin(a1);
    const xi0 = cx + inner * Math.cos(a0), yi0 = cy + inner * Math.sin(a0);
    a0 = a1;
    return `<path d="M${x0} ${y0} A${rad} ${rad} 0 ${large} 1 ${x1} ${y1} L${xi1} ${yi1} A${inner} ${inner} 0 ${large} 0 ${xi0} ${yi0} Z" fill="${PALETTE[i % PALETTE.length]}"/>`;
  }).join("");
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img">${arcs}<circle cx="${cx}" cy="${cy}" r="${inner - 1}" fill="#fff"/><text x="${cx}" y="${cy - 4}" text-anchor="middle" font-family="Georgia,serif" font-size="22" fill="#2f4538">${total}</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" font-family="system-ui" font-size="10" fill="#9a8c72">totaal</text></svg>`;
}

function legend(items) {
  return `<div class="legend">${items.map((it, i) =>
    `<span><i style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(it.label)}</span>`).join("")}</div>`;
}

function hbars(items, max) {
  const mx = max || Math.max(1, ...items.map((i) => i.value));
  return `<div class="bars">${items.map((it, i) =>
    `<div class="bar-row"><span class="bar-label">${esc(it.label)}</span><span class="bar-track"><span class="bar-fill" style="width:${(it.value / mx) * 100}%;background:${PALETTE[i % PALETTE.length]}"></span></span><span class="bar-num">${it.value}</span></div>`
  ).join("")}</div>`;
}

const chip = (t, cls = "") => `<span class="chip ${cls}">${esc(t)}</span>`;

// ---- secties bouwen ----
const valuesDonut = values.length
  ? `<div class="chart-row">${donut(values.map((v) => ({ label: v, value: 1 })))}<div>${legend(values.map((v) => ({ label: v })))}</div></div>`
  : `<p class="muted">Nog geen waarden geladen.</p>`;

const energyHtml = (givers.length || drainers.length)
  ? `<div class="two-col">
       <div class="energy-box give"><h4>⚡ Geeft energie</h4>${givers.map((g) => chip(g, "give")).join("")}</div>
       <div class="energy-box drain"><h4>🪫 Kost energie</h4>${drainers.map((d) => chip(d, "drain")).join("")}</div>
     </div>`
  : `<p class="muted">Vul je core-profile aan om energie te tonen.</p>`;

const patternsHtml = patterns.length
  ? hbars(patterns.map((p) => ({ label: p.name, value: p.count })))
  : `<p class="muted">Nog geen patronen gelogd.</p>`;

const decisionsHtml = decisionList.length
  ? decisionList.map((d) =>
      `<div class="entry"><div class="entry-date">${esc(d.date || "")} · ${esc(d.pattern || "")}</div><strong>${esc(d.title)}</strong>${d.lesson ? `<p class="lesson">💡 ${esc(d.lesson)}</p>` : ""}</div>`
    ).join("")
  : `<p class="muted">Nog geen beslissingen gelogd.</p>`;

function libSection(key, icon, title) {
  const arr = Array.isArray(library[key]) ? library[key] : [];
  if (!arr.length) return "";
  const statusEmoji = { idea: "💭", researching: "🔍", planned: "📅", done: "✅", loved: "❤️" };
  return `<div class="lib-block"><h4>${icon} ${title}</h4>${arr.map((it) =>
    `<div class="lib-item"><div class="lib-head"><strong>${esc(it.name)}</strong> ${statusEmoji[it.status] || ""}</div>
     <div class="lib-meta">${esc(it.theme || "")}${it.place ? " · " + esc(it.place) : ""}</div>
     ${it.why ? `<div class="lib-why">${esc(it.why)}</div>` : ""}</div>`
  ).join("")}</div>`;
}

const libraryHtml = ["festivals", "books", "food", "music"].map((k) => {
  const titles = { festivals: ["🎪", "Festivals"], books: ["📖", "Boeken"], food: ["🍲", "Eten & Keuken"], music: ["🎹", "Muziek"] };
  return libSection(k, titles[k][0], titles[k][1]);
}).join("");

// domeinen
const d = bib.domains || {};
const domainsHtml = `
  ${d.aaroma ? `<div class="card domain"><div class="card-label">🍽️ ${esc(d.aaroma.name || "Aaroma")}</div><p>${esc(d.aaroma.focus || "")}</p><p class="muted">${esc(d.aaroma.currentFocus || "")}</p></div>` : ""}
  ${d.creative?.music ? `<div class="card domain"><div class="card-label">🎹 Muziek</div><p>${esc(d.creative.music.deepMeaning || "")}</p></div>` : ""}
  ${d.creative?.video ? `<div class="card domain"><div class="card-label">🎬 Video</div><p>${esc(d.creative.video.currentFocus || "")}</p><p class="muted">${esc(d.creative.video.goal || "")}</p></div>` : ""}
`;

const focusHtml = focusAreas.length
  ? focusAreas.map((f) => chip(f, f === mantras.currentFocus ? "active" : "")).join("")
  : `<span class="muted">—</span>`;

// "wat veranderde vandaag" — uit laatste back-up changelog (indien aanwezig)
const changelog = readText(path.join(ROOT, "02-backup", "CHANGED-TODAY.md"), "");
const changedHtml = changelog.trim()
  ? `<pre class="log">${esc(changelog.trim())}</pre>`
  : `<p class="muted">Nog geen back-up vandaag. Sluit je Second Brain af om er één te maken — dan zie je hier wat er veranderd is.</p>`;

const now = new Date();
const stamp = now.toLocaleString("nl-NL", { dateStyle: "full", timeStyle: "short" });
const oneLine = (coreProfile.match(/##\s*One-Sentence Summary\s*\n(.+)/i)?.[1] || "").trim()
  || "Hospitality-gedreven systeemdenker — eten, natuur, creativiteit en verbinding.";

const stat = (label, value, sub = "") =>
  `<div class="card"><div class="card-label">${esc(label)}</div><div class="card-value">${value}</div>${sub ? `<div class="card-sub">${esc(sub)}</div>` : ""}</div>`;

// ---- HTML ----
const html = `<!DOCTYPE html>
<html lang="nl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Aaroma — Home</title>
<style>
  :root{--cream:#faf6ee;--ink:#2b2620;--gold:#b8893b;--forest:#2f4538;--soft:#efe7d6;--line:#e3d8c2;--sage:#7a8b6f}
  *{box-sizing:border-box}
  body{margin:0;background:var(--cream);color:var(--ink);font-family:"Georgia","Crimson Text",serif;line-height:1.6}
  .hero{background:linear-gradient(135deg,var(--forest),#243528);color:var(--cream);padding:46px 24px 40px;text-align:center}
  .hero h1{margin:0;font-size:40px;letter-spacing:1px}
  .hero .tag{opacity:.9;font-size:17px;max-width:640px;margin:12px auto 0;font-style:italic}
  .hero .date{opacity:.65;font-size:13px;margin-top:14px;font-family:system-ui,sans-serif}
  .mantra{max-width:760px;margin:-22px auto 0;background:#fff;border:1px solid var(--line);border-left:5px solid var(--gold);border-radius:14px;padding:18px 26px;font-size:19px;font-style:italic;color:var(--forest);box-shadow:0 6px 20px rgba(0,0,0,.08)}
  nav{position:sticky;top:0;z-index:9;background:rgba(250,246,238,.92);backdrop-filter:blur(6px);border-bottom:1px solid var(--line);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;padding:10px}
  nav a{color:var(--forest);text-decoration:none;font-family:system-ui,sans-serif;font-size:13px;padding:6px 13px;border-radius:18px}
  nav a:hover{background:var(--soft)}
  main{max-width:920px;margin:0 auto;padding:30px 22px 90px}
  section{margin-bottom:46px;scroll-margin-top:64px}
  h2.sec{font-size:13px;text-transform:uppercase;letter-spacing:2.5px;color:var(--gold);font-family:system-ui,sans-serif;border-bottom:1px solid var(--line);padding-bottom:8px;margin-bottom:22px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:14px}
  .card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px}
  .card-label{font-family:system-ui,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#9a8c72}
  .card-value{font-size:26px;color:var(--forest);margin-top:6px;font-weight:600}
  .card-sub{font-family:system-ui,sans-serif;font-size:12px;color:#9a8c72;margin-top:2px}
  .domain p{margin:8px 0 0;font-size:15px}
  .chart-row{display:flex;gap:24px;align-items:center;flex-wrap:wrap;background:#fff;border:1px solid var(--line);border-radius:14px;padding:20px}
  .legend{display:flex;flex-direction:column;gap:6px;font-family:system-ui,sans-serif;font-size:14px}
  .legend span{display:flex;align-items:center;gap:8px}
  .legend i{width:13px;height:13px;border-radius:3px;display:inline-block}
  .two-col{display:grid;grid-template-columns:1fr 1fr;gap:16px}
  .energy-box{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px}
  .energy-box h4{margin:0 0 12px;font-family:system-ui,sans-serif;font-size:14px}
  .chip{display:inline-block;font-family:system-ui,sans-serif;font-size:13px;padding:5px 11px;border-radius:16px;margin:3px;background:var(--soft);color:var(--ink)}
  .chip.give{background:#e6efe1;color:#3f5a48}
  .chip.drain{background:#f3e3d8;color:#9a5b3b}
  .chip.active{background:var(--gold);color:#fff;font-weight:600}
  .bars{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px}
  .bar-row{display:flex;align-items:center;gap:12px;margin:9px 0;font-family:system-ui,sans-serif;font-size:14px}
  .bar-label{flex:0 0 200px;text-align:right;color:var(--ink)}
  .bar-track{flex:1;background:var(--soft);border-radius:8px;height:18px;overflow:hidden}
  .bar-fill{display:block;height:100%;border-radius:8px}
  .bar-num{flex:0 0 24px;color:#9a8c72}
  .entry{background:#fff;border-left:3px solid var(--gold);border-radius:0 12px 12px 0;padding:12px 18px;margin-bottom:12px;box-shadow:0 1px 4px rgba(0,0,0,.04)}
  .entry-date{font-family:system-ui,sans-serif;font-size:11px;color:var(--gold);font-weight:600;letter-spacing:.5px;text-transform:uppercase}
  .entry strong{display:block;margin-top:3px;color:var(--forest);font-size:16px}
  .lesson{margin:6px 0 0;font-size:14px}
  .lib-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px}
  .lib-block{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px}
  .lib-block h4{margin:0 0 12px;color:var(--forest);font-size:17px;border-bottom:1px solid var(--line);padding-bottom:8px}
  .lib-item{padding:9px 0;border-bottom:1px dashed var(--line)}
  .lib-item:last-child{border-bottom:none}
  .lib-head{font-size:15px}
  .lib-meta{font-family:system-ui,sans-serif;font-size:12px;color:var(--sage);margin-top:2px}
  .lib-why{font-size:13px;color:#6b6358;margin-top:3px;font-style:italic}
  .log{font-family:ui-monospace,monospace;font-size:13px;background:#23201b;color:#d8ccae;border-radius:12px;padding:16px;overflow-x:auto;white-space:pre-wrap}
  .muted{color:#9a8c72;font-style:italic}
  footer{text-align:center;color:#9a8c72;font-family:system-ui,sans-serif;font-size:12px;padding:30px}
  @media(max-width:640px){.two-col{grid-template-columns:1fr}.bar-label{flex-basis:120px}.hero h1{font-size:30px}}
</style></head>
<body>
  <div class="hero">
    <h1>Aaroma</h1>
    <div class="tag">${esc(oneLine)}</div>
    <div class="date">${esc(stamp)}</div>
  </div>
  <div class="mantra">"${esc(todayMantra)}"</div>
  <nav>
    <a href="#overzicht">Overzicht</a>
    <a href="#focus">Focus</a>
    <a href="#waarden">Waarden</a>
    <a href="#energie">Energie</a>
    <a href="#patronen">Patronen</a>
    <a href="#beslissingen">Beslissingen</a>
    <a href="#biblioteca">01-DATA</a>
    <a href="#domeinen">Domeinen</a>
    <a href="#veranderd">Vandaag</a>
  </nav>
  <main>
    <section id="overzicht"><h2 class="sec">Overzicht</h2><div class="grid">
      ${stat("Second Brain", exchanges, "gesprekken")}
      ${stat("Dr. Thorne", gardenChats, "tuin-gesprekken")}
      ${stat("Actief model", modelNames[modelChoice] || modelChoice)}
      ${stat("Werkritme", (bib.lifestyle?.workRhythm || "3 dagen").replace("per week", "").trim(), "per week")}
      ${stat("Beslissingen", decisionList.length, "gelogd")}
      ${stat("Patronen", patterns.length, "in beeld")}
      ${stat("Laatste slaap", lastSleep)}
    </div></section>

    <section id="focus"><h2 class="sec">Focusgebieden</h2>
      <p class="muted">Huidige focus: <strong style="color:var(--gold);font-style:normal">${esc(mantras.currentFocus || "—")}</strong></p>
      <div>${focusHtml}</div>
    </section>

    <section id="waarden"><h2 class="sec">Kernwaarden</h2>${valuesDonut}</section>

    <section id="energie"><h2 class="sec">Energie</h2>${energyHtml}</section>

    <section id="patronen"><h2 class="sec">Terugkerende patronen</h2>${patternsHtml}</section>

    <section id="beslissingen"><h2 class="sec">Beslissingen & lessen</h2>${decisionsHtml}</section>

    <section id="biblioteca"><h2 class="sec">📚 01-DATA</h2><div class="lib-grid">${libraryHtml || '<p class="muted">Vul biblioteca-library.json aan.</p>'}</div></section>

    <section id="domeinen"><h2 class="sec">Domeinen</h2><div class="grid">${domainsHtml}</div></section>

    <section id="veranderd"><h2 class="sec">Wat is er vandaag veranderd?</h2>${changedHtml}</section>
  </main>
  <footer>Gebouwd uit je eigen data · volledig offline · Aaroma Home</footer>
</body></html>`;

fs.writeFileSync(OUT, html, "utf-8");
console.log("✅ Home.html gebouwd →", OUT);
