/**
 * EXPENSIA - Invoices & Monthly Statements Module
 * Namespace: window.Expensia.invoices
 */

(function (E) {
  'use strict';

  async function getAllInvoices() {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    if (!db) return [];
    try {
      const invoices = await db.getAll('invoices');
      return invoices.sort((a, b) => new Date(b.issueDate || b.createdAt) - new Date(a.issueDate || a.createdAt));
    } catch (e) {
      return [];
    }
  }

  async function getInvoiceById(id) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    if (!db) return null;
    return await db.getById('invoices', id);
  }

  async function saveCustomerInvoice(invoiceData) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    const storage = E.storage || (typeof window !== 'undefined' && window.Expensia && window.Expensia.storage);
    const validation = E.validation || (typeof window !== 'undefined' && window.Expensia && window.Expensia.validation);

    const validationResult = validation.validateCustomerInvoice(invoiceData);
    if (!validationResult.isValid) {
      throw new Error(validationResult.errors.map((e) => e.message).join(' '));
    }

    let subtotalPaise = 0;
    const items = (invoiceData.items || []).map((item) => {
      const qty = parseFloat(item.quantity) || 1;
      const unitPricePaise = utils.toPaise(item.unitPrice);
      const lineTotalPaise = Math.round(qty * unitPricePaise);
      subtotalPaise += lineTotalPaise;
      return {
        description: item.description.trim(),
        quantity: qty,
        unitPrice: utils.fromPaise(unitPricePaise),
        unitPricePaise,
        total: utils.fromPaise(lineTotalPaise),
        totalPaise: lineTotalPaise
      };
    });

    let discountPaise = 0;
    if (invoiceData.discountPercent) {
      const pct = parseFloat(invoiceData.discountPercent) || 0;
      discountPaise = Math.round((subtotalPaise * pct) / 100);
    } else if (invoiceData.discountAmount) {
      discountPaise = utils.toPaise(invoiceData.discountAmount);
    }

    const discountedSubtotal = Math.max(0, subtotalPaise - discountPaise);

    let taxPaise = 0;
    const taxPercent = parseFloat(invoiceData.taxPercent) || 0;
    if (taxPercent > 0) {
      taxPaise = Math.round((discountedSubtotal * taxPercent) / 100);
    }

    const shippingPaise = utils.toPaise(invoiceData.shippingCharges || 0);
    const grandTotalPaise = discountedSubtotal + taxPaise + shippingPaise;
    const amountPaidPaise = utils.toPaise(invoiceData.amountPaid || 0);
    const balanceDuePaise = Math.max(0, grandTotalPaise - amountPaidPaise);

    let status = invoiceData.status || 'Draft';
    if (status !== 'Draft') {
      if (balanceDuePaise === 0 && grandTotalPaise > 0) status = 'Paid';
      else if (amountPaidPaise > 0 && balanceDuePaise > 0) status = 'Partially Paid';
      else {
        const today = utils.getTodayISO();
        if (invoiceData.dueDate && invoiceData.dueDate < today) status = 'Overdue';
        else status = 'Unpaid';
      }
    }

    const invoiceRecord = {
      id: invoiceData.id || utils.generateId('inv'),
      type: 'customer',
      invoiceNumber: invoiceData.invoiceNumber.trim(),
      status,
      issueDate: invoiceData.issueDate,
      dueDate: invoiceData.dueDate || invoiceData.issueDate,
      customerName: invoiceData.customerName.trim(),
      customerAddress: (invoiceData.customerAddress || '').trim(),
      customerEmail: (invoiceData.customerEmail || '').trim(),
      customerPhone: (invoiceData.customerPhone || '').trim(),
      businessName: (invoiceData.businessName || '').trim(),
      businessAddress: (invoiceData.businessAddress || '').trim(),
      businessEmail: (invoiceData.businessEmail || '').trim(),
      businessPhone: (invoiceData.businessPhone || '').trim(),
      businessGst: (invoiceData.businessGst || '').trim(),
      items,
      subtotal: utils.fromPaise(subtotalPaise),
      subtotalPaise,
      discountPercent: parseFloat(invoiceData.discountPercent) || 0,
      discountAmount: utils.fromPaise(discountPaise),
      discountPaise,
      taxPercent,
      taxAmount: utils.fromPaise(taxPaise),
      taxPaise,
      shippingCharges: utils.fromPaise(shippingPaise),
      shippingPaise,
      grandTotal: utils.fromPaise(grandTotalPaise),
      grandTotalPaise,
      amountPaid: utils.fromPaise(amountPaidPaise),
      amountPaidPaise,
      balanceDue: utils.fromPaise(balanceDuePaise),
      balanceDuePaise,
      amountInWords: utils.amountToWords(utils.fromPaise(grandTotalPaise)),
      paymentInstructions: (invoiceData.paymentInstructions || '').trim(),
      paymentTerms: (invoiceData.paymentTerms || '').trim(),
      notes: (invoiceData.notes || '').trim(),
      payments: invoiceData.payments || [],
      createdAt: invoiceData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (invoiceData.id) {
      await db.put('invoices', invoiceRecord);
    } else {
      await db.add('invoices', invoiceRecord);
      if (storage) storage.incrementInvoiceSequence();
    }

    return invoiceRecord;
  }

  async function recordInvoicePayment(invoiceId, paymentAmount, paymentMethod = 'UPI', paymentDate = null, notes = '') {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);

    const invoice = await db.getById('invoices', invoiceId);
    if (!invoice) throw new Error('Invoice not found.');

    const pAmtPaise = utils.toPaise(paymentAmount);
    if (pAmtPaise <= 0) throw new Error('Payment amount must be greater than zero.');

    const currentPaidPaise = invoice.amountPaidPaise || utils.toPaise(invoice.amountPaid || 0);
    const newPaidPaise = currentPaidPaise + pAmtPaise;
    const grandTotalPaise = invoice.grandTotalPaise || utils.toPaise(invoice.grandTotal || 0);
    const newBalanceDuePaise = Math.max(0, grandTotalPaise - newPaidPaise);

    const paymentRecord = {
      id: utils.generateId('pay'),
      amount: utils.fromPaise(pAmtPaise),
      amountPaise: pAmtPaise,
      date: paymentDate || utils.getTodayISO(),
      method: paymentMethod,
      notes: notes.trim(),
      recordedAt: new Date().toISOString()
    };

    const payments = Array.isArray(invoice.payments) ? invoice.payments : [];
    payments.push(paymentRecord);

    const status = newBalanceDuePaise === 0 ? 'Paid' : 'Partially Paid';

    const updated = {
      ...invoice,
      amountPaid: utils.fromPaise(newPaidPaise),
      amountPaidPaise: newPaidPaise,
      balanceDue: utils.fromPaise(newBalanceDuePaise),
      balanceDuePaise: newBalanceDuePaise,
      status,
      payments,
      updatedAt: new Date().toISOString()
    };

    await db.put('invoices', updated);
    return updated;
  }

  async function deleteInvoice(id) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    return await db.deleteItem('invoices', id);
  }

  async function duplicateInvoice(id) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    const storage = E.storage || (typeof window !== 'undefined' && window.Expensia && window.Expensia.storage);

    const existing = await db.getById('invoices', id);
    if (!existing) throw new Error('Invoice not found.');

    const nextSeq = storage ? storage.getNextInvoiceSequence() : 1;
    const settings = storage ? storage.getSettings() : null;
    const prefix = (settings && settings.invoiceDefaults && settings.invoiceDefaults.prefix) || 'INV';
    const newInvNo = utils.formatInvoiceNumber(prefix, nextSeq);

    const copy = {
      ...existing,
      id: utils.generateId('inv'),
      invoiceNumber: newInvNo,
      status: 'Draft',
      issueDate: utils.getTodayISO(),
      dueDate: utils.getTodayISO(),
      amountPaid: 0,
      amountPaidPaise: 0,
      balanceDue: existing.grandTotal,
      balanceDuePaise: existing.grandTotalPaise,
      payments: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await db.add('invoices', copy);
    if (storage) storage.incrementInvoiceSequence();
    return copy;
  }

  async function generateMonthlyStatement(year, monthIndex, preparedBy, includedExpenseIds = null, notes = '') {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    const validation = E.validation || (typeof window !== 'undefined' && window.Expensia && window.Expensia.validation);

    const y = parseInt(year, 10);
    const m = parseInt(monthIndex, 10);
    const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    const periodName = `${utils.getMonthName(m)} ${y}`;

    const allExpenses = await db.getAll('expenses');
    let monthExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(monthKey));

    if (includedExpenseIds && includedExpenseIds.length > 0) {
      const allowedSet = new Set(includedExpenseIds);
      monthExpenses = monthExpenses.filter((e) => allowedSet.has(e.id));
    }

    monthExpenses.sort((a, b) => new Date(a.date) - new Date(b.date));

    const statementData = {
      preparedBy: (preparedBy || '').trim(),
      period: periodName,
      items: monthExpenses
    };

    const validationResult = validation.validateMonthlyStatement(statementData);
    if (!validationResult.isValid) {
      throw new Error(validationResult.errors.map((e) => e.message).join(' '));
    }

    let totalPaise = 0;
    const categoryBreakdown = {};

    monthExpenses.forEach((e) => {
      const p = e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
      totalPaise += p;
      const cat = e.category || 'cat_other';
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + p;
    });

    const statementNumber = utils.formatStatementNumber(y, m, 1);

    const statement = {
      id: utils.generateId('stm'),
      type: 'statement',
      statementNumber,
      preparedBy: statementData.preparedBy,
      period: periodName,
      year: y,
      month: m,
      generatedDate: utils.formatDate(utils.getTodayISO(), 'DD MMMM YYYY'),
      generatedDateISO: utils.getTodayISO(),
      items: monthExpenses.map((e) => ({
        id: e.id,
        date: e.date,
        formattedDate: utils.formatDate(e.date, 'DD MMM YYYY'),
        title: e.title,
        category: e.category,
        paymentMethod: e.paymentMethod || 'Cash',
        amount: e.amount,
        amountFormatted: utils.formatINR(e.amount)
      })),
      categoryBreakdown,
      subtotal: utils.fromPaise(totalPaise),
      grandTotal: utils.fromPaise(totalPaise),
      grandTotalPaise: totalPaise,
      grandTotalFormatted: utils.formatINR(totalPaise, { isPaise: true }),
      amountInWords: utils.amountToWords(utils.fromPaise(totalPaise)),
      notes: notes.trim(),
      createdAt: new Date().toISOString()
    };

    return statement;
  }

  const invoices = {
    getAllInvoices,
    getInvoiceById,
    saveCustomerInvoice,
    recordInvoicePayment,
    deleteInvoice,
    duplicateInvoice,
    generateMonthlyStatement
  };

  E.invoices = invoices;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, invoices);
    module.exports.invoices = invoices;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
