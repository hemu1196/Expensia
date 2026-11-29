/**
 * EXPENSIA - Expense Management & Operations Module
 * Namespace: window.Expensia.expenses
 */

(function (E) {
  'use strict';

  let currentFilters = {
    search: '',
    category: 'all',
    paymentMethod: 'all',
    startDate: '',
    endDate: '',
    minAmount: '',
    maxAmount: '',
    sortBy: 'date_desc'
  };

  let selectedExpenseIds = new Set();
  let cachedCategories = [];
  let lastDeletedExpense = null;

  async function loadCategories() {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    if (!db) return [];
    try {
      const cats = await db.getAll('categories');
      cachedCategories = cats && cats.length ? cats : db.DEFAULT_CATEGORIES;
      return cachedCategories;
    } catch (e) {
      return db ? db.DEFAULT_CATEGORIES : [];
    }
  }

  function getCategoryById(catId) {
    const cat = cachedCategories.find((c) => c.id === catId);
    if (cat) return cat;
    return { id: catId || 'cat_other', name: 'Other', iconName: 'other', color: '#64748B' };
  }

  async function getAllExpenses() {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    if (!db) return [];
    try {
      const expenses = await db.getAll('expenses');
      return expenses.sort((a, b) => new Date(b.date) - new Date(a.date));
    } catch (e) {
      return [];
    }
  }

  async function getFilteredExpenses() {
    const all = await getAllExpenses();
    return filterExpenses(all, currentFilters);
  }

  function filterExpenses(expenses, filters) {
    return expenses.filter((item) => {
      // 1. Search text
      if (filters.search) {
        const q = filters.search.toLowerCase();
        const inTitle = (item.title || '').toLowerCase().includes(q);
        const inDesc = (item.description || '').toLowerCase().includes(q);
        const inNotes = (item.notes || '').toLowerCase().includes(q);
        const inRef = (item.referenceNumber || '').toLowerCase().includes(q);
        if (!inTitle && !inDesc && !inNotes && !inRef) return false;
      }

      // 2. Category
      if (filters.category && filters.category !== 'all') {
        if (item.category !== filters.category) return false;
      }

      // 3. Payment Method
      if (filters.paymentMethod && filters.paymentMethod !== 'all') {
        if (item.paymentMethod !== filters.paymentMethod) return false;
      }

      // 4. Date Range
      if (filters.startDate) {
        if (item.date < filters.startDate) return false;
      }
      if (filters.endDate) {
        if (item.date > filters.endDate) return false;
      }

      // 5. Min / Max Amount
      const amt = item.amount || 0;
      if (filters.minAmount !== '' && filters.minAmount !== null) {
        const min = parseFloat(filters.minAmount);
        if (!isNaN(min) && amt < min) return false;
      }
      if (filters.maxAmount !== '' && filters.maxAmount !== null) {
        const max = parseFloat(filters.maxAmount);
        if (!isNaN(max) && amt > max) return false;
      }

      return true;
    }).sort((a, b) => {
      switch (filters.sortBy) {
        case 'date_asc':
          return new Date(a.date) - new Date(b.date);
        case 'amount_desc':
          return (b.amount || 0) - (a.amount || 0);
        case 'amount_asc':
          return (a.amount || 0) - (b.amount || 0);
        case 'title_asc':
          return (a.title || '').localeCompare(b.title || '');
        case 'date_desc':
        default:
          return new Date(b.date) - new Date(a.date);
      }
    });
  }

  async function addExpense(expenseData, attachmentFile = null) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    const validation = E.validation || (typeof window !== 'undefined' && window.Expensia && window.Expensia.validation);

    const validationResult = validation.validateExpense(expenseData);
    if (!validationResult.isValid) {
      throw new Error(validationResult.errors.map((e) => e.message).join(' '));
    }

    let attachmentId = null;
    if (attachmentFile) {
      const fileValidation = validation.validateFileAttachment(attachmentFile);
      if (!fileValidation.isValid) {
        throw new Error(fileValidation.error);
      }
      attachmentId = utils.generateId('att');
      const base64Data = await readFileAsDataURL(attachmentFile);
      await db.add('attachments', {
        id: attachmentId,
        fileName: attachmentFile.name,
        fileType: attachmentFile.type,
        fileSize: attachmentFile.size,
        data: base64Data,
        createdAt: new Date().toISOString()
      });
    }

    const amt = parseFloat(expenseData.amount);
    const item = {
      id: expenseData.id || utils.generateId('exp'),
      title: expenseData.title.trim(),
      description: (expenseData.description || '').trim(),
      category: expenseData.category,
      amount: amt,
      amountPaise: utils.toPaise(amt),
      date: expenseData.date,
      paymentMethod: expenseData.paymentMethod || 'Cash',
      notes: (expenseData.notes || '').trim(),
      referenceNumber: (expenseData.referenceNumber || '').trim(),
      attachmentId: attachmentId || expenseData.attachmentId || null,
      isReimbursable: !!expenseData.isReimbursable,
      isRecurring: !!expenseData.isRecurring,
      isDemo: !!expenseData.isDemo,
      createdAt: expenseData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await db.add('expenses', item);

    // Log to history
    await logHistory('add', `Added expense "${item.title}" (${utils.formatINR(item.amount)})`, item.id);

    return item;
  }

  async function updateExpense(id, updateData, newAttachmentFile = null) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    const validation = E.validation || (typeof window !== 'undefined' && window.Expensia && window.Expensia.validation);

    const existing = await db.getById('expenses', id);
    if (!existing) throw new Error('Expense record not found.');

    const merged = { ...existing, ...updateData };
    const validationResult = validation.validateExpense(merged);
    if (!validationResult.isValid) {
      throw new Error(validationResult.errors.map((e) => e.message).join(' '));
    }

    let attachmentId = merged.attachmentId;
    if (newAttachmentFile) {
      const fileValidation = validation.validateFileAttachment(newAttachmentFile);
      if (!fileValidation.isValid) throw new Error(fileValidation.error);

      attachmentId = utils.generateId('att');
      const base64Data = await readFileAsDataURL(newAttachmentFile);
      await db.add('attachments', {
        id: attachmentId,
        fileName: newAttachmentFile.name,
        fileType: newAttachmentFile.type,
        fileSize: newAttachmentFile.size,
        data: base64Data,
        createdAt: new Date().toISOString()
      });
    }

    const amt = parseFloat(merged.amount);
    const updatedItem = {
      ...merged,
      amount: amt,
      amountPaise: utils.toPaise(amt),
      attachmentId,
      updatedAt: new Date().toISOString()
    };

    await db.put('expenses', updatedItem);
    await logHistory('edit', `Updated expense "${updatedItem.title}" (${utils.formatINR(updatedItem.amount)})`, updatedItem.id);

    return updatedItem;
  }

  async function deleteExpense(id, showUndoToast = true) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);

    const existing = await db.getById('expenses', id);
    if (!existing) return false;

    lastDeletedExpense = existing;
    await db.deleteItem('expenses', id);
    selectedExpenseIds.delete(id);

    await logHistory('delete', `Deleted expense "${existing.title}" (${utils.formatINR(existing.amount)})`, id);

    if (showUndoToast && utils && utils.showToast) {
      utils.showToast(`Deleted "${existing.title}".`, 'info', 4000);
    }

    return true;
  }

  async function undoDelete() {
    if (!lastDeletedExpense) return false;
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    await db.add('expenses', lastDeletedExpense);
    const restored = lastDeletedExpense;
    lastDeletedExpense = null;
    return restored;
  }

  async function duplicateExpense(id) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);

    const existing = await db.getById('expenses', id);
    if (!existing) throw new Error('Expense not found.');

    const copy = {
      ...existing,
      id: utils.generateId('exp'),
      title: `${existing.title} (Copy)`,
      attachmentId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await db.add('expenses', copy);
    await logHistory('add', `Duplicated expense "${copy.title}"`, copy.id);

    return copy;
  }

  async function bulkDeleteExpenses(ids) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const count = await db.bulkDelete('expenses', Array.from(ids));
    ids.forEach((id) => selectedExpenseIds.delete(id));
    await logHistory('delete', `Bulk deleted ${count} expense records`, null);
    return count;
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = (e) => reject(e);
      reader.readAsDataURL(file);
    });
  }

  async function addCustomCategory(name, icon = '🏷️', color = '#6366F1') {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);

    const cleanName = (name || '').trim();
    if (!cleanName) throw new Error('Category name cannot be empty.');

    const existing = cachedCategories.find(
      (c) => c.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) throw new Error('A category with this name already exists.');

    const newCat = {
      id: utils.generateId('cat_custom'),
      name: cleanName,
      icon: icon || '🏷️',
      color: color || '#6366F1',
      isCustom: true
    };

    await db.add('categories', newCat);
    cachedCategories.push(newCat);
    return newCat;
  }

  async function deleteCustomCategory(catId) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const cat = cachedCategories.find((c) => c.id === catId);
    if (!cat) throw new Error('Category not found.');
    if (!cat.isCustom) throw new Error('Default categories cannot be deleted.');

    await db.deleteItem('categories', catId);
    cachedCategories = cachedCategories.filter((c) => c.id !== catId);
    return true;
  }

  async function logHistory(action, description, recordId = null) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    if (!db || !utils) return;

    try {
      await db.add('history', {
        id: utils.generateId('hist'),
        action,
        description,
        recordId,
        timestamp: new Date().toISOString()
      });
    } catch (e) {}
  }

  async function loadDemoData() {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    function pad2(n) { return String(n).padStart(2, '0'); }

    const curMonthStr = pad2(currentMonth + 1);
    const prevMonthIdx = (currentMonth - 1 + 12) % 12;
    const prevYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    const prevMonthStr = pad2(prevMonthIdx + 1);

    const demoItems = [
      { title: 'Apartment Monthly Rent', category: 'cat_housing', amount: 22000, date: `${currentYear}-${curMonthStr}-01`, paymentMethod: 'Net Banking' },
      { title: 'Supermarket Groceries', category: 'cat_groceries', amount: 4850.50, date: `${currentYear}-${curMonthStr}-03`, paymentMethod: 'UPI' },
      { title: 'Electricity & Water Utilities', category: 'cat_utilities', amount: 2140, date: `${currentYear}-${curMonthStr}-05`, paymentMethod: 'UPI' },
      { title: 'Broadband Fiber Internet', category: 'cat_utilities', amount: 1179, date: `${currentYear}-${curMonthStr}-07`, paymentMethod: 'Credit Card' },
      { title: 'Vehicle Fuel Petrol', category: 'cat_transport', amount: 3200, date: `${currentYear}-${curMonthStr}-08`, paymentMethod: 'Credit Card' },
      { title: 'Family Weekend Dining', category: 'cat_food', amount: 3450, date: `${currentYear}-${curMonthStr}-12`, paymentMethod: 'Credit Card' },
      { title: 'Client Meeting Cabs', category: 'cat_transport', amount: 850, date: `${currentYear}-${curMonthStr}-15`, paymentMethod: 'UPI', isReimbursable: true },
      { title: 'Routine Medical Care', category: 'cat_health', amount: 1650, date: `${currentYear}-${curMonthStr}-18`, paymentMethod: 'Debit Card' },
      { title: 'Online Certification Course', category: 'cat_education', amount: 2499, date: `${currentYear}-${curMonthStr}-20`, paymentMethod: 'Net Banking' },
      { title: 'Weekend Movie & Snacks', category: 'cat_entertainment', amount: 1200, date: `${currentYear}-${curMonthStr}-22`, paymentMethod: 'UPI' },
      // Previous Month entries for trends
      { title: 'Previous Month Rent', category: 'cat_housing', amount: 22000, date: `${prevYear}-${prevMonthStr}-01`, paymentMethod: 'Net Banking' },
      { title: 'Pantry Groceries', category: 'cat_groceries', amount: 5400, date: `${prevYear}-${prevMonthStr}-04`, paymentMethod: 'UPI' },
      { title: 'Vehicle Servicing', category: 'cat_transport', amount: 6500, date: `${prevYear}-${prevMonthStr}-10`, paymentMethod: 'Credit Card' },
      { title: 'Electricity Bill', category: 'cat_utilities', amount: 2450, date: `${prevYear}-${prevMonthStr}-15`, paymentMethod: 'UPI' }
    ];

    const records = demoItems.map((item) => ({
      id: utils.generateId('exp_demo'),
      title: item.title,
      description: item.description || '',
      category: item.category,
      amount: item.amount,
      amountPaise: utils.toPaise(item.amount),
      date: item.date,
      paymentMethod: item.paymentMethod || 'UPI',
      notes: 'Demo expense record',
      referenceNumber: `REF-${Math.floor(100000 + Math.random() * 900000)}`,
      attachmentId: null,
      isReimbursable: !!item.isReimbursable,
      isDemo: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));

    await db.bulkAdd('expenses', records);

    // Seed overall monthly budget for current month
    const monthKey = `${currentYear}-${curMonthStr}`;
    await db.put('budgets', {
      id: `b_overall_${monthKey}`,
      monthYear: monthKey,
      category: 'overall',
      amount: 50000,
      amountPaise: utils.toPaise(50000),
      isDemo: true,
      createdAt: new Date().toISOString()
    });

    // Seed sample customer invoice
    await db.put('invoices', {
      id: 'inv_demo_01',
      type: 'customer',
      invoiceNumber: 'INV-0001',
      status: 'Paid',
      issueDate: `${currentYear}-${curMonthStr}-02`,
      dueDate: `${currentYear}-${curMonthStr}-17`,
      customerName: 'Acrobytes Solutions Pvt Ltd',
      customerAddress: '402 Cyber Heights, Tech Zone, Hyderabad 500081',
      customerEmail: 'accounts@acrobytes.example.com',
      customerPhone: '+91 98765 43210',
      businessName: 'Hemchandra Digital Services',
      businessAddress: 'Plot 12, Sunrise Residency, Bengaluru 560034',
      businessEmail: 'contact@hemchandra.example.com',
      businessPhone: '+91 91234 56789',
      businessGst: '29ABCDE1234F1Z5',
      items: [
        { description: 'Frontend Development & UI Consulting', quantity: 40, unitPrice: 1200, total: 48000 },
        { description: 'PWA Offline Integration & Performance Audit', quantity: 1, unitPrice: 15000, total: 15000 }
      ],
      subtotal: 63000,
      discountPercent: 0,
      discountAmount: 0,
      taxPercent: 18,
      taxAmount: 11340,
      shippingCharges: 0,
      grandTotal: 74340,
      amountPaid: 74340,
      balanceDue: 0,
      notes: 'Payment received in full. Thank you for your partnership!',
      paymentTerms: 'Payment due within 15 days of invoice date.',
      isDemo: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    return records.length;
  }

  async function clearDemoData() {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const allExpenses = await db.getAll('expenses');
    const demoExpenseIds = allExpenses.filter((e) => e.isDemo).map((e) => e.id);
    if (demoExpenseIds.length > 0) await db.bulkDelete('expenses', demoExpenseIds);

    const allInvoices = await db.getAll('invoices');
    const demoInvoiceIds = allInvoices.filter((i) => i.isDemo).map((i) => i.id);
    if (demoInvoiceIds.length > 0) await db.bulkDelete('invoices', demoInvoiceIds);

    const allBudgets = await db.getAll('budgets');
    const demoBudgetIds = allBudgets.filter((b) => b.isDemo).map((b) => b.id);
    if (demoBudgetIds.length > 0) await db.bulkDelete('budgets', demoBudgetIds);

    return {
      expensesCleared: demoExpenseIds.length,
      invoicesCleared: demoInvoiceIds.length,
      budgetsCleared: demoBudgetIds.length
    };
  }

  const expenses = {
    getAllExpenses,
    getFilteredExpenses,
    filterExpenses,
    addExpense,
    updateExpense,
    deleteExpense,
    undoDelete,
    duplicateExpense,
    bulkDeleteExpenses,
    loadCategories,
    getCategoryById,
    addCustomCategory,
    deleteCustomCategory,
    loadDemoData,
    clearDemoData,
    currentFilters,
    selectedExpenseIds
  };

  E.expenses = expenses;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, expenses);
    module.exports.expenses = expenses;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
