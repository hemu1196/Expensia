/**
 * EXPENSIA - Complete JSON Backup & Restore Module
 * Namespace: window.Expensia.backup
 */

(function (E) {
  'use strict';

  async function createFullBackup() {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const storage = E.storage || (typeof window !== 'undefined' && window.Expensia && window.Expensia.storage);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);

    const [expenses, invoices, budgets, categories, attachments, history] = await Promise.all([
      db.getAll('expenses'),
      db.getAll('invoices'),
      db.getAll('budgets'),
      db.getAll('categories'),
      db.getAll('attachments'),
      db.getAll('history')
    ]);

    const settings = storage ? storage.getSettings() : {};

    const backupPayload = {
      appName: 'Expensia',
      appVersion: '2.0.0',
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      stats: {
        expensesCount: expenses.length,
        invoicesCount: invoices.length,
        budgetsCount: budgets.length,
        categoriesCount: categories.length,
        attachmentsCount: attachments.length
      },
      settings,
      expenses,
      invoices,
      budgets,
      categories,
      attachments,
      history
    };

    const jsonStr = JSON.stringify(backupPayload, null, 2);
    const todayStr = utils.getTodayISO();
    const fileName = `expensia_backup_${todayStr}.json`;

    if (typeof document !== 'undefined') {
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    return backupPayload;
  }

  async function restoreFromBackup(backupData, restoreMode = 'merge') {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const storage = E.storage || (typeof window !== 'undefined' && window.Expensia && window.Expensia.storage);
    const validation = E.validation || (typeof window !== 'undefined' && window.Expensia && window.Expensia.validation);

    const validationResult = validation.validateBackupJSON(backupData);
    if (!validationResult.isValid) {
      throw new Error(validationResult.error);
    }

    const payload = validationResult.data;

    if (restoreMode === 'replace') {
      await Promise.all([
        db.clearStore('expenses'),
        db.clearStore('invoices'),
        db.clearStore('budgets'),
        db.clearStore('categories'),
        db.clearStore('attachments'),
        db.clearStore('history')
      ]);

      if (payload.expenses && payload.expenses.length) await db.bulkAdd('expenses', payload.expenses);
      if (payload.invoices && payload.invoices.length) await db.bulkAdd('invoices', payload.invoices);
      if (payload.budgets && payload.budgets.length) await db.bulkAdd('budgets', payload.budgets);
      if (payload.categories && payload.categories.length) await db.bulkAdd('categories', payload.categories);
      if (payload.attachments && payload.attachments.length) await db.bulkAdd('attachments', payload.attachments);
      if (payload.history && payload.history.length) await db.bulkAdd('history', payload.history);
      if (payload.settings && storage) storage.saveSettings(payload.settings);

      return {
        mode: 'replace',
        restoredExpenses: (payload.expenses || []).length,
        restoredInvoices: (payload.invoices || []).length,
        restoredBudgets: (payload.budgets || []).length
      };
    } else {
      const [existingExpenses, existingInvoices, existingBudgets] = await Promise.all([
        db.getAll('expenses'),
        db.getAll('invoices'),
        db.getAll('budgets')
      ]);

      const existingExpenseIds = new Set(existingExpenses.map((e) => e.id));
      const existingFingerprints = new Set(
        existingExpenses.map((e) => `${e.date}_${(e.title || '').toLowerCase()}_${e.amount}`)
      );

      const expensesToAdd = (payload.expenses || []).filter((e) => {
        if (existingExpenseIds.has(e.id)) return false;
        const fp = `${e.date}_${(e.title || '').toLowerCase()}_${e.amount}`;
        return !existingFingerprints.has(fp);
      });

      const existingInvNumbers = new Set(existingInvoices.map((i) => i.invoiceNumber));
      const invoicesToAdd = (payload.invoices || []).filter((inv) => !existingInvNumbers.has(inv.invoiceNumber));

      const existingBudgetIds = new Set(existingBudgets.map((b) => b.id));
      const budgetsToAdd = (payload.budgets || []).filter((b) => !existingBudgetIds.has(b.id));

      if (expensesToAdd.length) await db.bulkAdd('expenses', expensesToAdd);
      if (invoicesToAdd.length) await db.bulkAdd('invoices', invoicesToAdd);
      if (budgetsToAdd.length) await db.bulkAdd('budgets', budgetsToAdd);
      if (payload.categories && payload.categories.length) await db.bulkAdd('categories', payload.categories);
      if (payload.attachments && payload.attachments.length) await db.bulkAdd('attachments', payload.attachments);

      return {
        mode: 'merge',
        restoredExpenses: expensesToAdd.length,
        skippedExpenses: (payload.expenses || []).length - expensesToAdd.length,
        restoredInvoices: invoicesToAdd.length,
        restoredBudgets: budgetsToAdd.length
      };
    }
  }

  const backup = {
    createFullBackup,
    restoreFromBackup
  };

  E.backup = backup;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, backup);
    module.exports.backup = backup;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
