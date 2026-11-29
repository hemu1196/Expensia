/**
 * Test: Calculations & Indian Amount in Words
 */
const assert = require('assert');
const utils = require('../assets/js/utils.js');

console.log('--- Running Calculations & Currency Tests ---');

// 1. Paise conversions
assert.strictEqual(utils.toPaise(0), 0, 'Zero to paise');
assert.strictEqual(utils.toPaise('1250'), 125000, '1250 to paise');
assert.strictEqual(utils.toPaise('1250.50'), 125050, '1250.50 to paise');
assert.strictEqual(utils.toPaise(1250.99), 125099, 'Float to paise');
assert.strictEqual(utils.toPaise('1,25,000.00'), 12500000, 'Comma formatted string to paise');
assert.strictEqual(utils.fromPaise(125050), 1250.5, 'From paise to rupees');

// 2. formatINR
assert.strictEqual(utils.formatINR(0), '₹0.00', 'Format 0');
assert.strictEqual(utils.formatINR(1), '₹1.00', 'Format 1');
assert.strictEqual(utils.formatINR(1250), '₹1,250.00', 'Format 1,250');
assert.strictEqual(utils.formatINR(25000), '₹25,000.00', 'Format 25,000');
assert.strictEqual(utils.formatINR(125000), '₹1,25,000.00', 'Format 1,25,000');
assert.strictEqual(utils.formatINR(1250000), '₹12,50,000.00', 'Format 12,50,000');
assert.strictEqual(utils.formatINR(12500000), '₹1,25,00,000.00', 'Format 1,25,00,000');
assert.strictEqual(utils.formatINR(1250.75), '₹1,250.75', 'Format decimal 1,250.75');

// 3. Amount to words
assert.strictEqual(utils.amountToWords(0), 'Zero Rupees Only', 'Words for 0');
assert.strictEqual(utils.amountToWords(1), 'One Rupee Only', 'Words for 1');
assert.strictEqual(utils.amountToWords(5), 'Five Rupees Only', 'Words for 5');
assert.strictEqual(utils.amountToWords(1250), 'One Thousand Two Hundred Fifty Rupees Only', 'Words for 1250');
assert.strictEqual(utils.amountToWords(25000), 'Twenty Five Thousand Rupees Only', 'Words for 25000');
assert.strictEqual(utils.amountToWords(125000), 'One Lakh Twenty Five Thousand Rupees Only', 'Words for 125000');
assert.strictEqual(utils.amountToWords(1250000), 'Twelve Lakh Fifty Thousand Rupees Only', 'Words for 1250000');
assert.strictEqual(utils.amountToWords('12500000'), 'One Crore Twenty Five Lakh Rupees Only', 'Words for 12500000');
assert.strictEqual(utils.amountToWords('100.50'), 'One Hundred Rupees and Fifty Paise Only', 'Words with 50 paise');
assert.strictEqual(utils.amountToWords('0.50'), 'Fifty Paise Only', 'Words with only 50 paise');
assert.strictEqual(utils.amountToWords('1.01'), 'One Rupee and One Paisa Only', 'Words with 1 paisa');

console.log('✓ All Calculations & Currency Tests Passed successfully!');
