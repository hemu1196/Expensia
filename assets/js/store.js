/**
 * EXPENSIA - Central Reactive Store & Event Bus
 * Single Source of Truth for real-time state, optimistic mutations,
 * memoized selectors, multi-tab sync, and live-time reactivity.
 *
 * Namespace: window.Expensia.store & window.Expensia.bus
 */

(function (E) {
  'use strict';

  // --- 1. LIGHTWEIGHT PUBSUB EVENT BUS ---
  const bus = {
    listeners: {},

    on(event, fn) {
      if (!this.listeners[event]) this.listeners[event] = [];
      this.listeners[event].push(fn);
      return () => this.off(event, fn);
    },

    off(event, fn) {
      if (!this.listeners[event]) return;
      this.listeners[event] = this.listeners[event].filter((cb) => cb !== fn);
    },

    emit(event, data) {
      if (!this.listeners[event]) return;
      // Copy array to guard against modifications during notification
      const list = this.listeners[event].slice();
      for (let i = 0; i < list.length; i++) {
        try {
          list[i](data);
        } catch (err) {
          console.error(`[Expensia.bus] Error in listener for "${event}":`, err);
        }
      }
    }
  };

  // --- 2. IN-MEMORY STATE STORE ---
  const state = {
    initialized: false,
    expenses: [],
    invoices: [],
    budgets: [],
    categories: [],
    history: [],
    settings: {},
    ui: {
      currentView: 'dashboard',
      selectedMonth: new Date().getMonth(),
      selectedYear: new Date().getFullYear(),
      filters: {
        search: '',
        category: '',
        paymentMethod: '',
        dateFrom: '',
        dateTo: '',
        minAmount: '',
        maxAmount: '',
        sortBy: 'date-desc'
      },
      invoiceSubtab: 'customer',
      sidebarCollapsed: false
    },
    undoStack: null // Holds { items: [...], type: 'single'|'bulk', timerId }
  };

  // BroadcastChannel for instant multi-tab sync
  let syncChannel = null;
  const SYNC_CHANNEL_NAME = 'expensia_multi_tab_sync';
  const STORAGE_SYNC_KEY = 'expensia_tab_sync_tick';

  function initMultiTabSync() {
    if (typeof window === 'undefined') return;

    if ('BroadcastChannel' in window) {
      try {
        syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        syncChannel.onmessage = async (event) => {
          if (event.data && event.data.action) {
            await reloadDataFromDB(event.data.action);
          }
        };
      } catch (e) {
        syncChannel = null;
      }
    }

    // Fallback: localStorage storage event (supported in all browsers & protocols)
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('storage', async (e) => {
        if (e.key === STORAGE_SYNC_KEY && e.newValue) {
          try {
            const payload = JSON.parse(e.newValue);
            if (payload && payload.action) {
              await reloadDataFromDB(payload.action);
            }
          } catch (err) {}
        }
      });
    }
  }

  function broadcastChange(actionType) {
    if (typeof window === 'undefined') return;

    if (syncChannel) {
      try {
        syncChannel.postMessage({ action: actionType, timestamp: Date.now() });
      } catch (e) {}
    }

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_SYNC_KEY, JSON.stringify({ action: actionType, timestamp: Date.now() }));
      } catch (e) {}
    }
  }

  async function reloadDataFromDB(actionType) {
    const db = E.db;
    if (!db) return;

    try {
      if (!actionType || actionType.includes('expenses') || actionType.includes('all')) {
        state.expenses = await db.getAll('expenses');
        sortExpenses();
        bus.emit('expenses:changed', { source: 'sync' });
      }
      if (!actionType || actionType.includes('invoices') || actionType.includes('all')) {
        state.invoices = await db.getAll('invoices');
        bus.emit('invoices:changed', { source: 'sync' });
      }
      if (!actionType || actionType.includes('budgets') || actionType.includes('all')) {
        state.budgets = await db.getAll('budgets');
        bus.emit('budgets:changed', { source: 'sync' });
      }
      if (!actionType || actionType.includes('categories') || actionType.includes('all')) {
        state.categories = await db.getAll('categories');
        bus.emit('categories:changed', { source: 'sync' });
      }
      if (!actionType || actionType.includes('history') || actionType.includes('all')) {
        state.history = await db.getAll('history');
        bus.emit('history:changed', { source: 'sync' });
      }
      if (!actionType || actionType.includes('settings') || actionType.includes('all')) {
        if (E.storage) state.settings = E.storage.getSettings();
        bus.emit('settings:changed', { source: 'sync' });
      }
    } catch (err) {
      console.warn('[Expensia.store] Failed to reload synced data:', err);
    }
  }

  function sortExpenses() {
    state.expenses.sort((a, b) => {
      const da = new Date(a.date).getTime() || 0;
      const db = new Date(b.date).getTime() || 0;
      if (db !== da) return db - da;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }

  // --- 3. PERSISTENT UI STATE ---
  function loadPersistedUIState() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem('expensia_ui_state');
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          if (saved.currentView) state.ui.currentView = saved.currentView;
          if (typeof saved.selectedMonth === 'number') state.ui.selectedMonth = saved.selectedMonth;
          if (typeof saved.selectedYear === 'number') state.ui.selectedYear = saved.selectedYear;
          if (saved.invoiceSubtab) state.ui.invoiceSubtab = saved.invoiceSubtab;
          if (typeof saved.sidebarCollapsed === 'boolean') state.ui.sidebarCollapsed = saved.sidebarCollapsed;
          if (saved.filters) Object.assign(state.ui.filters, saved.filters);
        }
      }
    } catch (e) {}
  }

  function persistUIState() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem('expensia_ui_state', JSON.stringify(state.ui));
    } catch (e) {}
  }

  // --- 4. LIVE TIME CHECK ---
  let lastCheckedDay = new Date().getDate();

  function setupLiveTimeWatcher() {
    if (typeof window === 'undefined') return;

    function checkLiveDate() {
      const today = new Date().getDate();
      if (today !== lastCheckedDay) {
        lastCheckedDay = today;
        bus.emit('day:changed', { date: new Date() });
        bus.emit('invoices:changed', { reason: 'date_rollover' });
      }
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkLiveDate();
      });
    }

    const timer = setInterval(checkLiveDate, 60000); // Check once a minute
    if (timer && typeof timer.unref === 'function') timer.unref();
  }

  // --- 5. STORE INITIALIZATION ---
  async function init() {
    if (state.initialized) return;

    loadPersistedUIState();

    const db = E.db;
    const storage = E.storage;

    if (storage) {
      state.settings = storage.getSettings();
    }

    if (db) {
      try {
        await db.openDatabase();
        state.categories = await db.getAll('categories');
        if (!state.categories || !state.categories.length) {
          state.categories = db.DEFAULT_CATEGORIES ? db.DEFAULT_CATEGORIES.slice() : [];
          if (state.categories.length) await db.bulkAdd('categories', state.categories);
        }

        state.expenses = await db.getAll('expenses');
        sortExpenses();

        state.invoices = await db.getAll('invoices');
        state.budgets = await db.getAll('budgets');
        state.history = await db.getAll('history');
      } catch (err) {
        console.error('[Expensia.store] DB load failed:', err);
      }
    }

    initMultiTabSync();
    setupLiveTimeWatcher();
    state.initialized = true;

    bus.emit('store:ready', {
      expenseCount: state.expenses.length,
      invoiceCount: state.invoices.length,
      budgetCount: state.budgets.length
    });
  }

  // --- 6. STORE ACTIONS (OPTIMISTIC + ROLLBACK + REAL-TIME EVENTS) ---

  /**
   * Add a new expense
   */
  async function addExpense(expenseData) {
    const utils = E.utils;
    const db = E.db;
    const validation = E.validation;

    // Validate
    if (validation) {
      const v = validation.validateExpense(expenseData);
      if (!v.isValid) {
        const msg = Array.isArray(v.errors) ? v.errors.map((e) => e.message || JSON.stringify(e)).join(', ') : Object.values(v.errors).join(', ');
        throw new Error(msg);
      }
    }

    const id = expenseData.id || (utils ? utils.generateId('exp_') : 'exp_' + Date.now());
    const amountVal = parseFloat(expenseData.amount) || 0;
    const amountPaise = utils ? utils.toPaise(amountVal) : Math.round(amountVal * 100);

    const newExpense = {
      ...expenseData,
      id,
      amount: utils ? utils.fromPaise(amountPaise) : amountPaise / 100,
      amountPaise,
      reimbursable: Boolean(expenseData.reimbursable),
      createdAt: expenseData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // Optimistic insert into state
    state.expenses.unshift(newExpense);
    sortExpenses();
    bus.emit('expenses:changed', { action: 'add', expense: newExpense });

    // Asynchronous IndexedDB write
    try {
      if (db) await db.add('expenses', newExpense);

      // Audit Log
      const logEntry = {
        id: utils ? utils.generateId('hist_') : 'hist_' + Date.now(),
        action: 'add',
        entityType: 'expense',
        entityId: id,
        description: `Added expense "${newExpense.title}" of ${utils ? utils.formatINR(newExpense.amount) : '₹' + newExpense.amount}`,
        timestamp: new Date().toISOString()
      };
      state.history.unshift(logEntry);
      bus.emit('history:changed', { action: 'add', log: logEntry });
      if (db) await db.add('history', logEntry);

      broadcastChange('expenses');
      return newExpense;
    } catch (err) {
      // Rollback on failure
      state.expenses = state.expenses.filter((e) => e.id !== id);
      bus.emit('expenses:changed', { action: 'rollback', error: err });
      if (utils) utils.showToast('Failed to save expense: ' + err.message, 'danger');
      throw err;
    }
  }

  /**
   * Update an existing expense
   */
  async function updateExpense(id, updates) {
    const utils = E.utils;
    const db = E.db;
    const validation = E.validation;

    const index = state.expenses.findIndex((e) => e.id === id);
    if (index === -1) throw new Error('Expense not found.');

    const previousCopy = { ...state.expenses[index] };

    // Merge updates
    const merged = { ...previousCopy, ...updates, id, updatedAt: new Date().toISOString() };
    if (updates.amount !== undefined) {
      const amtVal = parseFloat(updates.amount) || 0;
      merged.amountPaise = utils ? utils.toPaise(amtVal) : Math.round(amtVal * 100);
      merged.amount = utils ? utils.fromPaise(merged.amountPaise) : merged.amountPaise / 100;
    }

    if (validation) {
      const v = validation.validateExpense(merged);
      if (!v.isValid) {
        const msg = Array.isArray(v.errors) ? v.errors.map((e) => e.message || JSON.stringify(e)).join(', ') : Object.values(v.errors).join(', ');
        throw new Error(msg);
      }
    }

    // Optimistic update
    state.expenses[index] = merged;
    sortExpenses();
    bus.emit('expenses:changed', { action: 'update', expense: merged });

    try {
      if (db) await db.put('expenses', merged);

      // Audit Log
      const logEntry = {
        id: utils ? utils.generateId('hist_') : 'hist_' + Date.now(),
        action: 'edit',
        entityType: 'expense',
        entityId: id,
        description: `Updated expense "${merged.title}"`,
        timestamp: new Date().toISOString()
      };
      state.history.unshift(logEntry);
      bus.emit('history:changed', { action: 'edit', log: logEntry });
      if (db) await db.add('history', logEntry);

      broadcastChange('expenses');
      return merged;
    } catch (err) {
      // Rollback
      state.expenses[index] = previousCopy;
      sortExpenses();
      bus.emit('expenses:changed', { action: 'rollback', error: err });
      if (utils) utils.showToast('Failed to update expense: ' + err.message, 'danger');
      throw err;
    }
  }

  /**
   * Delete an expense with 6-second Undo option
   */
  async function deleteExpense(id) {
    const utils = E.utils;
    const db = E.db;

    const index = state.expenses.findIndex((e) => e.id === id);
    if (index === -1) return false;

    const targetExpense = state.expenses[index];

    // Cancel existing undo timer
    if (state.undoStack && state.undoStack.timerId) {
      clearTimeout(state.undoStack.timerId);
    }

    // Prepare undo payload
    const undoTimer = setTimeout(() => {
      state.undoStack = null;
    }, 6500);
    if (undoTimer && typeof undoTimer.unref === 'function') undoTimer.unref();

    state.undoStack = {
      type: 'single',
      items: [targetExpense],
      timerId: undoTimer
    };

    // Optimistic delete
    state.expenses.splice(index, 1);
    bus.emit('expenses:changed', { action: 'delete', id });

    try {
      if (db) await db.deleteItem('expenses', id);

      // Audit Log
      const logEntry = {
        id: utils ? utils.generateId('hist_') : 'hist_' + Date.now(),
        action: 'delete',
        entityType: 'expense',
        entityId: id,
        description: `Deleted expense "${targetExpense.title}"`,
        timestamp: new Date().toISOString()
      };
      state.history.unshift(logEntry);
      bus.emit('history:changed', { action: 'delete', log: logEntry });
      if (db) await db.add('history', logEntry);

      broadcastChange('expenses');

      // Show Toast with interactive Undo button
      if (utils) {
        utils.showToast(
          `Expense "${targetExpense.title}" deleted.`,
          'info',
          6000,
          {
            actionText: 'Undo',
            onAction: () => undoLastDelete()
          }
        );
      }

      return true;
    } catch (err) {
      // Rollback
      state.expenses.splice(index, 0, targetExpense);
      sortExpenses();
      bus.emit('expenses:changed', { action: 'rollback', error: err });
      if (utils) utils.showToast('Failed to delete expense: ' + err.message, 'danger');
      throw err;
    }
  }

  /**
   * Bulk delete multiple expenses with Undo
   */
  async function bulkDeleteExpenses(ids) {
    if (!ids || !ids.length) return 0;
    const utils = E.utils;
    const db = E.db;

    const toDelete = state.expenses.filter((e) => ids.includes(e.id));
    if (!toDelete.length) return 0;

    if (state.undoStack && state.undoStack.timerId) {
      clearTimeout(state.undoStack.timerId);
    }

    const bulkTimer = setTimeout(() => {
      state.undoStack = null;
    }, 6500);
    if (bulkTimer && typeof bulkTimer.unref === 'function') bulkTimer.unref();

    state.undoStack = {
      type: 'bulk',
      items: toDelete,
      timerId: bulkTimer
    };

    // Optimistic removal
    const idSet = new Set(ids);
    state.expenses = state.expenses.filter((e) => !idSet.has(e.id));
    bus.emit('expenses:changed', { action: 'bulk-delete', count: toDelete.length });

    try {
      if (db) await db.bulkDelete('expenses', ids);

      // Audit log
      const logEntry = {
        id: utils ? utils.generateId('hist_') : 'hist_' + Date.now(),
        action: 'delete',
        entityType: 'expense',
        entityId: 'bulk',
        description: `Bulk deleted ${toDelete.length} expenses`,
        timestamp: new Date().toISOString()
      };
      state.history.unshift(logEntry);
      bus.emit('history:changed', { action: 'delete', log: logEntry });
      if (db) await db.add('history', logEntry);

      broadcastChange('expenses');

      if (utils) {
        utils.showToast(
          `${toDelete.length} expenses deleted.`,
          'info',
          6000,
          {
            actionText: 'Undo',
            onAction: () => undoLastDelete()
          }
        );
      }

      return toDelete.length;
    } catch (err) {
      // Rollback
      state.expenses = state.expenses.concat(toDelete);
      sortExpenses();
      bus.emit('expenses:changed', { action: 'rollback', error: err });
      if (utils) utils.showToast('Bulk delete failed: ' + err.message, 'danger');
      throw err;
    }
  }

  /**
   * Undo the last deleted expense or bulk deletion
   */
  async function undoLastDelete() {
    if (!state.undoStack || !state.undoStack.items || !state.undoStack.items.length) {
      if (E.utils) E.utils.showToast('Nothing to undo.', 'info');
      return false;
    }

    const utils = E.utils;
    const db = E.db;
    const itemsToRestore = state.undoStack.items.slice();

    if (state.undoStack.timerId) {
      clearTimeout(state.undoStack.timerId);
    }
    state.undoStack = null;

    // Optimistic restore
    state.expenses = state.expenses.concat(itemsToRestore);
    sortExpenses();
    bus.emit('expenses:changed', { action: 'undo', count: itemsToRestore.length });

    try {
      if (db) await db.bulkAdd('expenses', itemsToRestore);

      // Audit Log
      const logEntry = {
        id: utils ? utils.generateId('hist_') : 'hist_' + Date.now(),
        action: 'add',
        entityType: 'expense',
        entityId: 'undo',
        description: `Restored ${itemsToRestore.length} deleted expense(s) via Undo`,
        timestamp: new Date().toISOString()
      };
      state.history.unshift(logEntry);
      bus.emit('history:changed', { action: 'undo', log: logEntry });
      if (db) await db.add('history', logEntry);

      broadcastChange('expenses');

      if (utils) {
        utils.showToast(`Restored ${itemsToRestore.length} expense${itemsToRestore.length === 1 ? '' : 's'}.`, 'success');
      }

      return true;
    } catch (err) {
      console.error('[Expensia.store] Undo restore failed:', err);
      if (utils) utils.showToast('Could not restore items: ' + err.message, 'danger');
      return false;
    }
  }

  /**
   * Set or update a monthly budget
   */
  async function setBudget(category, amount, monthYear) {
    const utils = E.utils;
    const db = E.db;

    const amt = parseFloat(amount) || 0;
    if (amt <= 0) throw new Error('Budget amount must be greater than zero.');

    const curY = state.ui.selectedYear;
    const curM = state.ui.selectedMonth;
    const monthKey = monthYear || `${curY}-${String(curM + 1).padStart(2, '0')}`;
    const id = `budget_${monthKey}_${category}`;

    const budgetItem = {
      id,
      monthYear: monthKey,
      category,
      amount: amt,
      amountPaise: utils ? utils.toPaise(amt) : Math.round(amt * 100),
      updatedAt: new Date().toISOString()
    };

    const existingIndex = state.budgets.findIndex((b) => b.id === id);
    const previous = existingIndex !== -1 ? { ...state.budgets[existingIndex] } : null;

    if (existingIndex !== -1) {
      state.budgets[existingIndex] = budgetItem;
    } else {
      state.budgets.push(budgetItem);
    }

    bus.emit('budgets:changed', { budget: budgetItem });

    try {
      if (db) await db.put('budgets', budgetItem);
      broadcastChange('budgets');
      return budgetItem;
    } catch (err) {
      if (previous) {
        state.budgets[existingIndex] = previous;
      } else {
        state.budgets = state.budgets.filter((b) => b.id !== id);
      }
      bus.emit('budgets:changed', { action: 'rollback', error: err });
      throw err;
    }
  }

  /**
   * Delete a budget
   */
  async function deleteBudget(budgetId) {
    const db = E.db;
    const idx = state.budgets.findIndex((b) => b.id === budgetId);
    if (idx === -1) return false;

    const previous = state.budgets[idx];
    state.budgets.splice(idx, 1);
    bus.emit('budgets:changed', { action: 'delete', id: budgetId });

    try {
      if (db) await db.deleteItem('budgets', budgetId);
      broadcastChange('budgets');
      return true;
    } catch (err) {
      state.budgets.splice(idx, 0, previous);
      bus.emit('budgets:changed', { action: 'rollback', error: err });
      throw err;
    }
  }

  /**
   * Save customer invoice or expense statement
   */
  async function saveInvoice(invoiceData) {
    const utils = E.utils;
    const db = E.db;
    const validation = E.validation;

    if (invoiceData.type === 'customer' && validation) {
      const v = validation.validateCustomerInvoice(invoiceData);
      if (!v.isValid) throw new Error(Object.values(v.errors).join(', '));
    }

    const id = invoiceData.id || (utils ? utils.generateId('inv_') : 'inv_' + Date.now());
    const isNew = !invoiceData.id || !state.invoices.some((inv) => inv.id === invoiceData.id);

    const invoice = {
      ...invoiceData,
      id,
      updatedAt: new Date().toISOString(),
      createdAt: invoiceData.createdAt || new Date().toISOString()
    };

    const idx = state.invoices.findIndex((i) => i.id === id);
    const prev = idx !== -1 ? { ...state.invoices[idx] } : null;

    if (idx !== -1) {
      state.invoices[idx] = invoice;
    } else {
      state.invoices.unshift(invoice);
    }

    bus.emit('invoices:changed', { invoice, isNew });

    try {
      if (db) await db.put('invoices', invoice);

      // Audit Log
      const logEntry = {
        id: utils ? utils.generateId('hist_') : 'hist_' + Date.now(),
        action: isNew ? 'add' : 'edit',
        entityType: 'invoice',
        entityId: id,
        description: `${isNew ? 'Created' : 'Updated'} invoice #${invoice.invoiceNumber || invoice.statementNumber}`,
        timestamp: new Date().toISOString()
      };
      state.history.unshift(logEntry);
      bus.emit('history:changed', { action: 'invoice', log: logEntry });
      if (db) await db.add('history', logEntry);

      broadcastChange('invoices');
      return invoice;
    } catch (err) {
      if (prev) {
        state.invoices[idx] = prev;
      } else {
        state.invoices = state.invoices.filter((i) => i.id !== id);
      }
      bus.emit('invoices:changed', { action: 'rollback', error: err });
      throw err;
    }
  }

  /**
   * Record a payment against an invoice
   */
  async function recordPayment(invoiceId, paymentData) {
    const utils = E.utils;
    const db = E.db;

    const invoice = state.invoices.find((i) => i.id === invoiceId);
    if (!invoice) throw new Error('Invoice not found.');

    const paymentAmount = parseFloat(paymentData.amount) || 0;
    if (paymentAmount <= 0) throw new Error('Payment amount must be greater than zero.');

    const paymentPaise = utils ? utils.toPaise(paymentAmount) : Math.round(paymentAmount * 100);
    const prevPayments = Array.isArray(invoice.payments) ? invoice.payments.slice() : [];

    const paymentRecord = {
      id: utils ? utils.generateId('pay_') : 'pay_' + Date.now(),
      amount: utils ? utils.fromPaise(paymentPaise) : paymentPaise / 100,
      amountPaise: paymentPaise,
      method: paymentData.method || 'Other',
      date: paymentData.date || (utils ? utils.getTodayISO() : new Date().toISOString().split('T')[0]),
      notes: (paymentData.notes || '').trim(),
      recordedAt: new Date().toISOString()
    };

    const newPayments = [...prevPayments, paymentRecord];
    const totalPaidPaise = newPayments.reduce((sum, p) => sum + (p.amountPaise || 0), 0);
    const grandTotalPaise = invoice.grandTotalPaise || (utils ? utils.toPaise(invoice.grandTotal) : 0);
    const balanceDuePaise = Math.max(0, grandTotalPaise - totalPaidPaise);

    let status = invoice.status;
    if (balanceDuePaise === 0) {
      status = 'paid';
    } else if (totalPaidPaise > 0) {
      status = 'partially_paid';
    }

    const updatedInvoice = {
      ...invoice,
      payments: newPayments,
      totalPaid: utils ? utils.fromPaise(totalPaidPaise) : totalPaidPaise / 100,
      totalPaidPaise,
      balanceDue: utils ? utils.fromPaise(balanceDuePaise) : balanceDuePaise / 100,
      balanceDuePaise,
      status,
      updatedAt: new Date().toISOString()
    };

    const idx = state.invoices.findIndex((i) => i.id === invoiceId);
    state.invoices[idx] = updatedInvoice;
    bus.emit('invoices:changed', { invoice: updatedInvoice, payment: paymentRecord });

    try {
      if (db) await db.put('invoices', updatedInvoice);

      // Audit Log
      const logEntry = {
        id: utils ? utils.generateId('hist_') : 'hist_' + Date.now(),
        action: 'edit',
        entityType: 'payment',
        entityId: paymentRecord.id,
        description: `Recorded payment of ${utils ? utils.formatINR(paymentAmount) : '₹' + paymentAmount} on invoice #${invoice.invoiceNumber}`,
        timestamp: new Date().toISOString()
      };
      state.history.unshift(logEntry);
      bus.emit('history:changed', { action: 'payment', log: logEntry });
      if (db) await db.add('history', logEntry);

      broadcastChange('invoices');
      return updatedInvoice;
    } catch (err) {
      state.invoices[idx] = invoice;
      bus.emit('invoices:changed', { action: 'rollback', error: err });
      throw err;
    }
  }

  /**
   * Delete an invoice
   */
  async function deleteInvoice(id) {
    const db = E.db;
    const idx = state.invoices.findIndex((i) => i.id === id);
    if (idx === -1) return false;

    const previous = state.invoices[idx];
    state.invoices.splice(idx, 1);
    bus.emit('invoices:changed', { action: 'delete', id });

    try {
      if (db) await db.deleteItem('invoices', id);
      broadcastChange('invoices');
      return true;
    } catch (err) {
      state.invoices.splice(idx, 0, previous);
      bus.emit('invoices:changed', { action: 'rollback', error: err });
      throw err;
    }
  }

  /**
   * Update general and business settings
   */
  async function updateSettings(updates) {
    const storage = E.storage;
    if (!storage) return updates;

    const newSettings = storage.saveSettings(updates);
    state.settings = newSettings;
    bus.emit('settings:changed', { settings: newSettings });
    broadcastChange('settings');
    return newSettings;
  }

  /**
   * Import CSV rows of expenses
   * Accepts either an Array of row objects or a raw CSV string.
   */
  async function importCSV(input) {
    const utils = E.utils;
    const db = E.db;
    const errors = [];

    if (!input) {
      return { importedCount: 0, imported: 0, errors: [] };
    }

    let parsedRows = [];

    if (typeof input === 'string') {
      const lines = input.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length < 2) {
        return { importedCount: 0, imported: 0, errors: [] };
      }

      function parseCsvLine(line) {
        const result = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const c = line[i];
          if (c === '"') {
            inQuotes = !inQuotes;
          } else if (c === ',' && !inQuotes) {
            result.push(cur.trim());
            cur = '';
          } else {
            cur += c;
          }
        }
        result.push(cur.trim());
        return result.map((s) => s.replace(/^"|"$/g, '').trim());
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const dateIdx = headers.findIndex((h) => h.includes('date'));
      const titleIdx = headers.findIndex((h) => h.includes('title') || h.includes('desc') || h.includes('item') || h.includes('name'));
      const amountIdx = headers.findIndex((h) => h.includes('amount') || h.includes('cost') || h.includes('price') || h.includes('val'));
      const catIdx = headers.findIndex((h) => h.includes('cat'));
      const payIdx = headers.findIndex((h) => h.includes('pay') || h.includes('method') || h.includes('mode'));
      const tagsIdx = headers.findIndex((h) => h.includes('tag') || h.includes('note'));

      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const dateVal = dateIdx >= 0 ? cols[dateIdx] : '';
        const titleVal = titleIdx >= 0 ? cols[titleIdx] : '';
        const amtStr = amountIdx >= 0 ? cols[amountIdx] : '';
        const catVal = catIdx >= 0 ? cols[catIdx] : 'Other';
        const payVal = payIdx >= 0 ? cols[payIdx] : 'Other';
        const tagsVal = tagsIdx >= 0 ? cols[tagsIdx] : '';

        const amountVal = parseFloat(String(amtStr || '').replace(/[^0-9.-]+/g, '')) || 0;
        if (amountVal <= 0) {
          errors.push({ row: i, error: `Invalid amount: "${amtStr}"` });
          continue;
        }

        const dateClean = (dateVal || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateClean)) {
          errors.push({ row: i, error: `Invalid date format: "${dateVal}". Expected YYYY-MM-DD.` });
          continue;
        }

        parsedRows.push({
          date: dateClean,
          title: titleVal || 'Imported Expense',
          description: titleVal || 'Imported Expense',
          amount: amountVal,
          category: catVal,
          paymentMethod: payVal,
          notes: tagsVal
        });
      }
    } else if (Array.isArray(input)) {
      parsedRows = input;
    } else {
      throw new Error('Invalid input for importCSV: expected CSV string or row array.');
    }

    if (!parsedRows.length) {
      return { importedCount: 0, imported: 0, errors };
    }

    const importedExpenses = [];
    const now = new Date().toISOString();

    for (let i = 0; i < parsedRows.length; i++) {
      const row = parsedRows[i];
      const amountVal = parseFloat(String(row.amount || '').replace(/[^0-9.-]+/g, '')) || 0;
      if (amountVal <= 0) {
        errors.push({ row: i + 1, error: 'Amount must be greater than zero.' });
        continue;
      }

      const title = (row.title || row.description || 'Imported Expense').trim();
      const rawCat = (row.category || 'other').toLowerCase().trim();
      const categories = (state.categories && state.categories.length) ? state.categories : (db && db.DEFAULT_CATEGORIES ? db.DEFAULT_CATEGORIES : []);
      const matchedCat = categories.find((c) => {
        const cId = c.id.toLowerCase();
        const cName = c.name.toLowerCase();
        const shortId = cId.replace('cat_', '');
        return cId === rawCat || 
               cId === 'cat_' + rawCat || 
               shortId === rawCat || 
               cName === rawCat || 
               cName.includes(rawCat) || 
               rawCat.includes(shortId);
      });
      const catId = matchedCat ? matchedCat.id : 'cat_other';

      const amountPaise = utils ? utils.toPaise(amountVal) : Math.round(amountVal * 100);
      const date = row.date && /^\d{4}-\d{2}-\d{2}$/.test(row.date) ? row.date : (utils ? utils.getTodayISO() : new Date().toISOString().split('T')[0]);

      importedExpenses.push({
        id: utils ? utils.generateId('exp_') : 'exp_' + Date.now() + '_' + i,
        title,
        amount: utils ? utils.fromPaise(amountPaise) : amountPaise / 100,
        amountPaise,
        date,
        category: catId,
        paymentMethod: row.paymentMethod || 'Other',
        description: row.description || title,
        referenceNumber: row.referenceNumber || '',
        notes: row.notes || 'Imported via CSV',
        reimbursable: Boolean(row.reimbursable),
        createdAt: now,
        updatedAt: now
      });
    }

    if (!importedExpenses.length) {
      return { importedCount: 0, imported: 0, errors };
    }

    state.expenses = importedExpenses.concat(state.expenses);
    sortExpenses();
    bus.emit('expenses:changed', { action: 'csv_import', count: importedExpenses.length });

    if (db) await db.bulkAdd('expenses', importedExpenses);

    // Audit Log
    const logEntry = {
      id: utils ? utils.generateId('hist_') : 'hist_' + Date.now(),
      action: 'add',
      entityType: 'expense',
      entityId: 'csv',
      description: `Imported ${importedExpenses.length} expenses from CSV file`,
      timestamp: new Date().toISOString()
    };
    state.history.unshift(logEntry);
    bus.emit('history:changed', { action: 'csv_import', log: logEntry });
    if (db) await db.add('history', logEntry);

    broadcastChange('expenses');
    return {
      importedCount: importedExpenses.length,
      imported: importedExpenses.length,
      errors
    };
  }

  /**
   * Set UI state (view, period, filters)
   */
  function setUIState(partial) {
    let viewChanged = false;
    let periodChanged = false;

    if (partial.currentView && partial.currentView !== state.ui.currentView) {
      state.ui.currentView = partial.currentView;
      viewChanged = true;
    }

    if (partial.selectedMonth !== undefined && partial.selectedMonth !== state.ui.selectedMonth) {
      state.ui.selectedMonth = parseInt(partial.selectedMonth, 10);
      periodChanged = true;
    }

    if (partial.selectedYear !== undefined && partial.selectedYear !== state.ui.selectedYear) {
      state.ui.selectedYear = parseInt(partial.selectedYear, 10);
      periodChanged = true;
    }

    if (partial.invoiceSubtab) state.ui.invoiceSubtab = partial.invoiceSubtab;
    if (partial.sidebarCollapsed !== undefined) state.ui.sidebarCollapsed = partial.sidebarCollapsed;

    if (partial.filters) {
      Object.assign(state.ui.filters, partial.filters);
      bus.emit('filters:changed', state.ui.filters);
    }

    persistUIState();

    if (periodChanged) {
      bus.emit('period:changed', {
        month: state.ui.selectedMonth,
        year: state.ui.selectedYear
      });
    }

    if (viewChanged) {
      bus.emit('view:changed', { view: state.ui.currentView });
    }
  }

  // --- 7. DERIVED COMPUTED SELECTORS (MEMOIZED & ACCURATE) ---
  const selectors = {
    /**
     * Get expenses with optional filters and sorting applied
     */
    getExpenses(customFilters = null) {
      const filters = customFilters || state.ui.filters;
      let list = state.expenses.slice();

      if (filters.search) {
        const q = filters.search.toLowerCase().trim();
        list = list.filter((e) =>
          (e.title && e.title.toLowerCase().includes(q)) ||
          (e.description && e.description.toLowerCase().includes(q)) ||
          (e.notes && e.notes.toLowerCase().includes(q)) ||
          (e.referenceNumber && e.referenceNumber.toLowerCase().includes(q))
        );
      }

      if (filters.category) {
        list = list.filter((e) => e.category === filters.category);
      }

      if (filters.paymentMethod) {
        list = list.filter((e) => e.paymentMethod === filters.paymentMethod);
      }

      if (filters.dateFrom) {
        list = list.filter((e) => e.date >= filters.dateFrom);
      }

      if (filters.dateTo) {
        list = list.filter((e) => e.date <= filters.dateTo);
      }

      if (filters.minAmount) {
        const minP = Math.round(parseFloat(filters.minAmount) * 100);
        list = list.filter((e) => (e.amountPaise || 0) >= minP);
      }

      if (filters.maxAmount) {
        const maxP = Math.round(parseFloat(filters.maxAmount) * 100);
        list = list.filter((e) => (e.amountPaise || 0) <= maxP);
      }

      const sortBy = filters.sortBy || 'date-desc';
      list.sort((a, b) => {
        if (sortBy === 'date-asc') return (a.date || '').localeCompare(b.date || '');
        if (sortBy === 'amount-desc') return (b.amountPaise || 0) - (a.amountPaise || 0);
        if (sortBy === 'amount-asc') return (a.amountPaise || 0) - (b.amountPaise || 0);
        if (sortBy === 'title-asc') return (a.title || '').localeCompare(b.title || '');
        // Default date-desc
        return (b.date || '').localeCompare(a.date || '');
      });

      return list;
    },

    /**
     * Get expenses filtered to a specific month and year
     */
    getExpensesForMonth(year, month) {
      const y = year !== undefined ? year : state.ui.selectedYear;
      const m = month !== undefined ? month : state.ui.selectedMonth;
      const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
      return state.expenses.filter((e) => e.date && e.date.startsWith(prefix));
    },

    /**
     * Compute dashboard totals, daily average and MoM comparison
     */
    getExpenseTotals(year, month) {
      const utils = E.utils;
      const y = year !== undefined ? year : state.ui.selectedYear;
      const m = month !== undefined ? month : state.ui.selectedMonth;

      const currentExpenses = selectors.getExpensesForMonth(y, m);
      const totalPaise = currentExpenses.reduce((sum, e) => sum + (e.amountPaise || 0), 0);

      // Previous month calculation
      const prevM = m === 0 ? 11 : m - 1;
      const prevY = m === 0 ? y - 1 : y;
      const prevExpenses = selectors.getExpensesForMonth(prevY, prevM);
      const prevTotalPaise = prevExpenses.reduce((sum, e) => sum + (e.amountPaise || 0), 0);

      // Month-over-month percentage
      let momPercent = null;
      let momDirection = 'neutral';
      let momText = 'No previous month data';

      if (prevTotalPaise > 0) {
        const diff = totalPaise - prevTotalPaise;
        momPercent = Math.abs(Math.round((diff / prevTotalPaise) * 100));
        if (diff > 0) {
          momDirection = 'up';
          momText = `+${momPercent}% vs last month`;
        } else if (diff < 0) {
          momDirection = 'down';
          momText = `-${momPercent}% vs last month`;
        } else {
          momText = 'Equal to last month';
        }
      } else if (totalPaise > 0) {
        momDirection = 'up';
        momText = 'First month of tracked spending';
      }

      // Daily average
      const daysInMonth = utils ? utils.getDaysInMonth(y, m) : 30;
      const today = new Date();
      const isActiveMonth = today.getFullYear() === y && today.getMonth() === m;
      const elapsedDays = isActiveMonth ? Math.max(1, today.getDate()) : daysInMonth;
      const dailyAvgPaise = elapsedDays > 0 ? Math.round(totalPaise / elapsedDays) : 0;

      return {
        totalPaise,
        totalRupees: utils ? utils.fromPaise(totalPaise) : totalPaise / 100,
        totalFormatted: utils ? utils.formatINR(totalPaise, { isPaise: true }) : '₹' + (totalPaise / 100).toFixed(2),
        txCount: currentExpenses.length,
        dailyAvgPaise,
        dailyAvgFormatted: utils ? utils.formatINR(dailyAvgPaise, { isPaise: true }) : '₹' + (dailyAvgPaise / 100).toFixed(2),
        momPercent,
        momDirection,
        momText,
        prevTotalPaise
      };
    },

    /**
     * Compute budget utilization and status
     */
    getBudgetSummary(year, month) {
      const utils = E.utils;
      const y = year !== undefined ? year : state.ui.selectedYear;
      const m = month !== undefined ? month : state.ui.selectedMonth;
      const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;

      const totals = selectors.getExpenseTotals(y, m);
      const spentPaise = totals.totalPaise;

      const overallBudget = state.budgets.find((b) => b.monthYear === monthKey && b.category === 'overall');
      const budgetPaise = overallBudget ? overallBudget.amountPaise : 0;
      const remainingPaise = budgetPaise - spentPaise;

      let percentage = 0;
      let status = 'none'; // 'none' | 'normal' | 'warning' (>=80%) | 'exceeded' (>100%)

      if (budgetPaise > 0) {
        percentage = Math.round((spentPaise / budgetPaise) * 100);
        if (percentage >= 100) {
          status = 'exceeded';
        } else if (percentage >= 80) {
          status = 'warning';
        } else {
          status = 'normal';
        }
      }

      // Category level budgets
      const catBudgets = state.budgets
        .filter((b) => b.monthYear === monthKey && b.category !== 'overall')
        .map((b) => {
          const catExpenses = state.expenses.filter((e) => e.date && e.date.startsWith(monthKey) && e.category === b.category);
          const catSpentPaise = catExpenses.reduce((sum, e) => sum + (e.amountPaise || 0), 0);
          const catPct = b.amountPaise > 0 ? Math.round((catSpentPaise / b.amountPaise) * 100) : 0;
          let catStatus = 'normal';
          if (catPct >= 100) catStatus = 'exceeded';
          else if (catPct >= 80) catStatus = 'warning';

          return {
            ...b,
            spentPaise: catSpentPaise,
            spentFormatted: utils ? utils.formatINR(catSpentPaise, { isPaise: true }) : '₹' + (catSpentPaise / 100).toFixed(2),
            budgetFormatted: utils ? utils.formatINR(b.amountPaise, { isPaise: true }) : '₹' + (b.amountPaise / 100).toFixed(2),
            percentage: catPct,
            status: catStatus
          };
        });

      return {
        hasBudget: budgetPaise > 0,
        budgetPaise,
        budgetFormatted: utils ? utils.formatINR(budgetPaise, { isPaise: true }) : '₹' + (budgetPaise / 100).toFixed(2),
        spentPaise,
        spentFormatted: totals.totalFormatted,
        remainingPaise,
        remainingFormatted: utils ? utils.formatINR(Math.abs(remainingPaise), { isPaise: true }) : '₹' + (Math.abs(remainingPaise) / 100).toFixed(2),
        percentage,
        status,
        categoryBudgets: catBudgets
      };
    },

    /**
     * Compute spending breakdown across categories for a month
     */
    getCategoryBreakdown(year, month) {
      const utils = E.utils;
      const monthExpenses = selectors.getExpensesForMonth(year, month);
      const totalPaise = monthExpenses.reduce((sum, e) => sum + (e.amountPaise || 0), 0);

      const map = {};
      monthExpenses.forEach((e) => {
        const cat = e.category || 'other';
        map[cat] = (map[cat] || 0) + (e.amountPaise || 0);
      });

      const items = Object.keys(map).map((catId) => {
        const catObj = state.categories.find((c) => c.id === catId) || { name: catId, color: '#64748B' };
        const amountPaise = map[catId];
        const pct = totalPaise > 0 ? Math.round((amountPaise / totalPaise) * 100) : 0;
        return {
          id: catId,
          name: catObj.name,
          color: catObj.color,
          amountPaise,
          amountFormatted: utils ? utils.formatINR(amountPaise, { isPaise: true }) : '₹' + (amountPaise / 100).toFixed(2),
          percentage: pct
        };
      });

      items.sort((a, b) => b.amountPaise - a.amountPaise);
      return { items, totalPaise };
    },

    /**
     * Daily cumulative trend points for chart
     */
    getSpendingTrend(year, month) {
      const utils = E.utils;
      const y = year !== undefined ? year : state.ui.selectedYear;
      const m = month !== undefined ? month : state.ui.selectedMonth;
      const daysCount = utils ? utils.getDaysInMonth(y, m) : 30;

      const dailyMap = {};
      const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;

      state.expenses.forEach((e) => {
        if (e.date && e.date.startsWith(prefix)) {
          const dayNum = parseInt(e.date.split('-')[2], 10);
          dailyMap[dayNum] = (dailyMap[dayNum] || 0) + (e.amountPaise || 0);
        }
      });

      const days = [];
      let cumulative = 0;
      for (let d = 1; d <= daysCount; d++) {
        const amt = dailyMap[d] || 0;
        cumulative += amt;
        days.push({
          day: d,
          amountPaise: amt,
          amount: utils ? utils.fromPaise(amt) : amt / 100,
          cumulativePaise: cumulative,
          cumulative: utils ? utils.fromPaise(cumulative) : cumulative / 100
        });
      }

      return days;
    },

    /**
     * Get recent transactions
     */
    getRecentTransactions(limit = 8) {
      return state.expenses.slice(0, limit);
    },

    /**
     * Get top N expenses for a month
     */
    getTopExpenses(year, month, limit = 5) {
      const list = selectors.getExpensesForMonth(year, month);
      list.sort((a, b) => (b.amountPaise || 0) - (a.amountPaise || 0));
      return list.slice(0, limit);
    },

    /**
     * Automatically calculate overdue invoices based on due date
     */
    getOverdueInvoices() {
      const today = new Date().toISOString().split('T')[0];
      return state.invoices.filter((inv) => {
        if (inv.type !== 'customer') return false;
        if (inv.status === 'paid' || inv.status === 'cancelled') return false;
        return inv.dueDate && inv.dueDate < today;
      });
    },

    /**
     * Real-time plain-language financial insights
     */
    getSmartInsights(year, month) {
      const utils = E.utils;
      const y = year !== undefined ? year : state.ui.selectedYear;
      const m = month !== undefined ? month : state.ui.selectedMonth;

      const totals = selectors.getExpenseTotals(y, m);
      const categoryBreakdown = selectors.getCategoryBreakdown(y, m);
      const budgetSummary = selectors.getBudgetSummary(y, m);

      const insights = [];

      if (totals.txCount === 0) {
        return [
          {
            type: 'info',
            title: 'No Transactions',
            text: 'No expenses have been recorded for this period yet. Add expenses to generate insights.'
          }
        ];
      }

      // Insight 1: Top Category
      if (categoryBreakdown.items.length > 0) {
        const topCat = categoryBreakdown.items[0];
        insights.push({
          type: 'neutral',
          title: 'Highest Spending Category',
          text: `${topCat.name} accounts for ${topCat.percentage}% of your spending this month (${topCat.amountFormatted}).`
        });
      }

      // Insight 2: Budget Health
      if (budgetSummary.hasBudget) {
        if (budgetSummary.status === 'exceeded') {
          insights.push({
            type: 'danger',
            title: 'Monthly Budget Exceeded',
            text: `You have spent ${budgetSummary.percentage}% of your monthly limit, exceeding it by ${budgetSummary.remainingFormatted}.`
          });
        } else if (budgetSummary.status === 'warning') {
          insights.push({
            type: 'warning',
            title: 'Budget Alert (Over 80%)',
            text: `You have consumed ${budgetSummary.percentage}% of your budget. Remaining funds: ${budgetSummary.remainingFormatted}.`
          });
        } else {
          insights.push({
            type: 'success',
            title: 'Healthy Budget Utilization',
            text: `You have used ${budgetSummary.percentage}% of your planned budget with ${budgetSummary.remainingFormatted} remaining.`
          });
        }
      }

      // Insight 3: Month-over-Month trend
      if (totals.momPercent !== null) {
        if (totals.momDirection === 'down') {
          insights.push({
            type: 'success',
            title: 'Spending Reduced',
            text: `Spending is down by ${totals.momPercent}% compared to the previous calendar month. Great job managing expenses!`
          });
        } else if (totals.momDirection === 'up' && totals.momPercent > 15) {
          insights.push({
            type: 'warning',
            title: 'Higher Spend vs Last Month',
            text: `Spending has increased by ${totals.momPercent}% compared to last month. Review non-essential categories.`
          });
        }
      }

      return insights;
    },

    /**
     * Dynamic personalized greeting and today string
     */
    getLiveGreeting(userName) {
      const now = new Date();
      const hour = now.getHours();
      let greeting = 'Good morning';
      if (hour >= 12 && hour < 17) greeting = 'Good afternoon';
      else if (hour >= 17) greeting = 'Good evening';

      const cleanName = (userName || '').trim() || 'User';
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

      const dateStr = `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;

      return {
        greeting: `${greeting}, ${cleanName}`,
        todayDateString: dateStr,
        todayISO: now.toISOString().split('T')[0]
      };
    }
  };

  // --- 8. EXPOSE ON NAMESPACE & NODE EXPORTS ---
  const store = {
    init,
    state,
    selectors,
    // Actions
    addExpense,
    updateExpense,
    deleteExpense,
    bulkDeleteExpenses,
    undoLastDelete,
    setBudget,
    deleteBudget,
    saveInvoice,
    recordPayment,
    deleteInvoice,
    updateSettings,
    importCSV,
    setUIState,
    ...selectors
  };

  E.store = store;
  E.bus = bus;

  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, { store, bus, selectors });
    module.exports.store = store;
    module.exports.bus = bus;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
