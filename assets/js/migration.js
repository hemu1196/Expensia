/**
 * EXPENSIA - Legacy Data Migration Module
 * Safely migrates records from legacy 'exp_inv_v2' to IndexedDB.
 * Namespace: window.Expensia.migration
 */

(function (E) {
  'use strict';

  const LEGACY_STORAGE_KEY = 'exp_inv_v2';
  const BACKUP_STORAGE_KEY = 'exp_inv_v2_backup';

  async function checkAndMigrate() {
    if (typeof localStorage === 'undefined') return { migrated: false, reason: 'No localStorage' };

    const storage = E.storage || (typeof window !== 'undefined' && window.Expensia && window.Expensia.storage);
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);

    if (storage && storage.isMigrated()) {
      return { migrated: false, reason: 'Already migrated' };
    }

    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      if (storage) storage.setMigrated(true);
      return { migrated: false, reason: 'No legacy data found' };
    }

    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') {
        return { migrated: false, reason: 'Invalid data format' };
      }

      // Preserve a safe backup copy
      localStorage.setItem(BACKUP_STORAGE_KEY, raw);

      if (!db || !utils || !storage) {
        return { migrated: false, reason: 'Required modules not available' };
      }

      // Migrate User Name if present
      const currentSettings = storage.getSettings();
      if (data.n && !currentSettings.userName) {
        currentSettings.userName = String(data.n).trim();
        storage.saveSettings(currentSettings);
      }

      const now = new Date();
      let year = now.getFullYear();
      let monthIndex = now.getMonth();

      if (data.m) {
        const parts = String(data.m).split('|');
        const monthName = parts[0];
        const foundIndex = utils.MONTH_NAMES.findIndex(
          (m) => m.toLowerCase() === (monthName || '').toLowerCase()
        );
        if (foundIndex !== -1) monthIndex = foundIndex;
      }

      const rows = Array.isArray(data.r) ? data.r : [];
      const migratedExpenses = [];
      const daysInMonth = utils.getDaysInMonth(year, monthIndex);

      rows.forEach((row, idx) => {
        const desc = (row.d || '').trim();
        const amt = parseFloat(row.a) || 0;
        if (!desc && amt <= 0) return;

        const dayNumber = Math.min(idx + 1, daysInMonth);
        const dayStr = String(dayNumber).padStart(2, '0');
        const monthStr = String(monthIndex + 1).padStart(2, '0');
        const isoDate = `${year}-${monthStr}-${dayStr}`;

        const lowerDesc = desc.toLowerCase();
        let catId = 'cat_other';
        if (lowerDesc.includes('food') || lowerDesc.includes('dinner') || lowerDesc.includes('lunch') || lowerDesc.includes('coffee')) {
          catId = 'cat_food';
        } else if (lowerDesc.includes('grocer') || lowerDesc.includes('vegetable') || lowerDesc.includes('milk')) {
          catId = 'cat_groceries';
        } else if (lowerDesc.includes('fuel') || lowerDesc.includes('petrol') || lowerDesc.includes('cab') || lowerDesc.includes('uber') || lowerDesc.includes('travel')) {
          catId = 'cat_transport';
        } else if (lowerDesc.includes('bill') || lowerDesc.includes('electricity') || lowerDesc.includes('wifi')) {
          catId = 'cat_utilities';
        } else if (lowerDesc.includes('rent')) {
          catId = 'cat_housing';
        }

        migratedExpenses.push({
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
        });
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
      return { migrated: false, error: err.message };
    }
  }

  const migration = {
    checkAndMigrate,
    LEGACY_STORAGE_KEY,
    BACKUP_STORAGE_KEY
  };

  E.migration = migration;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, migration);
    module.exports.migration = migration;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
