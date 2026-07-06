#!/usr/bin/env node

/**
 * Organization Analyzer — System Audit Tool
 *
 * Scans your entire 01-DATA & 03-ENGINE to report on:
 * - Duplicate files
 * - Missing links & cross-references
 * - Data completeness
 * - Folder structure health
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const homeDir = process.env.HOME || process.env.USERPROFILE;
const baseDir = path.join(homeDir, 'Desktop', 'Aaron-System');
const biblioDir = path.join(baseDir, '01-DATA');
const evolDir = path.join(baseDir, '03-ENGINE');
const externalBiblioDir = path.join(homeDir, 'Desktop', '01-DATA');

console.log('🔍 Starting Organization Audit...\n');

const audit = {
  timestamp: new Date().toISOString(),
  scores: {
    organization: 0,
    consistency: 0,
    completeness: 0,
    linkage: 0
  },
  duplicates: [],
  missingLinks: [],
  emptyFiles: [],
  scatteredData: [],
  pathDrift: [],
  localStoragePersistence: [],
  recommendations: [],
  detailedReport: {}
};

function listFiles(dir, extensions = null, skipDirs = new Set(['node_modules'])) {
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

// ============================================
// 1. DUPLICATE FILES DETECTION
// ============================================

function checkDuplicates() {
  console.log('📋 Checking for duplicates...');

  const filePairs = [
    {
      name: 'health-log.json',
      paths: [
        path.join(biblioDir, 'data/health-log.json'),
        path.join(evolDir, '03-archive/health-log.json')
      ]
    },
    {
      name: 'mantras.json',
      paths: [
        path.join(biblioDir, 'data/mantras.json'),
        path.join(evolDir, '03-archive/mantras.json')
      ]
    },
    {
      name: 'conversation-history.json',
      paths: [
        path.join(biblioDir, 'data/conversations/conversation-history.json'),
        path.join(evolDir, '03-archive/conversation-history.json')
      ]
    }
  ];

  for (const pair of filePairs) {
    const existing = pair.paths.filter(p => {
      try {
        return fs.existsSync(p);
      } catch {
        return false;
      }
    });

    if (existing.length > 1) {
      // Check if content is identical
      let identical = false;
      try {
        const contents = existing.map(p => fs.readFileSync(p, 'utf8'));
        identical = contents.every(c => c === contents[0]);
      } catch (e) {
        // Can't compare
      }

      audit.duplicates.push({
        file: pair.name,
        locations: existing,
        count: existing.length,
        identical: identical,
        severity: 'critical',
        fix: 'Keep 01-DATA version, delete from 03-archive'
      });

      console.log(`  🔴 DUPLICATE: ${pair.name} (${existing.length} copies)`);
    }
  }
}

// ============================================
// 2. EMPTY FILES DETECTION
// ============================================

function checkEmptyFiles() {
  console.log('📋 Checking for empty files...');

  const filesToCheck = [
    path.join(biblioDir, 'data/telegram-chat-id.json'),
    path.join(biblioDir, 'data/model-choice.json')
  ];

  for (const file of filesToCheck) {
    try {
      const stat = fs.statSync(file);
      if (stat.size === 0) {
        audit.emptyFiles.push({
          file: path.relative(baseDir, file),
          issue: 'File exists but is empty',
          severity: 'warning',
          fix: 'Populate with actual data'
        });
        console.log(`  ⚠️  EMPTY: ${path.basename(file)}`);
      }
    } catch (e) {
      // File doesn't exist
    }
  }
}

// ============================================
// 3. SCATTERED DATA DETECTION
// ============================================

function checkScatteredData() {
  console.log('📋 Checking for scattered data...');

  const scatterPoints = [
    // Identity Data is now CONSOLIDATED in 01-DATA/data/identity/ ONLY
    // No longer checking for scattered identity (we moved everything there)
    {
      name: 'Health Tracking',
      locations: [
        { path: path.join(biblioDir, 'data/health-log.json'), type: 'JSON' },
        { path: path.join(evolDir, '03-archive/health-log.json'), type: 'JSON' }
      ]
    },
    {
      name: 'Conversation History',
      locations: [
        { path: path.join(biblioDir, 'data/conversations/conversation-history.json'), type: 'JSON' },
        { path: path.join(evolDir, '03-archive/conversation-history.json'), type: 'JSON' }
      ]
    }
  ];

  for (const scatter of scatterPoints) {
    const existing = scatter.locations.filter(l => {
      try {
        return fs.existsSync(l.path);
      } catch {
        return false;
      }
    });

    if (existing.length > 1) {
      audit.scatteredData.push({
        dataType: scatter.name,
        locations: existing.map(l => ({
          path: path.relative(baseDir, l.path),
          type: l.type
        })),
        count: existing.length,
        severity: existing.length === 1 ? 'ok' : 'warning',
        fix: 'Consolidate to 01-DATA, reference from 03-ENGINE'
      });

      console.log(`  ⚠️  SCATTERED: ${scatter.name} (${existing.length} sources)`);
    }
  }
}

// ============================================
// 3.1 PATH DRIFT DETECTION
// ============================================

function checkPathDrift() {
  console.log('📋 Checking path drift...');

  if (fs.existsSync(externalBiblioDir)) {
    const files = listFiles(externalBiblioDir, ['.json', '.log', '.js']);
    audit.pathDrift.push({
      type: 'external-biblioteca',
      path: externalBiblioDir,
      fileCount: files.length,
      severity: 'critical',
      fix: 'Move needed files into Aaron-System/01-DATA, then archive or delete the external folder.'
    });
    console.log(`  🔴 EXTERNAL BIBLIOTECA: ${externalBiblioDir} (${files.length} files)`);
  }

  const engineFiles = listFiles(path.join(evolDir, '01-engine'), ['.js'])
    .filter(file => path.basename(file) !== 'organization-analyzer.js');
  const oldPathPattern = /Desktop[\/'",\s]+01-DATA|Desktop\/01-DATA/;

  for (const file of engineFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (oldPathPattern.test(content)) {
      audit.pathDrift.push({
        type: 'old-biblioteca-path',
        file: path.relative(baseDir, file),
        severity: 'critical',
        fix: 'Point active code to Desktop/Aaron-System/01-DATA only.'
      });
      console.log(`  🔴 OLD PATH: ${path.relative(baseDir, file)}`);
    }
  }

  audit.detailedReport.pathDrift = {
    issues: audit.pathDrift.length,
    externalBibliotecaExists: fs.existsSync(externalBiblioDir)
  };
}

// ============================================
// 3.2 LOCALSTORAGE PERSISTENCE DETECTION
// ============================================

function checkLocalStoragePersistence() {
  console.log('📋 Checking localStorage persistence...');

  const allowedCacheFiles = new Set([
    path.join(biblioDir, 'HTMLs', 'api-client.js')
  ]);
  const htmlFiles = listFiles(path.join(biblioDir, 'HTMLs'), ['.html', '.js']);
  const storagePattern = /localStorage\.setItem\(([^)]+)\)/g;
  const temporaryKeyPattern = /EditContent|backupHistory|biblioteca_|TEST_/;

  for (const file of htmlFiles) {
    if (allowedCacheFiles.has(file)) continue;

    const content = fs.readFileSync(file, 'utf8');
    const matches = [...content.matchAll(storagePattern)]
      .filter(match => !temporaryKeyPattern.test(match[1]));
    if (matches.length === 0) continue;

    audit.localStoragePersistence.push({
      file: path.relative(baseDir, file),
      operations: matches.length,
      severity: 'warning',
      fix: 'Use the API for persistent data; keep localStorage only as cache or draft UI state.'
    });
    console.log(`  ⚠️  LOCALSTORAGE: ${path.relative(baseDir, file)} (${matches.length} ops)`);
  }

  audit.detailedReport.localStoragePersistence = {
    files: audit.localStoragePersistence.length,
    operations: audit.localStoragePersistence.reduce((sum, item) => sum + item.operations, 0)
  };
}

// ============================================
// 3.5 IDENTITY CONSOLIDATION CHECK
// ============================================

function checkIdentityConsolidation() {
  console.log('📋 Checking identity consolidation...');

  const identityFiles = [
    path.join(biblioDir, 'data/identity/core-profile.json'),
    path.join(biblioDir, 'data/identity/character.json'),
    path.join(biblioDir, 'data/identity/journal.json')
  ];

  let allPresent = true;
  for (const file of identityFiles) {
    if (fs.existsSync(file)) {
      console.log(`  ✅ ${path.basename(file)}`);
    } else {
      console.log(`  ❌ MISSING: ${path.basename(file)}`);
      allPresent = false;
    }
  }

  // Check for old markdown files (should not exist)
  const oldIdentityFiles = [
    path.join(evolDir, '00-identity/aaron-core-profile.md'),
    path.join(evolDir, '00-identity/character.md'),
    path.join(evolDir, '00-identity/journal.md')
  ];

  for (const file of oldIdentityFiles) {
    if (fs.existsSync(file)) {
      console.log(`  🔴 FOUND OLD: ${path.relative(baseDir, file)} (should be deleted)`);
      allPresent = false;
    }
  }

  audit.detailedReport.identityConsolidation = {
    complete: allPresent,
    status: allPresent ? 'All identity data consolidated in 01-DATA/data/identity/' : 'Some issues found'
  };
}

// ============================================
// 4. DATA COMPLETENESS CHECK
// ============================================

function checkCompleteness() {
  console.log('📋 Checking data completeness...');

  const criticalFiles = [
    { file: 'biblioteca-data.json', path: path.join(biblioDir, 'biblioteca-data.json'), critical: true },
    { file: 'health-log.json', path: path.join(biblioDir, 'data/health-log.json'), critical: true },
    { file: 'accountability.json', path: path.join(biblioDir, 'data/accountability.json'), critical: false },
    { file: 'mantras.json', path: path.join(biblioDir, 'data/mantras.json'), critical: false },
    { file: 'conversation-history.json', path: path.join(biblioDir, 'data/conversations/conversation-history.json'), critical: false },
    { file: 'identity/core-profile.json', path: path.join(biblioDir, 'data/identity/core-profile.json'), critical: true },
    { file: 'identity/character.json', path: path.join(biblioDir, 'data/identity/character.json'), critical: true },
    { file: 'identity/journal.json', path: path.join(biblioDir, 'data/identity/journal.json'), critical: true }
  ];

  let score = 50;
  const present = [];
  const missing = [];

  for (const item of criticalFiles) {
    try {
      if (fs.existsSync(item.path)) {
        present.push(item.file);
        if (item.critical) score += 15;
        else score += 10;
      } else {
        missing.push(item.file);
      }
    } catch (e) {
      missing.push(item.file);
    }
  }

  audit.detailedReport.completeness = {
    score: Math.min(score, 100),
    present: present,
    missing: missing,
    completionPercent: Math.round((present.length / criticalFiles.length) * 100)
  };

  console.log(`  ✅ Found ${present.length}/${criticalFiles.length} files`);
}

// ============================================
// 5. STRUCTURE & LINKAGE CHECK
// ============================================

function checkStructure() {
  console.log('📋 Checking structure & linkage...');

  // Check if HTMLs can access data
  const htmlDir = path.join(biblioDir, 'HTMLs');
  const apiClientPath = path.join(htmlDir, 'api-client.js');
  const dashboardServerPath = path.join(evolDir, '01-engine', 'dashboard-server.js');

  try {
    const files = fs.readdirSync(htmlDir).filter(f => f.endsWith('.html'));
    audit.detailedReport.htmls = files.length;
    console.log(`  ✅ Found ${files.length} HTML dashboards`);
  } catch (e) {
    console.log(`  ⚠️  Could not read HTML directory`);
  }

  const apiClientExists = fs.existsSync(apiClientPath);
  const serverHasDataApi = fs.existsSync(dashboardServerPath)
    && fs.readFileSync(dashboardServerPath, 'utf8').includes('/api/data/all');
  audit.detailedReport.htmlsHaveAPI = apiClientExists && serverHasDataApi;
  audit.detailedReport.apiLayer = {
    apiClientExists,
    serverHasDataApi
  };

  // Check 03-ENGINE structure
  const expectedDirs = ['01-engine', '02-backup', '02-credentials', '03-archive', 'config', 'scripts'];
  const foundDirs = [];

  try {
    const dirs = fs.readdirSync(evolDir);
    for (const dir of expectedDirs) {
      if (dirs.includes(dir)) foundDirs.push(dir);
    }
  } catch (e) {
    // Can't read
  }

  audit.detailedReport.icmStructure = {
    expected: expectedDirs.length,
    found: foundDirs.length,
    complete: foundDirs.length === expectedDirs.length
  };

  console.log(`  ✅ ICM Structure: ${foundDirs.length}/${expectedDirs.length} directories`);
}

// ============================================
// 6. SCORE CALCULATION
// ============================================

function calculateScores() {
  console.log('📊 Calculating scores...');

  // Organization Score (100 - penalties for duplicates/scattered data)
  let orgScore = 100;
  orgScore -= audit.duplicates.length * 20;
  orgScore -= audit.scatteredData.length * 10;
  orgScore -= audit.pathDrift.length * 15;
  orgScore -= audit.localStoragePersistence.length * 5;
  orgScore -= audit.emptyFiles.length * 5;
  audit.scores.organization = Math.max(0, orgScore);

  // Consistency Score (no duplicates = high score)
  audit.scores.consistency = audit.duplicates.length === 0 && audit.pathDrift.length === 0 ? 100 : 50;

  // Completeness Score
  audit.scores.completeness = audit.detailedReport.completeness?.score || 50;

  // Linkage Score (how well are things connected)
  let linkageScore = 50;
  if (audit.detailedReport.htmlsHaveAPI) linkageScore += 30;
  if (audit.detailedReport.icmStructure.complete) linkageScore += 20;
  linkageScore -= audit.localStoragePersistence.length * 5;
  audit.scores.linkage = Math.min(100, linkageScore);

  console.log(`  📈 Scores: Org=${audit.scores.organization}% Cons=${audit.scores.consistency}% Comp=${audit.scores.completeness}% Link=${audit.scores.linkage}%\n`);
}

// ============================================
// 7. RECOMMENDATIONS
// ============================================

function generateRecommendations() {
  console.log('💡 Generating recommendations...');

  if (audit.duplicates.length > 0) {
    audit.recommendations.push({
      priority: 1,
      title: 'Eliminate Duplicate Files',
      description: `${audit.duplicates.length} file(s) exist in multiple locations causing sync issues.`,
      action: 'Keep 01-DATA copies, delete from 03-ENGINE/03-archive/',
      impact: 'Critical - Prevents data inconsistency',
      files: audit.duplicates.map(d => d.file)
    });
  }

  if (audit.scatteredData.length > 0) {
    audit.recommendations.push({
      priority: 2,
      title: 'Consolidate Scattered Data',
      description: `${audit.scatteredData.length} data source(s) are split across multiple formats/locations.`,
      action: 'Move all to 01-DATA, create references from 03-ENGINE',
      impact: 'High - Single source of truth',
      data: audit.scatteredData.map(s => s.dataType)
    });
  }

  if (audit.pathDrift.length > 0) {
    audit.recommendations.push({
      priority: 1,
      title: 'Remove Path Drift',
      description: `${audit.pathDrift.length} path issue(s) can make different tools read different 01-DATA folders.`,
      action: 'Use Desktop/Aaron-System/01-DATA as the only active 01-DATA. Archive the external Desktop/01-DATA after any needed import.',
      impact: 'Critical - Prevents split-brain data'
    });
  }

  if (audit.localStoragePersistence.length > 0) {
    audit.recommendations.push({
      priority: 2,
      title: 'Replace localStorage Persistence',
      description: `${audit.localStoragePersistence.length} dashboard file(s) still use localStorage as storage.`,
      action: 'Move persistent dashboard data behind /api/data endpoints; keep localStorage only for temporary cache or draft UI state.',
      impact: 'High - Prevents silent data loss',
      files: audit.localStoragePersistence.map(f => f.file)
    });
  }

  if (audit.emptyFiles.length > 0) {
    audit.recommendations.push({
      priority: 3,
      title: 'Populate Empty Files',
      description: `${audit.emptyFiles.length} file(s) exist but contain no data.`,
      action: `Fill with actual data from Telegram bot and system settings`,
      impact: 'Medium - Ensure full data capture',
      files: audit.emptyFiles.map(f => f.file)
    });
  }

  if (!audit.detailedReport.htmlsHaveAPI) {
    audit.recommendations.push({
      priority: 4,
      title: 'Create Central Data API',
      description: 'HTMLs directly read scattered files. Build unified API layer.',
      action: 'Create data-api.js that serves all 01-DATA data with caching',
      impact: 'High - Faster, more maintainable',
      estimatedTime: '30-45 min'
    });
  } else if (audit.localStoragePersistence.length > 0) {
    audit.recommendations.push({
      priority: 4,
      title: 'Finish API Adoption',
      description: 'The central API exists, but several dashboards still keep their own browser-state data.',
      action: 'Convert the active dashboards one by one to window.bibliotecaClient.get*() and API-backed save endpoints.',
      impact: 'High - Makes the existing API actually useful'
    });
  }

  if (!audit.detailedReport.icmStructure.complete) {
    audit.recommendations.push({
      priority: 5,
      title: 'Complete ICM Structure',
      description: `Missing ${audit.detailedReport.icmStructure.expected - audit.detailedReport.icmStructure.found} stage directory(ies).`,
      action: 'Verify all 6 ICM stages are present and linked',
      impact: 'Low - Structural completeness'
    });
  }

  console.log(`  ✅ ${audit.recommendations.length} recommendations generated\n`);
}

// ============================================
// MAIN EXECUTION
// ============================================

console.log(`Base Directory: ${baseDir}\n`);

checkDuplicates();
checkEmptyFiles();
checkIdentityConsolidation();
checkScatteredData();
checkPathDrift();
checkLocalStoragePersistence();
checkCompleteness();
checkStructure();
calculateScores();
generateRecommendations();

// Save report
const reportPath = path.join(biblioDir, 'data/organization-audit-report.json');
fs.writeFileSync(reportPath, JSON.stringify(audit, null, 2), 'utf8');

console.log('✅ AUDIT COMPLETE\n');
console.log('📊 Summary:');
console.log(`   Organization Score: ${audit.scores.organization}%`);
console.log(`   Issues Found: ${audit.duplicates.length + audit.scatteredData.length + audit.emptyFiles.length + audit.pathDrift.length + audit.localStoragePersistence.length}`);
console.log(`   Recommendations: ${audit.recommendations.length}`);
console.log(`\n📁 Report saved to: ${reportPath}`);
console.log('\nRun this tool periodically to track system health over time.');

// Also output JSON for CLI usage
console.log('\n--- JSON OUTPUT ---');
console.log(JSON.stringify(audit, null, 2));
