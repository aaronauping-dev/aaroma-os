# Contributing

Thanks for wanting to improve this project! This system was built by a
non-developer (a private chef) working with AI tools — the goal is a personal
"business OS" that anyone can run on their own machine, owning their own data.

## Ground rules

- **Plain language.** Explain your changes so a non-programmer can follow the
  README and setup. If a change needs new setup steps, document them.
- **Local-first.** No features that require sending personal data to a third
  party by default. Cloud services (Telegram, Anthropic, Notion, n8n) stay
  opt-in via `.env`.
- **No secrets, ever.** Never commit `.env` files, API keys, tokens, or
  personal data. `.env.example` shows what's needed with empty values.
- **Small agents, clear jobs.** Prefer a new small script over growing an
  existing one into a monolith.

## How to contribute

1. Fork the repo and create a branch for your change.
2. Make the change. For bot/service code, run `node --check <file>.js` before
   committing.
3. Open a pull request describing **what it does** and **why** in plain
   language.

## Good first areas

- Making hardcoded assumptions configurable (paths, folder names, language)
- English translations of Dutch comments and messages
- Setup experience: clearer errors when `.env` values are missing
- Documentation improvements

## Questions

Open a GitHub issue — plain-language questions are welcome here.
