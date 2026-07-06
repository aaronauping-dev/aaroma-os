# System Components

Each component has a single responsibility. This document describes what each one does, how to configure it, and what to do when it breaks.

---

## Marvin Bot (telegram-bot-v2.js)

**What it does:** Listens on Telegram, parses messages, executes commands, logs interactions.

**Responsibility:**
- Parse natural language → detect if it's a task, question, or command
- Write tasks to `tasks.json` with proper schema
- Execute commands (`/tasks`, `/werk`, `/personalization`, etc.)
- Buffer long messages (Telegram has 4096-char limit) before processing
- Log conversation history for backfill and analytics
- Reply with confirmations, summaries, or requested data

**Configuration:**
- Telegram token: set via environment variable `TELEGRAM_BOT_TOKEN`
- Voice output: off by default; toggle with `/voice_on`, `/voice_off` (resets on restart)
- Speed: cycle with `/speed` (0.8x, 1.0x, 1.5x)
- Max message buffer: ~1.5 seconds (collect messages from same sender before processing)

**How to restart:**
```bash
pkill -f "telegram-bot-v2.js"
sleep 3
cd 03-ENGINE/01-engine
nohup node telegram-bot-v2.js > telegram-bot.log 2>&1 &
echo $! > bot.pid
```

**Verify exactly one instance is running:**
```bash
pgrep -fl "telegram-bot-v2.js" | wc -l  # should be 1
```

**Logs:**
- `03-ENGINE/01-engine/telegram-bot.log` — recent output
- `01-DATA/data/conversations/conversation-history.json` — structured interactions per day
- `01-DATA/data/captures.json` — raw captures for audit

**Known issues:**
- Double replies if two bot instances run (restart stops one; check logs)
- Voice mode is resource-intensive; turn off if slow

---

## Task Build Scripts (organize-task-clusters.js, build-task-kanban.js, build-project-board.js)

**What they do:** Read `tasks.json` → generate human-friendly views.

**Pipeline:**
```
1. organize-task-clusters.js
   - Adds cluster metadata to tasks
   - Normalizes field names
   - Computes activeFocusTaskId (for dashboard)
   - Output: same tasks.json, enhanced

2. build-task-kanban.js
   - Reads tasks
   - Groups by status (Active, Inbox, Slow build, Dreaming, Done, Dropped)
   - Sorts by priority + due date within each status
   - Output: /KANBAN.md

3. build-project-board.js
   - Reads tasks
   - Groups by roadmap track (via work-types.js)
   - Shows task weight, status, and subtasks as a timeline
   - Hides Done/Dropped from the main view
   - Output: /PROJECTS-BOARD.md
```

**How to run:**
```bash
# Run all three together (recommended)
npm run tasks:kanban

# Or individually
npm run tasks:organize  # organize-task-clusters.js
npm run tasks:kanban    # build-task-kanban.js
npm run projects:board  # build-project-board.js
```

**When to run:**
- After manually editing `tasks.json`
- After bot adds a task (automatic via `/sync` or manual run)
- After changing `work-types.js` OVERRIDES

**Dependencies:**
- Reads: `01-DATA/data/tasks.json`, `03-ENGINE/01-engine/work-types.js`
- Writes: `02-CONTEXT/09-projects/KANBAN.md`, `02-CONTEXT/09-projects/PROJECTS-BOARD.md`
- Never touches: raw data in `tasks.json`

**Debugging:**
- If a task doesn't appear: check its status field (Done/Dropped are hidden)
- If a task is in the wrong roadmap track: check OVERRIDES in work-types.js
- If subtasks don't show: ensure the parent task has a `subtasks` array in tasks.json

---

## Task Routing (work-types.js)

**What it does:** Maps each task to one of 5 roadmap tracks.

**The 5 tracks:**
| Track | Purpose | Example tasks |
|-------|---------|---|
| Aaroma Cash | Money, bookings, jobs | ChefMaison responses, Temper applications, Partner network |
| Aaroma Brand & Content | Visibility, storytelling | Videos, content calendar, essays |
| Video Editing Skill | Learning & portfolio | Editing course, transcripts, portfolio pieces |
| Systems & Automation | Personal OS, tooling | Marvin improvements, Notion databases, launchd setup |
| Personal Foundation | Wellbeing, relationships | Piano practice, family time, health |

**How routing works:**
```javascript
// Step 1: Check manual overrides (you decide)
if (task.no in OVERRIDES) {
  return OVERRIDES[task.no];  // e.g., 33 → "video-editing-skill"
}

// Step 2: Auto-infer from area + domains keywords
inferType(task) {
  // Scans for keywords like "video editing", "sales", "content", "systems", "personal"
  // Returns the most likely track
}
```

**How to change a task's track:**
1. Open `03-ENGINE/01-engine/work-types.js`
2. Find or add the task number in OVERRIDES:
   ```javascript
   export const OVERRIDES = {
     33: "video-editing-skill",  // was "systems-automation"
     // ...
   };
   ```
3. Save and run `npm run projects:board` to regenerate PROJECTS-BOARD.md

**Auto-inference keywords:**
- **video-editing-skill**: "video", "editing", "premiere", "transcript", "course"
- **aaroma-cash**: "sales", "cash", "chef job", "yacht", "booking", "partner"
- **aaroma-brand-content**: "content", "youtube", "portfolio", "brand", "photo", "reel"
- **systems-automation**: "system", "notion", "n8n", "automation", "crm", "telegram"
- **personal-foundation** (default): everything else

**Why manual overrides matter:**
- New tasks without an override use inference, which is often right but not always
- If inference fails, add an override so both `/werk` and the board show the same track

---

## Reminders (reminder-service.js + notifications.json + launchd)

