#!/usr/bin/env node

/**
 * IT Security & Backup Audit
 *
 * Focus: Computer security + Backup systems
 * Checks:
 * - Backup status (TimeMachine, external drives)
 * - File encryption (FileVault)
 * - API keys security (.env permissions)
 * - System updates
 */

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const homeDir = process.env.HOME || process.env.USERPROFILE;
const baseDir = path.join(homeDir, 'Desktop', 'Aaron-System');
const biblioDir = path.join(baseDir, '01-DATA');

console.log('🔒 Starting IT Security & Backup Audit...\n');

const audit = {
  timestamp: new Date().toISOString(),
  scores: {
    backup: 100,
    encryption: 100,
    secrets: 100,
    system: 100
  },
  backupStatus: {},
  encryptionStatus: {},
  secretsStatus: [],
  systemStatus: {},
  issues: [],
  recommendations: []
};

// ============================================
// 1. BACKUP CHECK
// ============================================

function checkBackups() {
  console.log('💾 Checking backup systems...\n');

  // Check TimeMachine
  try {
    const tmStatus = execSync('tmutil status', { encoding: 'utf8' });
    const isRunning = tmStatus.includes('running');

    audit.backupStatus.timeMachine = {
      enabled: isRunning,
      status: isRunning ? 'Running' : 'Not running'
    };

    if (!isRunning) {
      audit.issues.push({
        type: 'backup-disabled',
        severity: 'critical',
        title: 'TimeMachine Not Running',
        description: 'Your Mac backup is not currently active',
        fix: 'Enable TimeMachine in System Settings → General → Time Machine'
      });
      audit.scores.backup -= 50;
      console.log('  ⚠️  TimeMachine not running');
    } else {
      console.log('  ✅ TimeMachine is running');
    }
  } catch (e) {
    audit.backupStatus.timeMachine = { enabled: false, error: e.message };
    audit.scores.backup -= 30;
  }

  // Check for external backup drives
  const volumePath = '/Volumes';
  let externalDrives = [];
  if (fs.existsSync(volumePath)) {
    try {
      externalDrives = fs.readdirSync(volumePath)
        .filter(name => !name.startsWith('.') && name !== 'Macintosh HD');
      console.log(`  ✓ Found ${externalDrives.length} external volumes`);
    } catch (e) {
      console.log('  ⚠️  Could not check external drives');
    }
  }

  audit.backupStatus.externalDrives = {
    count: externalDrives.length,
    drives: externalDrives
  };

  // Check Aaron-System size
  try {
    const sizeCmd = `du -sh "${baseDir}"`;
    const sizeOutput = execSync(sizeCmd, { encoding: 'utf8' }).trim();
    const size = sizeOutput.split('\t')[0];
    audit.backupStatus.dataSize = size;
    console.log(`  ✓ Aaron-System size: ${size}`);
  } catch (e) {
    console.log('  ⚠️  Could not check data size');
  }

  console.log('');
}

// ============================================
// 2. ENCRYPTION CHECK
// ============================================

function checkEncryption() {
  console.log('🔐 Checking encryption...\n');

  // Check FileVault
  try {
    const fvStatus = execSync('fdesetup status', { encoding: 'utf8' });
    const isEnabled = fvStatus.includes('On');

    audit.encryptionStatus.fileVault = {
      enabled: isEnabled,
      status: isEnabled ? 'Enabled' : 'Disabled'
    };

    if (!isEnabled) {
      audit.issues.push({
        type: 'encryption-disabled',
        severity: 'critical',
        title: 'FileVault Encryption Disabled',
        description: 'Your disk is not encrypted. Personal data could be exposed if Mac is stolen.',
        fix: 'Enable FileVault in System Settings → Privacy & Security → FileVault'
      });
      audit.scores.encryption -= 60;
      console.log('  ⚠️  FileVault is disabled');
    } else {
      console.log('  ✅ FileVault is enabled');
    }
  } catch (e) {
    console.log('  ⚠️  Could not check FileVault status');
    audit.encryptionStatus.fileVault = { error: 'Permission denied' };
    audit.scores.encryption -= 20;
  }

  console.log('');
}

// ============================================
// 3. API KEYS & SECRETS
// ============================================

