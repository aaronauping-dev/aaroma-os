#!/usr/bin/env node
// Toont welke Claude-modellen jouw account echt mag gebruiken.
// Run: cd ~/Aaron-System/03-ENGINE && node list-models.js
import "dotenv/config";

const key = process.env.ANTHROPIC_API_KEY;
if (!key) {
  console.error("Geen ANTHROPIC_API_KEY gevonden in .env");
  process.exit(1);
}

try {
  const res = await fetch("https://api.anthropic.com/v1/models?limit=100", {
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
  });
  const data = await res.json();
  if (data && Array.isArray(data.data)) {
    console.log("\nBeschikbare modellen in jouw account:\n");
    for (const m of data.data) console.log("  " + m.id);
    console.log("\nKopieer deze lijst en stuur 'm naar Claude.\n");
  } else {
    console.log("Onverwacht antwoord:\n", JSON.stringify(data, null, 2));
  }
} catch (e) {
  console.error("Kon de lijst niet ophalen:", e.message);
}
