/**
 * Expensia - Master Test Runner
 * Executes all test suites and prints structured summary.
 */

const { execSync } = require('child_process');
const path = require('path');

const tests = [
  'calculations.test.js',
  'date-utils.test.js',
  'backup.test.js',
  'dom-verification.test.js',
  'store-events.test.js',
  'csv-import.test.js',
  'calendar-grid.test.js',
  'full-flow.test.js'
];

console.log('==============================================');
console.log('       EXPENSIA TEST SUITE EXECUTION          ');
console.log('==============================================\n');

let passed = 0;
let failed = 0;

tests.forEach((testFile) => {
  const testPath = path.join(__dirname, testFile);
  process.stdout.write(`• Running ${testFile}... `);
  try {
    execSync(`node "${testPath}"`, { stdio: 'pipe' });
    console.log('PASSED ✅');
    passed++;
  } catch (err) {
    console.log('FAILED ❌');
    console.error(err.stdout ? err.stdout.toString() : err.message);
    failed++;
  }
});

console.log('\n==============================================');
console.log(`Results: ${passed} Passed, ${failed} Failed`);
console.log('==============================================');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('🌟 ALL TEST SUITES PASSED FLAWLESSLY!\n');
}
