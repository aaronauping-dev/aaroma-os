/**
 * ICM multi-agent pijplijn.
 *
 *   bericht → dispatcher (Haiku, kiest specialisten)
 *           → relevante specialisten draaien (1-3)
 *           → formatter voegt samen tot één antwoord (alleen bij >1)
 *
 * Kostenslim: meestal 1-2 specialisten. Bij 1 specialist slaan we de formatter over.
 */
import fs from "fs";
import path from "path";

const homeDir = process.env.HOME || process.env.USERPROFILE;
const ICM = path.join(homeDir, "Desktop", "Aaron-System", "02-CONTEXT");
const readICM = (rel) => { try { return fs.readFileSync(path.join(ICM, rel), "utf-8"); } catch { return ""; } };

// De specialisten en waar hun prompt staat
const SPECIALISTS = {
  accountability: { label: "Accountability Coach", prompt: "01-aaron/07-system-agents/coach.md" },
  philosopher: { label: "Philosopher", prompt: "01-aaron/07-system-agents/philosopher.md" },
  creative: { label: "Creative Partner", prompt: "01-aaron/07-system-agents/creative-partner.md" },
  strategic: { label: "Strategic Partner", prompt: "01-aaron/07-system-agents/strategic-partner.md" },
};

/**
 * @param userMessage   wat Aaron schreef
 * @param baseContext   het ICM-systeemprompt (wie Aaron is, etc.)
 * @param history       laatste berichten [{role, content}]
 * @param systemNote    optionele extra context (bijv. verdiende punten)
 * @param call          async (modelId, system, messages, maxTokens) => text
 * @param haikuId       goedkoop model voor routing
 * @param chosenModelId model voor de inhoud (Aarons keuze)
 * @param log           optionele logger(stage, info)
 * @returns { reply, agents }
 */
export async function runPipeline({ userMessage, baseContext, history = [], systemNote = "", call, haikuId, chosenModelId, log = () => {} }) {
  // --- Stage 01: Dispatcher (Haiku) ---
  const dispatchSystem =
    "Je bent de router van Aarons Second Brain. Kies welke specialisten relevant zijn voor zijn bericht.\n" +
    "Opties: accountability (self-care/lichaam/slaap/beweging), philosopher (betekenis/visie/systemen/diepe vragen), " +
    "creative (muziek/foto/video/maken), strategic (prioriteiten/planning/business/geld/keuzes).\n" +
    "Kies ALLEEN wat echt past — meestal 1, soms 2. Antwoord met PURE JSON: {\"agents\":[\"...\"]}. Geen uitleg.";
  let agents = [];
  try {
    const raw = await call(haikuId, dispatchSystem, [{ role: "user", content: userMessage }], 60);
    const m = raw.match(/\{[\s\S]*\}/);
    if (m) agents = (JSON.parse(m[0]).agents || []).filter((a) => SPECIALISTS[a]);
  } catch (e) {
    log("dispatcher", "fout: " + e.message);
  }
  if (agents.length === 0) agents = ["strategic"]; // veilige default: een grounded, praktische reactie
  agents = agents.slice(0, 3);
  log("dispatcher", "→ " + agents.join(", "));

  // --- Stage 02-05: specialisten draaien ---
  const histWindow = history.slice(-6);
  const contributions = [];
  for (const a of agents) {
    const spec = SPECIALISTS[a];
    const specPrompt = readICM(spec.prompt);
    const system =
      baseContext +
      (systemNote ? `\n\n# Live notitie\n${systemNote}` : "") +
      `\n\n# JOUW ROL NU: ${spec.label}\n${specPrompt}\n\nGeef alleen JOUW bijdrage, kort.`;
    try {
      const text = await call(chosenModelId, system, [...histWindow, { role: "user", content: userMessage }], 350);
      if (text && text.trim()) contributions.push({ agent: a, label: spec.label, text: text.trim() });
    } catch (e) {
      log(a, "fout: " + e.message);
    }
  }

  if (contributions.length === 0) {
    return { reply: "Sorry, ik kwam er even niet uit. Probeer het nog eens?", agents };
  }
  // Eén specialist → direct gebruiken (geen extra formatter-call = goedkoper)
  if (contributions.length === 1) {
    return { reply: contributions[0].text, agents };
  }

  // --- Stage 06: Formatter (alleen bij meerdere) ---
  const formatterPrompt = readICM("01-aaron/07-system-agents/combine.md");
  const merged =
    `Aaron zei: "${userMessage}"\n\nBijdragen van je specialisten:\n` +
    contributions.map((c) => `- [${c.label}]: ${c.text}`).join("\n") +
    `\n\nVoeg samen tot één warm, kort Telegram-bericht.`;
  try {
    const reply = await call(chosenModelId, formatterPrompt, [{ role: "user", content: merged }], 350);
    return { reply: reply.trim() || contributions.map((c) => c.text).join("\n\n"), agents };
  } catch (e) {
    log("formatter", "fout: " + e.message);
    return { reply: contributions.map((c) => c.text).join("\n\n"), agents };
  }
}
