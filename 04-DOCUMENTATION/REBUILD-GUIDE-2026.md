# Aaron-System: Professional Rebuild Guide
**For rebuilding this system with a developer. Everything needed to reconstruct from scratch.**

---

## Executive Summary

Aaron-System is a personal AI agent (Telegram bot + local API) that:
- Processes voice + text messages
- Integrates Claude for intelligent responses
- Saves data locally (never cloud)
- Provides dashboards for self-insight
- Sends daily reminders

It uses **ICM (Interpreted Context Methodology)** with **3-location architecture**:
1. **Biblioteca** — structured JSON data (source of truth)
2. **~/.aaroma_agent/** — markdown context/brain (ICM layers)
3. **evolving-agent/01-engine/** — Node.js code (services)

**Current status:** 95% functional. Minor fixes in this session (PORT variable corruption).

---

## Architecture Deep Dive

### The 3-Location Pattern Explained

#### Location 1: Biblioteca (Data Layer)
```
~/Desktop/Aaron-System/Biblioteca/data/
├── identity/
│   ├── core-profile.json          ← Values, patterns, decision hierarchy
│   ├── character.json             ← Personality traits
│   └── CORRECTIONS-LOG.md         ← History of identity updates
├── health-log.json                ← Exercise, sleep, mood, energy
├── mantras.json                   ← Daily/weekly focus
├── tasks.json                     ← Active priorities
├── conversations/
│   └── conversation-history.json  ← All Telegram chat history
├── learning/
│   └── editing-journey.json       ← Video editing progress
├── notifications.json             ← Reminder configuration (6 reminders)
├── telegram-chat-id.json          ← Bot's chat ID (persistent)
├── model-choice.json              ← User's AI model preference
├── organization-audit-report.json ← Health score (auto-generated)
└── security-audit-report.json     ← Security score (auto-generated)
```

**Philosophy:** One fact has exactly one owner file. No duplicates. Backed up daily.

**Example:** When user sends "15 minuten boksen", the flow is:
1. telegram-bot-v2.js receives message
2. Claude processes it → calls `log_health({type:"movement", hours:0.25})`
3. actions.js sends POST to http://localhost:3000/api/actions/log_health
4. dashboard-server.js calls data-service.js
5. data-service.js updates Biblioteca/data/health-log.json
6. Response sent back to Telegram
7. Entry persisted forever (backed up daily)

#### Location 2: ~/.aaroma_agent/ (Context Layer)
The **real ICM structure**. Agents read this to understand Aaron and respond contextually.

```
~/.aaroma_agent/
├── 00-identity/
│   ├── aaron.md                   ← Who Aaron is (values, history)
│   ├── backstory.md               ← What the agent has learned about him
│   └── dashboard.md               ← Summary from dashboards (synced)
├── 01-domains/                    ← Life domains (WHAT/WHY/HOW)
│   ├── Aaroma.md                  ← Business: private chef, brand
│   ├── self-care.md               ← Yoga, movement, health
│   ├── learning.md                ← Video editing, education
│   ├── relationships.md           ← Connections, network
│   ├── philosophy.md              ← Values, worldview, perspective
│   ├── creative.md                ← Photography, art, expression
│   ├── tech-security.md           ← Technical interests, privacy
│   └── architecture.md            ← System design, meta
├── 02-current-state/              ← What's happening NOW
│   ├── overall.md                 ← Weekly summary
│   ├── Aaroma.md                  ← This week's Aaroma work
│   ├── creative.md                ← Current creative projects
│   └── [one file per domain]
├── 03-tracking/
│   └── metrics.md                 ← What gets measured & how
├── 04-insights/
│   └── discoveries.md             ← Learned patterns & calibration rules
└── data/
    ├── biblioteca-context.json    ← 🌉 BRIDGE: Biblioteca facts loaded here
    └── insight-journal.json       ← Captured insights
```

**The bridge (`biblioteca-context.json`):**
- Auto-generated every startup (Stage 00)
- Contains Biblioteca data in a format agents can read
- Example: `{ "health": { "recent_movement": "15m boxing", "energy": "high" }, ... }`
- Allows agents to respond contextually without reading files directly

**ICM reading order for agents:**
```
00-identity  →  01-domains  →  02-current-state  →  03-tracking  →  04-insights
   (who)         (what/why)      (happening now)      (measure)       (patterns)
```

#### Location 3: evolving-agent/01-engine/ (Code Layer)
All running code. Reads Biblioteca via data-service.js, loads brain via pipeline.js.

```
evolving-agent/01-engine/
├── START.command                  ← Entry point (bash script)
├── telegram-bot-v2.js             ← Main bot (polling mode, ~500 lines)
├── dashboard-server.js            ← API server on :3000 (~400 lines)
├── data-service.js                ← Centralized data access (~300 lines)
├── actions.js                     ← Tool handlers for Claude (~200 lines)
├── reminder-service.js            ← Daily notifications (~100 lines)
├── pipeline.js                    ← ICM stage executor
├── run-stage-00.js                ← Context loader (Biblioteca → bridge)
├── organization-analyzer.js       ← Health audit (duplicates, organization)
├── security-analyzer.js           ← Security audit
├── backup.js                      ← Daily snapshots
├── package.json                   ← Node.js dependencies
├── .env                           ← Secrets (NEVER shared)
└── logs/                          ← System logs
```

---

## Service Architecture

### Service 1: Telegram Bot (telegram-bot-v2.js)

**Mode:** Polling (not webhooks)
- Bot asks Telegram servers every ~1 second: "Any new messages?"
- Prevents webhook conflicts with N8N

**Message flow:**
```
User sends in Telegram
  ↓
Bot receives via polling
  ↓
Check message type:
  ├─ Text: pass to Claude
  ├─ Voice: transcribe (Google Cloud Speech API) → pass to Claude
  ├─ /command: handle (start, settings, model, help, dashboard)
  └─ Callback: handle button presses
  ↓
Claude responds + calls tools:
  ├─ log_health: record health data
  ├─ add_task: add priority
  ├─ capture: general notes
  └─ ask_follow_up: request clarification
  ↓
Execute tools via API
  ↓
Send response back to Telegram
  ↓
Persist conversation history to disk
```

**Key code sections:**
- Line 25-26: PORT configuration (hardcoded to 3000 as of 2026-06-03)
- Line 26: API_URL = http://localhost:3000 (where data calls go)
- Line 155-220: Message handlers (text, voice, commands)
- Line 380-450: Tool execution (log_health, add_task, etc.)
- Line 450+: Button callbacks (settings toggles, model selection)

**Commands:**
```
/start       → Welcome message + command list
/dashboard   → Link to http://localhost:3000
/settings    → Toggle reminders on/off (buttons)
/model       → Select Haiku/Sonnet/Opus (buttons)
/help        → Show all options
```

**Voice integration:**
- Accepts audio messages
- Sends to Google Cloud Speech API
- Transcription displayed in Telegram
- Passed to Claude like any text message
- Fully working ✅ (tested 2026-06-03)

### Service 2: Dashboard Server (dashboard-server.js)

**Port:** 3000 (hardcoded)  
**Tech:** Express.js  
**Serves:**
- `/api/data/all` — All Biblioteca data (for dashboards)
- `/api/data/[key]` — Specific data file (e.g., /api/data/health-log)
- `/api/actions/[action]` — Tool execution (log_health, add_task, etc.)
- `/*.html` — Static dashboard files

**Critical endpoints:**
```bash
GET  /api/data/all                    → Full Biblioteca snapshot
POST /api/actions/log_health          → Save health data
POST /api/actions/add_task            → Create task
GET  /api/data/conversations/history  → Chat history
```

**How it's used:**
1. Telegram bot calls: `POST /api/actions/log_health` with JSON
2. Server calls `data-service.js` to write to disk
3. Server responds with confirmation
4. Dashboards fetch `/api/data/all` for display

### Service 3: Reminder Service (reminder-service.js)

**Logic:** Poll every 60 seconds, check current time against reminder times

```javascript
// Check if current time matches any reminder.time (HH:MM format)
1. Load notifications.json
2. For each reminder:
   - If enabled=false → skip
   - If reminder.time ≠ current time → skip
   - If time matches → send Telegram message
3. Prevent duplicate sends (track last sent minute)
```

**Current reminders:**
```json
{
  "reminders": {
    "one_thing": { "time": "09:00", "enabled": true },
    "editing_hour": { "time": "16:00", "enabled": true },
    "evening_capture": { "time": "20:00", "enabled": true },
    "day_type": { "time": "08:00", "enabled": false },
    "movement": { "time": "12:00", "enabled": false },
    "wind_down": { "time": "21:00", "enabled": false }
  }
}
```

**How it works:**
1. User sends `/settings` in Telegram
2. Bot shows buttons to toggle each reminder
3. User clicks "all_on" or "one_thing toggle"
4. Button callback updates notifications.json
5. reminder-service.js reads the updated file every 60 seconds
6. Sends Telegram messages at configured times

---

## Data Service (data-service.js)

**Central data access layer** — everything reads/writes through here.

**Functions:**
```javascript
loadData(key)           → Read from Biblioteca/data/[key].json
saveData(key, data)     → Write to Biblioteca/data/[key].json
appendToArray(key, item) → Append item to array in data file
findBy(key, prop, val)  → Search data
invalidate(key)         → Clear cache
```

**Example: Save a health log**
```javascript
// telegram-bot-v2.js calls:
await data_service.appendToArray('health-log', {
  timestamp: new Date().toISOString(),
  type: 'movement',
  duration: 0.25,  // hours
  note: 'Boksen',
  quality: 'goed'
});

// data-service.js does:
1. Load Biblioteca/data/health-log.json
2. Parse JSON
3. Append new entry
4. Write back to disk
5. Cache update
6. Return success
```

**Why it matters:** All data writes go through one place, so:
- Easy to audit what changed
- Easy to add validation
- Easy to log for debugging
- Easy to backup

---

## Actions System (actions.js)

**How Claude can save data:**

Claude doesn't have direct file access. Instead, when Claude wants to save, it calls a tool:

```javascript
// Claude says:
tool_use: {
  name: "log_health",
  input: {
    type: "movement",
    hours: 2.25,
    note: "Boksen, bovenrug training, ademhaling",
    quality: "goed"
  }
}

// telegram-bot-v2.js receives this, calls:
runAction('log_health', { type: "movement", hours: 2.25, ... })

// actions.js executes:
case 'log_health':
  return await data_service.appendToArray('health-log', {
    timestamp: new Date().toISOString(),
    ...input
  });

// Response sent back to Claude + Telegram user:
"✅ Opgeslagen: 2u25m boksen"
```

**Defined tools:**
- `log_health` → Save exercise/sleep/mood/energy
- `add_task` → Create task in tasks.json
- `capture` → General note capture
- `ask_follow_up` → Ask user for clarification before saving

---

## Configuration Files

### .env (Secrets)
```bash
# Anthropic
ANTHROPIC_API_KEY=sk-ant-...

# Telegram
TELEGRAM_BOT_TOKEN=123456:ABCDEF...

# Google Cloud Speech (for voice transcription)
GOOGLE_CLOUD_KEY={"type":"service_account",...}
```

**Never commit to git.** Back up separately.

### notifications.json (Reminder Config)
```json
{
  "reminders": {
    "one_thing": {
      "label": "Ene ding",
      "time": "09:00",
      "enabled": true
    },
    // ... more reminders
  }
}
```

User-editable via `/settings` command.

### model-choice.json (AI Model)
```json
{
  "selected": "sonnet",
  "models": {
    "haiku": { "name": "claude-haiku-4-5", ... },
    "sonnet": { "name": "claude-sonnet-4-6", ... },
    "opus": { "name": "claude-opus-4-8", ... }
  }
}
```

User-selectable via `/model` command.

---

## Startup Sequence (START.command)

```bash
1. Check prerequisites
   ├─ Engine directory exists
   ├─ .env file exists (required)
   └─ Node.js is available

2. Find free port
   ├─ Check if port 3000 is available
   ├─ If in use, find alternative (3001-3099)
   └─ Store in PORT variable

3. Start dashboard-server.js
   ├─ PORT=$PORT node dashboard-server.js
   ├─ Wait 3 seconds for startup
   └─ Verify process is running

4. Run startup tasks
   ├─ backup.js (snapshot Biblioteca/data to 02-backup/)
   ├─ run-stage-00.js (load Biblioteca → ~/.aaroma_agent/data/biblioteca-context.json)
   ├─ organization-analyzer.js (check for duplicates, organization score)
   └─ security-analyzer.js (check for vulnerabilities)

5. Start telegram-bot-v2.js
   ├─ PORT=$PORT node telegram-bot-v2.js
   ├─ Wait 2 seconds for startup
   └─ Verify process is running

6. Start reminder-service.js
   ├─ node reminder-service.js
   ├─ Wait 1 second
   └─ Continue

7. Verify all started successfully
   ├─ If any failed → exit with error
   └─ If all good → print "Aaron-System is running"

8. Set up cleanup handler
   ├─ On Ctrl+C or exit
   ├─ Kill all child processes
   └─ Clean shutdown

9. Wait indefinitely
   ├─ Keep processes alive
   ├─ User sees "Leave this window open"
   └─ Logs displayed: /tmp/aaron-system-*.log
```

**Key parameters:**
- PORT=3000 (hardcoded as of 2026-06-03 fix)
- SERVER_LOG=/tmp/aaron-system-dashboard.log
- BOT_LOG=/tmp/aaron-system-telegram-bot.log

---

## Testing & Debugging

### Health Check
```bash
node evolving-agent/01-engine/organization-analyzer.js
```
Expected output:
```
Organization Score: 100%
Duplicates: 0
No issues found
```

### Start System
```bash
bash ~/Aaron-System/START.command
```
Expected:
```
Aaron-System is running
Mac: http://localhost:3000
Telegram: Send /start to your bot
```

### Test Telegram Bot
1. Open Telegram
2. Send `/start` → bot responds with welcome
3. Send `yoga gedaan` → bot processes + saves
4. Send voice message → bot transcribes + processes
5. Send `/settings` → bot shows reminder toggles

### View Logs
```bash
tail -f /tmp/aaron-system-telegram-bot.log      # Bot logs
tail -f /tmp/aaron-system-dashboard.log         # API logs
tail -f /tmp/aaron-system-dashboard.log         # Backup logs
```

### Test Data Persistence
```bash
curl http://localhost:3000/api/data/health-log | jq
```
Should show all health entries with timestamps.

### Debug API Calls
```bash
# Check if API is responding
curl -v http://localhost:3000/api/data/all

# Test a tool
curl -X POST http://localhost:3000/api/actions/log_health \
  -H "Content-Type: application/json" \
  -d '{"type":"movement","hours":1,"note":"test","quality":"ok"}'
```

---

## Known Issues & Fixes (as of 2026-06-03)

### Issue 1: PORT Variable Corrupted
**Error:** "Invalid URL" when trying to save data  
**Root cause:** START.command's `lsof` port detection returned "hbci" instead of number  
**Fix:** Hardcode PORT=3000 in telegram-bot-v2.js and START.command  
**Files changed:**
- telegram-bot-v2.js line 25-26
- START.command line 94-95, 127-128

**Test:** Run `/start`, send "test", verify "✅ Opgeslagen" not "❌ API error"

### Issue 2: URL Buttons Rejected by Telegram
**Error:** "Bad Request: inline keyboard button URL ... is invalid: Wrong HTTP URL"  
**Cause:** Telegram doesn't allow localhost URLs in buttons (security)  
**Fix:** Remove buttons, use text commands instead (/dashboard instead of URL button)  
**File changed:** telegram-bot-v2.js line 70-95

### Issue 3: Dual Telegram Webhooks
**Issue:** Both telegram-bot-v2.js (polling) and N8N (webhook) tried to control same bot  
**Resolution:** Keep both. telegram-bot-v2.js handles main chat (polling), N8N can do async tasks  
**Current state:** N8N workflow exists but inactive (set to active: false in Brain.json)

---

## Deployment Notes

### For Mac (Current Setup)
- Runs locally only (http://localhost:3000)
- Auto-starts via START.command
- Could be added to launchd for auto-start on boot
- Data stored in ~/Desktop/Aaron-System/Biblioteca/

### For Cloud (Not Yet Implemented)
Would need:
1. Public API endpoint (instead of localhost:3000)
2. Database (instead of JSON files)
3. Authentication (anyone can POST to /api currently)
4. HTTPS/SSL
5. Backup strategy
6. Rate limiting

For now: **Local-only, trusted network only.**

---

## Next Steps for Developer

### Phase 1: Understanding (4 hours)
- [ ] Read ARCHITECTURE.md (this system)
- [ ] Read evolving-agent/README.md
- [ ] Trace one message flow (e.g., "yoga gedaan" → saved)
- [ ] Run health check & understand output

### Phase 2: Setup & Testing (2 hours)
- [ ] Clone/copy codebase
- [ ] Install Node.js v18+
- [ ] Create .env with credentials
- [ ] Run START.command
- [ ] Test all commands in Telegram

### Phase 3: Enhancement (Flexible)
- [ ] Add error recovery for API failures
- [ ] Implement cloud backup
- [ ] Complete N8N Notion integration
- [ ] Add authentication to API
- [ ] Deploy to VPS if needed

### Phase 4: Maintenance
- [ ] Monitor logs weekly
- [ ] Run organization-analyzer.js monthly
- [ ] Review backups quarterly
- [ ] Update dependencies annually

---

## Resources

- **System Constitution:** docs/ARCHITECTURE.md
- **Data Ownership:** docs/HTML-DATA-FLOW.md
- **Session Log:** docs/SESSION-LOG-2026-06-03.md (this month's changes)
- **ICM Methodology:** ~/.aaroma_agent/ICM_DATA_METHODOLOGY.md
- **Engine Map:** evolving-agent/README.md

---

**Prepared for:** Professional developer rebuild  
**Date:** June 3, 2026  
**Confidence Level:** 95% (minor fixes in progress)  
**Estimated rebuild effort:** 20-30 hours for experienced developer
