# Aaron's System — Project Instructions

**READ THIS BEFORE ANYTHING ELSE**

---

## 🏗️ ARCHITECTURE

Aaron-System uses **ICM** (Interpreted Context Methodology — filesystem as architecture),
**adapted** so that structured data lives in Biblioteca instead of scattered markdown.

The system lives in **3 places**, each with one job:

```
1. DATA      Biblioteca/data/*.json      = Source of truth (structured JSON, backed up)
2. CONTEXT   ~/.aaroma_agent/            = The ICM brain (markdown layers agents read)
3. ENGINE    evolving-agent/01-engine/   = The code that connects them

localStorage = temporary cache ONLY
```

**READ:** `docs/ARCHITECTURE.md` — the full constitution of the system.

---

## 📍 The Map

**DATA (facts)** → `Biblioteca/data/*.json`
- All persistent, structured user data
- One owner per fact (see `docs/HTML-DATA-FLOW.md`)
- Backed up daily into `evolving-agent/02-backup/`

**CONTEXT (meaning)** → `~/.aaroma_agent/` (the ICM brain)
- Markdown layers: `00-identity → 01-domains → 02-current-state → 03-tracking → 04-insights`
- The agents read this to understand Aaron and respond
- Data values are fed in FROM Biblioteca via `data/biblioteca-context.json` (the bridge)
- New knowledge = a domain file, NEVER a new numbered folder

**ENGINE (code)** → `evolving-agent/01-engine/*.js`
- Telegram bot, API server, data-service, pipeline, backups, analyzers
- The only layer that runs

**VIEWS** → `Biblioteca/HTMLs/`
- Dashboards; fetch from the API; never own data

---

## ⚡ What You Need to Know

1. **Three locations, three jobs** — a *fact* → Biblioteca; the *meaning of a fact* → the
   brain; *something that runs* → evolving-agent.

2. **No duplicates** — one owner per fact. Run `organization-analyzer.js` to check.

3. **The real ICM stages are in `~/.aaroma_agent/`, not evolving-agent.** The old numbered
   folders in evolving-agent were dead copies — archived 2026-06-03.

4. **Never trust localStorage** — it's cache, not database.

5. **Use data-service.js or the API** — don't read Biblioteca files directly.

6. **The bridge refreshes on startup** — `START.command` runs Stage 00 automatically. After
   a big Biblioteca change *mid-session*, re-run `run-stage-00.js` so the brain sees it.

---

## 🚀 Quick Reference

### Check System Health
```bash
node evolving-agent/01-engine/organization-analyzer.js
```
Expected: Organization 100%, Consistency 100%, Duplicates 0

### Start Aaron-System
```bash
bash ~/Aaron-System/START.command
```
Starts the API server, dashboards, and Telegram bot.

### Access Dashboards
```
http://localhost:3000
```

---

## 📚 Documentation

- **docs/ARCHITECTURE.md** — The 3-location constitution (READ FIRST)
- **docs/ACTIONS-API.md** — The verified write-actions (bot + n8n foundation)
- **docs/N8N-BUILD-GUIDE.md** — Full guide to build the unified N8N bot router
- **evolving-agent/README.md** — Map of the engine layer
- **docs/HTML-DATA-FLOW.md** — Who owns which data, no-duplicate rules
- **~/.aaroma_agent/ICM_DATA_METHODOLOGY.md** — The ICM brain methodology
- **README.md** — System map · **HOW-TO-START.md** — Startup

---

## ❌ Absolutely Do NOT

- Store persistent data outside `Biblioteca/data/`
- Create duplicate files (check with organization-analyzer.js)
- Create new numbered ICM folders in evolving-agent (stages live in `~/.aaroma_agent/`)
- Read Biblioteca files directly (use data-service.js)
- Trust localStorage as permanent storage
- Put code in Biblioteca, or data in the engine

---

## 🎯 Before You Start Any Work

1. Read `docs/ARCHITECTURE.md`
2. Run `node evolving-agent/01-engine/organization-analyzer.js`
3. Understand the 3 locations (DATA / CONTEXT / ENGINE)
4. Ask: *"Is this a fact, the meaning of a fact, or code?"* — that tells you the layer

---

**System Status:** Production (2026-06-03)
**Organization Score:** 100%
**Architecture:** v2.0 — ICM-adapted (3 locations)
**Last Architecture Review:** 2026-06-03
