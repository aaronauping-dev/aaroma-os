<!-- THIS FILE IS MANDATORY FOR ALL AGENTS & SESSIONS -->
<!-- READ THIS FIRST BEFORE MODIFYING ANYTHING IN THIS SYSTEM -->

# 🏗️ AARON'S SYSTEM ARCHITECTURE

**Last Updated:** 2026-06-03
**Version:** 2.0 — ICM-adapted (3 locations)
**Status:** PRODUCTION — DO NOT DEVIATE

---

## ⚡ THE GOLDEN RULE

Aaron-System is built on **Jake Van Clief's Interpreted Context Methodology (ICM)** —
*the filesystem IS the architecture: numbered folders, markdown layers, agents read the
structure itself.*

But we **adapted** ICM in one important way: pure ICM stores everything as markdown.
**We don't.** Persistent data lives as structured JSON in **Biblioteca**, so dashboards
can edit it, the API can serve it, and backups can protect it.

So the system lives in **3 places**, each with one job:

```
1. DATA      Biblioteca/data/*.json     →  Source of truth (structured, backed up, API-served)
2. CONTEXT   ~/.aaroma_agent/           →  The ICM brain (markdown layers the agents read)
3. ENGINE    evolving-agent/01-engine/  →  The code that connects 1 and 2

localStorage  =  temporary cache ONLY (never source of truth)
```

**Every agent and session MUST follow this.**

---

## 📍 THE THREE LOCATIONS

### 1. BIBLIOTECA — Data Layer (Source of Truth)
**Location:** `~/Desktop/Aaron-System/Biblioteca/`

This is the **database**. Everything persistent and structured lives here as JSON.

```
Biblioteca/
├── biblioteca-data.json              ← Master snapshot (identity, domains, vision, focus)
├── data/
│   ├── identity/
│   │   ├── core-profile.json         ← Values, patterns, energizers, decision hierarchy
│   │   ├── character.json            ← Personality notes
│   │   ├── journal.json              ← Reflections
│   │   └── CORRECTIONS-LOG.md        ← Identity correction history
│   ├── health-log.json               ← Yoga, sleep, cold plunge, habits
│   ├── mantras.json                  ← Daily/weekly focus
│   ├── tasks.json                    ← Tasks, active priorities, focus actions
│   ├── accountability.json           ← Points & progress
│   ├── conversations/
│   │   └── conversation-history.json ← Telegram/chat memory
│   ├── learning/
│   │   └── editing-journey.json      ← Video editing tracker
│   ├── dashboards/
│   │   └── master-dashboard.json     ← Dashboard state
│   ├── model-choice.json             ← Model preference
│   ├── telegram-chat-id.json         ← Bot config
│   ├── organization-audit-report.json ← Health score (generated)
│   └── security-audit-report.json    ← Security score (generated)
├── HTMLs/                            ← Dashboards (the View layer — see §4)
├── goals/ identity/ values/ learning/ ← Human-readable markdown notes
└── archive/                          ← Old exports & imported material (read-only)
```

**RULES FOR BIBLIOTECA:**
- ✅ All persistent, structured data lives here as JSON
- ✅ One piece of information has exactly ONE owner file (see `HTML-DATA-FLOW.md`)
- ✅ Backed up daily into `evolving-agent/02-backup/`
- ❌ NO operational code here (that goes in evolving-agent)
- ❌ NO duplicates — if data is in two places, one wins and the other reads from it

---

### 2. ~/.aaroma_agent — Context Layer (The ICM Brain)
**Location:** `~/.aaroma_agent/` (hidden folder in your home directory)

This is the **brain** — the actual ICM structure the Telegram agents read to understand
you and respond. It holds **markdown context**, not raw data. The data values are fed in
FROM Biblioteca through a bridge file (see §3, Data Flow).

This is real ICM: numbered layers, each one building on the last.

```
~/.aaroma_agent/
├── 00-identity/
│   ├── aaron.md                      ← Who Aaron is (foundation)
│   ├── backstory.md                  ← History the agent has learned
│   └── dashboard.md                  ← Synced summary from the HTML dashboards
├── 01-domains/                       ← The life domains (WHAT each area is, WHY, HOW)
│   ├── self-care.md      Aaroma.md        creative.md
│   ├── learning.md       relationships.md philosophy.md
│   ├── architecture.md   mood-energy.md   tech-security.md
│   └── Aaroma-business.md / Aaroma-business-index.md
├── 02-current-state/                 ← What's happening NOW per domain (+ overall.md)
├── 03-tracking/
│   └── metrics.md                    ← What gets measured and how
├── 04-insights/
│   └── discoveries.md                ← Patterns & calibration rules learned over time
├── 00-context-loader/
│   └── load-biblioteca.md            ← Stage 00: how to pull Biblioteca in
├── 01-dispatcher/route-intent.md     ← Routes a message to the right agent(s)
├── 02-accountability/coach.md   03-philosopher/perspectives.md
├── 04-creative/partner.md       05-strategic/partner.md   06-formatter/combine.md
└── data/
    ├── biblioteca-context.json       ← 🌉 THE BRIDGE (Biblioteca data, loaded for agents)
    ├── insight-journal.json          ← Captured insights
    └── accountability.json           ← Working copy
```

