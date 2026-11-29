/**
 * Expensia - LocalStorage Preferences & Application Settings
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaStorage = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  const STORAGE_KEY_SETTINGS = 'expensia_settings_v1';
  const STORAGE_KEY_MIGRATION = 'expensia_migrated_v2';
  const STORAGE_KEY_SEQ = 'expensia_inv_seq';

  const DEFAULT_SETTINGS = {
    userName: '',
    currency: 'INR',
    currencySymbol: '₹',
    dateFormat: 'DD MMM YYYY',
    firstDayOfWeek: 1, // Monday
    theme: 'system', // 'light' | 'dark' | 'system'
    businessInfo: {
      name: '',
      address: '',
      email: '',
      phone: '',
      gstNumber: '',
      website: ''
    },
    invoiceDefaults: {
      prefix: 'INV',
      defaultTaxRate: 18, // 18% GST default in India
      defaultPaymentTerms: 'Payment due within 15 days of invoice date.',
      defaultNotes: 'Thank you for your business!',
      nextNumber: 1
    }
  };

  function getSettings() {
    try {
      if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
      const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        businessInfo: { ...DEFAULT_SETTINGS.businessInfo, ...(parsed.businessInfo || {}) },
        invoiceDefaults: { ...DEFAULT_SETTINGS.invoiceDefaults, ...(parsed.invoiceDefaults || {}) }
      };
    } catch (e) {
      console.error('Error loading settings from localStorage:', e);
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings(newSettings) {
    try {
      if (typeof localStorage === 'undefined') return false;
      const current = getSettings();
      const updated = {
        ...current,
        ...newSettings,
        businessInfo: {
          ...current.businessInfo,
          ...((newSettings && newSettings.businessInfo) || {})
        },
        invoiceDefaults: {
          ...current.invoiceDefaults,
          ...((newSettings && newSettings.invoiceDefaults) || {})
        }
      };
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(updated));
      return true;
    } catch (e) {
      console.error('Error saving settings to localStorage:', e);
      return false;
    }
  }

  function getNextInvoiceSequence() {
    try {
      const settings = getSettings();
      return settings.invoiceDefaults.nextNumber || 1;
    } catch (e) {
      return 1;
    }
  }

  function incrementInvoiceSequence() {
    try {
      const settings = getSettings();
      const next = (settings.invoiceDefaults.nextNumber || 1) + 1;
      settings.invoiceDefaults.nextNumber = next;
      saveSettings(settings);
      return next;
    } catch (e) {
      return 1;
    }
  }

  function isMigrated() {
    try {
      return localStorage.getItem(STORAGE_KEY_MIGRATION) === 'true';
    } catch (e) {
      return false;
    }
  }

  function setMigrated(status = true) {
    try {
      localStorage.setItem(STORAGE_KEY_MIGRATION, status ? 'true' : 'false');
    } catch (e) {}
  }

  return {
    getSettings,
    saveSettings,
    getNextInvoiceSequence,
    incrementInvoiceSequence,
    isMigrated,
    setMigrated,
    DEFAULT_SETTINGS
  };
});
