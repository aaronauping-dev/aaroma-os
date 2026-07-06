# Aaron-System Structure

Last updated: 2026-06-03 (v2.0 — ICM-adapted, post-cleanup)

## Root

```text
Aaron-System/
├── START.command                 The only active startup command
├── CLAUDE.md / AGENTS.md         Project instructions (identical, kept in sync)
├── README.md                     System map
├── HOW-TO-START.md               Startup help
├── STRUCTURE.md                  This file
├── docs/
│   ├── ARCHITECTURE.md           The 3-location constitution
│   └── HTML-DATA-FLOW.md         Data ownership rules
├── Biblioteca/                   DATA + VIEWS
└── evolving-agent/               ENGINE
```

## The 3 Locations

```text
1. DATA      Biblioteca/data/       Persistent JSON — source of truth
2. CONTEXT   ~/.aaroma_agent/       The ICM brain (markdown layers, read by agents)
3. ENGINE    evolving-agent/01-engine/  Operational code

localStorage = temporary cache / draft UI state only
```

## 1. DATA — Biblioteca/

```text
Biblioteca/
├── biblioteca-data.json          Master snapshot
├── data/
│   ├── identity/
│   │   ├── core-profile.json
│   │   ├── character.json
│   │   ├── journal.json
│   │   └── CORRECTIONS-LOG.md
│   ├── accountability.json
│   ├── health-log.json
│   ├── mantras.json
│   ├── model-choice.json
│   ├── telegram-chat-id.json
│   ├── conversations/conversation-history.json
│   ├── dashboards/master-dashboard.json
│   ├── learning/editing-journey.json
│   ├── organization-audit-report.json   (generated)
│   └── security-audit-report.json       (generated)
├── HTMLs/                         Dashboards (see Views below)
├── goals/ identity/ values/ learning/   Human-readable notes
└── archive/                       Old exports & imported material (read-only)
```

## 2. CONTEXT — ~/.aaroma_agent/ (the ICM brain)

```text
~/.aaroma_agent/
├── 00-identity/        aaron.md, backstory.md, dashboard.md
├── 01-domains/         self-care, aaroma, creative, learning, relationships,
│                       philosophy, architecture, mood-energy, tech-security, aaroma-business
├── 02-current-state/   one file per domain + overall.md
├── 03-tracking/        metrics.md
├── 04-insights/        discoveries.md
├── 01-dispatcher/ 02-accountability/ 03-philosopher/
├── 04-creative/ 05-strategic/ 06-formatter/   (agent prompts)
├── data/
│   ├── biblioteca-context.json   The bridge: Biblioteca data loaded for agents
│   └── insight-journal.json
└── ICM_DATA_METHODOLOGY.md        How the brain works
```

Reading order: `00-identity → 01-domains → 02-current-state → 03-tracking → 04-insights`.

## 3. ENGINE — evolving-agent/

```text
evolving-agent/
├── README.md                     Map of this layer
├── 01-engine/                    All running code
│   ├── dashboard-server.js       API server (:3000)
│   ├── telegram-bot-v2.js        Telegram bot
│   ├── data-service.js           Biblioteca + brain I/O
│   ├── pipeline.js               Runs ICM stages from the brain
│   ├── run-stage-00.js / run-stage-01.js
│   ├── organization-analyzer.js  Health audit
│   ├── security-analyzer.js      Security audit
│   ├── backup.js / backup-notifier.js
│   ├── validator.js
│   └── package.json / .env
├── 02-backup/                    Daily auto-snapshots of Biblioteca
├── 02-credentials/               .env + service accounts (secure)
├── config/data-schema.json       Non-secret schema
├── scripts/sync-html-to-icm.js   Syncs dashboards into the brain
├── data/logs/                    access.log, audit.log
└── 03-archive/                   Old/dead material (read-only)
    └── cleanup-2026-06-03/        Dead ICM-stage copies + reference material
```

## Views — Biblioteca/HTMLs/

```text
Active:   MASTER-DASHBOARD, IDENTITY-DASHBOARD, Aaron-Biblioteca,
          editing-journey-tracker, ORGANIZATION-ANALYZER, SECURITY-ANALYZER
Support:  api-client.js, init-api.js, API-USAGE-GUIDE.md
Archived: _archive/ (index, aaron-manifest, GUARDIAN-CHECK)
```

## Archive

Old launchers, duplicate views, dead ICM-stage folders, and imported material live in:

```text
evolving-agent/03-archive/
Biblioteca/archive/
Biblioteca/HTMLs/_archive/
```

Archive means: kept for reference, not active.
