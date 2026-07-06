# Actions API — de geverifieerde schrijf-laag

**Versie:** 1.0 · **Datum:** 2026-06-03

Dit is dé manier waarop iets data mag **veranderen** in Aaron-System.
Zowel de **Telegram-bot** als straks **N8N** gebruiken exact deze endpoints.
Eén actie-laag, twee gebruikers. Geen duplicatie.

---

## ⚡ De gouden regel: 0 nep-bevestigingen

Elke actie doet **lees → schrijf → lees-opnieuw-van-schijf → controleer**.
De respons bevat altijd:

```json
{ "ok": true, "verified": true, "message": "Geverifieerd opgeslagen: ..." }
```

- `verified: true` = de verandering staat **écht op schijf**. Pas dan is het gebeurd.
- `verified: false` = er is **niets** opgeslagen — en dat zegt het eerlijk.

Nooit een "gelukt" zonder bewijs uit de data.

---

## 🔌 Hoe je verbindt

- **Basis-URL (lokaal):** `http://localhost:3000`
- **Methode:** `POST` met een JSON-body
- **Auth:** Basic auth (zelfde als de dashboards) — gebruiker `aaron`, wachtwoord uit `.env` (`DASHBOARD_PASSWORD`)
- **Ontdekken:** `GET /api/actions` geeft de volledige lijst met velden terug (zelf-beschrijvend)

---

## 📋 De 5 acties

### 1. `POST /api/actions/log-editing-session`
Logt een video-editing sessie.
```json
{ "date": "2026-06-03", "hours": 1.5, "type": "cursus", "topic": "Kleurcorrectie", "energy": "⚡", "learnings": "..." }
```
Verplicht: `date`, `hours`, `topic` · → `Biblioteca/data/learning/editing-journey.json`

### 2. `POST /api/actions/log-health`
Logt zelf-zorg / health.
```json
{ "type": "yoga", "date": "2026-06-03", "note": "ochtendsessie" }
```
Verplicht: `type` (= `yoga` | `coldPlunge` | `strength` | `sleep` | `massage` | `movement`) · → `health-log.json`

### 3. `POST /api/actions/log-points`
Kent accountability-punten toe.
```json
{ "what": "yoga", "pts": 15 }
```
Verplicht: `what`, `pts` · → `accountability.json`

### 4. `POST /api/actions/set-focus`
Zet je huidige focus / mantra.
```json
{ "focus": "video-content afmaken", "period": "week" }
```
Verplicht: `focus` · optioneel `period` (`day`|`week`), `mantra` · → `mantras.json`

### 5. `POST /api/actions/capture`  ← de inbox / postbus
Vangt een los idee, gedachte of taak op.
```json
{ "text": "Idee: seizoensposter voor Aaroma", "domain": "Chef", "type": "idea" }
```
Verplicht: `text` · → `Biblioteca/data/captures.json`

### 6. `POST /api/actions/add-task`
Voegt een taak, actieve prioriteit of focus-actie toe.
```json
{ "title": "Content machine afmaken", "kind": "focus", "area": "System", "priority": "high", "status": "next" }
```
Verplicht: `title` · → `Biblioteca/data/tasks.json`

Gebruik `add-task` voor echte dingen die gedaan/getrackt moeten worden. Gebruik `set-focus`
alleen nog voor mantra/intentie-achtige focus, niet als takenlijst.

---

## 🤖 Hoe de bot het gebruikt

De bot heeft deze acties als **tools**. Claude kiest zelf wanneer hij een tool aanroept.
De bevestiging komt uit het geverifieerde resultaat, plus een machine-gecontroleerde
`🔎 Systeemcontrole`-regel onder elk antwoord. De bot mag NOOIT zelf "opgeslagen" zeggen
zonder `verified: true`. Logica: `actions.js` (dunne client) → de server-endpoints hierboven.

---

## ☁️ Hoe N8N straks verbindt

In N8N gebruik je een **HTTP Request**-node:

```
Method:        POST
URL:           http://<jouw-mac>:3000/api/actions/<actie>
Authentication: Basic Auth  (user: aaron, password: uit .env)
Body:          JSON  (de velden hierboven)
```

De respons bevat `verified` — laat N8N daarop reageren:
- `verified: true`  → stuur "✅ gelogd" terug op Telegram
- `verified: false` → stuur eerlijk "❌ niet gelukt" terug

### De twee-banen-opzet (cloud N8N + Mac niet altijd aan)
- **Mac aan:** N8N roept de actie-endpoints direct aan → meteen geverifieerd opgeslagen.
- **Mac uit:** N8N kan je Mac niet bereiken. Laat N8N dan in de **inbox** schrijven
  (een Notion-rij, of later `/api/actions/capture` zodra de Mac er weer is). Je Mac
  haalt de inbox later op en archiveert in Biblioteca. **De cloud schrijft alleen in de
  inbox; alleen je Mac schrijft in Biblioteca** — zo blijft "één eigenaar per feit" heel.

---

## 🧪 Snel testen (met server aan)

```bash
curl -s -u "aaron:$DASHBOARD_PASSWORD" \
  -H "Content-Type: application/json" \
  -d '{"type":"yoga","note":"test"}' \
  http://localhost:3000/api/actions/log-health
```
Verwacht: `{ "ok": true, "verified": true, "message": "Geverifieerd opgeslagen: yoga ..." }`

En de lijst opvragen:
```bash
curl -s -u "aaron:$DASHBOARD_PASSWORD" http://localhost:3000/api/actions
```

---

## ➕ Een nieuwe actie toevoegen (later)

1. Voeg een `app.post("/api/actions/<naam>", ...)` toe in `dashboard-server.js`
   (kopieer een bestaande; houd het lees→schrijf→verifieer-patroon aan).
2. Voeg de regel toe in `actions.js` → `ACTIONS` (voor de bot).
3. Voeg een tool toe in `telegram-bot-v2.js` → `TOOLS`.
4. Klaar — bot én N8N kunnen hem meteen gebruiken.
