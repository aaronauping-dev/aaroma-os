#!/usr/bin/env node

/**
 * Security & Privacy Analyzer — Protection Audit Tool
 *
 * The privacy/security counterpart to the Organization Analyzer.
 * Scans your system and gives plain-language advice on:
 * - Secrets & API key exposure (.env safety, file permissions)
 * - Network exposure (who can reach your dashboard)
 * - Backups (is your personal data safe if your Mac dies?)
 * - Sensitive personal data (health, identity, conversations)
 * - Git/leak risk (.gitignore present before any git init)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const homeDir = process.env.HOME || process.env.USERPROFILE;
const baseDir = path.join(homeDir, 'Desktop', 'Aaron-System');
const biblioDir = path.join(baseDir, '01-DATA');
const evolDir = path.join(baseDir, '03-ENGINE');

console.log('🔒 Starting Security & Privacy Audit...\n');

const audit = {
  timestamp: new Date().toISOString(),
  scores: {
    secrets: 0,
    privacy: 0,
    backups: 0,
    network: 0
  },
  secretsIssues: [],
  networkIssues: [],
  backupIssues: [],
  privacyInventory: [],
  recommendations: [],
  detailedReport: {}
};

function listFiles(dir, extensions = null, skipDirs = new Set(['node_modules', '_archive'])) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFiles(fullPath, extensions, skipDirs));
    } else if (!extensions || extensions.some(ext => entry.name.endsWith(ext))) {
      out.push(fullPath);
    }
  }
  return out;
}

// Convert a file's mode to a human-readable permission string + "world readable" flag
function permInfo(filePath) {
  const stat = fs.statSync(filePath);
  const mode = stat.mode & 0o777;
  const octal = mode.toString(8).padStart(3, '0');
  const groupReadable = (mode & 0o040) !== 0;
  const worldReadable = (mode & 0o004) !== 0;
  return { octal, groupReadable, worldReadable, exposed: groupReadable || worldReadable };
}

// ============================================
// 1. SECRETS & API KEY EXPOSURE
// ============================================

function checkSecrets() {
  console.log('🔑 Checking secrets & API keys...');

  const envFiles = listFiles(evolDir, ['.env'])
    .concat(fs.existsSync(path.join(baseDir, '.env')) ? [path.join(baseDir, '.env')] : []);

  // 1a. .env file permissions (should be 600 — owner only)
  for (const envFile of envFiles) {
    const info = permInfo(envFile);
    if (info.exposed) {
      audit.secretsIssues.push({
        type: 'env-permissions',
        file: path.relative(baseDir, envFile),
        detail: `Permissions are ${info.octal} — readable by ${info.worldReadable ? 'everyone on this Mac' : 'your user group'}.`,
        severity: 'warning',
        fix: `Run: chmod 600 "${envFile}"`
      });
      console.log(`  ⚠️  OPEN PERMISSIONS: ${path.relative(baseDir, envFile)} (${info.octal})`);
    }
  }

  // 1b. The SAME key duplicated across multiple .env files = real sprawl.
  // Different keys in different files is fine (just separate credentials).
  if (envFiles.length > 1) {
    const keyLocations = {}; // key -> [files]
    for (const envFile of envFiles) {
      const content = fs.readFileSync(envFile, 'utf8');
      for (const match of content.matchAll(/^\s*([A-Z0-9_]+)\s*=/gm)) {
        const key = match[1];
        (keyLocations[key] = keyLocations[key] || []).push(path.relative(baseDir, envFile));
      }
    }
    const duplicatedKeys = Object.entries(keyLocations).filter(([, files]) => files.length > 1);
    if (duplicatedKeys.length > 0) {
      audit.secretsIssues.push({
        type: 'env-sprawl',
        detail: `The same key(s) appear in multiple .env files: ${duplicatedKeys.map(([k]) => k).join(', ')}. Duplicated keys can drift out of sync and leak from more places.`,
        locations: [...new Set(duplicatedKeys.flatMap(([, files]) => files))],
        severity: 'warning',
        fix: 'Keep each key in ONE .env file only.'
      });
      console.log(`  ⚠️  DUPLICATED KEYS: ${duplicatedKeys.map(([k]) => k).join(', ')}`);
    }
  }

  // 1c. Hardcoded secrets in source code (not in .env)
  const codeFiles = listFiles(path.join(evolDir, '01-engine'), ['.js'])
    .filter(f => path.basename(f) !== 'security-analyzer.js');
  const secretPattern = /(sk-ant-[a-zA-Z0-9-]{8,}|AIza[a-zA-Z0-9-]{8,}|['"][0-9]{8,}:[A-Za-z0-9_-]{20,}['"])/;
  for (const file of codeFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (secretPattern.test(content)) {
      audit.secretsIssues.push({
        type: 'hardcoded-secret',
        file: path.relative(baseDir, file),
        detail: 'A value that looks like a real API key or bot token is written directly in the code.',
        severity: 'critical',
        fix: 'Move the key into .env and read it with process.env. Never hardcode keys.'
      });
      console.log(`  🔴 HARDCODED SECRET: ${path.relative(baseDir, file)}`);
    }
  }

  audit.detailedReport.secrets = {
    envFiles: envFiles.length,
    envFilesList: envFiles.map(f => path.relative(baseDir, f))
  };
}

// ============================================
// 2. GIT / LEAK RISK (.gitignore before git init)
// ============================================

function checkGitLeakRisk() {
  console.log('📂 Checking git leak risk...');

  const gitignorePath = path.join(baseDir, '.gitignore');
  const gitDir = path.join(baseDir, '.git');
  const hasGitignore = fs.existsSync(gitignorePath);
  const isGitRepo = fs.existsSync(gitDir);

  let gitignoreProtectsEnv = false;
  if (hasGitignore) {
    const content = fs.readFileSync(gitignorePath, 'utf8');
    gitignoreProtectsEnv = /(^|\n)\s*\*?\.env/.test(content);
  }

  if (!hasGitignore || !gitignoreProtectsEnv) {
    audit.secretsIssues.push({
      type: 'no-gitignore',
      detail: isGitRepo
        ? 'This is a git repo and .env is NOT ignored — your API keys can be committed and leaked.'
        : 'There is no .gitignore protecting .env. If you ever run "git init" here, your API keys could get committed.',
      severity: isGitRepo ? 'critical' : 'warning',
      fix: 'Create a .gitignore that ignores .env, *.env, and node_modules/ BEFORE using git here.'
    });
    console.log(`  ${isGitRepo ? '🔴' : '⚠️ '} GIT LEAK RISK: gitignore ${hasGitignore ? 'missing .env rule' : 'absent'}`);
  }

  audit.detailedReport.git = { hasGitignore, isGitRepo, gitignoreProtectsEnv };
}

// ============================================
// 3. NETWORK EXPOSURE (who can reach the dashboard)
// ============================================

function checkNetworkExposure() {
  console.log('🌐 Checking network exposure...');

  const serverPath = path.join(evolDir, '01-engine', 'dashboard-server.js');
  if (!fs.existsSync(serverPath)) {
    audit.detailedReport.network = { serverFound: false };
    return;
  }

  const content = fs.readFileSync(serverPath, 'utf8');

  // Does the server require any authentication?
  const hasAuth = /(req\.headers\.authorization|basicAuth|express-basic-auth|requireAuth|checkPassword|bearer)/i.test(content);

  // Does it bind to all interfaces (reachable from phone / whole WiFi)?
  const phoneAccess = /same WiFi|YOUR-MAC-IP|getMacIP|\$\{macIP\}/i.test(content);

  if (phoneAccess && !hasAuth) {
    audit.networkIssues.push({
      type: 'open-dashboard',
      detail: 'Your dashboard is reachable from any device on the same WiFi, and has NO password. Anyone on your network (cafe, coworking, guest WiFi) could open it and read your health, identity and conversations.',
      severity: 'critical',
      fix: 'Add a simple password (basic auth) to the dashboard server, OR only run it on localhost when not using your phone.'
    });
    console.log('  🔴 OPEN DASHBOARD: reachable on WiFi, no password');
  } else if (!hasAuth) {
    audit.networkIssues.push({
      type: 'no-auth',
      detail: 'The dashboard has no password. Fine on localhost only, risky if exposed.',
      severity: 'warning',
      fix: 'Add basic auth before exposing the dashboard beyond your own Mac.'
    });
    console.log('  ⚠️  NO AUTH on dashboard');
  }

  audit.detailedReport.network = { serverFound: true, hasAuth, phoneAccess };
}

// ============================================
// 4. BACKUPS (is your data safe if the Mac dies?)
// ============================================

function checkBackups() {
  console.log('💾 Checking backups...');

  const backupDir = path.join(evolDir, '02-backup');
  let backupFiles = [];
  if (fs.existsSync(backupDir)) {
    backupFiles = listFiles(backupDir);
  }

  // Find newest backup file age
  let newestBackupMs = null;
  for (const f of backupFiles) {
    const mtime = fs.statSync(f).mtimeMs;
    if (newestBackupMs === null || mtime > newestBackupMs) newestBackupMs = mtime;
  }

  const now = Date.now();
  const daysOld = newestBackupMs ? Math.floor((now - newestBackupMs) / (1000 * 60 * 60 * 24)) : null;

  if (backupFiles.length === 0) {
    audit.backupIssues.push({
      type: 'no-backup',
      detail: 'Your backup folder (03-ENGINE/02-backup) is empty. If your Mac is lost, stolen or wiped, your identity, health logs and conversations are gone.',
      severity: 'critical',
      fix: 'Set up a daily backup of 01-DATA/data into 02-backup (and ideally an off-Mac copy like iCloud or an external drive).'
    });
    console.log('  🔴 NO BACKUPS found');
  } else if (daysOld !== null && daysOld > 7) {
    audit.backupIssues.push({
      type: 'stale-backup',
      detail: `Your newest backup is ${daysOld} days old. Recent changes are not protected.`,
      severity: 'warning',
      fix: 'Run your backup more often — ideally daily.'
    });
    console.log(`  ⚠️  STALE BACKUP: ${daysOld} days old`);
  }

  audit.detailedReport.backups = {
    fileCount: backupFiles.length,
    newestDaysOld: daysOld
  };
}

// ============================================
// 5. SENSITIVE DATA INVENTORY (privacy awareness)
// ============================================

function checkPrivacyInventory() {
  console.log('🕵️  Building sensitive data inventory...');

  const sensitive = [
    { label: 'Identity / core profile', path: path.join(biblioDir, 'data/identity/core-profile.json'), kind: 'Who you are' },
    { label: 'Character & psychology', path: path.join(biblioDir, 'data/identity/character.json'), kind: 'Personality data' },
    { label: 'Private journal', path: path.join(biblioDir, 'data/identity/journal.json'), kind: 'Personal reflections' },
    { label: 'Health log', path: path.join(biblioDir, 'data/health-log.json'), kind: 'Health & body data' },
    { label: 'Conversations', path: path.join(biblioDir, 'data/conversations/conversation-history.json'), kind: 'Private chats' }
  ];

  for (const item of sensitive) {
    if (fs.existsSync(item.path)) {
      const info = permInfo(item.path);
      const sizeKB = Math.round(fs.statSync(item.path).size / 1024 * 10) / 10;
      audit.privacyInventory.push({
        label: item.label,
        kind: item.kind,
        file: path.relative(baseDir, item.path),
        sizeKB,
        worldReadable: info.worldReadable,
        encrypted: false // plaintext JSON
      });
      console.log(`  📄 ${item.label} (${sizeKB} KB)`);
    }
  }

  audit.detailedReport.privacy = {
    sensitiveFiles: audit.privacyInventory.length,
    allPlaintext: audit.privacyInventory.every(i => !i.encrypted)
  };
}

// ============================================
// 6. SCORE CALCULATION
// ============================================

function calculateScores() {
  console.log('📊 Calculating scores...');

  // Secrets score
  let secretsScore = 100;
  for (const issue of audit.secretsIssues) {
    secretsScore -= issue.severity === 'critical' ? 40 : 15;
  }
  audit.scores.secrets = Math.max(0, secretsScore);

  // Network score
  let networkScore = 100;
  for (const issue of audit.networkIssues) {
    networkScore -= issue.severity === 'critical' ? 50 : 20;
  }
  audit.scores.network = Math.max(0, networkScore);

  // Backups score
  let backupScore = 100;
  for (const issue of audit.backupIssues) {
    backupScore -= issue.severity === 'critical' ? 60 : 25;
  }
  audit.scores.backups = Math.max(0, backupScore);

  // Privacy score (awareness): full marks if you have few sensitive files exposed
  let privacyScore = 100;
  const exposedSensitive = audit.privacyInventory.filter(i => i.worldReadable).length;
  privacyScore -= exposedSensitive * 15;
  // Open dashboard also hurts privacy directly
  if (audit.networkIssues.some(i => i.type === 'open-dashboard')) privacyScore -= 30;
  audit.scores.privacy = Math.max(0, privacyScore);

  console.log(`  📈 Secrets=${audit.scores.secrets}% Network=${audit.scores.network}% Backups=${audit.scores.backups}% Privacy=${audit.scores.privacy}%\n`);
}

// ============================================
// 7. RECOMMENDATIONS
// ============================================

function generateRecommendations() {
  console.log('💡 Generating recommendations...');

  // Priority 1: critical network exposure
  const openDashboard = audit.networkIssues.find(i => i.type === 'open-dashboard');
  if (openDashboard) {
    audit.recommendations.push({
      priority: 1,
      title: 'Lock Down Your Dashboard',
      description: openDashboard.detail,
      action: openDashboard.fix,
      impact: 'Critical — keeps strangers on shared WiFi out of your personal data'
    });
  }

  // Priority 1: no backups
  const noBackup = audit.backupIssues.find(i => i.type === 'no-backup');
  if (noBackup) {
    audit.recommendations.push({
      priority: 1,
      title: 'Set Up Backups',
      description: noBackup.detail,
      action: noBackup.fix,
      impact: 'Critical — protects you from total data loss'
    });
  }

  // Priority 2: secrets
  for (const issue of audit.secretsIssues) {
    audit.recommendations.push({
      priority: issue.severity === 'critical' ? 1 : 2,
      title: issue.type === 'env-permissions' ? 'Tighten .env File Permissions'
        : issue.type === 'env-sprawl' ? 'Consolidate Your API Keys'
        : issue.type === 'no-gitignore' ? 'Add a .gitignore (Protect Your Keys)'
        : 'Remove Hardcoded Secret',
      description: issue.detail,
      action: issue.fix,
      impact: issue.severity === 'critical' ? 'Critical — prevents key leak' : 'Medium — reduces leak surface'
    });
  }

  // Priority 3: stale backup
  const staleBackup = audit.backupIssues.find(i => i.type === 'stale-backup');
  if (staleBackup) {
    audit.recommendations.push({
      priority: 3,
      title: 'Refresh Your Backup',
      description: staleBackup.detail,
      action: staleBackup.fix,
      impact: 'Medium — keeps recent changes safe'
    });
  }

  // Priority 4: privacy awareness (plaintext sensitive data)
  if (audit.detailedReport.privacy?.allPlaintext && audit.privacyInventory.length > 0) {
    audit.recommendations.push({
      priority: 4,
      title: 'Know What You Store',
      description: `You keep ${audit.privacyInventory.length} sensitive files (identity, health, journal, conversations) as plain text. That is fine on your own encrypted Mac, but never copy these to shared drives or email.`,
      action: 'Make sure macFileVault disk encryption is ON (System Settings → Privacy & Security → FileVault). Keep these files only inside Aaron-System.',
      impact: 'Medium — awareness prevents accidental exposure'
    });
  }

  // Sort by priority
  audit.recommendations.sort((a, b) => a.priority - b.priority);

  console.log(`  ✅ ${audit.recommendations.length} recommendations generated\n`);
}

// ============================================
// MAIN EXECUTION
// ============================================

console.log(`Base Directory: ${baseDir}\n`);

checkSecrets();
checkGitLeakRisk();
checkNetworkExposure();
checkBackups();
checkPrivacyInventory();
calculateScores();
generateRecommendations();

const reportPath = path.join(biblioDir, 'data/security-audit-report.json');
fs.writeFileSync(reportPath, JSON.stringify(audit, null, 2), 'utf8');

const totalIssues = audit.secretsIssues.length + audit.networkIssues.length + audit.backupIssues.length;

console.log('✅ SECURITY AUDIT COMPLETE\n');
console.log('📊 Summary:');
console.log(`   Secrets: ${audit.scores.secrets}%  Network: ${audit.scores.network}%  Backups: ${audit.scores.backups}%  Privacy: ${audit.scores.privacy}%`);
console.log(`   Issues Found: ${totalIssues}`);
console.log(`   Recommendations: ${audit.recommendations.length}`);
console.log(`\n📁 Report saved to: ${reportPath}`);
console.log('\nRun this tool periodically to track your protection over time.');
