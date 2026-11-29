/**
 * Expensia - CSV Import Unit & Integration Tests
 */

const assert = require('assert');

// Setup Node mock environment for Expensia
global.window = global;
global.localStorage = {
  _store: {},
  getItem(key) { return this._store[key] || null; },
  setItem(key, val) { this._store[key] = String(val); },
  removeItem(key) { delete this._store[key]; },
  clear() { this._store = {}; }
};

require('../assets/js/utils.js');
require('../assets/js/validation.js');
require('../assets/js/database.js');
require('../assets/js/storage.js');
require('../assets/js/store.js');

const E = global.Expensia;

console.log('Testing CSV Import & Parsing...');

(async function () {
  await E.store.init();

  // Test 1: Standard valid CSV
  const validCsv = `Date,Category,Amount,Description,Payment Method,Tags
2026-03-01,Food,450.50,Lunch at cafe,UPI,team;lunch
2026-03-02,Transport,120,Metro recharge,Card,commute
2026-03-03,Bills,2500,Electricity Bill,NetBanking,utilities`;

  const result1 = await E.store.importCSV(validCsv);
  assert.strictEqual(result1.imported, 3, 'Should import all 3 valid rows');
  assert.strictEqual(result1.errors.length, 0, 'Should have 0 errors');

  // Verify they were added to store with correct paise
  const expenses = E.store.getExpenses();
  const foodExp = expenses.find(e => e.description === 'Lunch at cafe');
  assert(foodExp, 'Food expense must exist in store');
  assert.strictEqual(foodExp.amountPaise, 45050, '₹450.50 should be stored as 45050 paise');
  assert.strictEqual(foodExp.category, 'cat_food');
  assert.strictEqual(foodExp.paymentMethod, 'UPI');

  const billExp = expenses.find(e => e.description === 'Electricity Bill');
  assert(billExp, 'Electricity Bill must exist');
  assert.strictEqual(billExp.amountPaise, 250000, '₹2500 should be stored as 250000 paise');

  // Test 2: Dirty CSV headers and flexible columns
  const dirtyCsv = `txn_date,title,cat,cost,mode
2026-03-04,Books,Education,899,Cash`;

  const result2 = await E.store.importCSV(dirtyCsv);
  assert.strictEqual(result2.imported, 1, 'Should import 1 row with mapped headers');
  const bookExp = E.store.getExpenses().find(e => e.description === 'Books');
  assert(bookExp, 'Books must exist');
  assert.strictEqual(bookExp.amountPaise, 89900);

  // Test 3: CSV with invalid rows (skipped or flagged gracefully)
  const mixedCsv = `Date,Amount,Description
2026-03-05,500,Valid Row
invalid-date,500,Bad Date
2026-03-06,-200,Negative Amount
2026-03-07,0,Zero Amount
2026-03-08,1250,Valid Row 2`;

  const result3 = await E.store.importCSV(mixedCsv);
  assert.strictEqual(result3.imported, 2, 'Should import exactly 2 valid rows from mixed CSV');
  assert.strictEqual(result3.errors.length, 3, 'Should catch 3 invalid rows');

  // Test 4: Empty CSV handling
  const emptyCsv = ``;
  const result4 = await E.store.importCSV(emptyCsv);
  assert.strictEqual(result4.imported, 0);

  console.log('✅ CSV Import tests passed successfully!');
  process.exit(0);
})().catch(err => {
  console.error('❌ CSV Import test failed:', err);
  process.exit(1);
});
