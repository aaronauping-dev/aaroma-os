# Data Flows

This document describes what happens in common scenarios — from the moment data enters the system to when it's displayed, automated, or reported.

---

## Scenario 1: You Send a Message in Telegram

**Your action:** You send "Maak transcriptie voor Video 1" to Marvin.

**What happens:**

```
1. Telegram receives your message
   └─ Marvin bot listener picks it up

2. telegram-bot-v2.js receives raw message
   ├─ Buffers if you send multiple messages rapidly (~1.5s window)
   └─ Once buffer settles, processes as one unit

3. Bot determines: is this a task?
   ├─ Scans for keywords (verbs: "maak", "do", "check"; nouns)
   ├─ If looks like a task: continue
   └─ If looks like a question/command: route to handler

4. If it's a task:
   ├─ Generate next task number (reads nextNo from tasks.json)
   ├─ Create schema: { no, title, status: "Inbox", area, domains, etc. }
   └─ Append to tasks.json

5. Bot replies to you:
   ├─ "Taak #XX gemaakt: 'Maak transcriptie voor Video 1'"
   ├─ Logs the interaction in conversations/conversation-history.json
   └─ AI metrics recorded (tokens, cost, etc.)

6. Task is now in tasks.json but not yet visible on boards
   ├─ It exists (bot can find it with /tasks #XX)
   └─ But KANBAN.md and PROJECTS-BOARD.md don't show it yet

7. (Manual or automated) Someone runs: npm run tasks:kanban
   ├─ Scripts rebuild KANBAN.md (task appears under "Inbox")
   ├─ Scripts rebuild PROJECTS-BOARD.md (task appears under track)
   └─ Subtasks (if any) render with timeline

8. (Optional) Someone runs: /sync
   └─ update-biblioteca.js rebuilds 10-Biblioteca mirror

9. You now see the task:
   ├─ On KANBAN.md ✓
   ├─ On PROJECTS-BOARD.md ✓
   ├─ In /tasks bot command output ✓
   ├─ On the dashboard ✓
   └─ In Biblioteca mirror ✓

10. If task has a dueDate:
    ├─ reminder-service.js will check it daily
    ├─ On that date at 08:30 (morning brief), a summary includes it
    └─ Or at custom time if reminder is set
```

**Files touched:**
- **Read:** none (fresh data)
- **Write:** `tasks.json` (new task), `conversations/conversation-history.json` (log), `ai-usage-2026-06.json` (metrics)
- **Then regenerate:** `KANBAN.md`, `PROJECTS-BOARD.md`, optionally `10-Biblioteca/`

---

## Scenario 2: You Change a Task's Status

**Your action:** You move task #21 from "Active" to "Done" in KANBAN.md or via a bot command.

**Direct edit (Markdown):**
```
# If you edit KANBAN.md directly and save:
❌ Change is lost on next rebuild (KANBAN is generated, read-only)

# Correct workflow:
1. Edit tasks.json directly: change status: "Active" → "Done"
2. Back up tasks.json first!
3. Run: npm run tasks:kanban
4. Boards rebuild with the change
```

**Via bot command (future):**
```
/status #21 Done
→ Bot edits tasks.json
→ Broadcasts the change
→ Optionally triggers rebuild
```

**What happens after status changes:**

```
1. tasks.json status field updated: Active → Done

2. Scripts rebuild:
   ├─ KANBAN.md: #21 moves from "Active" column to "Done" column
   ├─ PROJECTS-BOARD.md: #21 disappears (Done is hidden from roadmap view)
   └─ Biblioteca: mirror updated on next /sync

3. Reminders affected:
   ├─ reminder-service.js stops including #21 in daily summaries
   └─ No more pings about this task

4. Dashboard updates:
   ├─ "Active" count decrements
   └─ "Done" count increments

5. Accountability logged (if you want):
   ├─ Run: node log-agent-activity.js or /milestone
   └─ Records the completion in MILESTONES.md
```

---

## Scenario 3: A Reminder Fires

**Setup:** You have a reminder set for 07:45 — "morning brief"

**What happens:**

