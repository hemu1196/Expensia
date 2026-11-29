/**
 * Expensia - Store & Event Bus Unit Tests
 * Verifies central store actions, optimistic mutations, event emissions,
 * undo restoration, overdue calculations, and computed selectors.
 */

const assert = require('assert');
const path = require('path');

// Setup environment and load dependencies
const utils = require('../assets/js/utils.js');
const validation = require('../assets/js/validation.js');
const storage = require('../assets/js/storage.js');

// Mock a lightweight in-memory DB for store testing in Node
const mockDb = {
  data: {
    expenses: [],
    invoices: [],
    budgets: [],
    categories: [
      { id: 'food', name: 'Food & Dining', color: '#F97316' },
      { id: 'transport', name: 'Transportation', color: '#3B82F6' },
      { id: 'bills', name: 'Bills & Utilities', color: '#EF4444' },
      { id: 'shopping', name: 'Shopping', color: '#A855F7' },
      { id: 'other', name: 'Other', color: '#64748B' }
    ],
    history: []
  },
  async openDatabase() { return true; },
  async getAll(store) { return (this.data[store] || []).slice(); },
  async add(store, item) { (this.data[store] = this.data[store] || []).push(item); return item; },
  async put(store, item) {
    const arr = this.data[store] || [];
    const idx = arr.findIndex((x) => x.id === item.id);
    if (idx !== -1) arr[idx] = item;
    else arr.push(item);
    return item;
  },
  async deleteItem(store, id) {
    this.data[store] = (this.data[store] || []).filter((x) => x.id !== id);
    return true;
  },
  async bulkAdd(store, items) {
    this.data[store] = (this.data[store] || []).concat(items);
    return items.length;
  },
  async bulkDelete(store, ids) {
    const set = new Set(ids);
    this.data[store] = (this.data[store] || []).filter((x) => !set.has(x.id));
    return ids.length;
  }
};

// Bind to global namespace for Node testing
global.window = {
  Expensia: { utils, validation, storage, db: mockDb }
};

const { store, bus, selectors } = require('../assets/js/store.js');

