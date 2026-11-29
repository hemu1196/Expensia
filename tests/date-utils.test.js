/**
 * Test: Date Utilities & Leap Year Handling
 */
const assert = require('assert');
const utils = require('../assets/js/utils.js');

console.log('--- Running Date Utilities Tests ---');

// 1. Leap year testing
assert.strictEqual(utils.isLeapYear(2024), true, '2024 is a leap year');
assert.strictEqual(utils.isLeapYear(2020), true, '2020 is a leap year');
assert.strictEqual(utils.isLeapYear(2000), true, '2000 is a leap year');
assert.strictEqual(utils.isLeapYear(2023), false, '2023 is not a leap year');
assert.strictEqual(utils.isLeapYear(2025), false, '2025 is not a leap year');
assert.strictEqual(utils.isLeapYear(1900), false, '1900 is not a leap year');
assert.strictEqual(utils.isLeapYear(2026), false, '2026 is not a leap year');
assert.strictEqual(utils.isLeapYear(2028), true, '2028 is a leap year');

// 2. Days in month testing (0-based month)
assert.strictEqual(utils.getDaysInMonth(2024, 1), 29, 'Feb 2024 has 29 days');
assert.strictEqual(utils.getDaysInMonth(2025, 1), 28, 'Feb 2025 has 28 days');
assert.strictEqual(utils.getDaysInMonth(2026, 1), 28, 'Feb 2026 has 28 days');
assert.strictEqual(utils.getDaysInMonth(2024, 0), 31, 'Jan has 31 days');
assert.strictEqual(utils.getDaysInMonth(2024, 3), 30, 'Apr has 30 days');
assert.strictEqual(utils.getDaysInMonth(2024, 6), 31, 'Jul has 31 days');
assert.strictEqual(utils.getDaysInMonth(2024, 7), 31, 'Aug has 31 days');

// 3. Date formatting
assert.strictEqual(utils.formatDate('2026-11-29', 'DD MMM YYYY'), '29 Nov 2026', 'Format DD MMM YYYY');
assert.strictEqual(utils.formatDate('2026-02-05', 'DD/MM/YYYY'), '05/02/2026', 'Format DD/MM/YYYY');
assert.strictEqual(utils.formatDate('2026-02-05', 'MMMM DD, YYYY'), 'February 05, 2026', 'Format MMMM DD, YYYY');

// 4. Sequential invoice formatting
assert.strictEqual(utils.formatInvoiceNumber('INV', 1), 'INV-0001');
assert.strictEqual(utils.formatInvoiceNumber('INV', 42), 'INV-0042');
assert.strictEqual(utils.formatInvoiceNumber('EXP', 105), 'EXP-0105');

console.log('✓ All Date Utilities Tests Passed successfully!');