```
1. launchd wakes the Mac near 07:45 (via pmset from sync-wake-schedule.mjs)

2. reminder-service.js checks notifications.json
   ├─ Finds: morning_brief @ 07:45, enabled, days: "all"
   └─ Builds the message

3. Message building (buildMorningBrief):
   ├─ Read today's tasks from tasks.json
   ├─ Read day-state.json: was it marked werkdag or leefdag?
   ├─ If unmarked: ask "Werkdag of leefdag?"
   ├─ If werkdag: include Active + Slow build tasks
   ├─ If leefdag: skip werk reminders
   └─ Format as a readable push

4. Send via Telegram bot:
   ├─ Bot has access to reminder-service instance
   ├─ Calls sendMessage(chatId, briefText)
   └─ Message arrives in Marvin chat

5. Logging:
   ├─ reminder-service.js logs: { date, name: "morning_brief", time: "07:45", sent: true }
   ├─ Stores in reminder-state.json (tracks what fired today)
   └─ Logs to reminder-service.log

6. You receive the push:
   ├─ See your day's tasks
   ├─ Respond with /werkdag or /leefdag (if asked)
   └─ Or just check and continue

7. If you were asleep:
   ├─ Mac wakes automatically (thanks to wake-schedule)
   ├─ Reminder fires on time
   ├─ OR if missed, caught up within 4 hours (GRACE_MS)
   └─ Otherwise skipped (no 11pm morning pings)
```

**Files involved:**
- **Read:** `notifications.json`, `tasks.json`, `day-state.json`
- **Write:** `reminder-state.json`, `reminder-service.log`
- **Call:** Telegram bot's sendMessage()

---

## Scenario 4: You Run `/werk`

**Your action:** Type `/werk` in Telegram.

**What happens:**

```
1. Marvin bot receives /werk command

2. Handler executes:
   ├─ Read tasks.json
   ├─ Read work-types.js (OVERRIDES + inferType)
   └─ Filter to status: "Active"

3. For each Active task, determine its track:
   ├─ Check: is task.no in OVERRIDES?
   ├─ If yes: use that track
   └─ If no: run inferType(task) → guess from keywords

4. Group Active tasks by track:
   ├─ Aaroma Cash: X items
   ├─ Brand & Content: Y items
   ├─ Video Editing: Z items
   ├─ Systems: W items
   └─ Personal Foundation: V items

5. Format and send to Telegram:
   ├─ Each track is a section
   ├─ Each task shows: title, priority, roadmapWeight, nextAction
   └─ Organized, scannable

6. Logs:
   ├─ Conversation recorded
   ├─ AI usage tracked
   └─ Metrics updated
```

**Key insight:** `/werk` uses the **exact same routing logic** as `PROJECTS-BOARD.md`. Both read `work-types.js`. They never drift.

---

## Scenario 5: Syncing to Biblioteca

**Your action:** Run `/sync` in Telegram or `npm run sync` in terminal.

**What happens:**

```
1. update-biblioteca.js starts

2. Reads entire system structure:
   ├─ tasks.json → groups by track/status
   ├─ All docs in 02-CONTEXT
   ├─ Code in 03-ENGINE/01-engine
   └─ Generated views (KANBAN.md, PROJECTS-BOARD.md)

3. For each task/document:
   ├─ Create a markdown file with metadata
   ├─ Include back-links (task #33 → "also related to #21, #24")
   ├─ Add context from clusters
   └─ Write to 10-Biblioteca/

4. Generates ~1700+ files organized by:
   ├─ 01-DATA/
   │  └─ tasks/ → one file per task
   ├─ 02-CONTEXT/
   │  └─ mirrors your folder structure
   └─ 03-ENGINE/
      └─ docs + code

5. Updates index files (README, search manifest)

6. Reports:
   ├─ "✓ Biblioteca bijgewerkt: 1774 bestanden"
   └─ Timing: ~30-60 seconds

7. Result:
   ├─ You can `grep -r "keyword" 10-Biblioteca/` locally
   ├─ Open Biblioteca/ in Obsidian for browsing
   ├─ Use as a complete backup
   └─ No internet needed; fully searchable
```

**Files involved:**
- **Read:** everything (tasks.json, all context, all code)
- **Write:** 10-Biblioteca/ (entire directory, ~1700 files)
- **Time:** ~1-2 minutes for full system

---

## Scenario 6: Tracking AI Usage

**Every interaction:** Claude Code session, Telegram bot message, dashboard query.

**What happens:**