**THE ICM LAYERS (reading order for any agent):**
```
00-identity  →  01-domains  →  02-current-state  →  03-tracking  →  04-insights  →  respond
   (who)         (what/why)      (now)               (measure)       (patterns)
```

**RULES FOR THE BRAIN:**
- ✅ Markdown only — readable by you AND the agent
- ✅ New knowledge = a new **domain file** or an update to an existing layer,
  **NEVER a new top-level numbered folder**
- ✅ The data *values* come from Biblioteca via the bridge; the brain holds the *meaning*
- 📖 Full methodology: `~/.aaroma_agent/ICM_DATA_METHODOLOGY.md`

---

### 3. EVOLVING-AGENT — Engine Layer (The Code)
**Location:** `~/Desktop/Aaron-System/evolving-agent/`

This is the **application code**. It is the ONLY layer that runs. It reads Biblioteca,
loads the brain, and powers the bot, the API, and the dashboards.

```
evolving-agent/
├── README.md                        ← Map of this layer (read it)
├── 01-engine/                       ← THE OPERATIONAL CORE (all running code)
│   ├── dashboard-server.js          ← API server on :3000 (serves /api/data/*)
│   ├── telegram-bot-v2.js           ← Telegram bot (the live agent)
│   ├── data-service.js              ← Reads/writes Biblioteca + brain (caching, indexing)
│   ├── pipeline.js                  ← Runs ICM stages from the brain
│   ├── run-stage-00.js / run-stage-01.js ← Context loader + dispatcher
│   ├── organization-analyzer.js     ← System health audit
│   ├── security-analyzer.js         ← Security audit
│   ├── backup.js / backup-notifier.js ← Daily backups
│   ├── validator.js                 ← Data validation
│   └── package.json / .env          ← Dependencies + secrets (.env never shared)
├── 02-backup/                       ← Auto-generated daily snapshots of Biblioteca
├── 02-credentials/                  ← .env + service-account JSONs (SECURE, never shared)
├── 03-archive/                      ← Old/dead material, read-only reference
│   └── cleanup-2026-06-03/          ← Dead ICM-stage imitations + reference material
├── config/
│   └── data-schema.json             ← Non-secret config / schema
├── scripts/
│   └── sync-html-to-icm.js          ← Syncs dashboard data into the brain
└── data/logs/                       ← access.log, audit.log
```

**RULES FOR EVOLVING-AGENT:**
- ✅ Code only — no persistent user data
- ✅ Reads Biblioteca through `data-service.js`, reads the brain through `pipeline.js`
- ❌ NO numbered ICM-stage folders here — the real stages live in `~/.aaroma_agent/`
  (the old 00-context/, 00-identity/, 01-dispatcher/ etc. were dead copies, now archived)

---

### 4. HTMLs — View Layer (Dashboards)
**Location:** `~/Desktop/Aaron-System/Biblioteca/HTMLs/`

User interfaces. They fetch data via the API and never own data.

```
Active dashboards:
├── MASTER-DASHBOARD.html            ← Command center (can save, via API only)
├── IDENTITY-DASHBOARD.html          ← Identity mirror (read-only)
├── Aaron-Biblioteca.html            ← Knowledge garden (read-only)
├── editing-journey-tracker.html     ← Editing tracker (can save)
├── ORGANIZATION-ANALYZER.html       ← Health report (read-only)
├── SECURITY-ANALYZER.html           ← Security report (read-only)
├── api-client.js / init-api.js      ← Browser API client
└── _archive/                        ← Retired: index, aaron-manifest, GUARDIAN-CHECK

Full ownership rules: docs/HTML-DATA-FLOW.md
```

**RULES FOR HTMLS:**
- ✅ Fetch from `http://localhost:3000/api/data/*`
- ✅ localStorage for UX caching only
- ❌ NEVER source of truth, NEVER write directly to files

---

## 🔌 DATA FLOW (THE PIPELINE)

