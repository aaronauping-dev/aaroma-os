# Aaroma Menu JSON Schema

Use this exact top-level shape for Aaroma public menu imports.

```json
{
  "title": "",
  "intro": "",
  "description": "",
  "season": "",
  "courses": 0,
  "persons": "",
  "price_indication": "",
  "label": "",
  "sort_order": 0,
  "is_published": true,
  "cta_text": "Vraag dit menu aan",
  "why_i_created_this": "",
  "inspiration": "",
  "chefs_note": "",
  "story": "",
  "highlights": [],
  "wine_pairing": "",
  "experience_tags": [],
  "image_url": "",
  "gallery": [],
  "printed_menu": {
    "title": "",
    "context_line": "",
    "courses": [
      {
        "label": "",
        "subtitle": "",
        "dish_name": "",
        "description": ""
      }
    ],
    "drink_pairing": "",
    "closing_line": "",
    "signature_line": "Aaroma Food"
  }
}
```

## Field Notes

- `season`: one of `Lente`, `Zomer`, `Herfst`, `Winter`, `Jaar-rond`.
- `courses`: number, not text.
- `gallery`: use objects like `{ "url": "", "caption": "" }` only when image URLs exist.
- `experience_tags`: choose 1-4 values from the approved list in `SKILL.md`.
- `printed_menu.courses`: keep dish descriptions short and menu-card ready.

## Review Checklist

Before delivering or saving:

- No private client address, phone, invoice status, or revenue in public JSON.
- No invented image URLs.
- No trailing commas.
- Validated with `jq` if written to disk.
