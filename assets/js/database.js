/**
 * Expensia - IndexedDB Centralized Database Module
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaDB = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  const DB_NAME = 'expensia_db';
  const DB_VERSION = 1;

  const DEFAULT_CATEGORIES = [
    { id: 'cat_food', name: 'Food & Dining', icon: '🍔', color: '#f59e0b', isCustom: false },
    { id: 'cat_groceries', name: 'Groceries', icon: '🛒', color: '#10b981', isCustom: false },
    { id: 'cat_transport', name: 'Transportation', icon: '🚗', color: '#3b82f6', isCustom: false },
    { id: 'cat_shopping', name: 'Shopping', icon: '🛍️', color: '#ec4899', isCustom: false },
    { id: 'cat_housing', name: 'Housing & Rent', icon: '🏠', color: '#8b5cf6', isCustom: false },
    { id: 'cat_utilities', name: 'Utilities', icon: '⚡', color: '#06b6d4', isCustom: false },
    { id: 'cat_health', name: 'Healthcare', icon: '💊', color: '#ef4444', isCustom: false },
    { id: 'cat_education', name: 'Education', icon: '📚', color: '#14b8a6', isCustom: false },
    { id: 'cat_entertainment', name: 'Entertainment', icon: '🎬', color: '#f97316', isCustom: false },
    { id: 'cat_travel', name: 'Travel', icon: '✈️', color: '#6366f1', isCustom: false },
    { id: 'cat_personal', name: 'Personal Care', icon: '✨', color: '#d946ef', isCustom: false },
    { id: 'cat_business', name: 'Business', icon: '💼', color: '#64748b', isCustom: false },
    { id: 'cat_other', name: 'Other', icon: '📌', color: '#94a3b8', isCustom: false }
  ];

  let dbInstance = null;

  function openDatabase() {
    if (dbInstance) return Promise.resolve(dbInstance);

    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is not supported on this device/browser.'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        // 1. Expenses Store
        if (!db.objectStoreNames.contains('expenses')) {
          const expenseStore = db.createObjectStore('expenses', { keyPath: 'id' });
          expenseStore.createIndex('date', 'date', { unique: false });
          expenseStore.createIndex('category', 'category', { unique: false });
          expenseStore.createIndex('paymentMethod', 'paymentMethod', { unique: false });
          expenseStore.createIndex('createdAt', 'createdAt', { unique: false });
        }

        // 2. Invoices Store
        if (!db.objectStoreNames.contains('invoices')) {
          const invoiceStore = db.createObjectStore('invoices', { keyPath: 'id' });
          invoiceStore.createIndex('invoiceNumber', 'invoiceNumber', { unique: true });
          invoiceStore.createIndex('type', 'type', { unique: false }); // 'customer' or 'statement'
          invoiceStore.createIndex('issueDate', 'issueDate', { unique: false });
          invoiceStore.createIndex('status', 'status', { unique: false });
          invoiceStore.createIndex('createdAt', 'createdAt', { unique: false });
        }

        // 3. Budgets Store
        if (!db.objectStoreNames.contains('budgets')) {
          const budgetStore = db.createObjectStore('budgets', { keyPath: 'id' });
          budgetStore.createIndex('monthYear', 'monthYear', { unique: false });
          budgetStore.createIndex('category', 'category', { unique: false });
        }

        // 4. Categories Store
        if (!db.objectStoreNames.contains('categories')) {
          const catStore = db.createObjectStore('categories', { keyPath: 'id' });
          catStore.createIndex('name', 'name', { unique: true });
          catStore.createIndex('isCustom', 'isCustom', { unique: false });
        }

        // 5. Attachments Store
        if (!db.objectStoreNames.contains('attachments')) {
          const attachStore = db.createObjectStore('attachments', { keyPath: 'id' });
          attachStore.createIndex('expenseId', 'expenseId', { unique: false });
          attachStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };

      request.onsuccess = async (event) => {
        dbInstance = event.target.result;

        // Seed default categories if empty
        try {
          const count = await getCount('categories');
          if (count === 0) {
            await bulkAdd('categories', DEFAULT_CATEGORIES);
          }
        } catch (e) {
          console.warn('Category seed check failed:', e);
        }

        resolve(dbInstance);
      };

      request.onerror = (event) => {
        reject(new Error('IndexedDB error: ' + (event.target.error ? event.target.error.message : 'Unknown')));
      };

      request.onblocked = () => {
        console.warn('IndexedDB upgrade blocked by another open tab.');
      };
    });
  }

  function getStore(storeName, mode = 'readonly') {
    return openDatabase().then((db) => {
      const tx = db.transaction(storeName, mode);
      return tx.objectStore(storeName);
    });
  }

  function getAll(storeName) {
    return new Promise(async (resolve, reject) => {
      try {
        const store = await getStore(storeName, 'readonly');
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  function getById(storeName, id) {
    return new Promise(async (resolve, reject) => {
      try {
        const store = await getStore(storeName, 'readonly');
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  function getByIndex(storeName, indexName, value) {
    return new Promise(async (resolve, reject) => {
      try {
        const store = await getStore(storeName, 'readonly');
        const index = store.index(indexName);
        const req = index.getAll(value);
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  function getCount(storeName) {
    return new Promise(async (resolve, reject) => {
      try {
        const store = await getStore(storeName, 'readonly');
        const req = store.count();
        req.onsuccess = () => resolve(req.result || 0);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  function add(storeName, item) {
    return new Promise(async (resolve, reject) => {
      try {
        const db = await openDatabase();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.add(item);
        req.onsuccess = () => resolve(item);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  function put(storeName, item) {
    return new Promise(async (resolve, reject) => {
      try {
        const db = await openDatabase();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.put(item);
        req.onsuccess = () => resolve(item);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  function deleteItem(storeName, id) {
    return new Promise(async (resolve, reject) => {
      try {
        const db = await openDatabase();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.delete(id);
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  function bulkAdd(storeName, items) {
    if (!items || !items.length) return Promise.resolve([]);
    return new Promise(async (resolve, reject) => {
      try {
        const db = await openDatabase();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);

        items.forEach((item) => store.put(item));

        tx.oncomplete = () => resolve(items);
        tx.onerror = () => reject(tx.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  function bulkDelete(storeName, ids) {
    if (!ids || !ids.length) return Promise.resolve(0);
    return new Promise(async (resolve, reject) => {
      try {
        const db = await openDatabase();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);

        ids.forEach((id) => store.delete(id));

        tx.oncomplete = () => resolve(ids.length);
        tx.onerror = () => reject(tx.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  function clearStore(storeName) {
    return new Promise(async (resolve, reject) => {
      try {
        const db = await openDatabase();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.clear();
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  async function getStorageEstimate() {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        return {
          usage: estimate.usage || 0,
          quota: estimate.quota || 0,
          usageFormatted: formatBytes(estimate.usage || 0),
          quotaFormatted: formatBytes(estimate.quota || 0),
          percentage: estimate.quota ? Math.round(((estimate.usage || 0) / estimate.quota) * 100) : 0
        };
      } catch (e) {
        console.warn('Storage estimate failed:', e);
      }
    }
    return { usage: 0, quota: 0, usageFormatted: 'Unknown', quotaFormatted: 'Unknown', percentage: 0 };
  }

  function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  return {
    openDatabase,
    getAll,
    getById,
    getByIndex,
    getCount,
    add,
    put,
    deleteItem,
    bulkAdd,
    bulkDelete,
    clearStore,
    getStorageEstimate,
    DEFAULT_CATEGORIES
  };
});
