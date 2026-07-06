# Configuration Guide

This document explains how to configure each component to match your workflow.

---

## Quick Reference

| What | Where | How |
|------|-------|-----|
| Reminders (time, message) | `01-DATA/data/notifications.json` | Edit JSON, restart service |
| Task categories (5 tracks) | `03-ENGINE/01-engine/work-types.js` | Edit OVERRIDES, rebuild boards |
| Bot token | Environment (`TELEGRAM_BOT_TOKEN`) | Set in .env or shell |
| Cluster definitions | `03-ENGINE/01-engine/organize-task-clusters.js` | Edit CLUSTERS array |
| AI tracking | `01-DATA/data/ai-usage-*.json` | Auto-logged; backfill if needed |
| Dashboard port | `03-ENGINE/01-engine/dashboard-server.js` | Line ~30: `const PORT = 3000` |

---

## Reminders (notifications.json)

Location: `01-DATA/data/notifications.json`

### Basic Reminder

```json
{
  "morning_brief": {
    "enabled": true,
    "time": "07:45",
    "label": "Goedemorgen",
    "days": "all",
    "message": "buildMorningBrief"
  }
}
```

**Fields:**
- `enabled` (boolean): Pause the reminder without deleting it
- `time` (string): "HH:MM" in 24-hour format (e.g., "14:30" = 2:30 PM)
- `label` (string): Short title shown in the reminder
- `days` (string): 
  - `"all"` — fires every day
  - `"werk"` — fires only on workdays (skip on leefdag)
- `message` (string): 
  - A literal string: sent as-is
  - A function name like `"buildMorningBrief"` → calls that function to generate the message

### One-Time Reminder

```json
{
  "presentation_prep": {
    "enabled": true,
    "time": "15:00",
    "label": "Presentatie voorbereiding",
    "days": "all",
    "oneTimeDate": "2026-07-15",
    "message": "Je presentatie is morgen. Dia's nakijken?"
  }
}
```

Fires only on 2026-07-15 at 15:00, then never again.

### Custom Message

```json
{
  "lunch_break": {
    "enabled": true,
    "time": "12:00",
    "label": "Lunchpauze",
    "days": "werk",
    "message": "Tijd om iets te eten en je gedachten te zetten."
  }
}
```

### Dynamic Message Functions

Instead of a string, use a function name:

**Available functions:**
- `"buildMorningBrief"` — Tasks for today + "werkdag or leefdag?" if unmarked
- `"buildEveningReflection"` — Daily summary + reflection prompt
- `"buildInboxMessage"` — What's in your Inbox right now

**To add a custom function:**
1. Edit `reminder-service.js`
2. Add your function (e.g., `buildCustomReminder()`)
3. Reference it in notifications.json: `"message": "buildCustomReminder"`
4. Restart: `launchctl kickstart -k gui/$(id -u)/com.aaron.reminder-service`

### How to Apply Changes

**After editing notifications.json:**

```bash
# Restart the service (launchd will restart it within 10s)
launchctl kickstart -k gui/$(id -u)/com.aaron.reminder-service

# Or verify manually:
tail -f 03-ENGINE/01-engine/logs/reminder-service.log
```

**To test a reminder:**
1. Set its time to 1 minute from now
2. Wait for it to fire
3. Change time back

---

## Task Categories (work-types.js)

Location: `03-ENGINE/01-engine/work-types.js`

### The 5 Tracks

```javascript
export const WORK_TYPES = [
  { key: "aaroma-cash", title: "1. Aaroma Cash", ... },
  { key: "aaroma-brand-content", title: "2. Aaroma Brand & Content", ... },
  { key: "video-editing-skill", title: "3. Video Editing Skill", ... },
  { key: "systems-automation", title: "4. Systems & Automation", ... },
  { key: "personal-foundation", title: "5. Personal Foundation", ... },
];
```

**To rename or reorder:**
1. Edit the WORK_TYPES array
2. Change `title` or reorder entries
3. Run: `npm run projects:board`
4. The board and `/werk` command will reflect the change immediately

### Moving a Task to a Different Track

**Option 1: Manual override**

1. Open work-types.js
2. Find or add an entry in OVERRIDES:

```javascript
export const OVERRIDES = {
  33: "video-editing-skill",  // Task #33 → Video Editing track
  54: "aaroma-cash",         // Task #54 → Aaroma Cash track
  // ... rest of overrides
};
```

3. Save
4. Run: `npm run projects:board`

**Option 2: Auto-inference (if domain matches)**

If you set task #55's domains to include "cash", "sales", or "booking", it will auto-infer to `"aaroma-cash"`. No override needed.

**Auto-inference keywords:**
```javascript
"video editing", "premiere", "editing", "transcript", "course" → video-editing-skill
"sales", "cash", "chef job", "yacht", "booking", "partner" → aaroma-cash
"content", "youtube", "portfolio", "photo", "reel" → aaroma-brand-content
"system", "notion", "automation", "marvin", "n8n", "crm" → systems-automation
(everything else) → personal-foundation (default)
```

---

## Bot Configuration

Location: `03-ENGINE/01-engine/telegram-bot-v2.js`

### Telegram Token

**Set via environment variable:**

```bash
export TELEGRAM_BOT_TOKEN="123456:ABC..."
```

Or in a `.env` file (if your startup script loads it):
```
TELEGRAM_BOT_TOKEN=123456:ABC...
```

### Voice Settings

Voice is **off by default** for performance. Toggle via commands:

