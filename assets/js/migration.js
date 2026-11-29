/**
 * Expensia - Legacy Data Migration Module
 * Safely migrates records from legacy 'exp_inv_v2' to IndexedDB.
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaMigration = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  const LEGACY_STORAGE_KEY = 'exp_inv_v2';
  const BACKUP_STORAGE_KEY = 'exp_inv_v2_backup';

  async function checkAndMigrate() {
    if (typeof localStorage === 'undefined') return { migrated: false, reason: 'No localStorage' };

    const alreadyMigrated = root.ExpensiaStorage ? root.ExpensiaStorage.isMigrated() : false;
    if (alreadyMigrated) {
      return { migrated: false, reason: 'Already migrated' };
    }

    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      if (root.ExpensiaStorage) root.ExpensiaStorage.setMigrated(true);
      return { migrated: false, reason: 'No legacy data found' };
    }

    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') {
        return { migrated: false, reason: 'Invalid data format' };
      }

      // Preserve a safe backup copy
      localStorage.setItem(BACKUP_STORAGE_KEY, raw);

      const db = root.ExpensiaDB;
      const utils = root.ExpensiaUtils;
      const storage = root.ExpensiaStorage;

      if (!db || !utils || !storage) {
        return { migrated: false, reason: 'Required modules not available' };
      }

      // Migrate User Name if present
      const currentSettings = storage.getSettings();
      if (data.n && !currentSettings.userName) {
        currentSettings.userName = String(data.n).trim();
        storage.saveSettings(currentSettings);
      }

      // Determine Year & Month for the legacy expenses
      const now = new Date();
      let year = now.getFullYear();
      let monthIndex = now.getMonth(); // 0-based

      if (data.m) {
        const parts = String(data.m).split('|');
        const monthName = parts[0];
        const foundIndex = utils.MONTH_NAMES.findIndex(
          (m) => m.toLowerCase() === (monthName || '').toLowerCase()
        );
        if (foundIndex !== -1) {
          monthIndex = foundIndex;
        }
      }

      const rows = Array.isArray(data.r) ? data.r : [];
      const migratedExpenses = [];
      const daysInMonth = utils.getDaysInMonth(year, monthIndex);

      rows.forEach((row, idx) => {
        const desc = (row.d || '').trim();
        const amt = parseFloat(row.a) || 0;
        if (!desc && amt <= 0) return; // skip empty stub rows

        const dayNumber = Math.min(idx + 1, daysInMonth);
        const dayStr = String(dayNumber).padStart(2, '0');
        const monthStr = String(monthIndex + 1).padStart(2, '0');
        const isoDate = `${year}-${monthStr}-${dayStr}`;

        // Infer a basic category from description
        const lowerDesc = desc.toLowerCase();
        let catId = 'cat_other';
        if (lowerDesc.includes('food') || lowerDesc.includes('dinner') || lowerDesc.includes('lunch') || lowerDesc.includes('meal') || lowerDesc.includes('coffee')) {
          catId = 'cat_food';
        } else if (lowerDesc.includes('grocer') || lowerDesc.includes('vegetable') || lowerDesc.includes('milk')) {
          catId = 'cat_groceries';
        } else if (lowerDesc.includes('fuel') || lowerDesc.includes('petrol') || lowerDesc.includes('cab') || lowerDesc.includes('uber') || lowerDesc.includes('auto') || lowerDesc.includes('travel') || lowerDesc.includes('bus')) {
          catId = 'cat_transport';
        } else if (lowerDesc.includes('bill') || lowerDesc.includes('electricity') || lowerDesc.includes('wifi') || lowerDesc.includes('recharge')) {
          catId = 'cat_utilities';
        } else if (lowerDesc.includes('rent')) {
          catId = 'cat_housing';
        }

        const expenseItem = {
          id: utils.generateId('exp_migrated'),
          title: desc || `Expense Day ${dayNumber}`,
          description: `Migrated from legacy statement (${utils.getMonthName(monthIndex)} ${year})`,
          category: catId,
          amount: amt,
          amountPaise: utils.toPaise(amt),
          date: isoDate,
          paymentMethod: 'Cash',
          notes: 'Auto-migrated record from previous application version',
          referenceNumber: '',
          attachmentId: null,
          isReimbursable: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        migratedExpenses.push(expenseItem);
      });

      if (migratedExpenses.length > 0) {
        await db.bulkAdd('expenses', migratedExpenses);
      }

      storage.setMigrated(true);

      return {
        migrated: true,
        count: migratedExpenses.length,
        userName: data.n,
        period: `${utils.getMonthName(monthIndex)} ${year}`
      };
    } catch (err) {
      console.error('Migration failed:', err);
      return { migrated: false, error: err.message };
    }
  }

  return {
    checkAndMigrate,
    LEGACY_STORAGE_KEY,
    BACKUP_STORAGE_KEY
  };
});
