# HTML Data Flow

Created: 2026-06-03

This document defines how Aaron-System avoids duplicate data entry across all dashboards.

## Core Rule

One piece of information has one owner.

Dashboards may show the same information in different ways, but only one place may save it.

```
Biblioteca/data/ + Biblioteca/biblioteca-data.json = source of truth
evolving-agent/01-engine/                       = API and system logic
Biblioteca/HTMLs/                               = dashboard views
localStorage                                    = temporary draft/cache only
```

## Recommended Shape

Do not merge all HTML files into one giant form.

Use one main dashboard shell with focused modules:

```mermaid
flowchart TD
  User["Aaron"]
  Hub["index.html / Dashboard Hub"]
  Master["MASTER-DASHBOARD.html / Command Center"]
  Identity["IDENTITY-DASHBOARD.html"]
  Biblioteca["Aaron-Biblioteca.html"]
  Manifest["aaron-manifest.html"]
  Editing["editing-journey-tracker.html"]
  Guardian["GUARDIAN-CHECK.html"]
  Analyzer["ORGANIZATION-ANALYZER.html"]
  API["dashboard-server.js API"]
  Data["Biblioteca data files"]

  User --> Hub
  Hub --> Master
  Hub --> Identity
  Hub --> Biblioteca
  Hub --> Manifest
  Hub --> Editing
  Hub --> Guardian
  Hub --> Analyzer

  Master --> API
  Editing --> API
  Identity -. read only .-> API
  Biblioteca -. read only .-> API
  Manifest -. read only .-> API
  Guardian -. read only .-> API
  Analyzer -. read only .-> Data

  API --> Data
```

## Dashboard Roles

> **Status note (2026-06-03):** `index.html`, `aaron-manifest.html`, and
> `GUARDIAN-CHECK.html` are now retired to `Biblioteca/HTMLs/_archive/`. They are kept
> in the tables below for reference; the active dashboards are MASTER-DASHBOARD,
> IDENTITY-DASHBOARD, Aaron-Biblioteca, editing-journey-tracker, ORGANIZATION-ANALYZER,
> and SECURITY-ANALYZER. A `SECURITY-ANALYZER.html` (security audit, read-only) was added.

| HTML | Role | May Save? | Data Owner |
| --- | --- | --- | --- |
| `index.html` | Home hub / navigation | No | None |
| `MASTER-DASHBOARD.html` | Command Center | Yes, but only through API to canonical data | Multiple canonical files |
| `IDENTITY-DASHBOARD.html` | Identity mirror | No | `Biblioteca/data/identity/*.json` |
| `Aaron-Biblioteca.html` | Knowledge garden mirror | No | `Biblioteca/biblioteca-data.json` |
| `aaron-manifest.html` | Manifest mirror | No, unless a separate `manifest.json` is created | Identity + lifestyle data |
| `editing-journey-tracker.html` | Editing journey tracker | Yes | `Biblioteca/data/learning/editing-journey.json` |
| `GUARDIAN-CHECK.html` | Recovery/system safety view | No | audit, health, and backup data |
| `ORGANIZATION-ANALYZER.html` | Organization health report | No | `Biblioteca/data/organization-audit-report.json` |

## Data Ownership Map

| Information Type | Only Save Here | Displayed By |
| --- | --- | --- |
| Identity summary, values, energizers, drains, decision hierarchy, recurring patterns | `Biblioteca/data/identity/core-profile.json` | Master, Identity Dashboard, Manifest, Biblioteca |
| Character/personality notes | `Biblioteca/data/identity/character.json` | Identity Dashboard, Biblioteca |
| Journal/reflection notes | `Biblioteca/data/identity/journal.json` | Identity Dashboard |
| Aaroma, domains, lifestyle, monthly focus, learning paths, support style | `Biblioteca/biblioteca-data.json` | Master, Biblioteca, Manifest |
| Health logs and habit tracking | `Biblioteca/data/health-log.json` | Master, Guardian |
| Daily/weekly mantra/intention notes | `Biblioteca/data/mantras.json` | Master, Telegram bot |
| Tasks, active priorities, focus actions, to-dos | `Biblioteca/data/tasks.json` | Master, Telegram bot, Notion inbox worker |
| Accountability points and logs | `Biblioteca/data/accountability.json` | Master, Telegram bot |
| Telegram/chat memory | `Biblioteca/data/conversations/conversation-history.json` | Telegram bot, Master summary |
| Editing sessions, milestones, check-ins | `Biblioteca/data/learning/editing-journey.json` | Editing Journey Tracker, Master summary |
| System audit score and duplicates | `Biblioteca/data/organization-audit-report.json` | Organization Analyzer, Guardian |

