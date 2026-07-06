/**
 * Input/Output Validator
 *
 * Validates all file paths and JSON data against schema.
 * Prevents path traversal attacks and ensures data integrity.
 */

import path from 'path';

const SAFE_ROOTS = [
  '~/Aaron-System',
];

export function validateFilePath(filePath) {
  // Resolve and check for traversal
  const resolved = path.resolve(filePath);
  const isSafe = SAFE_ROOTS.some(root => resolved.startsWith(path.resolve(root)));

  if (!isSafe) {
    throw new Error(`❌ Invalid path (outside safe roots): ${filePath}`);
  }

  // Check for suspicious patterns
  if (resolved.includes('..') || resolved.includes('~')) {
    throw new Error(`❌ Path traversal detected: ${filePath}`);
  }

  return resolved;
}

export function validateJSON(data, schema = null) {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid JSON: not an object');
  }

  if (schema) {
    // Basic schema validation
    Object.entries(schema).forEach(([key, type]) => {
      if (!(key in data)) {
        throw new Error(`Missing field: ${key}`);
      }
      if (typeof data[key] !== type) {
        throw new Error(`Invalid type for ${key}: expected ${type}`);
      }
    });
  }

  return true;
}

export function validateConversation(msg) {
  if (!msg.role || !msg.text) {
    throw new Error('Invalid conversation: missing role or text');
  }
  if (!['user', 'assistant', 'system'].includes(msg.role)) {
    throw new Error(`Invalid role: ${msg.role}`);
  }
  return true;
}

export function validateHealthEntry(entry) {
  if (!entry.timestamp && !entry.date) {
    throw new Error('Missing timestamp or date');
  }
  return true;
}

export default {
  validateFilePath,
  validateJSON,
  validateConversation,
  validateHealthEntry,
};