**What it does:** Delivers scheduled messages to Telegram at fixed times.

**Architecture:**
```
launchd (com.aaron.reminder-service.plist)
  ↓ RunAtLoad + KeepAlive
  ↓
reminder-service.js (Node.js process)
  ↓ runs every minute
  ↓ checks: is it time for a reminder?
  ↓
if yes: build message + send to Telegram bot
  ↓
log in reminder-state.json (track what fired)
```

**Configuration (notifications.json):**
```json
{
  "morning_brief": {
    "enabled": true,
    "time": "07:45",
    "label": "Goedemorgen",
    "days": "all",
    "message": "buildMorningBrief"
  },
  "one_time_example": {
    "enabled": true,
    "time": "14:30",
    "label": "Eenmalig",
    "days": "all",
    "oneTimeDate": "2026-07-15",
    "message": "Eenmalig bericht"
  }
}
```

**Fields:**
- `enabled`: boolean — pause without deleting
- `time`: "HH:MM" — 24-hour format
- `label`: what appears in the reminder
- `days`: "all" or "werk" (skips work reminders on leefdag)
- `oneTimeDate`: optional "YYYY-MM-DD" — fires only that day, never again
- `message`: string or function name (e.g., "buildMorningBrief" calls that function)

**Special reminders (custom functions):**
- `buildMorningBrief()` — includes tasks for today + adaptive "werkdag or leefdag?" check
- `buildEveningReflection()` — today's summary + check-in questions
- Short fixed strings: "Goedemorgen", "Tijd voor bewegen", etc.

**How to add a reminder:**
1. Edit `notifications.json`
2. Add new key (e.g., "lunch_pause")
3. Set time, label, message
4. Restart service: `launchctl kickstart -k gui/$(id -u)/com.aaron.reminder-service`

**How to restart the service:**
```bash
# Kill it (launchd will auto-restart within 10s)
launchctl stop gui/$(id -u)/com.aaron.reminder-service

# Or force-kickstart
launchctl kickstart -k gui/$(id -u)/com.aaron.reminder-service
```

**Logs:**
- `03-ENGINE/01-engine/logs/reminder-service.log` — what fired, when
- `03-ENGINE/01-engine/logs/reminder-service.err` — errors
- `01-DATA/data/reminder-state.json` — tracks which reminders fired each day (for catch-up)

**Grace window for wake:**
- If Mac was asleep at reminder time, it fires when the Mac wakes (up to 4 hours late)
- Beyond 4 hours, it's skipped (so you don't get morning pings at 11pm)
- Configured in `reminder-service.js`: `GRACE_MS = 4 * 60 * 60 * 1000`

**Known gotchas:**
- If you change notifications.json, the service doesn't auto-reload — restart it manually
- Old launchd agents (`com.aaron.reminder.{name}`) are disabled; use only the main service
- Voice reminders are slow; better for evening reflections, not morning brief

---

## Biblioteca Mirror (update-biblioteca.js)

**What it does:** Creates a searchable, static copy of your system.

**Output:** ~1700+ markdown files in `10-Biblioteca/`

**Trigger:**
```bash
# Manual
node update-biblioteca.js

# Or via bot
/sync
```

**Structure:**
```
10-Biblioteca/
  01-DATA/
    tasks/
      01-aaroma-cash/
      02-aaroma-brand/
      ...
  02-CONTEXT/
    (mirrors the context structure)
  03-ENGINE/
    (mirrors code docs)
```

**Purpose:**
- Searchable locally (grep, Obsidian, browser)
- Backup of your system state at sync time
- Reference without running the bot

**Gotchas:**
- It's **read-only** — edits get overwritten on next sync
- Run after major changes to tasks.json or config
- Takes ~30 seconds to build 1700+ files

---

## Dashboard (dashboard-server.js)

**What it does:** Web UI showing tasks, reminders, AI usage, personalization.

**Start:**
```bash
cd 03-ENGINE/01-engine
node dashboard-server.js
# Opens on http://localhost:3000
```

**Displays:**
- Task summary (Active, Inbox, by track)
- Reminder schedule (what fires today)
- AI usage graph (tokens, cost, carbon per month)
- Personalization score (how adapted the system is)
- Quick links to bords and docs

**Data sources:**
- Reads: `tasks.json`, `notifications.json`, `ai-usage-*.json`, `personalization-report.json`
- Serves: markdown files from 02-CONTEXT as static HTML

**Configuration:**
- Port: 3000 (hardcoded; change in code if needed)
- Auto-refresh: browser polls `/api/data/...` every 30 seconds

---

## AI Usage Tracking (ai-metrics-service.js)

**What it does:** Logs every Claude Code/bot interaction with tokens, cost, energy, carbon.

**Output:** `01-DATA/data/ai-usage-YYYY-MM.json` (per month)

**Schema:**
```json
{
  "sessions": [
    {
      "date": "2026-06-29",
      "model": "claude-opus-4-8",
      "duration_seconds": 120,
      "input_tokens": 500,
      "output_tokens": 200,
      "cost_usd": 0.012,
      "energy_wh": 0.015,
      "carbon_g": 0.008,
      "source": "claude-code",
      "estimated": false
    }
  ]
}
```

**Read by:**
- `/footprint`, `/ai_carbon`, `/ai_cost` bot commands
- Dashboard AI graph
- Accountability tracking

**Backfill:**
- If logs were missed (3-4 Jun gap), `backfill-bot-sessions.mjs` estimates sessions from conversation history
- Estimates are tagged with `"estimated": true` to distinguish them

---

## Next: [DATA-FLOWS.md](DATA-FLOWS.md)

See detailed scenarios of how data moves through these components.
