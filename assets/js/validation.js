/**
 * Expensia - Input Validation & Error Handling Module
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaValidation = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  const ALLOWED_PAYMENT_METHODS = [
    'Cash',
    'UPI',
    'Credit Card',
    'Debit Card',
    'Net Banking',
    'Bank Transfer',
    'Other'
  ];

  const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
  const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

  function validateExpense(data) {
    const errors = [];

    if (!data.title || !String(data.title).trim()) {
      errors.push({ field: 'title', message: 'Expense title is required.' });
    }

    if (!data.date || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
      errors.push({ field: 'date', message: 'A valid calendar date is required (YYYY-MM-DD).' });
    }

    const amt = typeof data.amount === 'number' ? data.amount : parseFloat(data.amount);
    if (isNaN(amt) || amt <= 0) {
      errors.push({ field: 'amount', message: 'Expense amount must be a positive number greater than 0.' });
    } else if (amt > 1000000000) {
      errors.push({ field: 'amount', message: 'Expense amount exceeds maximum supported limit.' });
    }

    if (!data.category || !String(data.category).trim()) {
      errors.push({ field: 'category', message: 'Please select a category.' });
    }

    if (data.paymentMethod && !ALLOWED_PAYMENT_METHODS.includes(data.paymentMethod)) {
      errors.push({ field: 'paymentMethod', message: 'Invalid payment method selected.' });
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  function validateFileAttachment(file) {
    if (!file) return { isValid: true };

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return {
        isValid: false,
        error: `Receipt attachment too large (${(file.size / (1024 * 1024)).toFixed(1)}MB). Max allowed size is 5MB.`
      };
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return {
        isValid: false,
        error: 'Only PNG, JPEG, WEBP images or PDF documents are supported for receipts.'
      };
    }

    return { isValid: true };
  }

  function validateCustomerInvoice(data) {
    const errors = [];

    if (!data.invoiceNumber || !String(data.invoiceNumber).trim()) {
      errors.push({ field: 'invoiceNumber', message: 'Invoice number is required.' });
    }

    if (!data.customerName || !String(data.customerName).trim()) {
      errors.push({ field: 'customerName', message: 'Customer name is required.' });
    }

    if (!data.issueDate || !/^\d{4}-\d{2}-\d{2}$/.test(data.issueDate)) {
      errors.push({ field: 'issueDate', message: 'Issue date is required.' });
    }

    if (!data.items || !Array.isArray(data.items) || data.items.length === 0) {
      errors.push({ field: 'items', message: 'At least one line item is required.' });
    } else {
      data.items.forEach((item, idx) => {
        if (!item.description || !String(item.description).trim()) {
          errors.push({ field: `items[${idx}].description`, message: `Item #${idx + 1} requires a description.` });
        }
        const qty = parseFloat(item.quantity);
        if (isNaN(qty) || qty <= 0) {
          errors.push({ field: `items[${idx}].quantity`, message: `Item #${idx + 1} quantity must be greater than 0.` });
        }
        const price = parseFloat(item.unitPrice);
        if (isNaN(price) || price < 0) {
          errors.push({ field: `items[${idx}].unitPrice`, message: `Item #${idx + 1} unit price cannot be negative.` });
        }
      });
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  function validateMonthlyStatement(data) {
    const errors = [];

    if (!data.preparedBy || !String(data.preparedBy).trim()) {
      errors.push({ field: 'preparedBy', message: '"Prepared By" name is required.' });
    }

    if (!data.period || !String(data.period).trim()) {
      errors.push({ field: 'period', message: 'Statement month/period is required.' });
    }

    if (!data.items || !Array.isArray(data.items) || data.items.length === 0) {
      errors.push({ field: 'items', message: 'At least one expense must be included in the statement.' });
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  function validateBackupJSON(jsonStr) {
    try {
      const data = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;

      if (!data || typeof data !== 'object') {
        return { isValid: false, error: 'Backup content is not a valid JSON object.' };
      }

      if (data.appName !== 'Expensia' && !data.expensiaVersion && !data.expenses) {
        return {
          isValid: false,
          error: 'Unrecognized backup file. This file does not appear to be an Expensia backup.'
        };
      }

      const expenses = Array.isArray(data.expenses) ? data.expenses : [];
      const invoices = Array.isArray(data.invoices) ? data.invoices : [];
      const budgets = Array.isArray(data.budgets) ? data.budgets : [];
      const categories = Array.isArray(data.categories) ? data.categories : [];

      return {
        isValid: true,
        data,
        summary: {
          expenseCount: expenses.length,
          invoiceCount: invoices.length,
          budgetCount: budgets.length,
          categoryCount: categories.length,
          hasSettings: !!data.settings,
          exportedAt: data.exportedAt || 'Unknown'
        }
      };
    } catch (e) {
      return { isValid: false, error: 'Invalid JSON syntax: ' + e.message };
    }
  }

  return {
    validateExpense,
    validateFileAttachment,
    validateCustomerInvoice,
    validateMonthlyStatement,
    validateBackupJSON,
    ALLOWED_PAYMENT_METHODS,
    MAX_FILE_SIZE_BYTES,
    ALLOWED_MIME_TYPES
  };
});
