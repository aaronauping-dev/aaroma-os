# Notification Commands

Stuur deze tekst naar je Telegram-bot. N8N zet het in de Universal Inbox; je Mac-worker verwerkt het lokaal.

## Overzicht

```text
notify: list
```

## Alles stil

```text
notify: all off
```

## Defaults herstellen

```text
notify: defaults
```

## Los aan/uit zetten

```text
notify: day_type on
notify: day_type off

notify: one_thing on
notify: one_thing off

notify: movement on
notify: movement off

notify: editing_hour on
notify: editing_hour off

notify: evening_capture on
notify: evening_capture off

notify: wind_down on
notify: wind_down off
```

## Reminder Namen

| Naam | Betekenis | Tijd |
|---|---|---|
| `day_type` | Werkdag/leefdag | 08:00 |
| `one_thing` | Ene ding | 09:00 |
| `movement` | Beweging | 12:00 |
| `editing_hour` | Editing uur | 16:00 |
| `evening_capture` | Avond capture | 20:00 |
| `wind_down` | Afbouwen | 22:30 |

