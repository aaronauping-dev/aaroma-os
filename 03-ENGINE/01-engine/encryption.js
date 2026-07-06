/**
 * Encryption Module — AES-256 for Sensitive Data
 *
 * Encrypts/decrypts conversation history and sensitive data.
 * Key stored in Keychain, not on disk.
 */

import crypto from 'crypto';
import { getCredential, setCredential, hasCredential } from './credential-manager.js';

const ALGORITHM = 'aes-256-cbc';

function getOrCreateEncryptionKey() {
  try {
    if (hasCredential('ENCRYPTION_KEY')) {
      const keyStr = getCredential('ENCRYPTION_KEY');
      return Buffer.from(keyStr, 'hex');
    }

    // Generate new key if not exists
    const key = crypto.randomBytes(32);
    const keyHex = key.toString('hex');
    setCredential('ENCRYPTION_KEY', keyHex);
    console.log('✅ Generated new encryption key');
    return key;
  } catch (e) {
    console.warn('⚠️  Could not get encryption key, using in-memory:', e.message);
    // Fallback: generate in-memory key
    return crypto.randomBytes(32);
  }
}

export function encrypt(data) {
  try {
    const key = getOrCreateEncryptionKey();
    const iv = crypto.randomBytes(16);

    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    let encrypted = cipher.update(JSON.stringify(data), 'utf-8', 'hex');
    encrypted += cipher.final('hex');

    return iv.toString('hex') + ':' + encrypted;
  } catch (e) {
    console.error('❌ Encryption failed:', e.message);
    throw e;
  }
}

export function decrypt(encrypted) {
  try {
    const key = getOrCreateEncryptionKey();
    const [ivHex, cipherText] = encrypted.split(':');

    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);

    let decrypted = decipher.update(cipherText, 'hex', 'utf-8');
    decrypted += decipher.final('utf-8');

    return JSON.parse(decrypted);
  } catch (e) {
    console.error('❌ Decryption failed:', e.message);
    throw e;
  }
}

export default { encrypt, decrypt };
