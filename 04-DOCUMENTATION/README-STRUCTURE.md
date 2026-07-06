# Aaron-System — 3-Location Architecture

## 🏗️ The Three Locations

### 1. **DATA** → `Biblioteca/data/`
Source of truth. All persistent user data in JSON.
- `tasks.json` — todo items
- `health-log.json` — health tracking
- `notifications.json` — reminder schedule
- `user-stats.json` — personal metrics
- `ai-usage-stats.json` — environmental tracking
- `conversations/` — chat history

### 2. **CONTEXT** → `~/.aaroma_agent/`
The ICM brain. Interpreted Context Methodology.
- `00-identity.md` — Who you are
- `01-domains.md` — Your life areas
- `02-current-state.md` — What's happening
- `03-tracking.md` — Metrics & progress
- `04-insights.md` — Patterns discovered

### 3. **ENGINE** → `evolving-agent/01-engine/`
Executable code. Node.js services.
- `telegram-bot-v2.js` — Main bot
- `dashboard-server.js` — Web UI
- `reminder-service.js` — Reminders
- `data-service.js` — API
- `actions.js` — Verified write operations

## 🚀 Quick Start
```bash
bash ~/Aaron-System/COMMANDS/START.command
```

## 📚 Documentation
See `docs/` for full guides.
