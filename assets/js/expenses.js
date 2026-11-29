/**
 * Expensia - Expense Management Module
 * Complete CRUD, Filtering, Categories, Receipts & Bulk Operations
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaExpenses = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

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
  let lastDeletedExpense = null; // For undo

  async function loadCategories() {
    const db = root.ExpensiaDB;
    if (!db) return [];
    try {
      const cats = await db.getAll('categories');
      cachedCategories = cats && cats.length ? cats : db.DEFAULT_CATEGORIES;
      return cachedCategories;
    } catch (e) {
      console.warn('Failed to load categories:', e);
      return db ? db.DEFAULT_CATEGORIES : [];
    }
  }

  function getCategoryById(catId) {
    const cat = cachedCategories.find((c) => c.id === catId);
    if (cat) return cat;
    return { id: catId || 'cat_other', name: 'Other', icon: '📌', color: '#94a3b8' };
  }

  async function getAllExpenses() {
    const db = root.ExpensiaDB;
    if (!db) return [];
    try {
      const expenses = await db.getAll('expenses');
      return expenses.sort((a, b) => new Date(b.date) - new Date(a.date));
    } catch (e) {
      console.error('Error fetching expenses:', e);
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
      // Sorting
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
    const db = root.ExpensiaDB;
    const utils = root.ExpensiaUtils;
    const validation = root.ExpensiaValidation;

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
      isDemo: !!expenseData.isDemo,
      createdAt: expenseData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await db.add('expenses', item);
    return item;
  }

  async function updateExpense(id, updateData, newAttachmentFile = null) {
    const db = root.ExpensiaDB;
    const utils = root.ExpensiaUtils;
    const validation = root.ExpensiaValidation;

    const existing = await db.getById('expenses', id);
    if (!existing) {
      throw new Error('Expense record not found.');
    }

    const merged = { ...existing, ...updateData };
    const validationResult = validation.validateExpense(merged);
    if (!validationResult.isValid) {
      throw new Error(validationResult.errors.map((e) => e.message).join(' '));
    }

    let attachmentId = merged.attachmentId;
    if (newAttachmentFile) {
      const fileValidation = validation.validateFileAttachment(newAttachmentFile);
      if (!fileValidation.isValid) {
        throw new Error(fileValidation.error);
      }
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
    return updatedItem;
  }

  async function deleteExpense(id, showUndoToast = true) {
    const db = root.ExpensiaDB;
    const utils = root.ExpensiaUtils;

    const existing = await db.getById('expenses', id);
    if (!existing) return false;

    // Save for undo
    lastDeletedExpense = existing;

    await db.deleteItem('expenses', id);
    selectedExpenseIds.delete(id);

    if (showUndoToast && utils && utils.showToast) {
      utils.showToast(`Deleted "${existing.title}". (Click Undo in History if needed)`, 'info', 4000);
    }

    return true;
  }

  async function undoDelete() {
    if (!lastDeletedExpense) return false;
    const db = root.ExpensiaDB;
    await db.add('expenses', lastDeletedExpense);
    const restored = lastDeletedExpense;
    lastDeletedExpense = null;
    return restored;
  }

  async function duplicateExpense(id) {
    const db = root.ExpensiaDB;
    const utils = root.ExpensiaUtils;

    const existing = await db.getById('expenses', id);
    if (!existing) throw new Error('Expense not found.');

    const duplicateItem = {
      ...existing,
      id: utils.generateId('exp'),
      title: `${existing.title} (Copy)`,
      attachmentId: null, // Don't duplicate heavy attachments
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await db.add('expenses', duplicateItem);
    return duplicateItem;
  }

  async function bulkDeleteExpenses(ids) {
    const db = root.ExpensiaDB;
    const count = await db.bulkDelete('expenses', Array.from(ids));
    ids.forEach((id) => selectedExpenseIds.delete(id));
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

  async function addCustomCategory(name, icon = '🏷️', color = '#6366f1') {
    const db = root.ExpensiaDB;
    const utils = root.ExpensiaUtils;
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
      color: color || '#6366f1',
      isCustom: true
    };

    await db.add('categories', newCat);
    cachedCategories.push(newCat);
    return newCat;
  }

  async function deleteCustomCategory(catId) {
    const db = root.ExpensiaDB;
    const cat = cachedCategories.find((c) => c.id === catId);
    if (!cat) throw new Error('Category not found.');
    if (!cat.isCustom) throw new Error('Default categories cannot be deleted.');

    await db.deleteItem('categories', catId);
    cachedCategories = cachedCategories.filter((c) => c.id !== catId);
    return true;
  }

  // --- Seed Demo Data ---
  async function loadDemoData() {
    const db = root.ExpensiaDB;
    const utils = root.ExpensiaUtils;

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-based

    function pad2(n) {
      return String(n).padStart(2, '0');
    }

    const curMonthStr = pad2(currentMonth + 1);
    const prevMonthIdx = (currentMonth - 1 + 12) % 12;
    const prevYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    const prevMonthStr = pad2(prevMonthIdx + 1);

    const demoItems = [
      // Current Month
      {
        title: 'Monthly House Rent',
        description: 'Apartment rent payment for current month',
        category: 'cat_housing',
        amount: 22000,
        date: `${currentYear}-${curMonthStr}-01`,
        paymentMethod: 'Net Banking',
        notes: 'Transferred via IMPS to landlord'
      },
      {
        title: 'Groceries & Provisions',
        description: 'Monthly pantry restock from supermarket',
        category: 'cat_groceries',
        amount: 4850.50,
        date: `${currentYear}-${curMonthStr}-03`,
        paymentMethod: 'UPI',
        notes: 'Vegetables, rice, pulses and cleaning supplies'
      },
      {
        title: 'Electricity & Water Bill',
        description: 'State Electricity Board bill',
        category: 'cat_utilities',
        amount: 2140,
        date: `${currentYear}-${curMonthStr}-05`,
        paymentMethod: 'UPI',
        notes: 'Consumer ID: 98451203'
      },
      {
        title: 'High-speed Fiber Internet',
        description: 'Unlimited 300 Mbps broadband plan',
        category: 'cat_utilities',
        amount: 1179,
        date: `${currentYear}-${curMonthStr}-07`,
        paymentMethod: 'Credit Card',
        notes: 'Includes OTT subscription bundle'
      },
      {
        title: 'Fuel Petrol - Vehicle',
        description: 'Full tank fuel for city commute',
        category: 'cat_transport',
        amount: 3200,
        date: `${currentYear}-${curMonthStr}-08`,
        paymentMethod: 'Credit Card',
        notes: 'IOCL fuel station'
      },
      {
        title: 'Weekend Family Dining',
        description: 'Dinner at Indian Accent restaurant',
        category: 'cat_food',
        amount: 3450,
        date: `${currentYear}-${curMonthStr}-12`,
        paymentMethod: 'Credit Card',
        notes: 'Dinner with family'
      },
      {
        title: 'Office Commute Cabs',
        description: 'Uber rides for client meetings',
        category: 'cat_transport',
        amount: 850,
        date: `${currentYear}-${curMonthStr}-15`,
        paymentMethod: 'UPI',
        isReimbursable: true,
        notes: 'Reimbursable client expense'
      },
      {
        title: 'Medical Consultation & Medicines',
        description: 'Routine health checkup and vitamins',
        category: 'cat_health',
        amount: 1650,
        date: `${currentYear}-${curMonthStr}-18`,
        paymentMethod: 'Debit Card',
        notes: 'Apollo Pharmacy'
      },
      {
        title: 'Online Course & Books',
        description: 'Fullstack JavaScript certification course',
        category: 'cat_education',
        amount: 2499,
        date: `${currentYear}-${curMonthStr}-20`,
        paymentMethod: 'Net Banking',
        notes: 'Self-improvement investment'
      },
      {
        title: 'Movie Tickets & Snacks',
        description: 'PVR IMAX weekend movie show',
        category: 'cat_entertainment',
        amount: 1200,
        date: `${currentYear}-${curMonthStr}-22`,
        paymentMethod: 'UPI',
        notes: '2 tickets + popcorn'
      },

      // Previous Month (for trend and comparison)
      {
        title: 'Previous Month Rent',
        description: 'Apartment rent',
        category: 'cat_housing',
        amount: 22000,
        date: `${prevYear}-${prevMonthStr}-01`,
        paymentMethod: 'Net Banking'
      },
      {
        title: 'Supermarket Groceries',
        description: 'Provisions and groceries',
        category: 'cat_groceries',
        amount: 5400,
        date: `${prevYear}-${prevMonthStr}-04`,
        paymentMethod: 'UPI'
      },
      {
        title: 'Car Service & Maintenance',
        description: 'Annual regular maintenance service',
        category: 'cat_transport',
        amount: 7800,
        date: `${prevYear}-${prevMonthStr}-10`,
        paymentMethod: 'Credit Card'
      },
      {
        title: 'Electricity Bill',
        description: 'Monthly electricity bill',
        category: 'cat_utilities',
        amount: 2450,
        date: `${prevYear}-${prevMonthStr}-15`,
        paymentMethod: 'UPI'
      },
      {
        title: 'Weekend Dining Out',
        description: 'Dining with friends',
        category: 'cat_food',
        amount: 2800,
        date: `${prevYear}-${prevMonthStr}-22`,
        paymentMethod: 'UPI'
      }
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
      notes: item.notes || 'Demo expense record',
      referenceNumber: `REF-${Math.floor(100000 + Math.random() * 900000)}`,
      attachmentId: null,
      isReimbursable: !!item.isReimbursable,
      isDemo: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));

    await db.bulkAdd('expenses', records);

    // Also seed a demo monthly budget for current month if none exists
    const monthKey = `${currentYear}-${curMonthStr}`;
    const existingBudget = await db.getById('budgets', `b_overall_${monthKey}`);
    if (!existingBudget) {
      await db.put('budgets', {
        id: `b_overall_${monthKey}`,
        monthYear: monthKey,
        category: 'overall',
        amount: 55000,
        amountPaise: utils.toPaise(55000),
        isDemo: true,
        createdAt: new Date().toISOString()
      });
      // Category budgets
      await db.put('budgets', {
        id: `b_cat_${monthKey}_cat_food`,
        monthYear: monthKey,
        category: 'cat_food',
        amount: 6000,
        amountPaise: utils.toPaise(6000),
        isDemo: true,
        createdAt: new Date().toISOString()
      });
      await db.put('budgets', {
        id: `b_cat_${monthKey}_cat_groceries`,
        monthYear: monthKey,
        category: 'cat_groceries',
        amount: 7000,
        amountPaise: utils.toPaise(7000),
        isDemo: true,
        createdAt: new Date().toISOString()
      });
    }

    // Also seed a sample customer invoice for testing
    const existingInvoice = await db.getById('invoices', 'inv_demo_01');
    if (!existingInvoice) {
      await db.put('invoices', {
        id: 'inv_demo_01',
        type: 'customer',
        invoiceNumber: 'INV-0001',
        status: 'Paid',
        issueDate: `${currentYear}-${curMonthStr}-02`,
        dueDate: `${currentYear}-${curMonthStr}-17`,
        customerName: 'Acrobytes Infotech Pvt Ltd',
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
    }

    return records.length;
  }

  async function clearDemoData() {
    const db = root.ExpensiaDB;
    const allExpenses = await db.getAll('expenses');
    const demoExpenseIds = allExpenses.filter((e) => e.isDemo).map((e) => e.id);
    if (demoExpenseIds.length > 0) {
      await db.bulkDelete('expenses', demoExpenseIds);
    }

    const allInvoices = await db.getAll('invoices');
    const demoInvoiceIds = allInvoices.filter((i) => i.isDemo).map((i) => i.id);
    if (demoInvoiceIds.length > 0) {
      await db.bulkDelete('invoices', demoInvoiceIds);
    }

    const allBudgets = await db.getAll('budgets');
    const demoBudgetIds = allBudgets.filter((b) => b.isDemo).map((b) => b.id);
    if (demoBudgetIds.length > 0) {
      await db.bulkDelete('budgets', demoBudgetIds);
    }

    return {
      expensesCleared: demoExpenseIds.length,
      invoicesCleared: demoInvoiceIds.length,
      budgetsCleared: demoBudgetIds.length
    };
  }

  return {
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
});
