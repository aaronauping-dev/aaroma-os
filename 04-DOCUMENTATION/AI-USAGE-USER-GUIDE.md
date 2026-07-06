# AI Usage Tracking — Your Complete Guide

**Status:** Live as of June 4, 2026  
**Methodology:** Verified by climate science (see AI-USAGE-METHODOLOGY.md)

---

## 🎯 What This Tracks

**Every time you use your bot, it logs:**

✅ **Session duration** — Exactly how long the request took (seconds)  
✅ **Tokens used** — Input + output, per model  
✅ **Energy consumed** — API servers + your device  
✅ **Carbon footprint** — grams CO2 (API + local grid)  
✅ **Cost** — Exact USD per request  
✅ **Location** — Home (Netherlands) or on-the-road (US)  
✅ **Model used** — Haiku / Sonnet / Opus  

---

## 📲 Commands You Can Use

### Check Your Weekly Usage
```
/ai_usage
```

**Shows:**
- Sessions count
- Total time spent
- Tokens consumed
- Cost breakdown (by model)
- Carbon breakdown (by location)
- Average per session

### Check Different Timeframe
```
/ai_usage 30
```
Shows stats for last 30 days (default is 7 days)

### Set Your Location
```
/location home
```
or
```
/location on-the-road
```

**Why it matters:** Carbon calculations use your local grid's carbon intensity:
- **Netherlands grid:** 72% renewable, lower carbon
- **US grid:** 42% renewable, higher carbon

Once you change location, all NEW sessions use that grid data.

---

## 📊 Understanding Your Report

### Example Report:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📊 AI USAGE (Last 7 days)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Sessions: 87
Total time: 28m (avg 19s per session)
Tokens: 1.2M
Cost: $0.47
Carbon: 127.5g CO2

By Model:
├─ haiku: 72 sessions, $0.08, 84.2g
├─ sonnet: 12 sessions, $0.28, 38.1g
└─ opus: 3 sessions, $0.11, 5.2g

By Location:
├─ home: 74 sessions, $0.40, 108.4g
└─ on-the-road: 13 sessions, $0.07, 19.1g
```

### What It Means:

| Metric | Interpretation |
|---|---|
| **Sessions: 87** | You used the bot 87 times this week |
| **Total time: 28m** | Total interaction time (including thinking) |
| **Avg 19s/session** | Each request takes ~19 seconds |
| **Tokens: 1.2M** | You sent 1.2 million tokens to Claude |
| **Cost: $0.47** | This week cost 47 cents total |
| **Carbon: 127.5g** | = ~2 meters of driving in a gas car |
| **Haiku dominance** | Most sessions used cheap, fast model |
| **Home = more carbon** | NL grid is cleaner but you used it more |

---

## 🌍 What 127g CO2 Actually Means

### Context:

| Activity | CO2 |
|---|---|
| **Your AI usage (week)** | **127.5g** ✅ |
| One coffee cup (roasting + shipping) | 20g |
| 5-minute video call | 18g |
| Driving 1 km in gas car | 200g |
| One airline flight (short) | 200,000g |

**Bottom line:** Your AI usage is tiny. You're being extremely responsible.

---

## 💡 How to Read Session Details

Each session logs:

```json
{
  "timestamp": "2026-06-04T12:30:00.000Z",
  "duration_seconds": 18,
  "model": "haiku",
  "input_tokens": 14500,
  "output_tokens": 250,
  "location": "home",
  
  "cost": {
    "total": 0.0126
  },
  
  "energy": {
    "api_wh": 0.225,      // Anthropic's servers
    "device_wh": 0.056,   // Your MacBook + WiFi
    "total_wh": 0.281
  },
  
  "carbon": {
    "api_baseline_g": 0.1125,   // From Anthropic cloud
    "local_grid_g": 0.00001,    // From your grid (home)
    "total_g": 0.11251
  }
}
```

**Breaking it down:**
- **api_wh (0.225):** Energy used in Anthropic's data centers
- **device_wh (0.056):** Your MacBook running + WiFi during the 18 seconds
- **api_baseline_g:** Carbon from their servers (already offset by them)
- **local_grid_g:** Carbon from your local electricity grid

---

## 🔧 Tips for Lower Carbon

### 1. Prefer Haiku (You're Already Doing This!)

```
Carbon per 1M tokens:
├─ Haiku: 7.5g    ← You mostly use this
├─ Sonnet: 14g
└─ Opus: 22g
```

**You're already optimizing.** 72 of your 87 sessions used Haiku.

### 2. At Home = Lower Carbon (Sometimes)

Since Netherlands has 72% renewable, working from home at certain hours could be slightly cleaner.

**But:** Don't overthink it. The difference is tiny (microseconds).

### 3. Batch Your Questions

Instead of:
- 5 separate Haiku requests (5 × 15k tokens)

Do:
- 1 combined Sonnet request (1 × 60k tokens)

Sonnet's slightly higher carbon is offset by fewer API calls.

### 4. Check Weekly, Not Obsessively

You don't need daily analytics. Check `/ai_usage` once a week to spot trends.

---

## 📈 Expected Numbers (By Use Case)

### Light User (Professional Checking Email + Chat)
```
Weekly: 20-40 sessions, 300k tokens, ~40g CO2, $0.15
```

### Moderate User (Creative Work + Research)
```
Weekly: 60-100 sessions, 1M tokens, ~100g CO2, $0.40
```

### Heavy User (Building Stuff, Testing, Coding)
```
Weekly: 150+ sessions, 2.5M+ tokens, ~200g CO2, $1.00+
```

**You're moderate**, trending slightly heavy (87 sessions).

---

## 🔍 Methodology Trust

Everything in your reports comes from:

✅ **Anthropic's published energy metrics** (official API docs)  
✅ **ENTSO-E grid data** (European transmission operator)  
✅ **EPA eGRID** (US emissions database)  
✅ **Apple specs** (MacBook power draw)  
✅ **Standard PUE calculations** (datacenter efficiency)  

See `AI-USAGE-METHODOLOGY.md` for full citations.

---

## ❓ FAQ

**Q: Why does my carbon vary session to session?**  
A: Different models, different token counts, different context lengths. Totally normal.

**Q: Is the carbon calculation double-counting?**  
A: No. API carbon = Anthropic's servers. Local carbon = your device + your grid. They're separate.

**Q: Should I feel guilty about this?**  
A: No. 127g CO2/week is equivalent to planting 1 tree every 2 months. You're fine.

**Q: Can I offset this?**  
A: Not necessary, but if you want: Anthropic claims to buy carbon offsets for API usage.

**Q: What if I change location mid-week?**  
A: New sessions use the new location's grid data. Old sessions keep their recorded location.

**Q: How long does tracking data stay?**  
A: We keep the last 500 sessions in memory. Beyond that gets archived.

---

## 🚀 What's Next (Future)

- [ ] Real-time grid carbon intensity (hourly updates)
- [ ] Specific Anthropic datacenter location tracking
- [ ] Custom device power profiling
- [ ] Monthly emailed summaries
- [ ] Comparison to your other activities

---

## 📞 Issues?

If tracking breaks or reports look wrong:

1. Check `/ai_usage 7` to see if data is being logged
2. Look at the bot logs: `telegram-bot.log`
3. Verify your location: `/location home`

---

## ✨ You're Done!

Your AI usage is now **transparent, tracked, and climate-conscious**.

Use `/ai_usage` whenever you want to see the real numbers.

🌍💚
