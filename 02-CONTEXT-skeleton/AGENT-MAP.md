# Agent map

Purpose: quickly determine where information lives and which source leads.

## Leading sources

| Question | Read first |
|---|---|
| Who is the user? | `01-me/00-identity/` |
| How should the bot sound? | `01-me/02-system-agents/` |
| What is the business? | `02-business/00-overview/` |
| Who are the clients? | `02-business/01-clients/` |
| What services/offers exist? | `02-business/02-offers/` |
| How does the operation run? | `02-business/03-operations/` |
| What content is in development? | `03-content/` |
| Which automations/tech exist? | `04-tech/` |
| What is financially relevant? | `06-money/` |
| What is active project work? | `09-projects/01-active/` |

## Ground rules for agents

- Plain files are the source of truth — read them, don't assume.
- Machine-written data lives in `data/` folders; never hand-edit those.
- When information conflicts, the more specific folder wins.
- If you can't find it, say so — don't invent.
