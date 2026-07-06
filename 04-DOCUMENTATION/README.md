# Aaron's ICM Data Architecture

**A Jake Van Clief-inspired system for agent-ready context**

---

## 📋 What This Is

This is the **source of truth** for Aaron's life, organized for both humans and AI agents.

The structure follows Jake Van Clief's Interpreted Context Methodology:
- **Numbered folders** = stages/hierarchy
- **Markdown files** = structure that's readable by both you and AI
- **Filesystem = architecture** (the structure itself IS the organization)
- **Plain text** = no lock-in, future-proof

---

## 🏗️ The Structure

```
~/.aaroma_agent/
│
├── 00-identity/
│   └── aaron.md                    ← Who you are (foundation)
│
├── 01-domains/
│   ├── self-care.md                ← What it covers, why, how to engage
│   ├── Aaroma.md
│   ├── creative.md
│   ├── learning.md
│   ├── relationships.md
│   ├── philosophy.md
│   ├── architecture.md
│   └── mood-energy.md
│
├── 02-current-state/
│   ├── self-care.md                ← What's happening now, trends, notes
│   ├── Aaroma.md
│   ├── creative.md
│   ├── learning.md
│   ├── relationships.md
│   ├── philosophy.md
│   ├── architecture.md
│   ├── mood-energy.md
│   └── overall.md                  ← Weekly summary
│
├── 03-tracking/
│   └── metrics.md                  ← What gets measured, how, why
│
├── 04-insights/
│   ├── discoveries.md              ← Patterns, rules, calibration
│   └── [future monthly summaries]
│
├── data/                           ← JSON files (computed from above)
│   ├── accountability.json
│   ├── health-log.json
│   ├── conversation-history.json
│   └── insights-journal.json
│
├── ICM_DATA_METHODOLOGY.md         ← Explains this entire structure
└── README.md                       ← You are here
```

---

## 🎯 How to Use This (For Humans)

### Reading
Just browse the files. They're all markdown, so you can read them anywhere.

**Best place to start:** `00-identity/aaron.md` — gives context for everything

### Updating
Edit the markdown files directly:

```bash
# Example: update your current state
nano ~/.aaroma_agent/02-current-state/self-care.md

# Then commit to preserve history (optional)
cd ~/.aaroma_agent && git add . && git commit -m "Weekly update"
```

