# N8N Voice Bridge Setup

**Wat:** N8N als audio-proxy tussen Telegram en je agents (speech-to-text + text-to-speech)

**Waar:**
- N8N Cloud: n8n.cloud
- Google Cloud API: Credentials in `/02-credentials/.env`
- Workflows: Exported to `/01-engine/n8n-voice-workflow.json`

---

## 1. Google Cloud Key Setup

1. Je hebt JSON key van Google Cloud Console (Service Account)
2. Copy ALLES uit dat JSON bestand
3. Ga naar: `/02-credentials/`
4. Maak bestand: `.env` (geen extension)
5. Plak erin:
   ```
   GOOGLE_CLOUD_KEY={"type":"service_account",...hele JSON...}
   ```
6. Save (CTRL+S)

**BELANGRIJK:** Dit bestand is in `.gitignore` — nooit committen!

---

## 2. N8N Environment Variables

1. Login: n8n.cloud
2. **Settings** → **Environment Variables**
3. Voeg toe:
   ```
   Name: GOOGLE_CLOUD_KEY
   Value: [paste alles uit .env file]
   ```
4. Save

---

## 3. N8N Workflow Nodes

Zie: `../n8n-voice-workflow.md` voor volledige node-setup.

Quick:
- Telegram Voice In (trigger)
- Google Speech-to-Text
- Forward to telegram-bot.js
- Google Text-to-Speech
- Telegram Voice Out

---

## 4. Testing

1. Start N8N workflow
2. Send voice to Telegram
3. Wait 2-3 sec for response
4. Get voice back

Debug:
- Check N8N logs
- Check Google Cloud API status
- Verify bot is running (`node telegram-bot.js`)

---

## Bestanden in deze structuur

- `.env` — Google Cloud key (secret, .gitignore)
- `n8n-voice-workflow.json` — Exported N8N workflow
- `n8n-setup.md` — Dit bestand
- `n8n-voice-workflow.md` — Detailed workflow explanation (../../)

---

## Volgende

[ ] Download Google Cloud JSON key
[ ] Create `.env` file
[ ] Paste key in N8N Environment Variables
[ ] Build N8N workflow
[ ] Test with text first
[ ] Test with voice
