/**
 * EXPENSIA - Centralized Database Module
 * IndexedDB (expensia_db) with automatic LocalStorage fallback
 * Namespace: window.Expensia.db
 */

(function (E) {
  'use strict';

  const DB_NAME = 'expensia_db';
  const DB_VERSION = 1;

  const DEFAULT_CATEGORIES = [
    { id: 'cat_food', name: 'Food & Dining', icon: '🍔', color: '#F59E0B', isCustom: false },
    { id: 'cat_groceries', name: 'Groceries', icon: '🛒', color: '#10B981', isCustom: false },
    { id: 'cat_transport', name: 'Transportation', icon: '🚗', color: '#3B82F6', isCustom: false },
    { id: 'cat_shopping', name: 'Shopping', icon: '🛍️', color: '#EC4899', isCustom: false },
    { id: 'cat_housing', name: 'Housing & Rent', icon: '🏠', color: '#8B5CF6', isCustom: false },
    { id: 'cat_utilities', name: 'Utilities', icon: '⚡', color: '#06B6D4', isCustom: false },
    { id: 'cat_health', name: 'Healthcare', icon: '💊', color: '#EF4444', isCustom: false },
    { id: 'cat_education', name: 'Education', icon: '📚', color: '#14B8A6', isCustom: false },
    { id: 'cat_entertainment', name: 'Entertainment', icon: '🎬', color: '#F97316', isCustom: false },
    { id: 'cat_travel', name: 'Travel', icon: '✈️', color: '#6366F1', isCustom: false },
    { id: 'cat_personal', name: 'Personal Care', icon: '✨', color: '#D946EF', isCustom: false },
    { id: 'cat_business', name: 'Business', icon: '💼', color: '#64748B', isCustom: false },
    { id: 'cat_other', name: 'Other', icon: '📌', color: '#94A3B8', isCustom: false }
  ];

  let dbInstance = null;
  let useFallback = false;

  // LocalStorage Fallback Helpers
  function getLSStore(storeName) {
    try {
      const raw = localStorage.getItem(`expensia_ls_${storeName}`);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function setLSStore(storeName, items) {
    try {
      localStorage.setItem(`expensia_ls_${storeName}`, JSON.stringify(items));
    } catch (e) {
      console.warn('LocalStorage save failed:', e);
    }
  }

  function openDatabase() {
    if (dbInstance) return Promise.resolve(dbInstance);

    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        useFallback = true;
        seedFallbackCategories();
        resolve(null);
        return;
      }

      let req;
      try {
        req = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        useFallback = true;
        seedFallbackCategories();
        resolve(null);
        return;
      }

      req.onupgradeneeded = (event) => {
        const db = event.target.result;

        // 1. Expenses Store
        if (!db.objectStoreNames.contains('expenses')) {
          const s = db.createObjectStore('expenses', { keyPath: 'id' });
          s.createIndex('date', 'date', { unique: false });
          s.createIndex('category', 'category', { unique: false });
          s.createIndex('paymentMethod', 'paymentMethod', { unique: false });
          s.createIndex('createdAt', 'createdAt', { unique: false });
        }

        // 2. Invoices Store
        if (!db.objectStoreNames.contains('invoices')) {
          const s = db.createObjectStore('invoices', { keyPath: 'id' });
          s.createIndex('invoiceNumber', 'invoiceNumber', { unique: true });
          s.createIndex('type', 'type', { unique: false });
          s.createIndex('issueDate', 'issueDate', { unique: false });
          s.createIndex('status', 'status', { unique: false });
          s.createIndex('createdAt', 'createdAt', { unique: false });
        }

        // 3. Budgets Store
        if (!db.objectStoreNames.contains('budgets')) {
          const s = db.createObjectStore('budgets', { keyPath: 'id' });
          s.createIndex('monthYear', 'monthYear', { unique: false });
          s.createIndex('category', 'category', { unique: false });
        }

        // 4. Categories Store
        if (!db.objectStoreNames.contains('categories')) {
          const s = db.createObjectStore('categories', { keyPath: 'id' });
          s.createIndex('name', 'name', { unique: true });
          s.createIndex('isCustom', 'isCustom', { unique: false });
        }

        // 5. Attachments Store
        if (!db.objectStoreNames.contains('attachments')) {
          const s = db.createObjectStore('attachments', { keyPath: 'id' });
          s.createIndex('expenseId', 'expenseId', { unique: false });
        }

        // 6. History / Activity Log Store
        if (!db.objectStoreNames.contains('history')) {
          const s = db.createObjectStore('history', { keyPath: 'id' });
          s.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };

      req.onsuccess = async (event) => {
        dbInstance = event.target.result;
        try {
          const catCount = await getCount('categories');
          if (catCount === 0) {
            await bulkAdd('categories', DEFAULT_CATEGORIES);
          }
        } catch (e) {
          console.warn('Category seed warning:', e);
        }
        resolve(dbInstance);
      };

      req.onerror = () => {
        useFallback = true;
        seedFallbackCategories();
        resolve(null);
      };

      req.onblocked = () => {
        console.warn('IndexedDB upgrade blocked by another active tab.');
      };
    });
  }

  function seedFallbackCategories() {
    const existing = getLSStore('categories');
    if (!existing || existing.length === 0) {
      setLSStore('categories', DEFAULT_CATEGORIES);
    }
  }

  async function getStore(storeName, mode = 'readonly') {
    const db = await openDatabase();
    if (!db || useFallback) return null;
    const tx = db.transaction(storeName, mode);
    return tx.objectStore(storeName);
  }

  function getAll(storeName) {
    if (useFallback || !dbInstance) {
      return Promise.resolve(getLSStore(storeName));
    }
    return new Promise(async (resolve) => {
      try {
        const store = await getStore(storeName, 'readonly');
        if (!store) return resolve(getLSStore(storeName));
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve(getLSStore(storeName));
      } catch (e) {
        resolve(getLSStore(storeName));
      }
    });
  }

  function getById(storeName, id) {
    if (useFallback || !dbInstance) {
      const items = getLSStore(storeName);
      return Promise.resolve(items.find((item) => item.id === id) || null);
    }
    return new Promise(async (resolve) => {
      try {
        const store = await getStore(storeName, 'readonly');
        if (!store) return resolve(null);
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  function getCount(storeName) {
    if (useFallback || !dbInstance) {
      return Promise.resolve(getLSStore(storeName).length);
    }
    return new Promise(async (resolve) => {
      try {
        const store = await getStore(storeName, 'readonly');
        if (!store) return resolve(0);
        const req = store.count();
        req.onsuccess = () => resolve(req.result || 0);
        req.onerror = () => resolve(0);
      } catch (e) {
        resolve(0);
      }
    });
  }

  function add(storeName, item) {
    if (useFallback || !dbInstance) {
      const items = getLSStore(storeName);
      items.push(item);
      setLSStore(storeName, items);
      return Promise.resolve(item);
    }
    return new Promise(async (resolve, reject) => {
      try {
        const store = await getStore(storeName, 'readwrite');
        const req = store.add(item);
        req.onsuccess = () => resolve(item);
        req.onerror = () => reject(req.error);
      } catch (e) {
        // Fallback to localstorage on transaction failure
        const items = getLSStore(storeName);
        items.push(item);
        setLSStore(storeName, items);
        resolve(item);
      }
    });
  }

  function put(storeName, item) {
    if (useFallback || !dbInstance) {
      const items = getLSStore(storeName);
      const idx = items.findIndex((i) => i.id === item.id);
      if (idx !== -1) items[idx] = item;
      else items.push(item);
      setLSStore(storeName, items);
      return Promise.resolve(item);
    }
    return new Promise(async (resolve, reject) => {
      try {
        const store = await getStore(storeName, 'readwrite');
        const req = store.put(item);
        req.onsuccess = () => resolve(item);
        req.onerror = () => reject(req.error);
      } catch (e) {
        const items = getLSStore(storeName);
        const idx = items.findIndex((i) => i.id === item.id);
        if (idx !== -1) items[idx] = item;
        else items.push(item);
        setLSStore(storeName, items);
        resolve(item);
      }
    });
  }

  function deleteItem(storeName, id) {
    if (useFallback || !dbInstance) {
      let items = getLSStore(storeName);
      items = items.filter((i) => i.id !== id);
      setLSStore(storeName, items);
      return Promise.resolve(true);
    }
    return new Promise(async (resolve) => {
      try {
        const store = await getStore(storeName, 'readwrite');
        const req = store.delete(id);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch (e) {
        let items = getLSStore(storeName);
        items = items.filter((i) => i.id !== id);
        setLSStore(storeName, items);
        resolve(true);
      }
    });
  }

  function bulkAdd(storeName, items) {
    if (!items || !items.length) return Promise.resolve([]);
    if (useFallback || !dbInstance) {
      const existing = getLSStore(storeName);
      const map = new Map(existing.map((i) => [i.id, i]));
      items.forEach((item) => map.set(item.id, item));
      setLSStore(storeName, Array.from(map.values()));
      return Promise.resolve(items);
    }
    return new Promise(async (resolve) => {
      try {
        const db = await openDatabase();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        items.forEach((item) => store.put(item));
        tx.oncomplete = () => resolve(items);
        tx.onerror = () => {
          // Fallback
          const existing = getLSStore(storeName);
          const map = new Map(existing.map((i) => [i.id, i]));
          items.forEach((item) => map.set(item.id, item));
          setLSStore(storeName, Array.from(map.values()));
          resolve(items);
        };
      } catch (e) {
        resolve(items);
      }
    });
  }

  function bulkDelete(storeName, ids) {
    if (!ids || !ids.length) return Promise.resolve(0);
    const idSet = new Set(ids);
    if (useFallback || !dbInstance) {
      let items = getLSStore(storeName);
      items = items.filter((i) => !idSet.has(i.id));
      setLSStore(storeName, items);
      return Promise.resolve(ids.length);
    }
    return new Promise(async (resolve) => {
      try {
        const db = await openDatabase();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        ids.forEach((id) => store.delete(id));
        tx.oncomplete = () => resolve(ids.length);
        tx.onerror = () => resolve(0);
      } catch (e) {
        resolve(0);
      }
    });
  }

  function clearStore(storeName) {
    if (useFallback || !dbInstance) {
      setLSStore(storeName, []);
      return Promise.resolve(true);
    }
    return new Promise(async (resolve) => {
      try {
        const store = await getStore(storeName, 'readwrite');
        const req = store.clear();
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch (e) {
        setLSStore(storeName, []);
        resolve(true);
      }
    });
  }

  async function getStorageEstimate() {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        const usage = estimate.usage || 0;
        const quota = estimate.quota || 0;
        return {
          usageFormatted: formatBytes(usage),
          quotaFormatted: formatBytes(quota),
          percentage: quota ? Math.round((usage / quota) * 100) : 0,
          isFallback: useFallback
        };
      } catch (e) {}
    }
    return {
      usageFormatted: 'Local',
      quotaFormatted: 'Unlimited',
      percentage: 0,
      isFallback: useFallback
    };
  }

  function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  const db = {
    openDatabase,
    getAll,
    getById,
    getCount,
    add,
    put,
    deleteItem,
    bulkAdd,
    bulkDelete,
    clearStore,
    getStorageEstimate,
    isFallbackActive: () => useFallback,
    DEFAULT_CATEGORIES
  };

  E.db = db;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, db);
    module.exports.db = db;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
