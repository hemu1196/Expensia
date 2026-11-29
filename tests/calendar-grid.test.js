/**
 * Expensia - Calendar Grid Builder & Arithmetic Unit Tests
 * Tests leap years, days in month, leading/trailing blanks,
 * month rollover (Dec -> Jan, Jan -> Dec), and compact currency formatting.
 */

const assert = require('assert');

// Mock browser window/localStorage if in Node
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
require('../assets/js/calendar.js');

const cal = global.Expensia.calendar;

console.log('Testing Calendar Grid Builder & Calendar Logic...\n');

// --- 1. LEAP YEARS & DAYS IN MONTH ---
console.log('1. Testing Leap Years & Days In Month:');
const feb2024 = cal.buildGridData(2024, 1, [], 1);
assert.strictEqual(feb2024.daysInMonth, 29, 'Feb 2024 must have 29 days (leap year)');
assert.strictEqual(feb2024.isLeap, true, '2024 is a leap year');

const feb2025 = cal.buildGridData(2025, 1, [], 1);
assert.strictEqual(feb2025.daysInMonth, 28, 'Feb 2025 must have 28 days');
assert.strictEqual(feb2025.isLeap, false, '2025 is not a leap year');

const feb2026 = cal.buildGridData(2026, 1, [], 1);
assert.strictEqual(feb2026.daysInMonth, 28, 'Feb 2026 must have 28 days');
assert.strictEqual(feb2026.isLeap, false, '2026 is not a leap year');

const feb2028 = cal.buildGridData(2028, 1, [], 1);
assert.strictEqual(feb2028.daysInMonth, 29, 'Feb 2028 must have 29 days (leap year)');
assert.strictEqual(feb2028.isLeap, true, '2028 is a leap year');

const feb2000 = cal.buildGridData(2000, 1, [], 1);
assert.strictEqual(feb2000.daysInMonth, 29, 'Feb 2000 must have 29 days (century leap year)');

const feb1900 = cal.buildGridData(1900, 1, [], 1);
assert.strictEqual(feb1900.daysInMonth, 28, 'Feb 1900 must have 28 days (not leap)');

console.log('  ✓ Leap years and exact month days verified.');

// --- 2. LEADING & TRAILING BLANKS (FIRST DAY OF WEEK) ---
console.log('\n2. Testing Leading and Trailing Blank Slots:');
// November 1, 2026 is a Sunday
// Sunday-first (0): offset 0
const nov2026Sun = cal.buildGridData(2026, 10, [], 0);
assert.strictEqual(nov2026Sun.startOffset, 0, 'Nov 2026 with Sunday-first has 0 leading blanks');
assert.strictEqual(nov2026Sun.leadingBlanks, 0);
assert.strictEqual(nov2026Sun.daysInMonth, 30);
assert.strictEqual(nov2026Sun.totalSlots % 7, 0, 'Total grid slots must be a multiple of 7');

// Monday-first (1): offset 6
const nov2026Mon = cal.buildGridData(2026, 10, [], 1);
assert.strictEqual(nov2026Mon.startOffset, 6, 'Nov 2026 with Monday-first has 6 leading blanks');
assert.strictEqual(nov2026Mon.leadingBlanks, 6);
assert.strictEqual(nov2026Mon.daysInMonth, 30);
assert.strictEqual(nov2026Mon.totalSlots % 7, 0, 'Total grid slots must be a multiple of 7');

// March 2026: March 1 is a Sunday. Monday-first offset = 6, days = 31.
const mar2026 = cal.buildGridData(2026, 2, [], 1);
assert.strictEqual(mar2026.leadingBlanks, 6);
assert.strictEqual(mar2026.daysInMonth, 31);
assert.strictEqual(mar2026.trailingBlanks, 5); // 6 + 31 = 37 -> remainder 2 -> 5 trailing blanks -> 42 total
assert.strictEqual(mar2026.totalSlots, 42);

console.log('  ✓ Leading and trailing blank slots mathematically verified.');

// --- 3. MONTH ROLLOVER (DEC -> JAN, JAN -> DEC) ---
console.log('\n3. Testing Month Rollover Navigation:');
cal.setMonth(2026, 11); // December 2026
const decInfo = cal.getMonthInfo();
assert.strictEqual(decInfo.month, 11);
assert.strictEqual(decInfo.year, 2026);
assert.strictEqual(decInfo.monthName, 'December');

