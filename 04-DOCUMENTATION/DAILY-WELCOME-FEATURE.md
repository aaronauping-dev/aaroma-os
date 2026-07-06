# Daily Welcome Message Feature ✅

**Status:** LIVE & ACTIVE
**Date:** June 4, 2026
**Features:** Automatic startup message, daily info summary, quick update command

---

## 🌅 What's New

Whenever your bot starts, it automatically sends you a **daily welcome message** with:
- ✅ Today's date & day
- ✅ AI usage summary (sessions, tokens, cost, carbon)
- ✅ Tasks created today
- ✅ Latest audit results
- ✅ Health tracking (yoga, sleep, movement)
- ✅ Quick access buttons

---

## 📨 The Welcome Message

When bot starts, you receive:

```
🌅 Welkom terug, Aaron!

woensdag 4 juni

📊 Today's Activity
├─ 🤖 AI: 3 sessions | 1,234 tokens | €0.003 | 0.6g CO2
├─ ✅ Tasks: 2 created
├─ 📋 Audits: 3/3 audits passed
└─ 💚 Health: 🧘 1x yoga | 😴 1x sleep | 🏃 0x movement

Quick Access:
/update — Refresh this message
/audit — Run all audits now
/dashboard — View full dashboard

Today's Commands:
Use /help for all commands. Ask me anything! 💭
```

---

## 🎮 Commands

### **`/update`** — Refresh Daily Info
```
Telegram: /update
Bot: Sends fresh welcome message with current data
Use: When you want to see updated stats without restarting bot
```

### **`/dashboard`** — Open Dashboard Links
```
Telegram: /dashboard
Bot: Shows you the URLs to access your dashboard
- Mac: http://localhost:3000
- Phone: http://[IP]:3000
- Direct links to all dashboards
```

### **`/help`** — All Commands
All existing commands still work. Plus these new ones.

---

## 🔧 How It Works

### **On Bot Startup:**
1. Bot acquires process lock
2. Records ADR log entry
3. Runs startup health checks
4. ✨ **After 2 seconds:** Sends daily welcome message to Telegram
5. Sets up daily scheduler for 9 AM audits

### **The sendDailyWelcome() Function:**
```javascript
// Collects:
- AI usage today (sessions, tokens, cost, carbon)
- Tasks created today
- Latest audit results (passed/failed)
- Health tracking (yoga, sleep, movement)

// Formats into nice message
// Sends to your saved chat ID
```

---

## 📊 What the Message Shows

### **AI Usage Section:**
```
🤖 AI: 3 sessions | 1,234 tokens | €0.003 | 0.6g CO2
```
Shows:
- Number of sessions today
- Total tokens used
- Total cost (in EUR)
- CO2 footprint (grams)

### **Tasks Section:**
```
✅ Tasks: 2 created
```
Shows:
- How many tasks created today
- Or "—" if none

### **Audits Section:**
```
📋 Audits: 3/3 audits passed
```
Shows:
- How many audits passed today
- Last audit run results

### **Health Section:**
```
💚 Health: 🧘 1x yoga | 😴 1x sleep | 🏃 0x movement
```
Shows:
- How many yoga sessions
- How many sleep logs
- How many movement sessions

---

## 🚀 When You Get the Message

### **Automatically (Bot Startup):**
- Every time bot starts
- ~2 seconds after startup
- In your Telegram chat

### **On Demand:**
```
Type: /update
Get: Fresh welcome message immediately
Used: When you want current stats anytime
```

---

## 🔗 Quick Links in Message

The message includes quick commands:

```
Quick Access:
/update — Refresh this message
/audit — Run all audits now
/dashboard — View full dashboard
```

Just tap/type any of these to:
- Update stats
- Run audits immediately
- Get dashboard URLs

---

## 🎯 The Flow

```
Bot starts (8:00 AM)
    ↓
Acquires lock + runs startup tasks
    ↓
(2 second wait)
    ↓
Sends daily welcome message to Telegram ✨
    ↓
You see: Today's AI usage, tasks, audits, health
    ↓
You can:
- /update (refresh)
- /audit (run now)
- /dashboard (see links)
- Or just message me normally
```

---

## 📋 Data Collected for Message

The function collects real-time data from:

