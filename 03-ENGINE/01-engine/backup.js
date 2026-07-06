#!/usr/bin/env node

/**
 * Backup Tool — protects your personal data.
 *
 * Copies everything in 01-DATA/data into 03-ENGINE/02-backup,
 * inside a dated folder. Keeps the last 14 backups, deletes older ones.
 *
 * Run manually:  node backup.js
 * (START.command also runs this automatically.)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const homeDir = process.env.HOME || process.env.USERPROFILE;
const baseDir = path.join(homeDir, 'Desktop', 'Aaron-System');
const dataDir = path.join(baseDir, '01-DATA', 'data');
const bibliotecaData = path.join(baseDir, '01-DATA', 'biblioteca-data.json');
const backupRoot = path.join(baseDir, '03-ENGINE', '02-backup');
const KEEP = 14;

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

// Dated folder name: backup-YYYY-MM-DD_HH-MM-SS
const now = new Date();
const stamp = now.toISOString().replace(/:/g, '-').replace(/\..+/, '').replace('T', '_');
const targetDir = path.join(backupRoot, `backup-${stamp}`);

console.log('💾 Starting backup...');

if (!fs.existsSync(dataDir)) {
  console.error(`❌ Data directory not found: ${dataDir}`);
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });

// Copy data folder
copyRecursive(dataDir, path.join(targetDir, 'data'));

// Copy the main biblioteca-data.json too
if (fs.existsSync(bibliotecaData)) {
  fs.copyFileSync(bibliotecaData, path.join(targetDir, 'biblioteca-data.json'));
}

console.log(`✅ Backup saved: ${path.relative(baseDir, targetDir)}`);

// Rotate: keep only the newest KEEP backups
const backups = fs.readdirSync(backupRoot)
  .filter(name => name.startsWith('backup-'))
  .sort()
  .reverse();

if (backups.length > KEEP) {
  const toDelete = backups.slice(KEEP);
  for (const old of toDelete) {
    fs.rmSync(path.join(backupRoot, old), { recursive: true, force: true });
    console.log(`🗑️  Removed old backup: ${old}`);
  }
}

console.log(`📦 ${Math.min(backups.length, KEEP)} backups kept (max ${KEEP}).`);
