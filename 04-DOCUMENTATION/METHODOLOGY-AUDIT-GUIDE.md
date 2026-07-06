# Methodology Audit — Complete Traceability System

**Status:** ✅ LIVE (Integrated into Aaron System)  
**Date:** June 4, 2026  
**IT Terms:** ADR + Singleton Pattern + Structured Logging

---

## 📚 What Is This? (IT Terminology)

### **ADR — Architecture Decision Records**
- **What it is:** A log of EVERY design decision made in the system
- **Why it matters:** You can see HOW and WHY the system evolved
- **What gets logged:** Decision, context, reasoning, implementation, trade-offs

### **Singleton Pattern**
- **What it is:** Ensures only ONE instance of something runs at a time
- **Why it matters:** Prevents duplicate bots, race conditions, conflicts
- **How it works:** PID locking with process monitoring

### **Structured Logging**
- **What it is:** Every error logged with full context (not just a message)
- **Why it matters:** You can LEARN from mistakes, see patterns
- **What gets logged:** Error, severity, location, context, stack trace, solution

---

## 🏗️ System Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                    METHODOLOGY AUDIT SYSTEM                      │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────┐      ┌──────────────────────────────┐ │
│  │ ADR Logger          │      │ Process Manager              │ │
│  │ ─────────────────── │      │ ──────────────────────────── │ │
│  │ Tracks decisions    │      │ Prevents duplicate bots      │ │
│  │ Reasoning behind    │      │ Singleton pattern            │ │
│  │ Implementation      │      │ PID locking                  │ │
│  │ Trade-offs          │      │ Zombie cleanup               │ │
│  └─────────────────────┘      └──────────────────────────────┘ │
│           ↓                                ↓                     │
│  Biblioteca/data/                Biblioteca/data/               │
│  adr-log/                        .locks/                        │
│  adr-index.json                  (PID files)                    │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │ Error Logger                                               │ │
│  │ ──────────────────────────────────────────────────────────│ │
│  │ • Every error logged with context                          │ │
│  │ • Severity levels (critical, error, warning, info)         │ │
│  │ • Stack traces, location, solution                         │ │
│  │ • Statistics & reporting                                   │ │
│  │                                                             │ │
│  │ Biblioteca/data/                                           │ │
│  │ error-logs/                                                │ │
│  │ error-index.json                                           │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

---

## 📋 How It Works

### **Scenario 1: Starting the Bot**

```
1. Bot tries to start
   ↓
2. Process Manager checks for lock file
   ↓
3a. Lock exists + process alive?
   → BLOCK: "Bot already running (PID: 7578)"
   ↓
3b. Lock exists + process dead?
   → CLEANUP: Kill zombie process
   → Create new lock with current PID
   ↓
3c. No lock?
   → CREATE: Lock file with current PID
   ↓
4. Bot starts successfully
   ↓
5. On exit/crash:
   → ERROR logged (if applicable)
   → Lock file released
```

### **Scenario 2: An Error Occurs**

```
1. Something goes wrong in bot
   ↓
2. Code catches error
   ↓
3. Calls: errorLogger.logError({
     error: err,
     severity: "critical",
     context: "Processing user message",
     file: "telegram-bot-v2.js",
     function: "messageHandler",
     line: 520,
     metadata: {user_message: "...", model: "haiku"},
     solution: "Restart the bot"
   })
   ↓
4. Error logged to:
   • Console (formatted with emoji)
   • Biblioteca/data/error-logs/errors-2026-06-04.jsonl
   • Biblioteca/data/error-index.json (quick lookup)
   ↓
5. You can later:
   • View recent errors: errorLogger.getAllErrors(10)
   • Analyze patterns: errorLogger.getErrorStats()
   • Generate report: errorLogger.generateErrorReport()
   • Export to CSV: errorLogger.exportErrorsAsCSV()
```

### **Scenario 3: Recording a Decision**

```
1. New feature decided: "Add AI Metrics System"
   ↓
2. Code calls: adrLogger.createADR({
     title: "Add AI Metrics System",
     status: "accepted",
     context: "Users need to understand AI usage cost and carbon",
     decision: "Create centralized aiMetrics service + Biblioteca integration",
     reasoning: "Single source of truth, location-aware carbon, persistent data",
     implementation: "ai-metrics-service.js + telegram integration + APIs",
     tradeoffs: [
       "Added complexity vs. spread-out logging",
       "Central service slower than in-line logging",
       "Monthly file size grows (~1MB/month)"
     ],
     author: "Claude Code"
   })
   ↓
3. ADR created:
   • ADR-0001-add-ai-metrics-system.md (full markdown)
   • adr-index.json updated (quick lookup)
   ↓
4. You can later:
   • View all ADRs: adrLogger.getAllADRs()
   • Change status: adrLogger.updateADRStatus(1, "superseded")
   • Generate summary: adrLogger.generateADRSummary()
```

---

## 🗂️ Files & Location

### **ADR System** (Why decisions were made)
```
Biblioteca/data/
├── adr-log/
│   ├── ADR-0001-add-ai-metrics-system.md
│   ├── ADR-0002-integrate-with-telegram.md
│   └── ...
└── adr-index.json
    {
      "ADR-1": {title, status, timestamp, author},
      "ADR-2": {...}
    }
```

### **Error Logger** (What went wrong & why)
```
Biblioteca/data/
├── error-logs/
│   ├── errors-2026-06-04.jsonl (append-only)
│   ├── errors-2026-06-05.jsonl
│   └── ...
└── error-index.json
    [{id, timestamp, severity, message, location}, ...]
```

### **Process Manager** (Singleton locks)
```
evolving-agent/01-engine/.locks/
├── telegram-bot.pid      (contains: 7746)
└── dashboard-server.pid  (contains: 7740)
```

