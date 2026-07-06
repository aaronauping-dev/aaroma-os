/**
 * Sync HTML Dashboard Content to ICM Brain
 *
 * Legacy bridge for old HTML dashboard localStorage exports.
 *
 * Current Aaron-System truth lives in:
 * - 01-DATA/data
 * - 02-CONTEXT
 * - 10-Biblioteca
 *
 * This script is intentionally safe: if no old localStorage export exists,
 * it exits cleanly instead of failing the nightly LaunchAgent.
 *
 * Run: node sync-html-to-icm.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const homeDir = process.env.HOME || process.env.USERPROFILE;
const AARON_SYSTEM = path.join(homeDir, 'Desktop', 'Aaron-System');

const LOCALSTORAGE_EXPORT = path.join(AARON_SYSTEM, '01-DATA', 'backup-exports', 'localstorage-backup-latest.json');
const ICM_BRAIN = path.join(homeDir, '.aaroma_agent');
const TIMESTAMP = new Date().toISOString().split('T')[0];

// ============================================================================
// LOAD LOCALSTORAGE DATA
// ============================================================================

function loadLocalStorageExport() {
  try {
    const content = fs.readFileSync(LOCALSTORAGE_EXPORT, 'utf-8');
    return JSON.parse(content);
  } catch (e) {
    console.log('No legacy localStorage export found. Nothing to sync.');
    console.log(`Expected optional file: ${LOCALSTORAGE_EXPORT}`);
    console.log('Current Aaron-System uses 01-DATA, 02-CONTEXT and 10-Biblioteca instead.');
    process.exit(0);
  }
}

// ============================================================================
// CONVERSION: Extract data from localStorage JSON
// ============================================================================

function extractDashboardData(backup) {
  const data = {
    masterDashboard: null,
    biblioteca: null,
    manifest: null,
    identity: null,
    editingTracker: null,
  };

  backup.files = backup.files || {};

  // MASTER-DASHBOARD.html
  if (backup.files['MASTER-DASHBOARD.html']) {
    const storage = backup.files['MASTER-DASHBOARD.html'];
    try {
      const masterData = JSON.parse(storage.aaronMasterData || '{}');
      data.masterDashboard = masterData;
    } catch (e) {
      console.warn('⚠️  Could not parse MASTER-DASHBOARD data');
    }
  }

  // Aaron-Biblioteca.html
  if (backup.files['Aaron-Biblioteca.html']) {
    const storage = backup.files['Aaron-Biblioteca.html'];
    try {
      const bibData = JSON.parse(storage.aaronBibliotecaEditContent || '{}');
      data.biblioteca = bibData;
    } catch (e) {
      console.warn('⚠️  Could not parse Aaron-Biblioteca data');
    }
  }

  // aaron-manifest.html
  if (backup.files['aaron-manifest.html']) {
    const storage = backup.files['aaron-manifest.html'];
    try {
      const manifestData = JSON.parse(storage.manifestEditContent || '{}');
      data.manifest = manifestData;
    } catch (e) {
      console.warn('⚠️  Could not parse aaron-manifest data');
    }
  }

  // IDENTITY-DASHBOARD.html
  if (backup.files['IDENTITY-DASHBOARD.html']) {
    const storage = backup.files['IDENTITY-DASHBOARD.html'];
    try {
      const identityData = JSON.parse(storage.identityData || '{}');
      data.identity = identityData;
    } catch (e) {
      console.warn('⚠️  Could not parse IDENTITY-DASHBOARD data');
    }
  }

  // editing-journey-tracker.html
  if (backup.files['editing-journey-tracker.html']) {
    const storage = backup.files['editing-journey-tracker.html'];
    data.editingTracker = storage;
  }

  return data;
}

// ============================================================================
// WRITE TO ICM: Create markdown files
// ============================================================================

function writeMarkdownFile(filepath, content) {
  try {
    const dir = path.dirname(filepath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filepath, content, 'utf-8');
    return true;
  } catch (e) {
    console.error(`❌ Could not write ${filepath}: ${e.message}`);
    return false;
  }
}

function createDashboardMarkdown(data) {
  const timestamp = new Date().toLocaleString('nl-NL');

  let content = `# Aaron's Dashboard

**Synced from HTML dashboards**: ${timestamp}
**Last updated**: ${TIMESTAMP}

---

## Identity & Profile

`;

  if (data.masterDashboard) {
    const md = data.masterDashboard;
    if (md.identity) {
      content += `### About You\n\n`;
      if (md.identity.name) content += `- **Name**: ${md.identity.name}\n`;
      if (md.identity.profession) content += `- **Profession**: ${md.identity.profession}\n`;
      if (md.identity.location) content += `- **Location**: ${md.identity.location}\n`;
      if (md.identity.languages) content += `- **Languages**: ${md.identity.languages}\n`;
      content += `\n`;
    }

    if (md.values && Array.isArray(md.values)) {
      content += `## Core Values\n\n`;
      md.values.forEach(v => {
        const val = typeof v === 'string' ? v : v.name || v;
        const desc = typeof v === 'object' ? v.description : '';
        content += `### ${val}\n`;
        if (desc) content += `${desc}\n\n`;
      });
    }

    if (md.goals) {
      content += `## Goals & Vision\n\n`;
      if (md.goals.currentFocus) {
        content += `**Current Focus**: ${md.goals.currentFocus}\n\n`;
      }
      if (md.goals.vision) {
        content += `**Vision**: ${md.goals.vision}\n\n`;
      }
      if (md.goals.goals2026 && Array.isArray(md.goals.goals2026)) {
        content += `### 2026 Goals\n\n`;
        md.goals.goals2026.forEach(g => {
          content += `- ${g}\n`;
        });
        content += `\n`;
      }
    }

    if (md.learning && Array.isArray(md.learning)) {
      content += `## Learning Paths\n\n`;
      md.learning.forEach(l => {
        const path = typeof l === 'string' ? l : l.path || l.name || l;
        content += `- ${path}\n`;
      });
      content += `\n`;
    }

    if (md.knowledge && Array.isArray(md.knowledge)) {
      content += `## Knowledge Base\n\n`;
      md.knowledge.forEach(k => {
        const item = typeof k === 'string' ? k : k.title || k.name || k;
        content += `- ${item}\n`;
      });
      content += `\n`;
    }
  }

  if (data.manifest) {
    content += `## Personal Manifest\n\n`;
    if (data.manifest.why) content += `**Mijn Why**: ${data.manifest.why}\n\n`;
    if (data.manifest.dream) content += `**Mijn Droom**: ${data.manifest.dream}\n\n`;
    if (data.manifest.values) content += `**Mijn Waarden**: ${data.manifest.values}\n\n`;
  }

  if (data.identity) {
    content += `## Energy Patterns\n\n`;
    if (data.identity.energyGives) {
      content += `**What gives energy**: ${data.identity.energyGives}\n\n`;
    }
    if (data.identity.energyDrains) {
      content += `**What drains energy**: ${data.identity.energyDrains}\n\n`;
    }
  }

  if (data.biblioteca) {
    content += `## Knowledge Garden\n\n`;
    content += `See Aaron-Biblioteca.html for full knowledge garden.\n\n`;
  }

  content += `---\n\n**Note**: This file is auto-generated from HTML dashboards.\n`;
  content += `Edit your dashboards in the browser, then run sync-html-to-icm.js to update this file.\n`;

  return content;
}

// ============================================================================
// MAIN SYNC PROCESS
// ============================================================================

console.log('🔄 Syncing HTML dashboards to ICM brain...\n');

// 1. Load localStorage data
const backup = loadLocalStorageExport();
console.log(`✅ Loaded localStorage export (${Object.keys(backup.files || {}).length} files)`);

// 2. Extract data
const extracted = extractDashboardData(backup);
console.log(`✅ Extracted data from HTML files`);

// 3. Create markdown
const dashboardMarkdown = createDashboardMarkdown(extracted);
const dashboardPath = path.join(ICM_BRAIN, '00-identity', 'dashboard.md');

if (writeMarkdownFile(dashboardPath, dashboardMarkdown)) {
  console.log(`✅ Created: 00-identity/dashboard.md`);
} else {
  console.error(`❌ Failed to write dashboard.md`);
  process.exit(1);
}

// 4. Summary
console.log(`\n✅ Sync complete!`);
console.log(`   File: ${dashboardPath}`);
console.log(`   \n   Bot can now read your complete dashboard data from ICM brain.`);
console.log(`\n📝 Next: Restart your bot to load the updated ICM files.`);

console.log(`\n🔄 To keep this in sync:`);
console.log(`   1. Update your HTML dashboards (browser)`);
console.log(`   2. Run: node sync-html-to-icm.js`);
console.log(`   3. Restart the bot`);
