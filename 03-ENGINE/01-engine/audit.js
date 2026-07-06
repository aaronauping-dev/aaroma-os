/**
 * Audit Trail — Immutable Access Logging
 *
 * Logs all data access for security and compliance.
 * Append-only, never deletes entries.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const LOG_PATH = path.join(__dirname, '..', 'data', 'logs', 'audit.log');

export function logAccess(action, resource, userId = 'system', status = 'success') {
  try {
    const entry = {
      timestamp: new Date().toISOString(),
      action,
      resource,
      userId,
      status,
    };

    const line = JSON.stringify(entry);

    // Ensure directory exists
    const dir = path.dirname(LOG_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Append to log (immutable)
    fs.appendFileSync(LOG_PATH, line + '\n');
  } catch (e) {
    console.warn('⚠️  Could not write audit log:', e.message);
  }
}

export function getAuditLog(days = 30) {
  try {
    if (!fs.existsSync(LOG_PATH)) return [];

    const content = fs.readFileSync(LOG_PATH, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    return lines
      .map(l => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(e => e && new Date(e.timestamp) >= cutoff);
  } catch (e) {
    console.warn('⚠️  Could not read audit log:', e.message);
    return [];
  }
}

export function searchAuditLog(filter) {
  const logs = getAuditLog(90);
  return logs.filter(entry => {
    if (filter.action && entry.action !== filter.action) return false;
    if (filter.resource && !entry.resource.includes(filter.resource)) return false;
    if (filter.status && entry.status !== filter.status) return false;
    return true;
  });
}

export default {
  logAccess,
  getAuditLog,
  searchAuditLog,
};
