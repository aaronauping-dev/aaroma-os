/**
 * footprint-factors.js — ÉÉN bewust PESSIMISTISCHE methodiek voor alle
 * footprint-cijfers (bot-verbruik én bouw-footprint). Token-gebaseerd.
 *
 * Waarom pessimistisch? Aanbieders delen het echte energieverbruik, de stroommix
 * en het waterverbruik van hun (EU-)datacenters niet. Deze factoren kiezen
 * daarom bewust de bovenkant van wat onderzoekers online rapporteren, zodat het
 * getal eerder te hoog dan te laag is. Het blijft een SCHATTING, geen meting.
 *
 * Afleiding (per 1.000 tokens):
 *   Energie  = 0,002 Wh/token (bovengrens gemeten inference) × PUE 1,58
 *            ≈ 3,2 Wh per 1k tokens "aan de muur".
 *   CO₂      = 3,2 Wh × ~0,5 g CO₂/Wh (≈500 g/kWh, marginaal/pessimistisch)
 *            ≈ 1,6 g, afgerond naar 2,0 g om hardware-productie (embodied) en
 *              afgeschreven training mee te nemen. Sluit aan bij onafhankelijke
 *              schattingen van 2–4 g CO₂ per ~1k-token-interactie.
 *   Water    = ~50 mL per 1k tokens (uit "10–50 queries ≈ 500 mL", UC Riverside).
 *              De extreme variant (≈519 mL per 100-woord-antwoord) ligt nog hoger.
 *
 * Bronnen: IEA datacenter-stroom 2024 (~396 g/kWh); US DOE PUE-gemiddelde 1,58;
 * UC Riverside/UC Colorado water (~519 mL/100 woorden); gemeten inference-energie
 * 0,0001–0,002 Wh/token; onafhankelijke 2–4 g CO₂/query. Zie
 * 04-DOCUMENTATION/AI-FOOTPRINT-METHODOLOGY.md.
 */

export const FOOTPRINT = {
  energyWh_per_1k: 3.2, // Wh per 1.000 tokens (incl. PUE)
  carbonG_per_1k: 2.0,  // g CO₂ per 1.000 tokens (incl. overhead + embodied buffer)
  waterMl_per_1k: 50,   // mL water per 1.000 tokens
  basis: "pessimistisch (bovengrens) — werkelijke impact kan nog hoger zijn",
};

export function estimateFootprint(tokens) {
  const k = (tokens || 0) / 1000;
  return {
    energyWh: k * FOOTPRINT.energyWh_per_1k,
    carbonG: k * FOOTPRINT.carbonG_per_1k,
    waterMl: k * FOOTPRINT.waterMl_per_1k,
  };
}

// Leesbare eenheden
export const fmtCO2 = (g) => (g >= 1000 ? (g / 1000).toFixed(2) + " kg" : g.toFixed(1) + " g");
export const fmtWh = (wh) => (wh >= 1000 ? (wh / 1000).toFixed(2) + " kWh" : wh.toFixed(0) + " Wh");
export const fmtWater = (ml) => (ml >= 1000 ? (ml / 1000).toFixed(1) + " L" : ml.toFixed(0) + " mL");
