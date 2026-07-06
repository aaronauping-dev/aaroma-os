# N8N Build Guide — Verenigde Bot Router

**Voor:** Aaron · **Datum:** 2026-06-03 · **Doel:** alles wat je nodig hebt om in N8N
één bot te bouwen die naar je skills routeert. Houd dit bestand erbij tijdens het bouwen.

---

## 0. Wat je bouwt (in één zin)

Eén Telegram-bot → N8N dispatcher → de juiste skill:
- **foto/PDF** → Finance (bon) · **tekst "RCPT_"** → Finance (antwoord)
- **log-bericht** ("yoga", "1u editing") → jouw **Actions-API** (geverifieerd opslaan)
- **idee** → Capture (inbox) · **vraag/gevoel** → gesprek (AI met je brain-context)
- **onduidelijk + zou schrijven** → VRAGEN, nooit gokken

---

## 1. ⚠️ NETWERK-REALITEIT (lees dit eerst — anders werkt niks)

Je Actions-API draait op je **Mac**, op `http://localhost:3000`.
**N8N in de cloud kan localhost NIET bereiken.** Drie keuzes:

| Optie | Werkt wanneer | Notitie |
|---|---|---|
| **N8N lokaal draaien** | Mac aan | Simpelst om te starten |
| **Mac-tunnel** (ngrok/cloudflared) | Mac aan, cloud-N8N erbij | 1 extra stap; URL ipv localhost |
| **Cloud-postbus** | Mac uit | N8N schrijft in Notion/inbox; Mac archiveert later |

→ **Begin met N8N lokaal of een tunnel.** Voor pushen als je Mac uit is: de postbus-route (§8).

---

## 2. AUTH (hoe N8N inlogt op je API)

Alle `/api/*` endpoints zijn beveiligd met **Basic Auth**:
- **Gebruiker:** `aaron`
- **Wachtwoord:** staat in `evolving-agent/01-engine/.env` → regel `DASHBOARD_PASSWORD=`
- In de N8N **HTTP Request**-node: Authentication = **Basic Auth**, vul user + password in.

---

## 3. DE ACTIONS-API — elk endpoint (dit is je fundering)

**Basis-URL:** `http://localhost:3000` (of je tunnel-URL)
Volledige doc: `docs/ACTIONS-API.md` · Zelf-beschrijvend: `GET /api/actions`

### 3a. SCHRIJVEN — `POST /api/actions/<naam>`
Elke respons = `{ "ok": true, "verified": true, "message": "..." }`.
**Reageer altijd op `verified`** (true = echt opgeslagen, false = niets gebeurd).

| Endpoint | Body (JSON) | Verplicht |
|---|---|---|
| `/api/actions/log-editing-session` | `{date, hours, type, topic, energy, learnings}` | date, hours, topic |
| `/api/actions/log-health` | `{type, date, hours, quality, note}` | type* |
| `/api/actions/log-points` | `{what, pts}` | what, pts |
| `/api/actions/set-focus` | `{focus, period, mantra}` | focus |
| `/api/actions/capture` | `{text, domain, type}` | text |
| `/api/actions/add-task` | `{title, kind, area, priority, status}` | title |

\* `type` = `yoga` \| `coldPlunge` \| `strength` \| `sleep` \| `massage` \| `movement`

**Voorbeeld (curl-equivalent van de N8N HTTP-node):**
```
POST http://localhost:3000/api/actions/log-health
Auth: Basic (aaron / <wachtwoord>)
Body: { "type": "yoga", "note": "ochtendsessie" }
→ { "ok": true, "verified": true, "message": "Geverifieerd opgeslagen: yoga ..." }
```

### 3b. LEZEN — `GET /api/data/<naam>` (geeft `{timestamp, data}`)
`profile` · `identity` · `health` · `mantras` · `accountability` · `conversations` ·
`editing-journey` · `master-dashboard` · `all` (alles in één)

Gebruik `/api/data/all` om je AI-node **context over Aaron** te geven (voor de gesprekstak).

---

## 4. DE DISPATCHER (de routeer-logica)

Volledige blauwdruk: `~/.aaroma_agent/01-dispatcher/route-intent.md`
De volgorde (stop bij eerste match):

```
1. Expliciet verzoek  (/bon, /log, idee:)        → die skill
2. Foto/PDF                                       → Finance (bon)
3. Tekst bevat "RCPT_"                            → Finance (antwoord)
4. Log-intentie (yoga, editing, punten, taken)   → Actions-API
5. Idee/gedachte                                  → Capture
6. Anders (vraag, gevoel)                         → gesprek (AI + brain-context)
7. Onduidelijk MAAR zou schrijven                → VRAGEN, niet gokken
```

---

## 5. N8N FLOW — node voor node (bouw dit)

```
[Telegram Trigger]  (1 bot)
        │
        ├─ [IF: heeft photo of document?] ──► FINANCE-tak  (zie §7 / Financial Fred)
        │
        ├─ [IF: text bevat "RCPT_"?] ───────► FINANCE-antwoord-tak
        │
        └─ [AI-node: intent parsen] ─────────► geeft JSON terug:
                 (OpenAI/Anthropic, temp 0.1,    { "skill": "...", "action": "...",
                  JSON-schema output)               "fields": {...},
                                                     "needs_confirmation": true/false }
                        │
                        ├─ [Switch op skill/action]
                        │     ├─ life-log  → [HTTP POST /api/actions/<action>] → check verified → [Telegram reply]
                        │     ├─ capture   → [HTTP POST /api/actions/capture]  → check verified → [Telegram reply]
                        │     ├─ task      → [HTTP POST /api/actions/add-task] → check verified → [Telegram reply]
                        │     └─ conversation → [AI-node met /api/data/all als context] → [Telegram reply]
                        │
                        └─ needs_confirmation? → [Telegram: stel 1 vraag] (niet schrijven)
```

