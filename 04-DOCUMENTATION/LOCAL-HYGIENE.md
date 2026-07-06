# Lokale hygiene-laag

Doel: Aaron-System rustig vindbaar houden zonder blind op te ruimen.

## Wat het doet

- Scant `02-CONTEXT`, `~/.aaroma_agent`, `10-Biblioteca`, `04-DOCUMENTATION` en `COMMANDS`.
- Zoekt tijdelijke of onduidelijke bestandsnamen.
- Controleert ICM/Biblioteca/Obsidian structuur.
- Zet voorstellen klaar in `01-DATA/data/local-hygiene-proposals.json`.
- Schrijft een leesbaar rapport naar `01-DATA/data/local-hygiene-report.md`.

## Veiligheidsregel

De scanner voert geen wijzigingen uit. Geen hernoemen, geen verplaatsen, geen verwijderen.

De flow blijft:

1. Scan.
2. Voorstellen bekijken.
3. Aaron kiest bewust.
4. Pas daarna handmatig of via een aparte goedgekeurde actie wijzigen.

## Draaien

Via Terminal:

```bash
cd ~/Aaron-System/03-ENGINE/01-engine
node local-hygiene.js
```

Met lokale AI erbij, als Ollama draait:

```bash
node local-hygiene.js --ai
```

Via dubbelklik:

```text
~/Aaron-System/COMMANDS/system/02_LOCAL_HYGIENE_SCAN.command
```

## Waarom niet automatisch toepassen?

Omdat bestandsnamen en structuur betekenis dragen. Een lokale AI mag helpen zoeken en voorstellen,
maar Aaron blijft eigenaar van de keuze.