async function runStoreTests() {
  console.log('--- Running Central Store & Event Bus Tests ---');

  // 1. Initialize store
  await store.init();
  assert.strictEqual(store.state.initialized, true, 'Store initialized successfully');
  assert.strictEqual(store.state.categories.length >= 5, true, 'Default categories loaded');

  // 2. Test Event Bus & Add Expense
  let expenseChangedFired = false;
  let receivedExpense = null;
  const unsub = bus.on('expenses:changed', (data) => {
    expenseChangedFired = true;
    receivedExpense = data.expense;
  });

  const created = await store.addExpense({
    title: 'Grocery Supermart',
    amount: '2450.50',
    date: '2026-11-20',
    category: 'food',
    paymentMethod: 'UPI'
  });

  assert.strictEqual(expenseChangedFired, true, 'expenses:changed emitted on addExpense');
  assert.strictEqual(receivedExpense.title, 'Grocery Supermart');
  assert.strictEqual(receivedExpense.amountPaise, 245050);
  assert.strictEqual(store.state.expenses.length, 1, 'In-memory state updated optimistically');
  unsub();

  // 3. Test Update Expense
  let updateFired = false;
  bus.on('expenses:changed', (data) => {
    if (data.action === 'update') updateFired = true;
  });

  const updated = await store.updateExpense(created.id, {
    title: 'Grocery Supermart & Organic Produce',
    amount: '2500'
  });

  assert.strictEqual(updateFired, true, 'expenses:changed emitted on updateExpense');
  assert.strictEqual(updated.title, 'Grocery Supermart & Organic Produce');
  assert.strictEqual(updated.amountPaise, 250000);

  // 4. Test Single Delete & Undo
  let deleteFired = false;
  bus.on('expenses:changed', (data) => {
    if (data.action === 'delete') deleteFired = true;
  });

  await store.deleteExpense(created.id);
  assert.strictEqual(deleteFired, true, 'expenses:changed emitted on deleteExpense');
  assert.strictEqual(store.state.expenses.length, 0, 'Expense removed from memory');
  assert.strictEqual(store.state.undoStack !== null, true, 'Undo stack populated');

  // Execute Undo
  let undoFired = false;
  bus.on('expenses:changed', (data) => {
    if (data.action === 'undo') undoFired = true;
  });

  const undoResult = await store.undoLastDelete();
  assert.strictEqual(undoResult, true, 'Undo restored successfully');
  assert.strictEqual(undoFired, true, 'expenses:changed emitted on undo');
  assert.strictEqual(store.state.expenses.length, 1, 'Expense restored back to memory');
  assert.strictEqual(store.state.undoStack, null, 'Undo stack cleared after restore');

  // 5. Test Bulk Delete & Undo
  const exp2 = await store.addExpense({
    title: 'Metro Pass',
    amount: '1200',
    date: '2026-11-21',
    category: 'transport',
    paymentMethod: 'Other'
  });

  assert.strictEqual(store.state.expenses.length, 2, '2 expenses in store');
  const bulkCount = await store.bulkDeleteExpenses([created.id, exp2.id]);
  assert.strictEqual(bulkCount, 2, 'Bulk deleted 2 expenses');
  assert.strictEqual(store.state.expenses.length, 0, 'Store empty after bulk delete');

  // Bulk Undo
  await store.undoLastDelete();
  assert.strictEqual(store.state.expenses.length, 2, 'Both restored via bulk undo');

  // 6. Test Budget Setting & Selectors
  let budgetFired = false;
  bus.on('budgets:changed', () => { budgetFired = true; });

  await store.setBudget('overall', 30000, '2026-11');
  assert.strictEqual(budgetFired, true, 'budgets:changed emitted');

  const budgetSummary = selectors.getBudgetSummary(2026, 10); // Nov is index 10
  assert.strictEqual(budgetSummary.hasBudget, true, 'Identified overall budget');
  assert.strictEqual(budgetSummary.budgetPaise, 3000000, 'Budget stored as 3000000 paise');
  // Total spent is 2500 + 1200 = 3700
  assert.strictEqual(budgetSummary.spentPaise, 370000, 'Calculated 370000 paise spent');
  assert.strictEqual(budgetSummary.remainingPaise, 2630000, 'Calculated remaining budget');
  assert.strictEqual(budgetSummary.status, 'normal', 'Budget status is normal (< 80%)');

  // 7. Test Customer Invoice & Overdue Dynamic Calculation
  const testInvoice = await store.saveInvoice({
    type: 'customer',
    invoiceNumber: 'INV-2026-001',
    customerName: 'Tech Solutions Inc',
    issueDate: '2026-11-01',
    dueDate: '2026-11-15', // Past due date relative to late Nov 2026
    status: 'sent',
    items: [{ description: 'Frontend Consulting', quantity: 1, unitPrice: 50000, total: 50000 }],
    grandTotal: 59000,
    grandTotalPaise: 5900000,
    balanceDue: 59000,
    balanceDuePaise: 5900000
  });

  assert.strictEqual(testInvoice.invoiceNumber, 'INV-2026-001');
  const overdueList = selectors.getOverdueInvoices();
  assert.strictEqual(overdueList.some((i) => i.id === testInvoice.id), true, 'Dynamic overdue selector identified unpaid past-due invoice');

  // Record payment on invoice
  await store.recordPayment(testInvoice.id, {
    amount: '59000',
    method: 'Net Banking',
    notes: 'Full payment cleared'
  });

  const updatedInv = store.state.invoices.find((i) => i.id === testInvoice.id);
  assert.strictEqual(updatedInv.status, 'paid', 'Invoice marked paid after full balance settlement');
  assert.strictEqual(selectors.getOverdueInvoices().some((i) => i.id === testInvoice.id), false, 'Paid invoice no longer marked overdue');

  // 8. Test CSV Import
  const csvRows = [
    { title: 'Flight to Delhi', amount: '6500.00', date: '2026-11-05', category: 'travel', paymentMethod: 'Credit Card' },
    { title: 'Hotel Stay', amount: '4500.00', date: '2026-11-06', category: 'travel', paymentMethod: 'Credit Card' }
  ];

  const importResult = await store.importCSV(csvRows);
  assert.strictEqual(importResult.importedCount, 2, 'Imported 2 valid rows');
  assert.strictEqual(store.state.expenses.length, 4, 'Store now holds 4 expenses');

  // 9. Test Smart Insights Generator
  const insights = selectors.getSmartInsights(2026, 10);
  assert.strictEqual(Array.isArray(insights) && insights.length > 0, true, 'Generated real-time smart financial insights');
  console.log('Sample generated insight:', insights[0]);

  console.log('✓ All Central Store & Event Bus Tests Passed Successfully!');
}

runStoreTests().catch((err) => {
  console.error('Store Test Failed:', err);
  process.exit(1);
});
