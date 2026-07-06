/**
 * Helpers for keeping API keys and bot tokens out of terminal output and logs.
 */

export function maskSecrets(value) {
  let text = String(value || "");

  const knownSecrets = [
    process.env.TELEGRAM_BOT_TOKEN,
    process.env.ANTHROPIC_API_KEY,
    process.env.OPENAI_API_KEY,
    process.env.GMAIL_APP_PASSWORD,
  ].filter(Boolean);

  for (const secret of knownSecrets) {
    text = text.split(secret).join("[hidden]");
  }

  text = text.replace(/bot\d+:[A-Za-z0-9_-]+/g, "bot[hidden]");
  text = text.replace(/sk-[A-Za-z0-9_-]{12,}/g, "sk-[hidden]");

  return text;
}

export function errorMessage(error) {
  return maskSecrets(error?.message || error);
}
