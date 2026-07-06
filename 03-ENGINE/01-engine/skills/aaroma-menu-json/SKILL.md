---
name: aaroma-menu-json
description: Convert Aaroma private-chef dinner notes, voice transcripts, client menu pages, or loose menu ideas into the public menu JSON format for Aaron's menu database. Use when Aaron says or implies trigger words such as "menu json", "maak hier een json van", "publiek menu", "public menu", "diner omzetten", "Aaroma menu", "chef menu database", "printed menu", "menukaart", or asks to turn an existing dinner/client menu into a reusable published Aaroma offer.
---

# Aaroma Menu JSON

## Purpose

Turn messy dinner context into one clean importable JSON object for the Aaroma public menu database.

Use this skill for menu data shaping only. Do not redesign the whole website, create a new database, or add bot architecture unless Aaron explicitly asks.

## Workflow

1. Gather source context.
   - If Aaron gives text or a transcript, use that as the primary source.
   - If Aaron references an existing dinner by name, date, client, or short label such as "F", search in `02-CONTEXT/02-Aaroma`.
   - Prefer source files under `02-CONTEXT/02-Aaroma/01-clients` for one-off dinners and `02-CONTEXT/02-Aaroma/02-menus` for reusable offers.

2. Decide output intent.
   - If Aaron wants it public, anonymize it: remove client name, private address, phone, invoice status, revenue, and exact event metadata.
   - If Aaron wants an internal record, preserve useful operational details but keep sensitive fields out of public-facing copy.
   - If unclear, produce a draft with `is_published: false` and say what needs confirmation.

3. Build the five-tab structure.
   - Basis: title, intro, description, season, courses, persons, price indication, label, sort order, publish state, CTA.
   - Verhaal: why Aaron made it, inspiration, chef's note, optional story.
   - Producten: highlights, wine pairing, experience tags.
   - Gallerij: leave URLs empty unless real URLs are provided.
   - Printed menu: clean menu-card title, context line, courses, drink pairing, closing line, signature.

4. Write in Dutch unless Aaron asks otherwise.
   - Public copy should feel premium, warm, concrete, and not over-explained.
   - Keep dish descriptions compact.
   - Do not invent photos, exact prices, allergens, or dietary claims.

5. Validate the JSON.
   - If creating a file, run `jq . <file>` afterward.
   - Keep the JSON import-ready: no comments, no markdown fences inside the file, no trailing commas.

## Output Defaults

- `season`: use `"Jaar-rond"` when season is not explicit.
- `persons`: for a public private-dining offer, prefer a bookable range such as `"2-6"` or `"2-8"` instead of a one-off guest count.
- `price_indication`: use `"Op aanvraag"` if Aaron has not confirmed a public price.
- `is_published`: true only when Aaron explicitly says it may be public.
- `cta_text`: `"Vraag dit menu aan"`.
- `signature_line`: `"Aaroma Food"` unless the target system requires the macron spelling.
- `image_url`: `""`.
- `gallery`: `[]`.

## Public Menu Guardrails

For public offers, convert the dinner into a reusable product:

- Good: "Japans-Italiaans Diner", "Een intiem vijfgangenmenu aan huis."
- Avoid: "F.", exact client names, exact addresses, invoice/revenue data, private phone numbers.

Use only these `experience_tags` values:

```text
Relaxed dinner
Interactive
Fine dining
Shared dining
Celebration
Family style
Japanese experience
Mediterranean
Vegetarian
```

## References

Read `references/menu-json-schema.md` when you need the full JSON field list or a copyable skeleton.
