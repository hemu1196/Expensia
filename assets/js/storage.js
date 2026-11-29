/**
 * EXPENSIA - LocalStorage Preferences & Application Settings
 * Namespace: window.Expensia.storage
 */

(function (E) {
  'use strict';

  const SETTINGS_KEY = 'expensia_settings_v2';
  const MIGRATION_KEY = 'expensia_migrated_v2';

  const DEFAULT_SETTINGS = {
    userName: '',
    currency: 'INR',
    currencySymbol: '₹',
    dateFormat: 'DD MMM YYYY',
    firstDayOfWeek: 1, // Monday
    theme: 'system', // 'light' | 'dark' | 'system'
    accentColor: '#6366F1',
    businessInfo: {
      name: '',
      address: '',
      email: '',
      phone: '',
      gstNumber: '',
      logoData: null
    },
    invoiceDefaults: {
      prefix: 'INV',
      defaultTaxRate: 18,
      defaultPaymentTerms: 'Payment due within 15 days of invoice date.',
      defaultNotes: 'Thank you for your business!',
      nextNumber: 1
    }
  };

  function getSettings() {
    try {
      if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        businessInfo: { ...DEFAULT_SETTINGS.businessInfo, ...(parsed.businessInfo || {}) },
        invoiceDefaults: { ...DEFAULT_SETTINGS.invoiceDefaults, ...(parsed.invoiceDefaults || {}) }
      };
    } catch (e) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings(newSettings) {
    try {
      if (typeof localStorage === 'undefined') return false;
      const current = getSettings();
      const merged = {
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
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getNextInvoiceSequence() {
    return getSettings().invoiceDefaults.nextNumber || 1;
  }

  function incrementInvoiceSequence() {
    const settings = getSettings();
    const next = (settings.invoiceDefaults.nextNumber || 1) + 1;
    settings.invoiceDefaults.nextNumber = next;
    saveSettings(settings);
    return next;
  }

  function isMigrated() {
    try {
      return localStorage.getItem(MIGRATION_KEY) === 'true';
    } catch (e) {
      return false;
    }
  }

  function setMigrated(status = true) {
    try {
      localStorage.setItem(MIGRATION_KEY, status ? 'true' : 'false');
    } catch (e) {}
  }

  const storage = {
    getSettings,
    saveSettings,
    getNextInvoiceSequence,
    incrementInvoiceSequence,
    isMigrated,
    setMigrated,
    DEFAULT_SETTINGS
  };

  E.storage = storage;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, storage);
    module.exports.storage = storage;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