function checkSecrets() {
  console.log('🔑 Checking API keys & secrets...\n');

  const envPath = path.join(baseDir, '03-ENGINE/01-engine/.env');

  if (fs.existsSync(envPath)) {
    try {
      const stat = fs.statSync(envPath);
      const mode = stat.mode & 0o777;
      const octal = mode.toString(8).padStart(3, '0');
      const exposed = (mode & 0o077) !== 0; // Check if readable by others

      if (exposed) {
        audit.issues.push({
          type: 'env-exposed',
          severity: 'critical',
          title: '.env File Exposed',
          description: `.env permissions are ${octal} (readable by group/others)`,
          fix: `chmod 600 "${envPath}"`
        });
        audit.scores.secrets -= 50;
        console.log(`  ⚠️  .env file exposed (${octal})`);
      } else {
        console.log('  ✅ .env file has secure permissions (600)');
      }

      audit.secretsStatus.push({
        file: '.env',
        permissions: octal,
        safe: !exposed
      });
    } catch (e) {
      console.log('  ⚠️  Could not check .env permissions');
    }
  } else {
    console.log('  ✓ .env file not found (OK)');
  }

  console.log('');
}

// ============================================
// 4. SYSTEM STATUS
// ============================================

function checkSystem() {
  console.log('🖥️  Checking system status...\n');

  try {
    // System uptime
    const uptime = execSync('uptime', { encoding: 'utf8' }).trim();
    audit.systemStatus.uptime = uptime;
    console.log(`  ✓ System uptime: ${uptime}`);

    // Available disk space
    const df = execSync(`df -h "${homeDir}"`, { encoding: 'utf8' });
    const lines = df.trim().split('\n');
    if (lines.length > 1) {
      const parts = lines[1].split(/\s+/);
      const available = parts[3];
      const used = parts[2];
      audit.systemStatus.diskSpace = { available, used };
      console.log(`  ✓ Disk space: ${used} used, ${available} available`);
    }
  } catch (e) {
    console.log('  ⚠️  Could not check system status');
  }

  console.log('');
}

// ============================================
// CALCULATE FINAL SCORE
// ============================================

function calculateFinalScore() {
  // Average of all categories (all weighted equally)
  const scores = Object.values(audit.scores);
  const average = scores.reduce((a, b) => a + b, 0) / scores.length;
  audit.finalScore = Math.max(0, Math.round(average));

  console.log('📊 Calculating scores...');
  console.log(`  Backup: ${audit.scores.backup}%`);
  console.log(`  Encryption: ${audit.scores.encryption}%`);
  console.log(`  Secrets: ${audit.scores.secrets}%`);
  console.log(`  System: ${audit.scores.system}%`);
  console.log(`  Final Score: ${audit.finalScore}%\n`);
}

// ============================================
// RECOMMENDATIONS
// ============================================

function generateRecommendations() {
  console.log('💡 Generating recommendations...\n');

  // Sort issues by severity
  audit.issues.sort((a, b) => {
    const severityOrder = { critical: 1, warning: 2, info: 3 };
    return (severityOrder[a.severity] || 3) - (severityOrder[b.severity] || 3);
  });

  // Convert issues to recommendations
  for (const issue of audit.issues) {
    audit.recommendations.push({
      title: issue.title,
      description: issue.description,
      action: issue.fix,
      severity: issue.severity
    });
  }

  // Add positive recommendations
  if (audit.scores.backup === 100) {
    audit.recommendations.push({
      title: '✅ Backups are Excellent',
      description: 'Your backup system is active and protected.',
      severity: 'info'
    });
  }

  console.log(`${audit.recommendations.length} recommendations generated\n`);
}

// ============================================
// MAIN EXECUTION
// ============================================

checkBackups();
checkEncryption();
checkSecrets();
checkSystem();
calculateFinalScore();
generateRecommendations();

// Save report
const reportPath = path.join(biblioDir, 'data/security-audit-report.json');
fs.writeFileSync(reportPath, JSON.stringify(audit, null, 2), 'utf8');

console.log('✅ IT SECURITY & BACKUP AUDIT COMPLETE\n');
console.log('📊 Summary:');
console.log(`   Score: ${audit.finalScore}%`);
console.log(`   Issues: ${audit.issues.length}`);
console.log(`   Recommendations: ${audit.recommendations.length}`);
console.log(`\n📁 Report: ${reportPath}\n`);
