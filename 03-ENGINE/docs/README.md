# Aaron's System — Documentation

Welcome to the technical documentation for Aaron's System, a personal operating system built around task management, automation, and information flow.

## Quick Navigation

- **[ARCHITECTURE.md](ARCHITECTURE.md)** — High-level system design. Read this first to understand how the pieces fit together.
- **[COMPONENTS.md](COMPONENTS.md)** — Individual components: the bot, reminders, build scripts, and local agents.
- **[DATA-FLOWS.md](DATA-FLOWS.md)** — Detailed information flows: what happens when you send a message, how tasks get displayed, when reminders fire.
- **[CONFIGURATION.md](CONFIGURATION.md)** — How to configure reminders, work types, automation, and tracking.

## Core Principle

**One source of truth:** `01-DATA/data/tasks.json`

Everything reads from and writes to this file. No parallel lists, no out-of-sync mirrors. Views (KANBAN.md, PROJECTS-BOARD.md, Biblioteca mirror) are generated from it; they're read-only.

## Structure at a Glance

```
03-ENGINE/01-engine/            ← The engine (bot, scripts, automation)
  telegram-bot-v2.js            ← Marvin: listens on Telegram
  build-project-board.js        ← Generates PROJECTS-BOARD.md
  build-task-kanban.js          ← Generates KANBAN.md
  work-types.js                 ← Task categorization (5 roadmap tracks)
  reminder-service.js           ← Scheduled reminders via launchd
  update-biblioteca.js          ← Syncs the Biblioteca mirror

01-DATA/data/                   ← The data layer
  tasks.json                    ← Single source of truth
  notifications.json            ← Reminder configuration
  ai-usage-YYYY-MM.json        ← AI tracking per month
  
02-CONTEXT/09-projects/         ← Generated views
  KANBAN.md                     ← By status (Done, Active, Inbox, etc.)
  PROJECTS-BOARD.md            ← By roadmap track (Cash, Brand, Video, etc.)
  MILESTONES.md                ← Achievements logged

10-Biblioteca/                  ← Generated mirror (read-only)
  (rebuilt by /sync)
```

## Key Files

| File | Role | Who touches it |
|------|------|---|
| `tasks.json` | Source of truth for all tasks | Marvin bot, user via Telegram/Claude |
| `work-types.js` | Routing: which task → which roadmap track | Manual (OVERRIDES) or automatic (inferType) |
| `notifications.json` | When reminders fire and what they say | User via bot commands or manual edit |
| `reminder-service.js` | Mechanism that delivers reminders | Supervised by launchd; restarts on crash |

## Typical Workflows

**Add a new task:**
1. Send message to Marvin (Telegram) or use Claude Code
2. Bot parses it → writes to `tasks.json`
3. Run `npm run tasks:kanban` → rebuilds KANBAN.md + PROJECTS-BOARD.md
4. Run `/sync` → updates Biblioteca mirror
5. Task appears on your boards and in bot commands

**Change a reminder:**
1. Edit `notifications.json` (time, label, which days)
2. Run `launchctl kickstart -k gui/$(id -u)/com.aaron.reminder-service`
3. Bot confirms the new schedule

**Move a project to a different roadmap track:**
1. Open `work-types.js`
2. Add or change the entry in OVERRIDES (task number → track key)
3. Run `npm run projects:board` to refresh the view

## How to Read This Docs

- **Architects/new team members:** Start with ARCHITECTURE.md
- **Troubleshooting a flow:** Jump to DATA-FLOWS.md
- **Modifying a component:** See COMPONENTS.md for its role + config points
- **Setting up automation:** Read CONFIGURATION.md

## Maintenance

- Back up `tasks.json` before mutations (the playbook has details)
- Run build scripts after editing `tasks.json` manually
- Restart services after changing code (bot, reminder-service)
- Check logs in `03-ENGINE/01-engine/logs/` when something goes wrong

---

**Last updated:** 2026-06-29  
**System version:** Aaron-System v2 (Tasks, Reminders, Automation)
