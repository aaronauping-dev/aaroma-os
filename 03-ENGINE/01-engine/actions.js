/**
 * actions.js — Dunne client naar de geverifieerde Actions-API van de server.
 *
 * Alle schrijf-logica + verificatie leeft in de server (/api/actions/*).
 * Dit bestand stuurt alleen door, zodat de BOT en N8N exact dezelfde
 * geverifieerde acties gebruiken. Eén logica-plek, geen duplicaten.
 *
 * Elke actie geeft terug: { ok, verified, message, ... }
 * verified:true betekent: de verandering staat ÉCHT op schijf. Geen nep.
 */

import "dotenv/config";
import fetch from "node-fetch";
import { getRecommendations } from "./hardware-detector.js";

const PORT = process.env.PORT || 3000;
const API_URL = process.env.API_URL || `http://localhost:${PORT}`;
const DASH_USER = process.env.DASHBOARD_USER || "aaron";
const DASH_PASS = process.env.DASHBOARD_PASSWORD || "";
const AUTH = DASH_PASS
  ? { Authorization: "Basic " + Buffer.from(`${DASH_USER}:${DASH_PASS}`).toString("base64") }
  : {};

async function callAction(action, body) {
  try {
    const payload = { ...(body || {}), _agent: (body && body._agent) || "marvin" };
    const r = await fetch(`${API_URL}/api/actions/${action}`, {
      method: "POST",
      headers: { ...AUTH, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      timeout: 8000,
    });
    if (!r.ok) {
      return { ok: false, verified: false, action, error: `HTTP ${r.status}`, message: `Mislukt: server gaf HTTP ${r.status}. Niets opgeslagen.` };
    }
    return await r.json();
  } catch (e) {
    return { ok: false, verified: false, action, error: e.message, message: `Mislukt: ${e.message}. Niets opgeslagen.` };
  }
}

// Registry: tool-naam (zoals de bot hem kent) -> server-actie
export const ACTIONS = {
  log_editing_session: (i) => callAction("log-editing-session", i),
  log_health: (i) => callAction("log-health", i),
  log_points: (i) => callAction("log-points", i),
  set_focus: (i) => callAction("set-focus", i),
  capture: (i) => callAction("capture", i),
  add_task: (i) => callAction("add-task", i),
  update_biblioteca: () => callAction("update-biblioteca", {}),
  local_llm_recommender: () => getRecommendations(),
};

export async function runAction(name, input) {
  const fn = ACTIONS[name];
  if (!fn) {
    return { ok: false, verified: false, error: `Onbekende actie: ${name}`, message: "Die actie bestaat niet, dus er is niets opgeslagen." };
  }
  return await fn(input);
}

// Named exports (handig voor direct gebruik / tests)
export const logEditingSession = (i) => callAction("log-editing-session", i);
export const logHealth = (i) => callAction("log-health", i);
export const logPoints = (i) => callAction("log-points", i);
export const setFocus = (i) => callAction("set-focus", i);
export const capture = (i) => callAction("capture", i);
export const addTask = (i) => callAction("add-task", i);
export const updateBiblioteca = () => callAction("update-biblioteca", {});
export const localLLMRecommender = () => getRecommendations();
