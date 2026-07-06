# Aaron-System Commands

All commands organized by category. Double-click any `.command` file to run.

---

## 🚀 MAIN START

**Location:** `START.command`

```bash
bash ~/Desktop/Aaron-System/START.command
```

Starts everything:
- ✅ Telegram bot
- ✅ Reminders
- ✅ API server

**Use this daily.**

---

## 🔔 Notifications & Reminders

### Folder: `COMMANDS/notifications/`

**Push individual reminders:**
- `07_PUSH_DAY_TYPE.command` — Ask: Workday or rest day?
- `08_PUSH_ONE_THING.command` — Ask: What's your one thing?
- `09_PUSH_MOVEMENT.command` — Ask: Did you move?
- `10_PUSH_EDITING_HOUR.command` — Ask: How's editing?
- `11_PUSH_EVENING_CAPTURE.command` — Ask: What to remember?
- `12_PUSH_WIND_DOWN.command` — Ask: Time to sleep?

**Bulk operations:**
- `06_PUSH_TASK_PROMPT.command` — Send task prompt
- `13_NOTIFICATION_MENU.command` — Show notification menu in Telegram
- `14_NOTIFICATION_STATUS.command` — Show current notification status

**Reference:**
- `NOTIFICATION-COMMANDS.md` — All Telegram commands for notifications

---

## 📮 Notion Inbox Processing

### Folder: `COMMANDS/inbox/`

- `02_PREVIEW_INBOX.command` — View Notion Inbox (read-only)
- `03_PROCESS_INBOX_AND_REPLY.command` — Process inbox & send Telegram confirmations
- `03B_WATCH_INBOX_AUTO_REPLY.command` — Watch inbox continuously (leave running)

**Use case:** Capture things in Notion, process them here, get Telegram confirmation.

---

## 📊 Overview & Status

### Folder: `COMMANDS/overview/`

- `04_TODAY_OVERVIEW.command` — Show today's summary
- `05_TASKS_OVERVIEW.command` — Show active tasks & focus

---

## ⚙️ System & Admin

### Folder: `COMMANDS/system/`

**Start options:**
- `00_START_LOCAL_AGENT.command` — Start dashboard + inbox watcher (no bot)
- `01_START_DASHBOARD_SERVER.command` — Start only API server

**Auto-start (Mac login):**
- `00_INSTALL_AUTO_START.command` — Auto-start dashboard on login
- `00_UNINSTALL_AUTO_START.command` — Remove auto-start

---

## 🛠️ Legacy Folders

**Old locations (being phased out):**
- `CONTROL-PANEL/` — Old command structure (now migrated to COMMANDS/)
- `evolving-agent/` — Code and engine (still active)

---

## Aliases (Optional)

Add to your `~/.zshrc`:

```bash
alias aaron-start="bash ~/Desktop/Aaron-System/START.command"
alias aaron-inbox-preview="bash ~/Desktop/Aaron-System/COMMANDS/inbox/02_PREVIEW_INBOX.command"
alias aaron-inbox-watch="bash ~/Desktop/Aaron-System/COMMANDS/inbox/03B_WATCH_INBOX_AUTO_REPLY.command"
alias aaron-today="bash ~/Desktop/Aaron-System/COMMANDS/overview/04_TODAY_OVERVIEW.command"
alias aaron-tasks="bash ~/Desktop/Aaron-System/COMMANDS/overview/05_TASKS_OVERVIEW.command"
alias aaron-notify-menu="bash ~/Desktop/Aaron-System/COMMANDS/notifications/13_NOTIFICATION_MENU.command"
```

Then:
```bash
aaron-start
aaron-inbox-watch
aaron-today
etc.
```

---

## File Structure

```
Biblioteca/
└── START.command                          ← MAIN START

COMMANDS/
├── README.md                              ← This file
├── notifications/                         ← Reminder push commands
│   ├── 07_PUSH_DAY_TYPE.command
│   ├── 08_PUSH_ONE_THING.command
│   ├── 09_PUSH_MOVEMENT.command
│   ├── 10_PUSH_EDITING_HOUR.command
│   ├── 11_PUSH_EVENING_CAPTURE.command
│   ├── 12_PUSH_WIND_DOWN.command
│   ├── 06_PUSH_TASK_PROMPT.command
│   ├── 13_NOTIFICATION_MENU.command
│   ├── 14_NOTIFICATION_STATUS.command
│   └── NOTIFICATION-COMMANDS.md
├── inbox/                                 ← Notion inbox processing
│   ├── 02_PREVIEW_INBOX.command
│   ├── 03_PROCESS_INBOX_AND_REPLY.command
│   └── 03B_WATCH_INBOX_AUTO_REPLY.command
├── overview/                              ← Today & tasks
│   ├── 04_TODAY_OVERVIEW.command
│   └── 05_TASKS_OVERVIEW.command
├── system/                                ← Admin & system
│   ├── 00_START_LOCAL_AGENT.command
│   ├── 00_INSTALL_AUTO_START.command
│   ├── 00_UNINSTALL_AUTO_START.command
│   └── 01_START_DASHBOARD_SERVER.command
└── (old folders phased out)
```

---

## Quick Start

```bash
# Daily
bash ~/Desktop/Aaron-System/START.command

# View your inbox
bash ~/Desktop/Aaron-System/COMMANDS/inbox/02_PREVIEW_INBOX.command

# Watch inbox continuously
bash ~/Desktop/Aaron-System/COMMANDS/inbox/03B_WATCH_INBOX_AUTO_REPLY.command

# Today's overview
bash ~/Desktop/Aaron-System/COMMANDS/overview/04_TODAY_OVERVIEW.command

# Push a reminder
bash ~/Desktop/Aaron-System/COMMANDS/notifications/08_PUSH_ONE_THING.command
```

---

**All set! Choose your workflow.** 🎯
