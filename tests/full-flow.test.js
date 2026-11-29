/**
 * Expensia - Comprehensive End-to-End System Tests
 */

const assert = require('assert');
const utils = require('../assets/js/utils.js');
const validation = require('../assets/js/validation.js');
const storage = require('../assets/js/storage.js');

console.log('=== RUNNING EXPENSIA AUTOMATED TEST SUITE ===');

// --- 1. FINANCIAL & AMOUNT-IN-WORDS TESTS ---
console.log('\n1. Testing Currency & Amount in Words:');
const currencyTests = [
  { val: 0, fmt: '₹0.00', words: 'Zero Rupees Only' },
  { val: 1, fmt: '₹1.00', words: 'One Rupee Only' },
  { val: 1250, fmt: '₹1,250.00', words: 'One Thousand Two Hundred Fifty Rupees Only' },
  { val: 25000, fmt: '₹25,000.00', words: 'Twenty Five Thousand Rupees Only' },
  { val: 125000, fmt: '₹1,25,000.00', words: 'One Lakh Twenty Five Thousand Rupees Only' },
  { val: 1250000, fmt: '₹12,50,000.00', words: 'Twelve Lakh Fifty Thousand Rupees Only' },
  { val: 12500000, fmt: '₹1,25,00,000.00', words: 'One Crore Twenty Five Lakh Rupees Only' },
  { val: 100.50, fmt: '₹100.50', words: 'One Hundred Rupees and Fifty Paise Only' }
];

currencyTests.forEach((t) => {
  const actualFmt = utils.formatINR(t.val);
  const actualWords = utils.amountToWords(t.val);
  assert.strictEqual(actualFmt, t.fmt, `formatINR(${t.val}) should be ${t.fmt}`);
  assert.strictEqual(actualWords, t.words, `amountToWords(${t.val}) should be ${t.words}`);
  console.log(`  ✓ ${t.val} => ${actualFmt} => ${actualWords}`);
});

// Precision decimal math test
const paiseSum = utils.toPaise(0.1) + utils.toPaise(0.2);
assert.strictEqual(paiseSum, 30, 'Paise math avoids float precision error');
assert.strictEqual(utils.fromPaise(paiseSum), 0.3, 'From paise converts back accurately');
console.log('  ✓ 0.1 + 0.2 float precision issue solved via integer paise arithmetic');

// --- 2. CALENDAR & LEAP YEAR TESTS ---
console.log('\n2. Testing Calendar & Leap Years:');
assert.strictEqual(utils.isLeapYear(2024), true, '2024 is a leap year');
assert.strictEqual(utils.isLeapYear(2025), false, '2025 is not a leap year');
assert.strictEqual(utils.isLeapYear(2026), false, '2026 is not a leap year');
assert.strictEqual(utils.isLeapYear(2028), true, '2028 is a leap year');
assert.strictEqual(utils.getDaysInMonth(2024, 1), 29, 'Feb 2024 has 29 days');
assert.strictEqual(utils.getDaysInMonth(2025, 1), 28, 'Feb 2025 has 28 days');
assert.strictEqual(utils.getDaysInMonth(2026, 1), 28, 'Feb 2026 has 28 days');
assert.strictEqual(utils.getDaysInMonth(2024, 0), 31, 'Jan 2024 has 31 days');
assert.strictEqual(utils.getDaysInMonth(2024, 3), 30, 'Apr 2024 has 30 days');
console.log('  ✓ Leap years and month day counts verified correctly');

// --- 3. INPUT VALIDATION TESTS ---
console.log('\n3. Testing Form & Input Validation:');

// Valid Expense
const validExp = validation.validateExpense({
  title: 'Groceries',
  amount: 1500,
  date: '2026-11-20',
  category: 'cat_groceries',
  paymentMethod: 'UPI'
});
assert.strictEqual(validExp.isValid, true, 'Valid expense is accepted');

// Invalid Expense (negative amount, missing title)
const invalidExp = validation.validateExpense({
  title: '',
  amount: -50,
  date: 'invalid-date',
  category: ''
});
assert.strictEqual(invalidExp.isValid, false, 'Invalid expense is rejected');
assert.strictEqual(invalidExp.errors.length >= 3, true, 'Catches multiple validation errors');
console.log('  ✓ Expense input validation rejects empty titles and negative amounts');

// Valid Customer Invoice
const validInv = validation.validateCustomerInvoice({
  invoiceNumber: 'INV-0001',
  customerName: 'Acme Corp',
  issueDate: '2026-11-29',
  items: [{ description: 'Development', quantity: 1, unitPrice: 5000 }]
});
assert.strictEqual(validInv.isValid, true, 'Valid invoice accepted');

// Invalid Invoice (missing line items)
const invalidInv = validation.validateCustomerInvoice({
  invoiceNumber: 'INV-0001',
  customerName: '',
  issueDate: '2026-11-29',
  items: []
});
assert.strictEqual(invalidInv.isValid, false, 'Empty invoice rejected');
console.log('  ✓ Invoice validation requires valid customer and items');

// File Attachment Validation
const oversizedFile = { size: 6 * 1024 * 1024, type: 'image/png' };
assert.strictEqual(validation.validateFileAttachment(oversizedFile).isValid, false, 'Rejects >5MB files');

const invalidMime = { size: 1024, type: 'application/x-msdownload' };
assert.strictEqual(validation.validateFileAttachment(invalidMime).isValid, false, 'Rejects dangerous file types');

const validMime = { size: 1024, type: 'image/jpeg' };
assert.strictEqual(validation.validateFileAttachment(validMime).isValid, true, 'Accepts valid images');
console.log('  ✓ Receipt attachments safely validated for size and MIME type');

// --- 4. BACKUP & RESTORE INTEGRITY ---
console.log('\n4. Testing Backup JSON Validation:');
const backupPayload = {
  appName: 'Expensia',
  version: '2.0.0',
  exportedAt: new Date().toISOString(),
  expenses: [{ id: 'e1', title: 'T1', amount: 500 }],
  invoices: [],
  budgets: [],
  categories: []
};
const res = validation.validateBackupJSON(JSON.stringify(backupPayload));
assert.strictEqual(res.isValid, true, 'Backup payload validated successfully');
assert.strictEqual(res.summary.expenseCount, 1, 'Accurate expense count');
console.log('  ✓ Backup JSON parsing and schema verification passed');

console.log('\n=============================================');
console.log('🎉 ALL EXPENSIA TEST SUITES PASSED SUCCESSFULLY!');
console.log('=============================================');
