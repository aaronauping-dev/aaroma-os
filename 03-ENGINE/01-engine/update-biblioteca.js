/**
 * update-biblioteca.js
 *
 * Builds Aaron's sync-safe Obsidian Biblioteca:
 * a text-only mirror for reading, searching, checking and lightly editing context.
 *
 * Source: Aaron-System text/context files
 * Output: Aaron-System/10-Biblioteca
 */
import fs from "fs";
import path from "path";

const ROOT = path.join(process.env.HOME, "Desktop", "Aaron-System");
const OUT = path.join(ROOT, "10-Biblioteca");
const PRESERVE_IN_OUT = new Set([".obsidian", "00-Inbox"]);

const SOURCES = [
  { from: path.join(ROOT, "02-CONTEXT"), to: "01-Context" },
  { from: path.join(ROOT, "01-DATA", "data"), to: "02-Data" },
  { from: path.join(ROOT, "04-DOCUMENTATION"), to: "03-System-documentatie" },
  { from: path.join(ROOT, "COMMANDS"), to: "04-Commands" },
];

const TEXT_EXTENSIONS = new Set([
  ".md",
  ".txt",
  ".json",
  ".csv",
  ".command",
]);

const SKIP_DIRS = new Set([
  ".obsidian",
  ".git",
  "node_modules",
  "archive",
  "02-backup",
  "BACKUPS_2026-06-05",
]);

function prepareOutDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (PRESERVE_IN_OUT.has(entry.name)) continue;
    fs.rmSync(path.join(dir, entry.name), { recursive: true, force: true });
  }
  fs.mkdirSync(path.join(dir, "00-Inbox"), { recursive: true });
  const inboxReadme = path.join(dir, "00-Inbox", "README.md");
  if (!fs.existsSync(inboxReadme)) {
    fs.writeFileSync(
      inboxReadme,
      "# 00-Inbox\n\nSchrijf hier snelle notities of correcties vanuit Obsidian mobiel.\n\nDeze map wordt NIET overschreven door de automatische Biblioteca-update.\n"
    );
  }
}

function isTextFile(file) {
  return TEXT_EXTENSIONS.has(path.extname(file)) || path.basename(file) === "START.command";
}

function shouldSkipDir(name) {
  return SKIP_DIRS.has(name);
}

function copyTextFiles(sourceRoot, targetRoot, current = sourceRoot) {
  if (!fs.existsSync(current)) return 0;

  let count = 0;
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    if (entry.name.startsWith(".DS_Store")) continue;

    const sourcePath = path.join(current, entry.name);
    const rel = path.relative(sourceRoot, sourcePath);
    const targetPath = path.join(targetRoot, rel);

    if (entry.isDirectory()) {
      if (shouldSkipDir(entry.name)) continue;
      count += copyTextFiles(sourceRoot, targetRoot, sourcePath);
      continue;
    }

    if (!entry.isFile() || !isTextFile(entry.name)) continue;

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.copyFileSync(sourcePath, targetPath);
    count++;
  }
  return count;
}

function writeStartFile(summary) {
  const text = `# Start hier - Aaron Biblioteca

Dit is de sync-veilige Biblioteca van Aaron.

Doel: makkelijk zoeken, lezen en controleren wat Aaron heeft gezegd, gedacht, gebouwd en vastgelegd.

Deze map is bedoeld voor Obsidian Sync. Hij bevat alleen tekstbestanden:
- Markdown
- TXT
- JSON
- CSV
- command-bestanden als tekst

Niet hierin:
- videos
- foto's
- bonnetjes
- PDF's
- spreadsheets
- node_modules
- backups

## Waar kijk ik?

- \`01-Context/\` - wie Aaron is, Aaroma, content, tech, research, money, portfolio, projecten
- \`02-Data/\` - gestructureerde data die de bot gebruikt
- \`03-System-documentatie/\` - uitleg over hoe het systeem werkt
- \`04-Commands/\` - command-bestanden als tekst

## Belangrijk

De echte machinekamer blijft:
\`~/Aaron-System\`

Deze Biblioteca is de leesbare, syncbare laag voor Aaron.

Laatste update: ${new Date().toLocaleString("nl-NL")}

## Update-overzicht

${summary}
`;
  fs.writeFileSync(path.join(OUT, "START-HIER.md"), text);
}

function main() {
  prepareOutDir(OUT);

  const lines = [];
  let total = 0;

  for (const source of SOURCES) {
    const target = path.join(OUT, source.to);
    const count = copyTextFiles(source.from, target);
    total += count;
    lines.push(`- ${source.to}: ${count} tekstbestanden`);
  }

  writeStartFile(lines.join("\n"));

  console.log(`✓ Biblioteca bijgewerkt: ${total} tekstbestanden`);
  console.log(`  → ${OUT}`);
}

main();