// Roll over to next month (January 2027)
const janInfo = cal.nextMonth();
assert.strictEqual(janInfo.month, 0, 'Rollover from Dec to next month must be Jan (0)');
assert.strictEqual(janInfo.year, 2027, 'Rollover from Dec to next month must increment year');
assert.strictEqual(janInfo.monthName, 'January');

// Roll backward to previous month (December 2026)
const decBack = cal.prevMonth();
assert.strictEqual(decBack.month, 11, 'Rollover from Jan to prev month must be Dec (11)');
assert.strictEqual(decBack.year, 2026, 'Rollover from Jan to prev month must decrement year');
assert.strictEqual(decBack.monthName, 'December');

console.log('  ✓ Month rollover across year boundaries verified.');

// --- 4. COMPACT INR & HEAT MAP CALCULATION ---
console.log('\n4. Testing Compact INR Formatter & Heat Map Level:');
assert.strictEqual(cal.formatCompactINR(0), '', '0 paise returns empty string');
assert.strictEqual(cal.formatCompactINR(45000), '₹450', '45000 paise converts to ₹450');
assert.strictEqual(cal.formatCompactINR(120000), '₹1.2K', '120000 paise converts to ₹1.2K');
assert.strictEqual(cal.formatCompactINR(2500000), '₹25K', '2500000 paise converts to ₹25K');
assert.strictEqual(cal.formatCompactINR(15000000), '₹1.5L', '15000000 paise converts to ₹1.5L');
assert.strictEqual(cal.formatCompactINR(200000000), '₹20L', '200000000 paise (20 Lakhs) converts to ₹20L');
assert.strictEqual(cal.formatCompactINR(2000000000), '₹2Cr', '2000000000 paise (2 Crore) converts to ₹2Cr');

// Heat levels with sample expenses
const mockExpenses = [
  { date: '2026-11-05', amountPaise: 10000, category: 'cat_food' }, // 100
  { date: '2026-11-10', amountPaise: 40000, category: 'cat_transport' }, // 400
  { date: '2026-11-15', amountPaise: 70000, category: 'cat_shopping' }, // 700
  { date: '2026-11-20', amountPaise: 100000, category: 'cat_bills' } // 1000 (Max)
];

const gridWithExpenses = cal.buildGridData(2026, 10, mockExpenses, 1, '2026-11-20');
assert.strictEqual(gridWithExpenses.monthTotalPaise, 220000, 'Total paise sum must be accurate');
assert.strictEqual(gridWithExpenses.maxDayPaise, 100000, 'Max day spend must be 100000 paise');

const day5 = gridWithExpenses.days.find(d => d.dayNumber === 5);
assert.strictEqual(day5.heatLevel, 1, '10% of max spend must be heat-1');
assert.strictEqual(day5.txCount, 1);

const day10 = gridWithExpenses.days.find(d => d.dayNumber === 10);
assert.strictEqual(day10.heatLevel, 2, '40% of max spend must be heat-2');

const day15 = gridWithExpenses.days.find(d => d.dayNumber === 15);
assert.strictEqual(day15.heatLevel, 3, '70% of max spend must be heat-3');

const day20 = gridWithExpenses.days.find(d => d.dayNumber === 20);
assert.strictEqual(day20.heatLevel, 4, '100% of max spend must be heat-4');
assert.strictEqual(day20.isToday, true, 'Today flag must match curTodayISO');

const emptyDay = gridWithExpenses.days.find(d => d.dayNumber === 2);
assert.strictEqual(emptyDay.heatLevel, 0, 'Zero spend day must be heat-0');
assert.strictEqual(emptyDay.txCount, 0);

console.log('  ✓ Compact INR and 5-level heat assignments verified.');

// --- 5. EMPTY MONTH BEHAVIOR ---
console.log('\n5. Testing Empty Month Grid:');
const emptyGrid = cal.buildGridData(2026, 5, [], 1);
assert.strictEqual(emptyGrid.monthTotalPaise, 0);
assert.strictEqual(emptyGrid.daysInMonth, 30);
const activeDays = emptyGrid.days.filter(d => !d.isBlank);
assert.strictEqual(activeDays.length, 30, 'Empty month must still generate all active day numbers');
console.log('  ✓ Empty month renders full grid without blanking out.');

console.log('\n🌟 ALL CALENDAR GRID TESTS PASSED FLAWLESSLY!\n');
process.exit(0);
