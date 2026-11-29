/**
 * Test: Backup & JSON Validation
 */
const assert = require('assert');
const validation = require('../assets/js/validation.js');

console.log('--- Running Backup Validation Tests ---');

// 1. Invalid JSON strings
const invalidJson = validation.validateBackupJSON('{ broken json:');
assert.strictEqual(invalidJson.isValid, false, 'Rejects malformed JSON syntax');

// 2. Unrecognized payload
const unrelatedJson = validation.validateBackupJSON('{"someOtherApp": true}');
assert.strictEqual(unrelatedJson.isValid, false, 'Rejects non-Expensia JSON');

// 3. Valid Expensia payload
const validPayload = {
  appName: 'Expensia',
  version: '2.0.0',
  exportedAt: '2026-11-29T10:00:00.000Z',
  expenses: [
    { id: 'exp_1', title: 'Groceries', amount: 1500, date: '2026-11-20' },
    { id: 'exp_2', title: 'Electricity', amount: 2200, date: '2026-11-22' }
  ],
  invoices: [
    { id: 'inv_1', invoiceNumber: 'INV-0001', customerName: 'Acme Corp', grandTotal: 50000 }
  ],
  budgets: [
    { id: 'b_1', monthYear: '2026-11', amount: 30000 }
  ],
  categories: [],
  settings: { userName: 'Hemchandra' }
};

const validResult = validation.validateBackupJSON(JSON.stringify(validPayload));
assert.strictEqual(validResult.isValid, true, 'Accepts valid Expensia backup');
assert.strictEqual(validResult.summary.expenseCount, 2, 'Counts 2 expenses');
assert.strictEqual(validResult.summary.invoiceCount, 1, 'Counts 1 invoice');
assert.strictEqual(validResult.summary.budgetCount, 1, 'Counts 1 budget');
assert.strictEqual(validResult.summary.hasSettings, true, 'Identifies settings');

console.log('✓ All Backup Validation Tests Passed successfully!');