```
1. Interaction completes (e.g., you finish a Claude Code edit)

2. ai-metrics-service.js records:
   ├─ date, time
   ├─ model (claude-opus-4-8, haiku, etc.)
   ├─ tokens (input + output)
   ├─ cost (USD per 1M tokens)
   ├─ energy (Wh estimated)
   ├─ carbon (grams CO2 estimated)
   ├─ source ("claude-code" or "telegram")
   └─ estimated flag (true if backfilled)

3. Written to monthly file:
   ├─ 01-DATA/data/ai-usage-2026-06.json (June)
   ├─ 01-DATA/data/ai-usage-2026-07.json (July)
   └─ etc.

4. Monthly aggregation:
   ├─ `aiMetrics.getSummary(days)` sums the month
   └─ Returns { sessions, total_tokens, total_cost, total_carbon, by_model }

5. Read by:
   ├─ `/footprint` command → "Jun: 45K tokens, $2.40, 1.2g CO2"
   ├─ Dashboard → graph of usage over time
   ├─ Accountability → "AI usage" section in daily report
   └─ Personal carbon footprint

6. Backfilling (if logs were missed):
   ├─ `backfill-bot-sessions.mjs` reads conversation-history.json
   ├─ Estimates tokens for missing days (3-4 Jun gap)
   ├─ Writes to ai-usage-*.json with "estimated": true
   └─ Prevents your totals from being understated
```

**Files:**
- **Read:** `conversations/conversation-history.json`
- **Write:** `ai-usage-YYYY-MM.json` (appends)
- **Read by:** `/footprint` command, dashboard, accountability

---

## Scenario 7: Clustering Tasks

**What it does:** Groups related tasks under one "lane" so you see connections.

**Example clusters:**
- "Content & video" → tasks #4, #11, #19, #21, #49, #50, #51
- "Aaroma Brain & automation" → tasks #3, #6, #13, #20, #48

**Flow:**

```
1. organize-task-clusters.js runs (part of npm run tasks:kanban)

2. Reads CLUSTERS map (hardcoded in the script):
   ├─ Each cluster lists its task numbers
   └─ Each cluster has a purpose, lane, nextAction

3. For each task:
   ├─ Look up its number
   ├─ If found in a cluster: set task.clusterId
   └─ If not found: leave clusterId empty

4. Write updated tasks back to tasks.json

5. Build scripts use clusterId:
   ├─ KANBAN.md groups by status (doesn't show clusters directly)
   ├─ PROJECTS-BOARD.md groups by track (clusters mentioned in text)
   └─ Dashboard summarizes clusters

6. Purpose:
   ├─ Help you see: "these 7 things form one coherent project"
   ├─ Reduce cognitive load (not 54 scattered tasks)
   └─ Enable lane-based thinking (content lane, system lane, etc.)
```

---

## Scenario 8: Personalization Scoring

**What it does:** Measures how adapted the system is to you (language, domains, reminders, etc.).

**Flow:**

```
1. personalization-analyzer.js runs (manually or scheduled)

2. Reads multiple signals:
   ├─ Task domains and areas (Dutch, personal language?)
   ├─ Reminder times and content (tailored to your rhythm?)
   ├─ Work types distribution (balanced across 5 tracks?)
   ├─ Daily schedule patterns (does it match when you're active?)
   ├─ Interaction history (how many tasks come from bot vs manual?)
   └─ Custom fields (energy levels, notes, subtasks depth?)

3. Scores each signal (0-100), then average

4. Output:
   └─ 01-DATA/data/personalization-report.json
      {
        "score": 72,
        "date": "2026-06-29",
        "signals": { "language": 95, "timing": 60, "coverage": 85, ... },
        "recommendations": ["add reminders for personal foundation tasks", ...]
      }

5. Display:
   ├─ `/personalization` command → "System is 72% personalized"
   ├─ Dashboard → personalization gauge
   └─ Suggestions for improvement

6. Lever to increase score:
   ├─ Add more custom domains to tasks
   ├─ Set reminders at times you actually work
   ├─ Engage with `/werk` and other commands
   ├─ Log milestones and completions
   └─ Diversify across the 5 work tracks
```

---

## Summary: Data at Rest vs. in Motion

**At Rest (files that define your system):**
- `tasks.json` — the source of truth
- `work-types.js` — how tasks are categorized
- `notifications.json` — when you're reminded

**In Motion (scripts that transform data):**
- `telegram-bot-v2.js` — ingests new tasks
- `build-*.js` — generates readable views
- `reminder-service.js` — delivers scheduled prompts
- `update-biblioteca.js` — syncs a searchable mirror
- `ai-metrics-service.js` — tracks environmental impact

**Views (generated, read-only):**
- `KANBAN.md`, `PROJECTS-BOARD.md` — Markdown boards
- `10-Biblioteca/` — searchable mirror
- Dashboard (web) — visual summary

**Why this matters:**
- You only ever edit a few files (`tasks.json`, `notifications.json`, `work-types.js`).
- Everything else auto-generates from those sources.
- If something goes wrong, you rebuild (run scripts again) rather than fix a broken view.

---

**Next:** See [CONFIGURATION.md](CONFIGURATION.md) for how to tune the system to your needs.
