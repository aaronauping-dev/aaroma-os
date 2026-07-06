# /agents — Implementation

Deze folder is gereserveerd voor agent-code.

De levende agent-architectuur staat in:

```text
02-CONTEXT/04-tech/05-local-agents/THREE-AGENT-ARCHITECTURE.md
```

## Structuur

```
agents/
├── 00-marvin-telegram-bot/   Telegram-frontdoor
├── 01-local-agent/           achtergrond/services
└── 02-claude-code-codex/     workspace-agent, geen runtime code
```

## Reference

**Documentatie** (ICM structure) staat in:
```
02-CONTEXT/04-tech/05-local-agents/
├── 00-marvin-telegram-bot/
├── 01-local-agent/
├── 02-claude-code-codex/
└── _OVER-DEZE-MAP.md
```

Zorg dat code en documentatie **gesynchroniseerd** blijven.

Na systeemwerk moet de gedeelde log worden bijgewerkt:

```text
01-DATA/data/agent-activity-log.json
02-CONTEXT/04-tech/05-local-agents/AGENT-ACTIVITY-LOG.md
```

## Current state (9 june 2026)

Code is nog **niet verplaatst** — nog allemaal in root van engine folder.

Niet refactoren tenzij het echt nodig is. De huidige prioriteit is duidelijke rollen en logging.