```
/voice_on   → Enable TTS (text-to-speech)
/voice_off  → Disable TTS
/speed      → Cycle speed (0.8x, 1.0x, 1.5x)
```

Voice resets to **off** on every bot restart.

**To make voice on by default:**
1. Edit telegram-bot-v2.js
2. Find: `let voiceMode = false`
3. Change to: `let voiceMode = true`
4. Restart bot

### Message Buffer Duration

Long messages (e.g., a multi-line voice transcription) are collected before processing.

**Current setting:** ~1.5 seconds. To change:
1. Find in telegram-bot-v2.js: `BUFFER_TIMEOUT` or similar
2. Adjust milliseconds (1500 = 1.5s)
3. Restart bot

### Custom Commands

To add a new command (e.g., `/daily`):

1. Edit telegram-bot-v2.js
2. Find the command handler switch statement
3. Add:
```javascript
case '/daily':
  // Your logic here
  await bot.sendMessage(chatId, "Response text");
  break;
```
4. Syntax check: `node --check telegram-bot-v2.js`
5. Restart bot

---

## System Automation (launchd)

Location: `~/Library/LaunchAgents/`

### The Main Agent

`com.aaron.reminder-service.plist` — Keeps the reminder service running.

**Check status:**
```bash
launchctl list | grep reminder-service
```

**Configuration (don't edit unless you know what you're doing):**
- `RunAtLoad`: true → starts on login
- `KeepAlive`: true → auto-restart if it crashes
- `StandardOutPath` / `StandardErrorPath`: log locations

### Scheduled Wakes

`com.aaron.wake-sync.plist` — Wakes the Mac before reminders.

**Requires root** (runs via LaunchDaemon). Installed once with:
```bash
sudo install-wake-sync.command
```

**To disable wakes:**
```bash
sudo launchctl unload /Library/LaunchDaemons/com.aaron.wake-sync.plist
```

---

## Clustering Tasks

Location: `03-ENGINE/01-engine/organize-task-clusters.js`

### Adding a New Cluster

```javascript
const CLUSTERS = [
  // ... existing clusters ...
  {
    id: "new-cluster-id",
    title: "New Cluster Name",
    lane: "Lane Name",
    purpose: "What this cluster achieves.",
    nextAction: "What to do first.",
    taskNos: [22, 45, 60],  // Task numbers that belong here
  },
];
```

**Then run:**
```bash
npm run tasks:organize
```

The tasks in `taskNos` will now have `clusterId: "new-cluster-id"` set.

### Removing a Cluster

1. Delete the cluster object from CLUSTERS
2. Run `npm run tasks:organize`
3. Those tasks lose their cluster (fine; they'll just appear ungrouped)

---

## AI Usage Tracking

Location: `01-DATA/data/ai-usage-YYYY-MM.json` (auto-created per month)

### Disable Tracking

To stop tracking AI usage:
1. Edit `telegram-bot-v2.js` or dashboard-server.js
2. Comment out calls to `aiMetrics.record()`
3. Restart bot

### Backfill Missing Data

If logs were missed (e.g., 3-4 Jun), use:
```bash
node backfill-bot-sessions.mjs
```

This estimates tokens for missing days based on conversation history and writes them to the monthly file with `"estimated": true`.

---

## Dashboard Customization

Location: `03-ENGINE/01-engine/dashboard-server.js`

### Change Port

```javascript
const PORT = 3000;  // Change to 8080, 9000, etc.
```

Then start: `node dashboard-server.js` and visit `http://localhost:XXXX`.

### Add a New Chart

1. Edit the `/api/data/...` endpoint in dashboard-server.js
2. Return new data shape
3. Edit the HTML/JS in the dashboard to render it

### Disable Auto-Refresh

Change the JavaScript polling interval:
```javascript
setInterval(refresh, 30000);  // 30s; change to 60000 for 1 min
```

---

## Biblioteca Sync Schedule

Currently: **Manual** (run `/sync` when you want to refresh)

**To make it automatic:**
1. Add a launchd agent that runs `update-biblioteca.js` on a schedule (e.g., daily at 23:30)
2. Or use the `npm run` scripts with a cron job

Example cron (edit with `crontab -e`):
```
0 23 * * * cd ~/Aaron-System/03-ENGINE && npm run sync
```

---

## Environment Variables

**Recommended .env file:**

```bash
# .env (in 03-ENGINE/01-engine/)
TELEGRAM_BOT_TOKEN=your_token_here
NODE_ENV=production
DEBUG=false
```

**Load with:**
```bash
set -a && source .env && set +a
node telegram-bot-v2.js
```

Or use `dotenv` package (already installed if in package.json).

---

## Troubleshooting Configuration

| Issue | Check |
|-------|-------|
| Reminder doesn't fire | notifications.json is valid JSON; time format is "HH:MM"; service restarted |
| Wrong roadmap track | work-types.js OVERRIDES has correct task number; board rebuilt |
| Bot doesn't respond | TELEGRAM_BOT_TOKEN set; bot process running (pgrep -f telegram-bot); logs clear |
| Biblioteca mirror stale | Run `/sync`; check update-biblioteca.js for errors in logs |
| Dashboard shows no data | ai-usage-*.json exists; dashboard-server.js path to tasks.json correct |

---

## Next: Troubleshooting

If something breaks, see the logs:
- **Bot:** `03-ENGINE/01-engine/telegram-bot.log`
- **Reminders:** `03-ENGINE/01-engine/logs/reminder-service.log`
- **Dashboard:** check browser console (F12)
- **General:** `git log` to see recent changes
