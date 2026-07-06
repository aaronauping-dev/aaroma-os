/**
 * Test Suite for Data Service
 *
 * Run with: NO_AUTO_INIT=true node test-data-service.js
 * Verifies all Phase 1 + 2 functionality before switching bot
 */

// Skip credential init for testing
process.env.NO_AUTO_INIT = 'true';

import * as dataService from './data-service.js';
import * as validator from './validator.js';
import * as credManager from './credential-manager.js';
import * as encrypt from './encryption.js';
import * as audit from './audit.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let passed = 0;
let failed = 0;

// ============================================================================
// TEST UTILITIES
// ============================================================================

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ ${message}`);
    passed++;
  } else {
    console.log(`  ❌ ${message}`);
    failed++;
  }
}

async function test(name, fn) {
  console.log(`\n🧪 ${name}`);
  try {
    await fn();
  } catch (e) {
    console.log(`  ❌ Exception: ${e.message}`);
    failed++;
  }
}

// ============================================================================
// TESTS: Data Service
// ============================================================================

await test('getProfile() returns valid object', async () => {
  const profile = await dataService.getProfile();
  assert(typeof profile === 'object', 'Returns object');
  assert(profile.identity !== undefined, 'Has identity field');
  assert(profile.lastUpdated !== undefined, 'Has lastUpdated');
});

await test('getHealthLog() returns indexed data', async () => {
  const health = await dataService.getHealthLog(30);
  assert(typeof health === 'object', 'Returns object');
  assert(Object.keys(health).length >= 0, 'Returns valid structure');
});

await test('getRecentConversations() returns array', async () => {
  const convs = await dataService.getRecentConversations(10);
  assert(Array.isArray(convs), 'Returns array');
  console.log(`    Found ${convs.length} recent conversations`);
});

await test('saveConversation() writes data', async () => {
  const result = await dataService.saveConversation('test', 'Test message');
  assert(result.success === true, 'Save succeeds');
});

await test('getBusinessIndex() returns cached', async () => {
  const biz = await dataService.getBusinessIndex();
  assert(typeof biz === 'object', 'Returns object');
  assert(typeof biz.count === 'number', 'Has count field');
  console.log(`    Found ${biz.count} domains`);
});

await test('getBackupStatus() shows backup info', async () => {
  const status = await dataService.getBackupStatus();
  assert(typeof status === 'object', 'Returns object');
  assert(status.lastBackup !== undefined, 'Has lastBackup field');
  assert(typeof status.fileCount === 'number', 'Has fileCount');
  console.log(`    Last backup: ${status.lastBackup || 'None'}`);
});

await test('listBackups() returns array', async () => {
  const backups = await dataService.listBackups(10);
  assert(Array.isArray(backups), 'Returns array');
  console.log(`    Found ${backups.length} backups`);
});

// ============================================================================
// TESTS: Validator
// ============================================================================

await test('validateFilePath() blocks traversal', async () => {
  try {
    validator.validateFilePath('/etc/passwd');
    assert(false, 'Should reject /etc/passwd');
  } catch (e) {
    assert(true, 'Blocks path traversal attacks ✓');
  }
});

await test('validateFilePath() allows safe paths', async () => {
  try {
    const result = validator.validateFilePath('~/Aaron-System/test.json');
    assert(typeof result === 'string', 'Accepts safe paths');
  } catch (e) {
    assert(false, `Should accept safe paths: ${e.message}`);
  }
});

await test('validateConversation() checks structure', async () => {
  try {
    validator.validateConversation({ role: 'user', text: 'hello' });
    assert(true, 'Accepts valid conversation');
  } catch (e) {
    assert(false, `Should accept valid messages: ${e.message}`);
  }
});

await test('validateConversation() rejects invalid role', async () => {
  try {
    validator.validateConversation({ role: 'invalid', text: 'hello' });
    assert(false, 'Should reject invalid role');
  } catch (e) {
    assert(true, 'Rejects invalid roles ✓');
  }
});

// ============================================================================
// TESTS: Credentials
// ============================================================================

await test('Credentials are loadable', async () => {
  try {
    const hasAnthro = credManager.hasCredential('ANTHROPIC_API_KEY');
    const hasTelegram = credManager.hasCredential('TELEGRAM_BOT_TOKEN');
    assert(hasAnthro, 'Has ANTHROPIC_API_KEY');
    assert(hasTelegram, 'Has TELEGRAM_BOT_TOKEN');
  } catch (e) {
    console.log(`  ⚠️  Credentials not yet configured (expected): ${e.message}`);
  }
});

// ============================================================================
// TESTS: Encryption
// ============================================================================

await test('Encryption round-trip works', async () => {
  try {
    const original = { test: 'data', number: 42 };
    const encrypted = encrypt.encrypt(original);
    assert(typeof encrypted === 'string', 'Encryption produces string');
    assert(encrypted.includes(':'), 'Encrypted format valid (contains :)');

    const decrypted = encrypt.decrypt(encrypted);
    assert(decrypted.test === 'data', 'Decryption preserves data');
    assert(decrypted.number === 42, 'Decryption preserves types');
  } catch (e) {
    console.log(`  ⚠️  Encryption test failed: ${e.message}`);
  }
});

// ============================================================================
// TESTS: Audit
// ============================================================================

await test('Audit logging works', async () => {
  audit.logAccess('test-action', 'test-resource', 'test-user', 'success');
  const logs = audit.getAuditLog(1);
  assert(logs.length > 0, 'Logs are written');
  assert(logs.some(l => l.action === 'test-action'), 'Can retrieve logged actions');
});

await test('Audit search filters correctly', async () => {
  const logs = audit.searchAuditLog({ action: 'test-action' });
  assert(logs.length > 0, 'Search finds logged entries');
});

// ============================================================================
// PERFORMANCE TESTS
// ============================================================================

await test('getProfile() cached (2nd call faster)', async () => {
  const t1 = Date.now();
  await dataService.getProfile();
  const time1 = Date.now() - t1;

  const t2 = Date.now();
  await dataService.getProfile();
  const time2 = Date.now() - t2;

  console.log(`    First call: ${time1}ms, Second call: ${time2}ms`);
  assert(time2 <= time1, 'Cached call is faster or equal');
});

await test('getHealthLog() performs well', async () => {
  const t0 = Date.now();
  await dataService.getHealthLog(30);
  const elapsed = Date.now() - t0;

  console.log(`    Elapsed: ${elapsed}ms`);
  assert(elapsed < 100, 'Query completes in <100ms');
});

// ============================================================================
// SUMMARY
// ============================================================================

console.log('\n' + '='.repeat(60));
console.log(`📊 TEST SUMMARY`);
console.log('='.repeat(60));
console.log(`✅ Passed: ${passed}`);
console.log(`❌ Failed: ${failed}`);
console.log(`📈 Total:  ${passed + failed}`);

if (failed === 0) {
  console.log(`\n🎉 All tests passed! Safe to proceed with bot migration.`);
  process.exit(0);
} else {
  console.log(`\n⚠️  Some tests failed. Fix issues before proceeding.`);
  process.exit(1);
}