```
📊 AI Usage: Biblioteca/data/ai-usage-stats.json
✅ Tasks: Biblioteca/data/tasks.json
📋 Audits: Biblioteca/data/daily-schedule.json
💚 Health: Biblioteca/data/health-log.json
```

All filtered for today's date automatically.

---

## ✅ What Changed in Code

### **telegram-bot-v2.js**
- Added `sendDailyWelcome(chatId)` function
- Calls it automatically 2 seconds after startup
- Added `/update` command
- Added `/dashboard` command

### **No Changes Needed:**
- All existing commands still work
- Dashboard server unchanged
- Telegram bot token same
- All audit systems same

---

## 🌍 Example Messages

### **Busy Day:**
```
🌅 Welkom terug, Aaron!
woensdag 4 juni

📊 Today's Activity
├─ 🤖 AI: 8 sessions | 12,456 tokens | €0.045 | 6.2g CO2
├─ ✅ Tasks: 5 created
├─ 📋 Audits: 3/3 audits passed
└─ 💚 Health: 🧘 2x yoga | 😴 1x sleep | 🏃 1x movement
```

### **Quiet Day:**
```
🌅 Welkom terug, Aaron!
woensdag 4 juni

📊 Today's Activity
├─ 🤖 AI: —
├─ ✅ Tasks: —
├─ 📋 Audits: —
└─ 💚 Health: —
```

### **Mixed:**
```
🌅 Welkom terug, Aaron!
woensdag 4 juni

📊 Today's Activity
├─ 🤖 AI: 2 sessions | 4,500 tokens | €0.015 | 2.3g CO2
├─ ✅ Tasks: 1 created
├─ 📋 Audits: 3/3 audits passed
└─ 💚 Health: 🧘 1x yoga | 😴 — | 🏃 —
```

---

## 🎓 Technical Details

### **Timing:**
- Sends 2 seconds after bot startup
- Non-blocking (doesn't delay bot listening)
- Graceful error handling (won't crash if chat ID missing)

### **Data Filtering:**
- AI: Filters sessions by today's date
- Tasks: Filters by today's creation date
- Audits: Gets latest execution results
- Health: Filters tracking entries by ISO date string

### **Error Handling:**
- If data unavailable, shows "—" (em dash)
- If chat ID not saved, silently skips
- Console errors logged but don't crash bot

---

## 📱 How to Use

### **First Time Bot Starts:**
```
Bot: (automatically sends welcome)
You: See message in Telegram ✓
```

### **Anytime You Want Updated Info:**
```
You: /update
Bot: Sends fresh welcome message
You: See latest stats ✓
```

### **To Access Dashboard:**
```
You: /dashboard
Bot: Shows URLs for accessing dashboards
You: Click link or copy URL ✓
```

---

## ✨ Key Features

✅ **Automatic** — Sends on every bot startup  
✅ **Real-time Data** — Pulls current info  
✅ **Daily Summary** — Today's activity at a glance  
✅ **Quick Commands** — Easy buttons in the message  
✅ **Graceful** — Won't crash if data missing  
✅ **Informative** — AI cost, carbon, tasks, audits, health  
✅ **On-Demand** — /update anytime  
✅ **Easy Access** — Links to all dashboards  

---

## 🌍 Ready to Use

The feature is **live right now**. Next time you:

1. **Start the bot** → Get automatic welcome message (2 sec after startup)
2. **Type `/update`** → Get fresh stats anytime
3. **Type `/dashboard`** → Get dashboard URLs
4. **Use `/help`** → See all available commands

All existing commands + bot functionality unchanged. Pure addition! 🚀

---

## 📊 What You'll See Today

When you start your bot:

```
🌅 Welkom terug, Aaron!
[today's date]

📊 Today's Activity
├─ 🤖 AI: [sessions | tokens | cost | carbon]
├─ ✅ Tasks: [count]
├─ 📋 Audits: [passed/total]
└─ 💚 Health: [yoga | sleep | movement]

Quick Access:
/update — Refresh this message
/audit — Run all audits now
/dashboard — View full dashboard

Today's Commands:
Use /help for all commands. Ask me anything! 💭
```

**Enjoy your personalized daily briefing!** 🌅✨
