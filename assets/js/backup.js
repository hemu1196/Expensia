/**
 * Expensia - Complete JSON Backup & Restore Module
 * Full data backup, duplicate detection, schema validation & merge/replace options.
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaBackup = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  async function createFullBackup() {
    const db = root.ExpensiaDB;
    const storage = root.ExpensiaStorage;
    const utils = root.ExpensiaUtils;

    const [expenses, invoices, budgets, categories, attachments] = await Promise.all([
      db.getAll('expenses'),
      db.getAll('invoices'),
      db.getAll('budgets'),
      db.getAll('categories'),
      db.getAll('attachments')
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
      attachments
    };

    const jsonStr = JSON.stringify(backupPayload, null, 2);
    const todayStr = utils.getTodayISO();
    const fileName = `expensia_backup_${todayStr}.json`;

    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return backupPayload.stats;
  }

  async function restoreFromBackup(backupData, restoreMode = 'merge') {
    const db = root.ExpensiaDB;
    const storage = root.ExpensiaStorage;
    const validation = root.ExpensiaValidation;

    const validationResult = validation.validateBackupJSON(backupData);
    if (!validationResult.isValid) {
      throw new Error(validationResult.error);
    }

    const payload = validationResult.data;

    if (restoreMode === 'replace') {
      // Clear existing stores
      await Promise.all([
        db.clearStore('expenses'),
        db.clearStore('invoices'),
        db.clearStore('budgets'),
        db.clearStore('categories'),
        db.clearStore('attachments')
      ]);

      if (payload.expenses && payload.expenses.length) await db.bulkAdd('expenses', payload.expenses);
      if (payload.invoices && payload.invoices.length) await db.bulkAdd('invoices', payload.invoices);
      if (payload.budgets && payload.budgets.length) await db.bulkAdd('budgets', payload.budgets);
      if (payload.categories && payload.categories.length) await db.bulkAdd('categories', payload.categories);
      if (payload.attachments && payload.attachments.length) await db.bulkAdd('attachments', payload.attachments);
      if (payload.settings && storage) storage.saveSettings(payload.settings);

      return {
        mode: 'replace',
        restoredExpenses: (payload.expenses || []).length,
        restoredInvoices: (payload.invoices || []).length,
        restoredBudgets: (payload.budgets || []).length
      };
    } else {
      // Merge mode: check existing records to detect duplicates
      const [existingExpenses, existingInvoices, existingBudgets] = await Promise.all([
        db.getAll('expenses'),
        db.getAll('invoices'),
        db.getAll('budgets')
      ]);

      const existingExpenseIds = new Set(existingExpenses.map((e) => e.id));
      const existingExpenseFingerprints = new Set(
        existingExpenses.map((e) => `${e.date}_${(e.title || '').toLowerCase()}_${e.amount}`)
      );

      const expensesToAdd = (payload.expenses || []).filter((e) => {
        if (existingExpenseIds.has(e.id)) return false;
        const fp = `${e.date}_${(e.title || '').toLowerCase()}_${e.amount}`;
        return !existingExpenseFingerprints.has(fp);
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

  return {
    createFullBackup,
    restoreFromBackup
  };
});