---

## 💻 Using the System

### **In Code: Catching & Logging Errors**

```javascript
import { errorLogger } from './error-logger.js'

try {
  // ... some operation ...
} catch (err) {
  errorLogger.logError({
    error: err,
    severity: "error",
    context: "Processing Claude API response",
    file: "telegram-bot-v2.js",
    function: "messageHandler",
    line: 625,
    metadata: {
      model: selectedModel,
      tokens: response.usage.input_tokens,
      user_text: userText.substring(0, 50)
    },
    solution: "Check API response format, retry with exponential backoff"
  })
}
```

### **In Code: Recording Decisions**

```javascript
import { adrLogger } from './adr-logger.js'

// When you make a design decision
adrLogger.createADR({
  title: "Implement Token Rate Limiting",
  status: "accepted",
  context: "Bot consuming too many tokens, costs spiraling",
  decision: "Add per-session rate limit + daily cap",
  reasoning: "Prevent runaway costs without blocking functionality",
  implementation: "Track tokens in aiMetrics, reject requests over limit",
  tradeoffs: [
    "Users can't run unbounded queries",
    "Need to communicate limits clearly"
  ],
  author: "Aaron"
})
```

### **In Code: Preventing Duplicate Processes**

```javascript
import { processManager } from './process-manager.js'

// In bot startup
const botLock = await processManager.acquireBotLock()

if (!botLock.success) {
  console.error(botLock.message)
  process.exit(1)
}

// On graceful shutdown
process.on('SIGTERM', () => {
  processManager.releaseBotLock()
  process.exit(0)
})
```

---

## 📊 Viewing Data

### **See all errors (last 24h)**
```bash
# In Node.js REPL or CLI
import { errorLogger } from './error-logger.js'

errorLogger.getErrorStats()
// Returns: {total, by_severity, by_location, last_24h, last_7d}
```

### **Generate error report**
```bash
const report = errorLogger.generateErrorReport()
console.log(report)
// Shows: stats, critical errors, top error locations
```

### **View ADRs**
```bash
const adrs = adrLogger.getAllADRs()
// Returns: list of all ADRs with status, title, author, timestamp
```

### **Check process status**
```bash
const botInfo = processManager.getBotProcessInfo()
// Returns: {running: true/false, pid: number}
```

---

## 🎯 Why This Matters

### **Without This System:**
❌ Errors happen silently
❌ You don't know WHY decisions were made
❌ Two bots can run simultaneously
❌ No learning from mistakes
❌ System changes are undocumented

### **With This System:**
✅ Every error is logged with full context
✅ Complete audit trail of design decisions
✅ Only one bot can run at a time
✅ You can see patterns in failures
✅ All methodology is documented
✅ Can generate reports, statistics, insights

---

## 📈 Data You Can Extract

### **Error Patterns**
```javascript
// Find most common errors
const stats = errorLogger.getErrorStats()
// Shows which files/functions fail most often
```

### **Decision History**
```javascript
// See all decisions and their status
const adrs = adrLogger.getAllADRs()
// Filter by status: accepted, superseded, deprecated
```

### **Uptime Analysis**
```javascript
// See when bot crashes
const errors = errorLogger.getAllErrors(1000)
const criticals = errors.filter(e => e.severity === 'critical')
// Calculate MTBF (Mean Time Between Failures)
```

---

## 🔒 Singleton Behavior (Process Manager)

### **Normal Start**
```
✅ Bot starts
   Lock created: .locks/telegram-bot.pid (PID: 7746)
   ✅ Bot running
```

### **Duplicate Start Attempt**
```
❌ Bot tries to start again
   Lock check: .locks/telegram-bot.pid (PID: 7746)
   Process alive check: YES
   ❌ BLOCK: "Bot already running (PID: 7746)"
```

### **Zombie Cleanup**
```
❌ Old bot crashed, lock file remains
   Lock check: .locks/telegram-bot.pid (PID: 7578)
   Process alive check: NO (dead)
   🧟 Found zombie, killing PID 7578
   ✅ Creating new lock with current PID
   ✅ Bot starts successfully
```

---

## 📝 When to Use Each System

| System | When to Use | Example |
|--------|-----------|---------|
| **ADR Logger** | Major design decisions | "Add new feature", "Change architecture" |
| **Error Logger** | Errors, edge cases | Caught exceptions, validation failures |
| **Process Manager** | Bot startup/shutdown | Prevent duplicate instances |

---

## 🚀 Getting Started

### **1. Start Using Error Logging**
```javascript
// In every try-catch block
errorLogger.logError({
  error: err,
  severity: "error",
  context: "What were you doing?",
  file: __filename,
  function: "functionName",
  line: ERROR_LINE,
  solution: "What's the fix?"
})
```

### **2. Record Decisions**
```javascript
// Whenever you make a design choice
adrLogger.createADR({
  title: "Your Decision",
  status: "accepted",
  context: "Why was this needed?",
  decision: "What did you decide?",
  reasoning: "Why this approach?",
  implementation: "How did you do it?"
})
```

### **3. Trust the Process Manager**
```javascript
// At bot startup
const lock = await processManager.acquireBotLock()
if (!lock.success) {
  console.error(lock.message)
  process.exit(1)
}

// At shutdown
process.on('SIGTERM', processManager.releaseBotLock)
```

---

## ✅ You Now Have

✅ **ADR System** — Complete decision audit trail  
✅ **Error Logger** — Full error context & patterns  
✅ **Process Manager** — Singleton protection  
✅ **Documentation** — This guide

**Everything is traceable, learnable, and auditable.** 🌍✨
