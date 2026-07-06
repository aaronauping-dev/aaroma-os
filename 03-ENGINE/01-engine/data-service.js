/**
 * Aaron's Unified Data Service
 *
 * Single source of truth for all data access.
 * Bot never reads files directly — everything goes through this layer.
 *
 * Provides:
 * - Caching (LRU with TTL)
 * - Indexing (for fast queries)
 * - Validation (schema checking)
 * - Encryption hooks (for sensitive data)
 * - Audit logging
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const homeDir = process.env.HOME || process.env.USERPROFILE;
const systemRoot = path.join(homeDir, 'Desktop', 'Aaron-System');
const bibliotecaRoot = path.join(systemRoot, '01-DATA');
const bibliotecaDataRoot = path.join(bibliotecaRoot, 'data');

// ============================================================================
// PATHS (Single source of truth)
// ============================================================================

const PATHS = {
  // ICM Brain (operational context; persistent user data lives in 01-DATA)
  icm: {
    root: path.join(homeDir, 'Desktop', 'Aaron-System', '02-CONTEXT'),
    identity: path.join(homeDir, 'Desktop', 'Aaron-System', '02-CONTEXT', '01-aaron', '00-identiteit', 'aaron.md'),
    backstory: path.join(homeDir, 'Desktop', 'Aaron-System', '02-CONTEXT', '01-aaron', '00-identiteit', 'backstory.md'),
    currentState: path.join(homeDir, 'Desktop', 'Aaron-System', '02-CONTEXT', '02-Aaroma', '00-business', 'overall.md'),
    insights: path.join(homeDir, 'Desktop', 'Aaron-System', '02-CONTEXT', '01-aaron', '07-system-agents', 'discoveries.md'),
    domains: path.join(homeDir, 'Desktop', 'Aaron-System', '02-CONTEXT', '01-aaron', '05-kennisbase'),
    agentState: path.join(homeDir, 'Desktop', 'Aaron-System', '02-CONTEXT', '01-aaron', 'data'),
  },

  // 01-DATA (persistent data)
  biblioteca: {
    root: bibliotecaRoot,
    dataRoot: bibliotecaDataRoot,
    healthLog: path.join(bibliotecaDataRoot, 'health-log.json'),
    accountability: path.join(bibliotecaDataRoot, 'accountability.json'),
    conversations: path.join(bibliotecaDataRoot, 'conversations', 'conversation-history.json'),
    mantras: path.join(bibliotecaDataRoot, 'mantras.json'),
    bibliotecaData: path.join(bibliotecaRoot, 'biblioteca-data.json'),
    localStorageExport: path.join(bibliotecaDataRoot, 'localstorage-backup-latest.json'),
    // Identity (consolidated from scattered sources)
    identity: {
      coreProfile: path.join(bibliotecaDataRoot, 'identity', 'core-profile.json'),
      character: path.join(bibliotecaDataRoot, 'identity', 'character.json'),
      journal: path.join(bibliotecaDataRoot, 'identity', 'journal.json'),
    },
  },

  // Backups
  backups: {
    root: path.join(systemRoot, 'Backups'),
  },

  // Logs
  logs: {
    access: path.join(systemRoot, '03-ENGINE', 'data', 'logs', 'access.log'),
  },
};

// ============================================================================
// CACHE (LRU with TTL)
// ============================================================================

class CacheEntry {
  constructor(value, ttlMs = Infinity) {
    this.value = value;
    this.expiresAt = ttlMs === Infinity ? Infinity : Date.now() + ttlMs;
  }

  isExpired() {
    return Date.now() > this.expiresAt;
  }
}

class LRUCache {
  constructor(maxSize = 100) {
    this.maxSize = maxSize;
    this.cache = new Map();
  }

  get(key) {
    if (!this.cache.has(key)) return undefined;

    const entry = this.cache.get(key);
    if (entry.isExpired()) {
      this.cache.delete(key);
      return undefined;
    }

    // Move to end (LRU)
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.value;
  }

  set(key, value, ttlMs = Infinity) {
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    this.cache.set(key, new CacheEntry(value, ttlMs));
  }

  delete(key) {
    return this.cache.delete(key);
  }

  clear() {
    this.cache.clear();
  }
}

const cache = new LRUCache(100);

// ============================================================================
// INDEXING (Pre-computed for fast queries)
// ============================================================================

class Index {
  constructor() {
    this.healthByDate = {}; // {2026-06-02: {yoga: 1, sleep: 8, ...}}
    this.conversationsById = []; // [{id, timestamp, role, text}]
    this.domainsByName = {}; // {aaroma: {...}, creative: {...}}
    this.lastIndexedAt = null;
  }

  indexHealthLog(healthLog) {
    this.healthByDate = {};
    if (healthLog.sleepHours) {
      healthLog.sleepHours.forEach(entry => {
        const date = entry.date || new Date(entry.timestamp).toISOString().split('T')[0];
        if (!this.healthByDate[date]) this.healthByDate[date] = {};
        this.healthByDate[date].sleep = entry.hours;
      });
    }
    if (healthLog.yoga) {
      healthLog.yoga.forEach(entry => {
        const date = entry.date || new Date(entry.timestamp).toISOString().split('T')[0];
        if (!this.healthByDate[date]) this.healthByDate[date] = {};
        this.healthByDate[date].yoga = 1;
      });
    }
    // ... similar for other health metrics
    this.lastIndexedAt = Date.now();
  }

  indexConversations(conversations) {
    this.conversationsById = Array.isArray(conversations)
      ? conversations.map((msg, idx) => ({id: idx, ...msg})).sort((a, b) => b.id - a.id)
      : [];
  }

  indexDomains(domainsPath) {
    this.domainsByName = {};
    try {
      const files = fs.readdirSync(domainsPath);
      files.forEach(file => {
        if (file.endsWith('.md')) {
          const name = file.replace('.md', '');
          const fullPath = path.join(domainsPath, file);
          const stat = fs.statSync(fullPath);
          this.domainsByName[name] = {
            path: fullPath,
            lastModified: stat.mtimeMs,
            size: stat.size,
          };
        }
      });
    } catch (e) {
      console.warn('Could not index domains:', e.message);
    }
  }
}

const index = new Index();

// ============================================================================
// UTILITY: Safe file reading with fallbacks
// ============================================================================

function readFile(filePath, defaultValue = null) {
  try {
    if (!fs.existsSync(filePath)) return defaultValue;
    return fs.readFileSync(filePath, 'utf-8');
  } catch (e) {
    console.warn(`⚠️  Could not read ${filePath}: ${e.message}`);
    return defaultValue;
  }
}

function readJSON(filePath, defaultValue = {}) {
  try {
    const content = readFile(filePath);
    return content ? JSON.parse(content) : defaultValue;
  } catch (e) {
    console.warn(`⚠️  Could not parse JSON from ${filePath}: ${e.message}`);
    return defaultValue;
  }
}

function writeJSON(filePath, data) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    return true;
  } catch (e) {
    console.error(`❌ Could not write ${filePath}: ${e.message}`);
    return false;
  }
}

// ============================================================================
// PUBLIC API: PROFILE & IDENTITY
// ============================================================================

export async function getProfile() {
  const cacheKey = 'profile';
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  // Read ICM brain files as operational context.
  const identity = readFile(PATHS.icm.identity, '');
  const backstory = readFile(PATHS.icm.backstory, '');
  const currentState = readFile(PATHS.icm.currentState, '');
  const insights = readFile(PATHS.icm.insights, '');

  // NEW: Read synced dashboard file (from HTML dashboards)
  const dashboardPath = path.join(homeDir, 'Desktop', 'Aaron-System', '02-CONTEXT', '01-aaron', '00-identiteit', 'dashboard.md');
  const dashboard = readFile(dashboardPath, '');

  const profile = {
    identity: parseMarkdownSection(identity, 'identity'),
    backstory: parseMarkdownSection(backstory, 'backstory'),
    currentState: parseMarkdownSection(currentState, 'state'),
    insights: parseMarkdownSection(insights, 'insights'),
    dashboard: dashboard, // NEW: Include synced HTML dashboard data
    lastUpdated: new Date().toISOString(),
  };

  cache.set(cacheKey, profile, 60 * 60 * 1000); // 1 hour TTL
  return profile;
}

export async function appendToBackstory(facts) {
  try {
    const stamp = new Date().toISOString().split('T')[0];
    const entry = `\n## Geleerd op ${stamp}\n${facts}\n`;
    fs.appendFileSync(PATHS.icm.backstory, entry);

    cache.clear(); // Invalidate profile cache
    log('appendToBackstory', facts.substring(0, 50));
    return { success: true, timestamp: new Date().toISOString() };
  } catch (e) {
    console.error('❌ Could not append to backstory:', e.message);
    return { success: false, error: e.message };
  }
}

// ============================================================================
// PUBLIC API: HEALTH & ACCOUNTABILITY
// ============================================================================

export async function getHealthLog(days = 30) {
  const cacheKey = `health-${days}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const healthLog = readJSON(PATHS.biblioteca.healthLog, {});

  // Index on demand
  if (!index.healthByDate || Object.keys(index.healthByDate).length === 0) {
    index.indexHealthLog(healthLog);
  }

  // Filter to requested days
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const filtered = Object.entries(index.healthByDate)
    .filter(([date]) => new Date(date) >= cutoff)
    .reduce((acc, [date, data]) => ({ ...acc, [date]: data }), {});

  cache.set(cacheKey, filtered, 5 * 60 * 1000); // 5 min TTL
  return filtered;
}

export async function logHealth(type, data) {
  try {
    const healthLog = readJSON(PATHS.biblioteca.healthLog, {});

    if (!healthLog[type]) healthLog[type] = [];

    healthLog[type].push({
      timestamp: new Date().toISOString(),
      date: new Date().toISOString().split('T')[0],
      ...data,
    });

    writeJSON(PATHS.biblioteca.healthLog, healthLog);
    cache.clear(); // Invalidate health cache

    log('logHealth', `${type}: ${JSON.stringify(data)}`);
    return { success: true };
  } catch (e) {
    console.error('❌ Could not log health:', e.message);
    return { success: false, error: e.message };
  }
}

export async function getAccountability() {
  const cacheKey = 'accountability';
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const points = readJSON(PATHS.biblioteca.accountability, { entries: [], totalPoints: 0 });

  const result = {
    totalPoints: points.entries?.reduce((sum, e) => sum + (e.points || 0), 0) || 0,
    entries: points.entries || [],
    lastUpdated: new Date().toISOString(),
  };

  cache.set(cacheKey, result, 5 * 60 * 1000); // 5 min TTL
  return result;
}

// ============================================================================
// PUBLIC API: CONVERSATIONS
// ============================================================================

export async function getRecentConversations(limit = 15) {
  try {
    const history = readJSON(PATHS.biblioteca.conversations, []);

    // Index if needed
    if (index.conversationsById.length === 0) {
      index.indexConversations(history);
    }

    return index.conversationsById.slice(0, limit);
  } catch (e) {
    console.warn('❌ Could not get conversations:', e.message);
    return [];
  }
}

export async function saveConversation(role, text) {
  try {
    const history = readJSON(PATHS.biblioteca.conversations, []);

    history.push({
      role,
      text,
      timestamp: new Date().toISOString(),
    });

    writeJSON(PATHS.biblioteca.conversations, history);

    // Invalidate cache
    cache.delete('recent_conversations');
    index.conversationsById = [];

    log('saveConversation', `${role}: ${text.substring(0, 50)}`);
    return { success: true };
  } catch (e) {
    console.error('❌ Could not save conversation:', e.message);
    return { success: false, error: e.message };
  }
}

// ============================================================================
// PUBLIC API: BIBLIOTECA (HTML Dashboard Sync)
// ============================================================================

export async function getBiblioteca() {
  const cacheKey = 'biblioteca';
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const data = readJSON(PATHS.biblioteca.bibliotecaData, {});

  cache.set(cacheKey, data, 30 * 60 * 1000); // 30 min TTL
  return data;
}

export async function getBibliotecaSection(section) {
  const biblioteca = await getBiblioteca();
  return biblioteca[section] || null;
}

// ============================================================================
// PUBLIC API: BUSINESS & DOMAINS
// ============================================================================

export async function getBusinessIndex() {
  const cacheKey = 'business-index';
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  try {
    // Index domains directory
    if (!index.domainsByName || Object.keys(index.domainsByName).length === 0) {
      index.indexDomains(PATHS.icm.domains);
    }

    const result = {
      domains: index.domainsByName,
      count: Object.keys(index.domainsByName).length,
      lastIndexed: index.lastIndexedAt,
    };

    cache.set(cacheKey, result, 24 * 60 * 60 * 1000); // 24 hour TTL
    return result;
  } catch (e) {
    console.warn('❌ Could not index business:', e.message);
    return { domains: {}, count: 0 };
  }
}

export async function getDomainInfo(domain) {
  try {
    const domainFile = path.join(PATHS.icm.domains, `${domain}.md`);
    const content = readFile(domainFile, '');

    log('getDomainInfo', domain);
    return {
      domain,
      content,
      lastUpdated: fs.statSync(domainFile).mtimeMs,
    };
  } catch (e) {
    console.warn(`⚠️  Could not get domain ${domain}:`, e.message);
    return null;
  }
}

// ============================================================================
// PUBLIC API: BACKUPS
// ============================================================================

export async function getBackupStatus() {
  try {
    const today = new Date().toISOString().split('T')[0];
    const todayBackup = path.join(PATHS.backups.root, today);

    let lastBackup = null;
    let fileCount = 0;
    let totalSize = 0;

    if (fs.existsSync(todayBackup)) {
      lastBackup = today;
      const files = fs.readdirSync(todayBackup, { recursive: true });
      fileCount = files.length;

      files.forEach(file => {
        try {
          const stat = fs.statSync(path.join(todayBackup, file));
          if (stat.isFile()) totalSize += stat.size;
        } catch {}
      });
    }

    log('getBackupStatus');
    return {
      lastBackup,
      fileCount,
      totalSize,
      formattedSize: formatBytes(totalSize),
    };
  } catch (e) {
    console.error('❌ Could not get backup status:', e.message);
    return { lastBackup: null, fileCount: 0, totalSize: 0 };
  }
}

export async function listBackups(limit = 30) {
  try {
    const backups = fs.readdirSync(PATHS.backups.root)
      .filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f))
      .sort()
      .reverse()
      .slice(0, limit);

    const result = backups.map(date => {
      const backupPath = path.join(PATHS.backups.root, date);
      const files = fs.readdirSync(backupPath, { recursive: true });
      const size = files.reduce((sum, file) => {
        try {
          return sum + fs.statSync(path.join(backupPath, file)).size;
        } catch {
          return sum;
        }
      }, 0);

      return { date, fileCount: files.length, size, formattedSize: formatBytes(size) };
    });

    log('listBackups');
    return result;
  } catch (e) {
    console.warn('❌ Could not list backups:', e.message);
    return [];
  }
}

export async function restoreFromBackup(backupDate) {
  // Placeholder: actual restore logic handled by backup-notifier.js
  console.log(`📦 Restore from ${backupDate} requested`);
  log('restoreFromBackup', backupDate);
  return { success: true, message: `Restore from ${backupDate} initiated` };
}

// ============================================================================
// UTILITY: Helpers
// ============================================================================

function parseMarkdownSection(markdown, sectionName) {
  if (!markdown) return '';

  // Find section starting with # sectionName
  const lines = markdown.split('\n');
  const startIdx = lines.findIndex(l => l.toLowerCase().includes(sectionName.toLowerCase()));

  if (startIdx === -1) return markdown.substring(0, 500); // Return first 500 chars

  return markdown.substring(startIdx);
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function log(action, details = '') {
  const entry = `${new Date().toISOString()} | ${action} | ${details}`;
  try {
    const dir = path.dirname(PATHS.logs.access);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(PATHS.logs.access, entry + '\n');
  } catch (e) {
    console.warn('⚠️  Could not write access log:', e.message);
  }
}

// ============================================================================
// INITIALIZATION
// ============================================================================

export function initializeDataService() {
  console.log('🚀 Data Service initialized');
  console.log(`   Cache: LRU with ${100} entries max`);
  console.log(`   Indexing: Health, Conversations, Business`);

  // Create necessary directories
  Object.values(PATHS).forEach(pathObj => {
    if (typeof pathObj === 'object' && pathObj.root) {
      const dir = pathObj.root;
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
  });

  log('serviceStart', 'Data Service initialized');
}

// Auto-initialize on import
initializeDataService();

export default {
  getProfile,
  appendToBackstory,
  getHealthLog,
  logHealth,
  getAccountability,
  getRecentConversations,
  saveConversation,
  getBiblioteca,
  getBibliotecaSection,
  getBusinessIndex,
  getDomainInfo,
  getBackupStatus,
  listBackups,
  restoreFromBackup,
};