```
┌──────────────────────────────────────────────────────────────┐
│ YOU: Telegram message  OR  dashboard edit                    │
└─────────────────────────┬────────────────────────────────────┘
                          ↓
        ┌─────────────────────────────────┐
        │ evolving-agent/01-engine/       │   THE ENGINE
        │ telegram-bot-v2.js / server     │
        └────────────┬────────────────────┘
                     │ reads + writes
            ┌────────┴─────────┐
            ↓                  ↓
┌───────────────────┐  ┌──────────────────────────┐
│ Biblioteca/data/  │  │ ~/.aaroma_agent/ (brain) │
│ (DATA: the facts) │→ │ via biblioteca-context   │   Stage 00 loads
│                   │  │ .json (THE BRIDGE)       │   Biblioteca → bridge
└─────────┬─────────┘  └──────────┬───────────────┘
          │ served by             │ read as context by
          ↓                       ↓
┌───────────────────┐  ┌──────────────────────────┐
│ dashboard-server  │  │ ICM agents (dispatcher,  │
│ /api/data/* :3000 │  │ coach, philosopher, etc) │
└─────────┬─────────┘  └──────────┬───────────────┘
          ↓                       ↓
┌───────────────────┐     Response back to Telegram
│ Biblioteca/HTMLs/ │     + insights logged
│ (dashboards)      │
└───────────────────┘
```

**🌉 The bridge refreshes on every startup.** `START.command` runs Stage 00
(`run-stage-00.js`) automatically, so the brain is always fresh when you boot the system.
It's a *snapshot* between startups, though — if you make a big Biblioteca change mid-session,
re-run Stage 00 (`node evolving-agent/01-engine/run-stage-00.js`) so the brain sees it
without a full restart. Stage 00 is pure file I/O (no API call, instant, free).

---

## 🚫 ABSOLUTE PROHIBITIONS

1. **Persistent data only in Biblioteca/data/** — never in evolving-agent, the brain's
   markdown, HTML, or localStorage.
2. **No duplicate files** — one owner per fact. Run `organization-analyzer.js` to check.
3. **No new numbered folders in evolving-agent** — ICM stages live in `~/.aaroma_agent/`.
4. **No code in Biblioteca** — code lives in evolving-agent only.
5. **Dashboards never own data** — they read the API; only the engine writes to disk.
6. **New knowledge = a domain, not a new layer** — add to `~/.aaroma_agent/01-domains/`
   or update an existing layer; don't invent `07-…`, `08-…` folders.

---

## ✅ WHERE DOES IT GO? (Quick Answers)

| You have… | It goes in… | Layer |
| --- | --- | --- |
| A fact about who Aaron is / values | `Biblioteca/data/identity/core-profile.json` | DATA |
| Aaroma / business / domains / monthly focus | `Biblioteca/biblioteca-data.json` | DATA |
| Today's or this week's mantra/intention | `Biblioteca/data/mantras.json` | DATA |
| Tasks, active priorities, focus actions | `Biblioteca/data/tasks.json` | DATA |
| Health / yoga / sleep log | `Biblioteca/data/health-log.json` | DATA |
| Editing session / milestone | `Biblioteca/data/learning/editing-journey.json` | DATA |
| A philosophy book, a YouTube channel, research | the matching `~/.aaroma_agent/01-domains/*.md` (philosophy.md / learning.md) | CONTEXT |
| What's happening this week in a domain | `~/.aaroma_agent/02-current-state/*.md` | CONTEXT |
| A pattern or insight about Aaron | `~/.aaroma_agent/04-insights/discoveries.md` | CONTEXT |
| New running code / a script | `evolving-agent/01-engine/` | ENGINE |
| A secret / API key | `evolving-agent/01-engine/.env` or `02-credentials/` | ENGINE |

> **Rule of thumb:** *A fact (a number, a value, a log)* → Biblioteca (DATA).
> *The meaning of a fact (why it matters, how to engage)* → the brain (CONTEXT).
> *Something that runs* → evolving-agent (ENGINE).

---

## 🧪 VERIFICATION CHECKLIST

```bash
# 1. System health (expect: Organization 100%, Duplicates 0)
node evolving-agent/01-engine/organization-analyzer.js

# 2. Start the system
bash START.command

# 3. Test the API
curl http://localhost:3000/api/data/all | jq

# 4. Confirm the brain bridge is fresh
cat ~/.aaroma_agent/data/biblioteca-context.json | jq .metadata
```

---

## 🎯 FOR NEW AGENTS / SESSIONS

1. ✅ Read this file (ARCHITECTURE.md)
2. ✅ Read `evolving-agent/README.md` (the engine map)
3. ✅ Understand the 3 locations: DATA (Biblioteca), CONTEXT (~/.aaroma_agent), ENGINE (evolving-agent)
4. ✅ Run `organization-analyzer.js` to see current health
5. ✅ Ask: *"Is this a fact, the meaning of a fact, or code?"* — that tells you the layer

---

**Last Updated:** 2026-06-03 · **Version:** 2.0 (ICM-adapted)
**Maintained By:** Claude (with Aaron) · **Status:** ACTIVE — source of truth for architecture