### Checking In
Every week, update:
1. `02-current-state/{domain}.md` files (what's happening in each area)
2. `02-current-state/overall.md` (summary)

Agents will read these to understand your current reality.

---

## 🤖 How to Use This (For Agents)

### Reading Order (Agent Decision Flow)

When an agent receives a message from Aaron:

1. **Identity** → `00-identity/aaron.md` (who is this person?)
2. **Domain** → `01-domains/{domain}.md` (what are we talking about?)
3. **Now** → `02-current-state/{domain}.md` (what's happening right now?)
4. **Measure** → `03-tracking/metrics.md` (how do we track this?)
5. **Patterns** → `04-insights/discoveries.md` (what should I know?)

Then respond based on full context.

### Example Agent Flow

```
Aaron: "Just did yoga"

Agent reads:
1. Identity → "Aaron values freedom and presence"
2. Domain → "Self-care enables everything else"
3. Current → "Been consistent with yoga, cold plunge drifting"
4. Metrics → "Yoga = 15 points, track date and duration"
5. Patterns → "Celebrate consistency, don't push intensity"

Agent responds:
"Nice. 15 points. How are you feeling?"

Agent updates:
- 02-current-state/self-care.md (adds today's yoga)
- 04-insights/discoveries.md (notes if new pattern emerges)
```

---

## 📊 Each Level Explained

### Level 0: Identity (`00-identity/`)

**Purpose:** Foundation. Who are you?

**Contents:**
- Core values and vision
- How you think
- What actually matters (not stated, observed)
- Communication preferences
- Rules for working with you

**Why:** Agents need to understand WHO they're working with before WHAT to do.

---

### Level 1: Domains (`01-domains/`)

**Purpose:** Define each life dimension.

**Each domain file contains:**
- What this covers (definition)
- Why it matters (importance)
- How you engage with it (your reality)
- What agents should know (patterns, celebration rules, guardrails)
- Tracking schema (what gets measured)

**Domains:**
1. Self-Care (yoga, sleep, cold plunge, movement)
2. Aaroma (business, chef brand, clients)
3. Creative (video, music, photography, writing)
4. Learning (books, courses, conversations, insights)
5. Relationships (partner, friends, family, community)
6. Philosophy (long-term vision, systems thinking, meaning)
7. Architecture (systems, automations, tools, infrastructure)
8. Mood & Energy (state, capacity, sustainability)

---

### Level 2: Current State (`02-current-state/`)

**Purpose:** Snapshot of NOW.

**Each domain file shows:**
- What's happening this week
- Last 3-5 days detail
- Trends (improving/stable/struggling)
- Notes and observations
- What agent should know (current barriers, what's working)

**Update frequency:** Daily (agents add to it), weekly (you review + summarize)

---

### Level 3: Tracking (`03-tracking/`)

**Purpose:** Vocabulary for measurement.

**Contains:**
- Exact metrics for each domain
- How to calculate points
- Trend calculation rules
- How to use (for agents and you)

**Why:** Ensures consistent, meaningful measurement.

---

### Level 4: Insights (`04-insights/`)

**Purpose:** Patterns and psychological briefing.

**Contains:**
- Discovered patterns (sleep + yoga correlation, cold plunge stress signal, etc.)
- Rules for agents (when/how to engage)
- Calibration notes (how to be smart about Aaron)
- Mistakes not to make
- What actually motivates

**Why:** Agents need to be smart, not just compliant.

---

## 🔄 The Flow: Data to Insight

```
You do something
    ↓
Agent records it (02-current-state/{domain}.md)
    ↓
Agent calculates points (03-tracking/metrics.md)
    ↓
Agent detects pattern
    ↓
Agent updates discoveries (04-insights/discoveries.md)
    ↓
Next time similar event happens
    ↓
Agent uses previous insight to engage better
```

**Result:** System learns you. Gets smarter over time.

---

## 💾 Data Files (Generated)

In `data/` folder:

**accountability.json**
- Current points, weekly points
- Rewards earned
- Points per domain

**health-log.json**
- Sleep data (dates, hours, quality)
- Yoga sessions (date, type, duration)
- Cold plunge sessions (date, temp, duration)
- Last session dates (for streaks)

**conversation-history.json**
- All conversations with agents
- Learnings extracted
- Patterns noted

**insights-journal.json**
- Breakthroughs captured
- Insights from conversations
- When integrated

---

## 🎯 Practical Workflow

### Daily
- Agents check `02-current-state/mood-energy.md` during check-ins
- You mention activities → agents record in current-state files
- Agents award points silently (no notifications)

### Weekly
1. **You:** Update `02-current-state/{domain}.md` files
2. **You:** Update `02-current-state/overall.md` (summary)
3. **Agents:** Read summary, understand week
4. **Agents:** Adjust engagement based on current state

### Monthly
1. **Archive:** Copy current-state to `archive/2026-06.md`
2. **Agents:** Write `04-insights/monthly-2026-06.md` (what we learned)
3. **Reset:** Clear current-state files for new month
4. **Update:** Update discoveries with new patterns

### Quarterly
1. **Review:** Read all discoveries together
2. **Update:** Revise rules based on 3 months learning
3. **Calibrate:** Adjust agent behavior if needed

---

## 🚀 How Agents Use This

### Dr. Thorne (Philosophy + Learning Agent)
- Reads: 00-identity, 01-domains/philosophy, 01-domains/learning, 04-insights
- Focuses: Big-picture thinking, pattern recognition, long-term vision
- Behavior: Asks questions that deepen understanding

### Accountability Coach
- Reads: 00-identity, 01-domains/self-care, 02-current-state/*, 03-tracking, 04-insights
- Focuses: Tracking consistently, celebrating wins, removing friction
- Behavior: Silent tracking, optional viewing, gentle nudges

### Creative Partner
- Reads: 00-identity, 01-domains/creative, 02-current-state/creative, 04-insights
- Focuses: Finishing work, quality over quantity, overcoming perfectionism
- Behavior: Celebrating completion, helping prioritize

### Strategic Partner
- Reads: All levels (full context)
- Focuses: How everything connects, big-picture health
- Behavior: Alerts about imbalances, suggests adjustments

---

## 📝 Rules for Updates

**Current State Files (`02-current-state/`):**
- Agents add to these constantly
- You review weekly
- Be specific (actual numbers, actual dates)
- Include notes (why, observations, feelings)

**Insights Files (`04-insights/`):**
- Agents update when patterns emerge
- You review monthly
- Be candid (what's really true, not polished)
- Include rules (when/how to use this insight)

**Identity & Domains:**
- Only you update these (they define your reality)
- Update when something fundamentally changes
- Be accurate (describes actual you, not aspirational you)

---

## 🔒 Privacy & Sovereignty

**This stays:**
- 100% on your device/MacBook
- Never sent to cloud (except Claude API)
- Under your control
- Organized how YOU want

**You own:**
- All data
- All insights
- All patterns
- The structure itself

**If you ever:**
- Switch agents
- Change systems
- Want to move everything
- All data is plain markdown + JSON (completely portable)

---

## 🌟 Why This Works

### For Humans
✅ Readable (plain language, organized)
✅ Updateable (just edit markdown)
✅ Browseable (your life documented)
✅ Searchable (text files, grep works)
✅ Ownable (no lock-in, no cloud)

### For Agents
✅ Explicit (nothing hidden in code)
✅ Hierarchical (clear structure)
✅ Contextual (patterns documented)
✅ Actionable (rules stated clearly)
✅ Learnable (insights accumulate)

### For Growth
✅ Tracks patterns automatically
✅ Captures breakthroughs
✅ Surfaces insights
✅ Improves agent understanding
✅ Documents learning

---

## 📚 Related Documents

- **ICM_DATA_METHODOLOGY.md** — Deep dive into why this structure works
- **DASHBOARD_ON_PHONE.md** — How to view your data
- **telegram-bot.js** — How agents access this (via Telegram interface)
- **dashboard-server.js** — How data flows to dashboard

---

## 🎯 Next Steps

1. **Read:** Start with `00-identity/aaron.md`
2. **Review:** Skim all `01-domains/` files
3. **Understand:** Read `ICM_DATA_METHODOLOGY.md`
4. **Use:** Update `02-current-state/` files weekly
5. **Observe:** Watch agents get smarter as they learn from insights

---

## 🤝 Questions?

This system:
- Is built FOR you (not at you)
- Should serve you (not the other way around)
- Can change (nothing is fixed)
- Is transparent (read everything, understand everything)

Edit, modify, restructure as needed.

**This is your personal OS. It belongs to you.** 🚀

---

**Created:** June 2026  
**Based on:** Jake Van Clief's Interpreted Context Methodology  
**For:** Aaron's personal operating system
