# evolving-agent/ — CODE-laag

**Laatste opruiming:** 2026-06-03 · Organization Score: 100%

---

## ⚠️ Belangrijkste regel

**Deze map bevat ALLEEN code en operationele ondersteuning. Geen levensdata.**

Het systeem leeft op **3 plekken** — verwar ze niet:

```
Biblioteca/data/*.json     →  DE DATA (source of truth)
~/.aaroma_agent/           →  DE LEVENDE ICM-BRAIN (markdown context die de bot leest)
evolving-agent/01-engine/  →  DE CODE (leest/schrijft de andere twee)
```

---

## 📍 Wat staat waar

| Map | Wat | Status |
|-----|-----|--------|
| `01-engine/` | Alle werkende code (bot, API-server, backup, analyzer) | 🟢 LIVE |
| `02-backup/` | Automatische dagelijkse snapshots | 🟢 auto |
| `02-credentials/` | `.env` + service accounts (NOOIT delen) | 🟢 secure |
| `03-archive/` | Oud/dood materiaal (alleen ter referentie) | 🟡 read-only |
| `config/` | Instellingen, launch-config | 🟢 LIVE |
| `data/` | Logs (access.log, audit.log) | 🟢 logs |
| `scripts/` | Sync-scripts (HTML ↔ brain) | 🟢 LIVE |

**Wat hier NIET meer staat** (opgeruimd 2026-06-03 → `03-archive/cleanup-2026-06-03/`):
- `00-context/`, `00-identity/`, `01-dispatcher/`, `02-accountability/`, `03-philosopher/`, `05-strategic/`, `06-formatter/` → dode imitaties van de echte ICM-stages. **De echte stages leven in `~/.aaroma_agent/`.**
- `04-4138/` (hypnose-materiaal), `04-creative/` (video-scripts), `Resources/`, `Video-Editing/` → referentiemateriaal, gededupliceerd en gearchiveerd.

---

## 🔄 De ICM-stages (de echte) staan in ~/.aaroma_agent/

De bot leest stages NIET uit deze map maar uit de brain:

```
~/.aaroma_agent/
├── 00-identity/         Wie Aaron is (basis)
├── 01-domains/          8 levensgebieden — incl. philosophy.md, learning.md
├── 02-current-state/    Wat er NU speelt per gebied
├── 03-tracking/         Wat gemeten wordt
├── 04-insights/         Geleerde patronen
└── data/                biblioteca-context.json (de brug naar Biblioteca)
```

**Volgens ICM voeg je nieuwe kennis (filosofieboek, YouTube-video, research) toe als
een DOMEIN in de bestaande lagen — niet als nieuwe genummerde map.**
Zie `~/.aaroma_agent/ICM_DATA_METHODOLOGY.md`.

---

## 🔌 Hoe de data stroomt

```
Biblioteca/biblioteca-data.json        (jij vult dit / dashboards)
        ↓  Stage 00 (run-stage-00.js leest load-biblioteca.md)
~/.aaroma_agent/data/biblioteca-context.json   (de brug)
        ↓
ICM-domeinen lezen deze context → agents reageren
```

⚠️ **Let op:** de brug-file ververst wanneer Stage 00 draait — niet automatisch bij
elke wijziging in Biblioteca. Na grote Biblioteca-updates: Stage 00 opnieuw draaien.

---

## 🚀 Health check

```bash
node 01-engine/organization-analyzer.js
# Verwacht: Organization 100%, Duplicates 0
```
