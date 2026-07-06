# How To Start Aaron-System

There is one official start command:

```bash
bash ~/Aaron-System/START.command
```

Or double-click:

```text
~/Aaron-System/START.command
```

This starts:

- Dashboard/API server on `http://localhost:3000`
- Telegram bot

Keep the Terminal window open while you use the system. Press `Ctrl+C` to stop.

## Open Dashboards

Use these in your browser:

```text
http://localhost:3000
http://localhost:3000/MASTER-DASHBOARD.html
http://localhost:3000/editing-journey-tracker.html
```

Do not open dashboard HTML files by double-clicking them in Finder. They need the API server to save correctly.

## If It Fails

If `.env` is missing, create it here:

```text
~/Aaron-System/evolving-agent/01-engine/.env
```

It needs:

```text
ANTHROPIC_API_KEY=...
TELEGRAM_BOT_TOKEN=...
```

If port `3000` is already in use:

```bash
lsof -i :3000
```

Then stop the old Aaron-System Terminal window, or kill the listed process if you know it is safe.
