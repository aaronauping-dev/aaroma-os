# Aaron's System — Agents Overview

**Datum:** 2026-06-11
**Doel:** Duidelijkheid over welke agent wat doet

---

## De drie agents

```text
1. Local Agent          achtergrond, lokaal, vraagt geen energie
2. Marvin              Telegram-interface
3. Claude Code / Codex  bouw- en onderhoudspartner
```

ChatGPT via Codex valt onder Claude Code / Codex.

Levende architectuur:

```text
02-CONTEXT/04-tech/05-local-agents/THREE-AGENT-ARCHITECTURE.md
```

Gedeelde log:

```text
01-DATA/data/agent-activity-log.json
```

---

## Local Agent (`local-agent.js`)

**Status:** Draait lokaal op je Mac  
**Start commando:** `node local-agent.js`

### Wat doet het?
- ✅ Start de **Dashboard/API** (localhost:3000)
- ✅ Start de **Notion Inbox Watcher** (als je Notion ingesteld hebt)
- ❌ Stuurt **gén** Telegram berichten zelf
- ✅ Lokale verwerking alleen

### Berichten die ervan komen?
**Geen directe berichten.** Maar de componenten ervan kunnen berichten sturen:

---

## Marvin — Telegram Bot (`telegram-bot-v2.js`)

**Status:** Draait als apart proces  
**Start commando:** `node telegram-bot-v2.js`

### Wat doet het?
- ✅ Stuurt **je dagelijkse welkomsberichtje** (bij opstarten)
- ✅ Stuurt **daily audit reports** (elke dag 09:00)
- ✅ Antwoordt op **je Telegram berichten**
- ✅ Voert **commando's uit** die je stuurt (/capture, /today, etc)

### Berichten herkennen
**Header:** `🤖 *MARVIN — Telegram Bot*`

Marvin-berichten beginnen altijd met deze duidelijke label.

---

## Notion Inbox Watcher (`inbox-watch.js` -> `notion-inbox-worker.js`)

**Status:** Onderdeel van Local Agent  
**Start:** Automatisch als je Notion ingesteld hebt

### Wat doet het?
- ✅ Kijkt elke 15 seconden naar je **Notion Inbox**
- ✅ Verwerkt items die daar binnenkomen
- ✅ Stuurt **Telegram notificaties** wanneer het iets verwerkt
- ✅ **Lokaal** — geen cloud betrokken

### Berichten herkennen
**Header:** `📍 *LOCAL AGENT — Notion Inbox Worker*`

Dit zijn berichten van je lokale Notion processor.

---

## Dashboard Server (`dashboard-server.js`)

**Status:** Onderdeel van Local Agent  
**Port:** localhost:3000

### Wat doet het?
- ✅ Web interface (je dashboard)
- ✅ API backend voor alle systemen
- ✅ Stuurt **geen** Telegram berichten
- ✅ Lokaal, op je Mac

### Berichten?
**Geen Telegram berichten.** Alleen web interface.

---

## Claude Code / Codex

**Status:** Alleen actief tijdens workspace-sessies

### Wat doet het?
- past code en docs aan
- ordent mappen
- maakt architectuurkeuzes expliciet
- draait checks
- logt na systeemwerk wat is gedaan

### Berichten?
Geen Telegram-berichten. Hij werkt in Codex/ChatGPT/Claude Code sessies.

---

## Samenvatting — Welke agent stuurt Telegram berichten?

| Agent | Telegram Messages? | Herkenning |
|-------|-------------------|-----------|
| **Local Agent** | ❌ Nee | Geen label nodig |
| **Marvin Bot** | ✅ Ja | `🤖 *MARVIN — Telegram Bot*` |
| **Notion Watcher** | ✅ Ja | `📍 *LOCAL AGENT — Notion Inbox Worker*` |
| **Dashboard** | ❌ Nee | Geen Telegram |
| **Claude Code / Codex** | ❌ Nee | Workspace-sessie |

---

## 🔧 Hoe ze starten

### Optie 1: Alles via START.command
```bash
bash ~/Aaron-System/START.command
```
Menu keuze 5: "Local Agent" (dashboard + Notion)

### Optie 2: Afzonderlijk starten
```bash
# Terminal 1: Dashboard + Notion watcher
cd ~/Aaron-System/03-ENGINE/01-engine
node local-agent.js

# Terminal 2: Telegram Bot (aparte terminal!)
node telegram-bot-v2.js
```

### Optie 3: Alleen Telegram Bot (voor testen)
```bash
node telegram-bot-v2.js
```

---

## Belangrijke punten

1. **Local Agent** = Lokale dashboard + Notion watcher
2. **Marvin Bot** = Telegram reacties + dagelijkse rapportages
3. **Claude Code / Codex** = bouwen, ordenen, repareren en documenteren
4. **Elk systeemwerk wordt gelogd** in `agent-activity-log.json`
5. Ze kunnen **onafhankelijk** draaien
6. Notion watcher hoeft **niet** als je Notion niet gebruikt

---

## 🛑 Dit wat je NIET ziet meer

✅ Verwarrende berichten zonder duidelijk wie ze stuurt  
✅ "Welkom" berichten van onbekende bronnen  
✅ Local agent die Telegram takes doet die het niet zou moeten doen

**Alles is nu duidelijk gelabeld. Veel beter! 🎉**