## Current Duplicate Risk

These are not always bad duplicates, but they are dangerous if more than one place can edit them.

### Core Identity and Values

Current overlap:

- `Biblioteca/data/identity/core-profile.json`
- `Biblioteca/HTMLs/MASTER-DASHBOARD.html` default identity/values data
- `Biblioteca/HTMLs/IDENTITY-DASHBOARD.html` static rendered content
- `Biblioteca/HTMLs/Aaron-Biblioteca.html` static rendered content
- `Biblioteca/HTMLs/aaron-manifest.html` static rendered content

Rule:

Only `core-profile.json` owns this. Other pages must read from it.

### Vision, Work Rhythm, and Focus

Current overlap:

- `Biblioteca/biblioteca-data.json` lifestyle and `currentFocus_June2026`
- `Biblioteca/HTMLs/MASTER-DASHBOARD.html` goals/default data
- `Biblioteca/HTMLs/Aaron-Biblioteca.html` vision sections
- `Biblioteca/HTMLs/aaron-manifest.html`

Rule:

Monthly/life/business direction belongs in `biblioteca-data.json`.
Mantras and grounding intentions belong in `mantras.json`.
Concrete tasks, active priorities, and focus actions belong in `tasks.json`.

### Learning and Video Editing

Current overlap:

- `Biblioteca/biblioteca-data.json` learning paths
- `Biblioteca/data/learning/editing-journey.json`
- `Biblioteca/HTMLs/MASTER-DASHBOARD.html` learning/default data
- `Biblioteca/HTMLs/Aaron-Biblioteca.html` learning sections

Rule:

General learning paths belong in `biblioteca-data.json`.
Actual editing sessions, milestones, and check-ins belong in `editing-journey.json`.

### Health, Yoga, and Embodiment

Current overlap:

- `Biblioteca/data/health-log.json`
- `Biblioteca/biblioteca-data.json` health and habits strategy
- `Biblioteca/HTMLs/Aaron-Biblioteca.html` embodiment sections
- `Biblioteca/HTMLs/GUARDIAN-CHECK.html`

Rule:

Actual logs belong in `health-log.json`.
Philosophy/strategy belongs in `biblioteca-data.json`.
Dashboards only display summaries.

### Aaroma and Business Domains

Current overlap:

- `Biblioteca/biblioteca-data.json` domains
- `Biblioteca/HTMLs/MASTER-DASHBOARD.html` identity/brand default data
- `Biblioteca/HTMLs/Aaron-Biblioteca.html`
- `Biblioteca/HTMLs/IDENTITY-DASHBOARD.html`

Rule:

Aaroma and business domain data belongs in `biblioteca-data.json`.
Identity as a person belongs in `core-profile.json`.

## Clean Input Flow

Use this as the practical rule when entering new information:

| What You Want To Add | Enter It In | Saves To |
| --- | --- | --- |
| Who I am, values, patterns, energy | Identity editor or Master identity module | `core-profile.json` |
| What I am building, Aaroma, domains, monthly focus | Business/life module | `biblioteca-data.json` |
| Today's or this week's mantra/intention | Focus/mantra module or Telegram | `mantras.json` |
| Task, to-do, or active focus priority | Task module, Telegram, or Notion inbox worker | `tasks.json` |
| Health habit or recovery data | Health module | `health-log.json` |
| Editing practice session/check-in | Editing Journey Tracker | `editing-journey.json` |
| Accountability points | Accountability module or Telegram | `accountability.json` |

## Implementation Priority

1. Convert `MASTER-DASHBOARD.html` from an independent data store into a command center that writes to the canonical files.
2. Remove identity, values, goals, and learning `defaultData` from `MASTER-DASHBOARD.html`.
3. Make `IDENTITY-DASHBOARD.html`, `Aaron-Biblioteca.html`, and `aaron-manifest.html` fetch from the API instead of storing edited text in localStorage.
4. Update `GUARDIAN-CHECK.html` so it no longer reads old `aaronMasterData` localStorage.
5. Keep `editing-journey-tracker.html` as the only editor for editing journey details.
6. Keep `ORGANIZATION-ANALYZER.html` read-only.

## Final Rule For Future Changes

Before adding any new field, ask:

Where does this information live permanently?

If the answer is already an existing JSON file, do not create a new copy in another dashboard.
