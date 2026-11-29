/**
 * EXPENSIA - Settings & Theme Configuration Module
 * Namespace: window.Expensia.settings
 */

(function (E) {
  'use strict';

  function applyTheme(theme) {
    if (typeof document === 'undefined') return;
    const rootEl = document.documentElement;
    if (theme === 'dark') {
      rootEl.setAttribute('data-theme', 'dark');
    } else if (theme === 'light') {
      rootEl.removeAttribute('data-theme');
    } else {
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (prefersDark) rootEl.setAttribute('data-theme', 'dark');
      else rootEl.removeAttribute('data-theme');
    }
  }

  function toggleTheme() {
    const storage = E.storage || (typeof window !== 'undefined' && window.Expensia && window.Expensia.storage);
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

  async function resetAllApplicationData() {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    if (!db) return false;

    await Promise.all([
      db.clearStore('expenses'),
      db.clearStore('invoices'),
      db.clearStore('budgets'),
      db.clearStore('attachments'),
      db.clearStore('history')
    ]);

    await db.clearStore('categories');
    await db.bulkAdd('categories', db.DEFAULT_CATEGORIES);
    return true;
  }

  const settings = {
    applyTheme,
    toggleTheme,
    resetAllApplicationData
  };

  E.settings = settings;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, settings);
    module.exports.settings = settings;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
