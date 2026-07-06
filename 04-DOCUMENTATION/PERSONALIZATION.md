# Personalisatie — hoe goed kent je AI jou?

**Tool:** `evolving-agent/01-engine/personalization-analyzer.js`
**Rapport:** `Biblioteca/data/personalization-report.json`
**Draai:** `node personalization-analyzer.js` (of via Telegram: `/personalization`)

Dit meet iets anders dan `freedom-progress.js`. Freedom meet je *leven*
(productiviteit, gezondheid, organisatie, kennis). Dit meet je *AI-personalisatie*:
hoe goed Marvin jóu kent en op jou is afgesteld.

---

## Het doel — wat is "een echt gepersonaliseerde assistent"?

Niet "zoveel mogelijk data". Onderzoek naar personalisatie wijst steeds op drie
pijlers — en op het feit dat **kwaliteit van signaal belangrijker is dan volume**:

1. **Stabiele identiteit** — wie je bent, je waarden, achtergrond, hoe je werkt.
   Verandert traag. Eén keer goed vastleggen = veel waard.
2. **Expliciete voorkeuren** — hoe je geholpen wilt worden, wat je wel/niet wilt,
   correcties. Dit is goud en wordt vaak onderschat.
3. **Episodisch geheugen** — jullie interactie-historie. Groeit alleen door te
   praten. Dit is meestal je grootste hefboom.

**"Maxed" betekent dus niet oneindig.** Het is: kern-identiteit + voorkeuren
compleet, een rijk maar *vers* domein-/staatbeeld, en een groeiende interactie-
historie. Na een stevige kern nemen de marginale baten af (diminishing returns).

---

## Hoeveel tokens / informatie heeft het nodig?

Een dagelijkse persoonlijke assistent draait **niet** op een maximaal gevulde
context. Vuistregel:

- **Verse context per prompt:** ~8.000–15.000 tokens gecureerde persoonlijke
  context vangt het leeuwendeel van de personalisatie.
- **Archief:** mag veel groter zijn, maar wordt *op aanvraag* opgehaald — niet
  elke prompt ingepompt. Anders verwatert de focus en raakt info verouderd.
- **Meer ≠ beter** voorbij de kern. Boven de richtband is curatie + actualiteit
  belangrijker dan toevoegen.

> Aaron-specifiek (juni 2026): het kennis-corpus is al ~33k tokens — ruim boven de
> richtband. De bottleneck is dus niet meer info, maar **interactie-historie en
> voorkeuren**. Praten en cureren, niet stapelen.

---

## Hoe de score is opgebouwd (gewichten = 100)

| Dimensie | Gewicht | Wat het meet |
|---|---|---|
| Identiteit | 20 | Wie je bent (00-identity + identity-data) |
| Levensdomeinen | 15 | Breedte (01-domains) |
| Huidige staat | 10 | Je nú (02-current-state) |
| Interactie-historie | 20 | Episodisch geheugen (gesprekken) |
| Patronen & inzichten | 15 | 03-tracking + 04-insights |
| Persona | 10 | Marvins karakter (marvin-character.md) |
| Voorkeuren & feedback | 10 | Captures (voorkeuren/correcties) |

Targets zijn **beredeneerde vuistregels**, geen geciteerde studies. Pas ze aan in
het script als ze niet kloppen. Wil je harde bronnen/cijfers uit de literatuur?
Vraag om een **deep-research pass** — dan halen we onderbouwde getallen op.

---

## Hoe jij de score laat stijgen

- **Praat met Marvin** (interactie-historie — je grootste hefboom nu).
- **Leg voorkeuren vast** via captures: hoe je wilt dat hij antwoordt, wat je wel/niet wilt.
- **Vul patronen/inzichten** als je iets over jezelf leert.

Elke beantwoorde vraag voedt de personalisatie → en daarmee de **Knowledge**-
dimensie van je Freedom. Dat is de link tussen "vandaag een vraag beantwoorden"
en "mijn toekomst bouwen".
