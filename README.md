# Aaroma OS — a personal AI business operating system

A local-first "second brain" and automation system for a solo creative
entrepreneur. It keeps personal context, a knowledge base, and a set of small
agents/automations together in one place — designed to run on your own machine,
own your own data, and stay human in an AI age.

> This is a **showcase**: code, structure and documentation only.
> All personal data (identity, clients, finances, health) lives in a separate
> private vault and is intentionally **not** part of this repository.

## What it does

- **Local agent + Telegram bot** ("Marvin") — capture ideas, get reminders,
  query your own system by voice or text.
- **Personalization & insight engine** — analyzes your own notes to reflect
  patterns back to you.
- **Automations** — inbox capture, daily/evening routines, backups, security &
  privacy checks, n8n workflows (Telegram → Notion, expense/VAT capture).
- **Documentation-as-architecture** — the system explains itself so an agent can
  read it as the source of truth.

## Structure

```
03-ENGINE/            the code — local agent, bot, services, automations
  01-engine/          Node.js modules (each does one job)
  config/             non-secret config & schema
COMMANDS/             one-click .command launchers (start, backup, health-check)
04-DOCUMENTATION/     architecture, methodology, build guides
02-CONTEXT-skeleton/  the empty folder structure with `_ABOUT-THIS-FOLDER.md`
                      explainers — shows how the private vault is organized
                      (without any of its content)
```

The private vault (not in this repo) mirrors `02-CONTEXT-skeleton/` and holds the
actual personal content per domain: `01-me` (you), `02-business`,
`03-content`, `04-tech`, `05-research`, `06-money`, `07-archive`, `08-portfolio`,
`09-projects`. Start with `02-CONTEXT-skeleton/START-HERE.md`.

## Setup (high level)

1. Clone the repo.
2. In `03-ENGINE/`, copy `.env.example` to `.env` and fill in your
   own keys (Anthropic API key, Telegram bot token, Gmail app password, etc.).
   Nothing runs without your own credentials — none are included here.
3. `npm install` inside `03-ENGINE/`.
4. Launch with the scripts in `COMMANDS/` (e.g. `START.command`).

## Philosophy

- **Local-first & private** — your data lives on your machine, in plain files.
- **Plain files as source of truth** — Markdown you can read in Obsidian/Finder.
- **Small agents, clear jobs** — composable scripts over one big black box.
- **Use AI to get structure, then need it less.**

---

Built by a Dutch private chef (brand: Aaroma) who is not a developer — as an
experiment in owning your own tools.
