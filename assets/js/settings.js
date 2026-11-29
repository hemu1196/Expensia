/**
 * Expensia - Settings Module
 * Profile, Preferences, Business Info, Category Manager & Data Operations
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaSettings = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  function applyTheme(theme) {
    const rootEl = document.documentElement;
    if (theme === 'dark') {
      rootEl.setAttribute('data-theme', 'dark');
    } else if (theme === 'light') {
      rootEl.removeAttribute('data-theme');
    } else {
      // System
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (prefersDark) {
        rootEl.setAttribute('data-theme', 'dark');
      } else {
        rootEl.removeAttribute('data-theme');
      }
    }
  }

  function toggleTheme() {
    const storage = root.ExpensiaStorage;
    const current = storage ? storage.getSettings().theme : 'system';
    let nextTheme = 'dark';
    if (current === 'dark') nextTheme = 'light';
    else if (current === 'light') nextTheme = 'system';
    else nextTheme = 'dark';

    if (storage) {
      storage.saveSettings({ theme: nextTheme });
    }
    applyTheme(nextTheme);
    return nextTheme;
  }

  async function clearAllApplicationData() {
    const db = root.ExpensiaDB;
    if (!db) return false;

    await Promise.all([
      db.clearStore('expenses'),
      db.clearStore('invoices'),
      db.clearStore('budgets'),
      db.clearStore('attachments')
    ]);

    // Reseed categories
    await db.clearStore('categories');
    await db.bulkAdd('categories', db.DEFAULT_CATEGORIES);

    return true;
  }

  return {
    applyTheme,
    toggleTheme,
    clearAllApplicationData
  };
});