**Belangrijk in de AI-intent-node:** laat hem ook `needs_confirmation: true` teruggeven bij
twijfel over een schrijf-actie. Dan stuur je een vraag i.p.v. te gokken (jouw "0 nep"-regel).

**De reply-node** toont de `message` uit het verified-resultaat — zo zie je altijd of het
écht is opgeslagen.

---

## 6. CONVERSATIE-tak (het "praten")

Voor vragen/gevoel: AI-node die antwoordt mét context:
1. `GET /api/data/all` → stop dit in de system-prompt (wie Aaron is, health, focus, etc.)
2. Eerlijkheidsregel meegeven: "je kunt zelf niets opslaan; alleen via een actie-endpoint;
   zeg nooit 'opgeslagen' zonder verified-resultaat."
3. Antwoord terug naar Telegram.

> Dit vervangt op termijn de losse "Second Brain"-bot (`telegram-bot-v2.js`). Tot dan kun
> je die bot voor gesprek laten draaien en N8N alleen voor de skills gebruiken.

---

## 7. FINANCIAL FRED (apart houden, later samenvoegen)

- **Bestand:** `Aaron-System/FINANCE_01_Receipt_Capture_AND_Context_Update_WORKING.json`
- **Eigen bot:** Telegram-credential `Financial_Fred_Bot`
- **Data (NOOIT mengen met Biblioteca):**
  - Google Sheet: `Bonnetjes_Inbox_n8n` (doc `1rFXivmUN6yPJUoDXxzbByb9Fi4Wf0TO8PtNWc_YL_2c`, tab gid `1842539243`)
  - Google Drive map: `1221kBU_F3p3hWFYYSgRBQUKAiK5V2ibO`
  - AI: OpenAI GPT-4.1-mini
- **Advies:** NU niet verbouwen (belastingseizoen). De foto/RCPT_-takken hierboven zijn de
  plek waar Fred later als sub-workflow inhaakt. Eén ding checken: de AI-prompt in Fred lijkt
  in de export afgekapt bij "Gebruikstype" — controleer of de live versie compleet is.

---

## 8. CLOUD ↔ MAC POSTBUS (pushen als Mac uit is)

- Cloud-N8N kan localhost niet bereiken → schrijf dan in een **inbox** (Notion-rij, of later
  `/api/actions/capture` zodra de Mac er weer is).
- **Regel:** de cloud schrijft ALLEEN in de inbox; alleen je Mac schrijft in Biblioteca.
  Zo blijft "één eigenaar per feit" heel.
- Inbox-bestand op de Mac: `Biblioteca/data/captures.json`.

---

## 9. N8N BEST PRACTICES (uit onderzoek, 2026)

- **Modulair:** 5-10 nodes per workflow. De router = aparte sub-workflows per skill, geen monoliet.
- **Error Trigger workflow:** aparte flow die afgaat bij een fout → Telegram-alert.
- **Retry-on-fail:** aanzetten op nodes die externe API's bellen (Drive, Sheets, OpenAI, je Actions-API).
- **Send-and-wait:** verplicht bij financiële/onomkeerbare acties (extra bevestiging).
- **Sticky notes:** leg op je canvas uit waaróm een node zo staat.

---

## 10. OPEN BESLISSINGEN

1. **Eén bot of twee?** Aanbevolen: bouw de router als NIEUWE bot, test 'm, laat Fred + Second
   Brain draaien tot bewezen, voeg dan samen.
2. **Waar draait N8N?** Lokaal (simpel) vs cloud + tunnel (Mac altijd bereikbaar nodig).
3. **Research-scout zoekmethode** (apart van dit) — zie `01-domains/research.md`.

---

## 11. WAAR STAAT ALLES (locatie-kaart)

| Wat | Pad |
|---|---|
| Deze gids | `docs/N8N-BUILD-GUIDE.md` |
| Actions-API details | `docs/ACTIONS-API.md` |
| Dispatcher-blauwdruk | `~/.aaroma_agent/01-dispatcher/route-intent.md` |
| Skill-register | `~/.aaroma_agent/SKILLS.md` |
| Architectuur (3 locaties) | `docs/ARCHITECTURE.md` |
| Actie-code (server) | `evolving-agent/01-engine/dashboard-server.js` (zoek `/api/actions/`) |
| Actie-client | `evolving-agent/01-engine/actions.js` |
| Second Brain bot | `evolving-agent/01-engine/telegram-bot-v2.js` |
| Geheimen (.env) | `evolving-agent/01-engine/.env` (token, wachtwoord) |
| Financial Fred workflow | `Aaron-System/FINANCE_01_..._WORKING.json` |
| Inbox / postbus | `Biblioteca/data/captures.json` |
| Research-onderwerpen | `~/.aaroma_agent/data/research-topics.json` |
| Research-bot skelet | `evolving-agent/01-engine/research-bot.js` |
| Start alles | `START.command` (server + bot + brain-verversing) |

---

## 12. SNELLE TEST (voordat je in N8N duikt)

```bash
# 1. Start je systeem
bash ~/Aaron-System/START.command

# 2. Test een actie (vervang <wachtwoord>)
curl -u "aaron:<wachtwoord>" -H "Content-Type: application/json" \
  -d '{"type":"yoga","note":"test"}' \
  http://localhost:3000/api/actions/log-health

# Verwacht: {"ok":true,"verified":true,"message":"Geverifieerd opgeslagen: yoga ..."}
```
Werkt dit? Dan kan N8N exact hetzelfde doen via een HTTP Request-node.
