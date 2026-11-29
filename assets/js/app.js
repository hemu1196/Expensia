/**
 * Expensia - Central Application Controller & SPA Router
 * Designed & Developed by Hemchandra.
 */

(function () {
  'use strict';

  const utils = window.ExpensiaUtils;
  const db = window.ExpensiaDB;
  const storage = window.ExpensiaStorage;
  const migration = window.ExpensiaMigration;
  const expensesMod = window.ExpensiaExpenses;
  const dashboardMod = window.ExpensiaDashboard;
  const invoicesMod = window.ExpensiaInvoices;
  const budgetsMod = window.ExpensiaBudgets;
  const analyticsMod = window.ExpensiaAnalytics;
  const calendarMod = window.ExpensiaCalendar;
  const reportsMod = window.ExpensiaReports;
  const backupMod = window.ExpensiaBackup;
  const settingsMod = window.ExpensiaSettings;
  const chartsMod = window.ExpensiaCharts;

  let currentView = 'dashboard';
  let activeInvoiceSubtab = 'customer'; // 'customer' | 'statement'
  let activeHistoryTab = 'expenses'; // 'expenses' | 'invoices'

  // --- Initialization ---
  async function initApp() {
    // 1. Setup navigation & theme immediately so UI is responsive
    setupNavigation();
    setupGlobalListeners();
    const settings = storage.getSettings();
    settingsMod.applyTheme(settings.theme || 'system');
    updateUserHeaderBadge(settings.userName);

    const yearEl = document.getElementById('current-year-display');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    setupNetworkStatus();
    registerServiceWorker();

    try {
      // 2. Initialize IndexedDB
      await db.openDatabase();

      // 3. Check and safely migrate legacy data (exp_inv_v2)
      const migrationResult = await migration.checkAndMigrate();
      if (migrationResult.migrated) {
        showMigrationBanner(migrationResult);
      }

      // 4. Load default view (Dashboard)
      await navigateTo('dashboard');
    } catch (err) {
      console.error('App initialization error:', err);
      utils.showToast('Database notice: ' + err.message, 'warning', 5000);
      await navigateTo('dashboard');
    }
  }

  // --- SPA Navigation ---
  function setupNavigation() {
    const navItems = document.querySelectorAll('.sidebar-nav .nav-item');
    navItems.forEach((item) => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const viewId = item.dataset.view;
        if (viewId) {
          navigateTo(viewId);
          // Close mobile sidebar if open
          closeMobileSidebar();
        }
      });
    });

    // Mobile sidebar toggle
    const menuBtn = document.getElementById('menu-toggle-btn');
    const overlay = document.getElementById('sidebar-overlay');
    if (menuBtn) {
      menuBtn.addEventListener('click', () => {
        const sidebar = document.getElementById('app-sidebar');
        sidebar.classList.toggle('mobile-open');
        overlay.classList.toggle('active');
      });
    }
    if (overlay) {
      overlay.addEventListener('click', closeMobileSidebar);
    }

    // Theme toggle button in header
    const themeBtn = document.getElementById('theme-toggle-btn');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = settingsMod.toggleTheme();
        utils.showToast(`Theme switched to ${next} mode`, 'info', 2000);
      });
    }
  }

  function closeMobileSidebar() {
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.remove('mobile-open');
    if (overlay) overlay.classList.remove('active');
  }

  async function navigateTo(viewId) {
    currentView = viewId;

    // Update active nav link
    document.querySelectorAll('.sidebar-nav .nav-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === viewId);
    });

    // Update view containers
    document.querySelectorAll('.app-view').forEach((el) => {
      el.classList.remove('active');
    });

    const targetView = document.getElementById(`view-${viewId}`);
    if (targetView) {
      targetView.classList.add('active');
    }

    // Update page title in top bar
    const titles = {
      dashboard: 'Financial Overview',
      expenses: 'Expense Management',
      invoices: 'Invoices & Statements',
      budgets: 'Monthly Budget Planner',
      analytics: 'Spending Analytics',
      calendar: 'Expense Calendar',
      history: 'Transaction & Invoice History',
      reports: 'Reports & Data Export',
      settings: 'Application Settings'
    };
    const titleEl = document.getElementById('current-page-title');
    if (titleEl) titleEl.textContent = titles[viewId] || 'Expensia';

    // Route-specific renderers
    switch (viewId) {
      case 'dashboard':
        await renderDashboard();
        break;
      case 'expenses':
        await renderExpensesList();
        break;
      case 'invoices':
        await renderInvoicesView();
        break;
      case 'budgets':
        await renderBudgetsView();
        break;
      case 'analytics':
        await renderAnalyticsView();
        break;
      case 'calendar':
        await renderCalendarView();
        break;
      case 'history':
        await renderHistoryView();
        break;
      case 'reports':
        await renderReportsView();
        break;
      case 'settings':
        await renderSettingsView();
        break;
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- View: Dashboard ---
  async function renderDashboard() {
    const container = document.getElementById('view-dashboard');
    if (!container) return;

    const { year, month } = dashboardMod.getSelectedPeriod();
    const metrics = await dashboardMod.calculateDashboardMetrics();
    const categories = await expensesMod.loadCategories();

    // Populate period selectors if needed
    const monthSel = document.getElementById('dash-month-select');
    const yearSel = document.getElementById('dash-year-select');

    if (monthSel && !monthSel.dataset.initialized) {
      monthSel.innerHTML = utils.MONTH_NAMES.map(
        (name, idx) => `<option value="${idx}" ${idx === month ? 'selected' : ''}>${name}</option>`
      ).join('');
      monthSel.dataset.initialized = 'true';
      monthSel.addEventListener('change', async () => {
        dashboardMod.setPeriod(yearSel.value, monthSel.value);
        await renderDashboard();
      });
    }

    if (yearSel && !yearSel.dataset.initialized) {
      const currentYear = new Date().getFullYear();
      const years = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];
      yearSel.innerHTML = years.map(
        (y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`
      ).join('');
      yearSel.dataset.initialized = 'true';
      yearSel.addEventListener('change', async () => {
        dashboardMod.setPeriod(yearSel.value, monthSel.value);
        await renderDashboard();
      });
    }

    if (!metrics) return;

    // Metric 1: Total Spent Month
    document.getElementById('dash-total-month').textContent = metrics.totalMonthFormatted;
    const momEl = document.getElementById('dash-mom-badge');
    if (momEl) {
      if (metrics.momPercentage !== null) {
        const isUp = metrics.momPercentage > 0;
        momEl.className = `metric-comparison ${isUp ? 'up-bad' : 'down-good'}`;
        momEl.innerHTML = `${isUp ? '▲' : '▼'} ${Math.abs(metrics.momPercentage)}% vs last month`;
      } else {
        momEl.className = 'metric-comparison neutral';
        momEl.textContent = 'No previous month data';
      }
    }

    // Metric 2: Total Year
    document.getElementById('dash-total-year').textContent = metrics.totalYearFormatted;

    // Metric 3: Transaction Count
    document.getElementById('dash-tx-count').textContent = metrics.transactionCount;

    // Metric 4: Daily Average
    document.getElementById('dash-daily-avg').textContent = metrics.dailyAverageFormatted;

    // Metric 5: Remaining Budget
    document.getElementById('dash-remaining-budget').textContent = metrics.remainingBudgetFormatted;
    const budgetPctEl = document.getElementById('dash-budget-badge');
    if (budgetPctEl) {
      if (metrics.budgetUtilizationPct !== null) {
        budgetPctEl.textContent = `${metrics.budgetUtilizationPct}% of monthly budget used`;
        budgetPctEl.className = `metric-comparison ${metrics.budgetUtilizationPct > 100 ? 'up-bad' : 'down-good'}`;
      } else {
        budgetPctEl.textContent = 'Budget not configured';
        budgetPctEl.className = 'metric-comparison neutral';
      }
    }

    // Metric 6: Top Spending Category
    const topCatObj = metrics.highestCategory ? expensesMod.getCategoryById(metrics.highestCategory) : null;
    const topCatEl = document.getElementById('dash-top-category');
    if (topCatEl) topCatEl.textContent = topCatObj ? topCatObj.name : '—';
    const topCatAmtEl = document.getElementById('dash-top-category-amount');
    if (topCatAmtEl) topCatAmtEl.textContent = topCatObj ? metrics.highestCategoryFormatted : '₹0.00';

    // Render Spending Trend Bar Chart
    const trendCanvas = document.getElementById('dash-trend-chart');
    if (trendCanvas) {
      const daysCount = metrics.dailySpending.length;
      const labels = Array.from({ length: daysCount }, (_, i) => String(i + 1));
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      chartsMod.renderBarChart(trendCanvas, labels, metrics.dailySpending, {
        color: '#10b981',
        colorSecondary: '#059669',
        isDark,
        emptyMessage: 'No expenses recorded for this month yet.'
      });
    }

    // Render Category Breakdown Doughnut Chart
    const catCanvas = document.getElementById('dash-category-chart');
    if (catCanvas) {
      const catLabels = [];
      const catData = [];
      const catColors = [];

      for (const [catId, p] of Object.entries(metrics.categoryTotals)) {
        if (p > 0) {
          const c = expensesMod.getCategoryById(catId);
          catLabels.push(c.name);
          catData.push(utils.fromPaise(p));
          catColors.push(c.color || '#10b981');
        }
      }

      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      chartsMod.renderDoughnutChart(catCanvas, catLabels, catData, catColors, {
        isDark,
        emptyMessage: 'No category spending recorded'
      });
    }

    // Render Recent Transactions
    const recentTxContainer = document.getElementById('dash-recent-tx-list');
    if (recentTxContainer) {
      if (!metrics.recentTransactions.length) {
        recentTxContainer.innerHTML = `
          <div class="empty-state" style="padding: 1.5rem 0;">
            <p class="empty-state-desc">No transactions found. Add your first expense or load demo data.</p>
          </div>
        `;
      } else {
        recentTxContainer.innerHTML = metrics.recentTransactions.map((tx) => {
          const cat = expensesMod.getCategoryById(tx.category);
          return `
            <div class="recent-tx-item">
              <div class="recent-tx-left">
                <span class="recent-tx-icon">${cat.icon || '📌'}</span>
                <div class="recent-tx-info">
                  <span class="recent-tx-title">${utils.escapeHTML(tx.title)}</span>
                  <span class="recent-tx-meta">${utils.formatDate(tx.date, 'DD MMM YYYY')} &middot; ${cat.name}</span>
                </div>
              </div>
              <div class="recent-tx-right">
                <span class="recent-tx-amount">${utils.formatINR(tx.amount)}</span>
                <span class="recent-tx-method">${utils.escapeHTML(tx.paymentMethod || 'Cash')}</span>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Render Budget Progress in Dashboard
    const budgetProgressContainer = document.getElementById('dash-budget-progress-box');
    if (budgetProgressContainer) {
      const budgetPaise = metrics.budgetPaise;
      const spentPaise = metrics.totalMonthPaise;
      const pct = metrics.budgetUtilizationPct || 0;
      let fillClass = '';
      if (pct >= 100) fillClass = 'danger';
      else if (pct >= 80) fillClass = 'warning';

      budgetProgressContainer.innerHTML = `
        <div class="budget-meter-item">
          <div class="budget-meter-label-row">
            <span class="budget-meter-title">Monthly Overall Budget</span>
            <span class="budget-meter-values">${utils.formatINR(spentPaise, { isPaise: true })} / ${metrics.budgetFormatted} (${pct}%)</span>
          </div>
          <div class="budget-progress-track">
            <div class="budget-progress-fill ${fillClass}" style="width: ${Math.min(pct, 100)}%;"></div>
          </div>
        </div>
      `;
    }
  }

  // --- View: Expenses ---
  async function renderExpensesList() {
    const categories = await expensesMod.loadCategories();
    const filtered = await expensesMod.getFilteredExpenses();

    // Setup Category filter dropdown
    const catSelect = document.getElementById('filter-expense-category');
    if (catSelect && !catSelect.dataset.initialized) {
      catSelect.innerHTML = `
        <option value="all">All Categories</option>
        ${categories.map((c) => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('')}
      `;
      catSelect.dataset.initialized = 'true';
      catSelect.addEventListener('change', async (e) => {
        expensesMod.currentFilters.category = e.target.value;
        await renderExpensesList();
      });
    }

    // Render Table
    const tbody = document.getElementById('expenses-table-body');
    const emptyState = document.getElementById('expenses-empty-state');
    const tableWrap = document.getElementById('expenses-table-wrap');
    const bulkBar = document.getElementById('expenses-bulk-bar');
    const countDisplay = document.getElementById('expenses-filter-count');

    if (countDisplay) {
      countDisplay.textContent = `${filtered.length} transaction${filtered.length === 1 ? '' : 's'}`;
    }

    if (!filtered.length) {
      if (tableWrap) tableWrap.style.display = 'none';
      if (emptyState) emptyState.style.display = 'block';
      if (bulkBar) bulkBar.style.display = 'none';
      return;
    }

    if (tableWrap) tableWrap.style.display = 'block';
    if (emptyState) emptyState.style.display = 'none';

    tbody.innerHTML = filtered.map((e, idx) => {
      const cat = expensesMod.getCategoryById(e.category);
      const isChecked = expensesMod.selectedExpenseIds.has(e.id);
      return `
        <tr data-id="${e.id}">
          <td style="width: 40px; text-align: center;">
            <input type="checkbox" class="expense-row-checkbox" data-id="${e.id}" ${isChecked ? 'checked' : ''}/>
          </td>
          <td style="width: 60px; color: var(--text-muted); font-size: 0.8rem;">${idx + 1}</td>
          <td style="white-space: nowrap; font-weight: 500;">${utils.formatDate(e.date, 'DD MMM YYYY')}</td>
          <td>
            <div style="font-weight: 600; color: var(--text-main);">${utils.escapeHTML(e.title)}</div>
            ${e.description ? `<div style="font-size: 0.78rem; color: var(--text-muted);">${utils.escapeHTML(e.description)}</div>` : ''}
          </td>
          <td>
            <span class="category-tag">
              <span>${cat.icon || '📌'}</span>
              <span>${cat.name}</span>
            </span>
          </td>
          <td class="expense-amount-cell">
            ${utils.formatINR(e.amount)}
          </td>
          <td>
            <span class="badge badge-neutral">${utils.escapeHTML(e.paymentMethod || 'Cash')}</span>
            ${e.isReimbursable ? '<span class="badge badge-info" title="Reimbursable">Reimbursable</span>' : ''}
            ${e.attachmentId ? '<span class="receipt-indicator" title="Receipt Attached">📎</span>' : ''}
          </td>
          <td style="text-align: right;">
            <div class="action-buttons-group" style="justify-content: flex-end;">
              <button class="action-btn" title="View Details" onclick="window.ExpensiaApp.viewExpenseDetails('${e.id}')">👁️</button>
              <button class="action-btn" title="Edit" onclick="window.ExpensiaApp.openEditExpenseModal('${e.id}')">✏️</button>
              <button class="action-btn" title="Duplicate" onclick="window.ExpensiaApp.duplicateExpense('${e.id}')">📋</button>
              <button class="action-btn btn-delete" title="Delete" onclick="window.ExpensiaApp.deleteExpense('${e.id}')">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Checkbox event bindings
    tbody.querySelectorAll('.expense-row-checkbox').forEach((chk) => {
      chk.addEventListener('change', (ev) => {
        const id = ev.target.dataset.id;
        if (ev.target.checked) {
          expensesMod.selectedExpenseIds.add(id);
        } else {
          expensesMod.selectedExpenseIds.delete(id);
        }
        updateBulkSelectionBar();
      });
    });

    const selectAllChk = document.getElementById('expense-select-all');
    if (selectAllChk) {
      selectAllChk.checked = filtered.length > 0 && filtered.every((e) => expensesMod.selectedExpenseIds.has(e.id));
      selectAllChk.onchange = (ev) => {
        filtered.forEach((e) => {
          if (ev.target.checked) expensesMod.selectedExpenseIds.add(e.id);
          else expensesMod.selectedExpenseIds.delete(e.id);
        });
        tbody.querySelectorAll('.expense-row-checkbox').forEach((chk) => {
          chk.checked = ev.target.checked;
        });
        updateBulkSelectionBar();
      };
    }

    updateBulkSelectionBar();
  }

  function updateBulkSelectionBar() {
    const bulkBar = document.getElementById('expenses-bulk-bar');
    const selectedCount = expensesMod.selectedExpenseIds.size;
    if (!bulkBar) return;

    if (selectedCount > 0) {
      bulkBar.style.display = 'flex';
      const label = document.getElementById('bulk-selected-count-label');
      if (label) label.textContent = `${selectedCount} item${selectedCount === 1 ? '' : 's'} selected`;
    } else {
      bulkBar.style.display = 'none';
    }
  }

  // --- View: Invoices & Statements ---
  async function renderInvoicesView() {
    // Setup subtabs toggle: Customer Invoice vs Monthly Statement
    const custTabBtn = document.getElementById('invoice-tab-customer');
    const stmTabBtn = document.getElementById('invoice-tab-statement');
    const custContainer = document.getElementById('invoices-customer-container');
    const stmContainer = document.getElementById('invoices-statement-container');

    if (custTabBtn && !custTabBtn.dataset.initialized) {
      custTabBtn.dataset.initialized = 'true';
      custTabBtn.addEventListener('click', () => {
        activeInvoiceSubtab = 'customer';
        custTabBtn.classList.add('active');
        stmTabBtn.classList.remove('active');
        custContainer.style.display = 'block';
        stmContainer.style.display = 'none';
        renderCustomerInvoicesList();
      });
    }

    if (stmTabBtn && !stmTabBtn.dataset.initialized) {
      stmTabBtn.dataset.initialized = 'true';
      stmTabBtn.addEventListener('click', () => {
        activeInvoiceSubtab = 'statement';
        stmTabBtn.classList.add('active');
        custTabBtn.classList.remove('active');
        stmContainer.style.display = 'block';
        custContainer.style.display = 'none';
        renderMonthlyStatementBuilder();
      });
    }

    if (activeInvoiceSubtab === 'customer') {
      await renderCustomerInvoicesList();
    } else {
      await renderMonthlyStatementBuilder();
    }
  }

  async function renderCustomerInvoicesList() {
    const invoices = await invoicesMod.getAllInvoices();
    const customerInvoices = invoices.filter((i) => i.type === 'customer');
    const tbody = document.getElementById('customer-invoices-tbody');
    const emptyState = document.getElementById('customer-invoices-empty');
    const tableWrap = document.getElementById('customer-invoices-table-wrap');

    if (!tbody) return;

    if (!customerInvoices.length) {
      if (tableWrap) tableWrap.style.display = 'none';
      if (emptyState) emptyState.style.display = 'block';
      return;
    }

    if (tableWrap) tableWrap.style.display = 'block';
    if (emptyState) emptyState.style.display = 'none';

    tbody.innerHTML = customerInvoices.map((inv) => {
      const statusBadgeClasses = {
        Paid: 'badge-success',
        'Partially Paid': 'badge-warning',
        Unpaid: 'badge-info',
        Overdue: 'badge-danger',
        Draft: 'badge-neutral'
      };
      const badgeCls = statusBadgeClasses[inv.status] || 'badge-neutral';

      return `
        <tr>
          <td style="font-weight: 700; color: var(--accent-600);">${utils.escapeHTML(inv.invoiceNumber)}</td>
          <td>
            <div style="font-weight: 600;">${utils.escapeHTML(inv.customerName)}</div>
            ${inv.customerEmail ? `<div style="font-size: 0.75rem; color: var(--text-muted);">${utils.escapeHTML(inv.customerEmail)}</div>` : ''}
          </td>
          <td>${utils.formatDate(inv.issueDate, 'DD MMM YYYY')}</td>
          <td>${utils.formatDate(inv.dueDate, 'DD MMM YYYY')}</td>
          <td style="font-weight: 700;">${utils.formatINR(inv.grandTotal)}</td>
          <td style="color: ${inv.balanceDue > 0 ? 'var(--danger)' : 'var(--success)'}; font-weight: 600;">
            ${utils.formatINR(inv.balanceDue)}
          </td>
          <td>
            <span class="badge ${badgeCls}">${inv.status}</span>
          </td>
          <td style="text-align: right;">
            <div class="action-buttons-group" style="justify-content: flex-end;">
              <button class="action-btn" title="View / Print A4" onclick="window.ExpensiaApp.previewCustomerInvoice('${inv.id}')">🖨️</button>
              <button class="action-btn" title="Record Payment" onclick="window.ExpensiaApp.openRecordPaymentModal('${inv.id}')">💳</button>
              <button class="action-btn" title="Duplicate" onclick="window.ExpensiaApp.duplicateCustomerInvoice('${inv.id}')">📋</button>
              <button class="action-btn btn-delete" title="Delete" onclick="window.ExpensiaApp.deleteCustomerInvoice('${inv.id}')">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  async function renderMonthlyStatementBuilder() {
    const monthSel = document.getElementById('stm-month-select');
    const yearSel = document.getElementById('stm-year-select');
    const nameInput = document.getElementById('stm-prepared-by');

    const now = new Date();
    const settings = storage.getSettings();

    if (nameInput && !nameInput.value) {
      nameInput.value = settings.userName || '';
    }

    if (monthSel && !monthSel.dataset.initialized) {
      monthSel.innerHTML = utils.MONTH_NAMES.map(
        (name, idx) => `<option value="${idx}" ${idx === now.getMonth() ? 'selected' : ''}>${name}</option>`
      ).join('');
      monthSel.dataset.initialized = 'true';
    }

    if (yearSel && !yearSel.dataset.initialized) {
      const curY = now.getFullYear();
      yearSel.innerHTML = [curY - 1, curY, curY + 1].map(
        (y) => `<option value="${y}" ${y === curY ? 'selected' : ''}>${y}</option>`
      ).join('');
      yearSel.dataset.initialized = 'true';
    }

    // Populate expense picker list for statement
    await loadStatementExpensesPicker();
  }

  async function loadStatementExpensesPicker() {
    const monthSel = document.getElementById('stm-month-select');
    const yearSel = document.getElementById('stm-year-select');
    const container = document.getElementById('stm-expense-picker-list');
    if (!monthSel || !yearSel || !container) return;

    const y = yearSel.value;
    const m = monthSel.value;
    const monthKey = `${y}-${String(parseInt(m, 10) + 1).padStart(2, '0')}`;

    const allExpenses = await expensesMod.getAllExpenses();
    const monthExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(monthKey));

    if (!monthExpenses.length) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 1.5rem 0;">
          <p class="empty-state-desc">No expense records found for ${utils.getMonthName(parseInt(m, 10))} ${y}.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div style="margin-bottom: 0.6rem; display: flex; justify-content: space-between; align-items: center;">
        <span style="font-size: 0.82rem; font-weight: 600;">Select expenses to include in statement (${monthExpenses.length} found):</span>
        <button class="btn btn-secondary btn-sm" id="stm-select-all-btn">Select All</button>
      </div>
      <div class="table-responsive" style="max-height: 280px; overflow-y: auto;">
        <table class="app-table">
          <thead>
            <tr>
              <th style="width: 40px; text-align: center;"><input type="checkbox" id="stm-check-all" checked/></th>
              <th>Date</th>
              <th>Description</th>
              <th>Category</th>
              <th style="text-align: right;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${monthExpenses.map((e) => `
              <tr>
                <td style="text-align: center;">
                  <input type="checkbox" class="stm-item-check" data-id="${e.id}" checked/>
                </td>
                <td style="white-space: nowrap;">${utils.formatDate(e.date, 'DD MMM YYYY')}</td>
                <td>${utils.escapeHTML(e.title)}</td>
                <td>${expensesMod.getCategoryById(e.category).name}</td>
                <td style="text-align: right; font-weight: 600;">${utils.formatINR(e.amount)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const checkAll = document.getElementById('stm-check-all');
    if (checkAll) {
      checkAll.addEventListener('change', (ev) => {
        container.querySelectorAll('.stm-item-check').forEach((chk) => {
          chk.checked = ev.target.checked;
        });
      });
    }

    const selectAllBtn = document.getElementById('stm-select-all-btn');
    if (selectAllBtn) {
      selectAllBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        container.querySelectorAll('.stm-item-check').forEach((chk) => {
          chk.checked = true;
        });
        if (checkAll) checkAll.checked = true;
      });
    }
  }

  // --- View: Budgets ---
  async function renderBudgetsView() {
    const { year, month } = dashboardMod.getSelectedPeriod();
    const categories = await expensesMod.loadCategories();
    const budgets = await budgetsMod.getBudgetsForMonth(year, month);

    const periodLabel = document.getElementById('budgets-period-label');
    if (periodLabel) {
      periodLabel.textContent = `${utils.getMonthName(month)} ${year}`;
    }

    const overallBudget = budgets.find((b) => b.category === 'overall');
    const overallCard = document.getElementById('budgets-overall-card');

    if (overallCard) {
      if (overallBudget) {
        let statusBadge = '<span class="badge badge-success">On Track</span>';
        let barClass = '';
        if (overallBudget.utilizationPct >= 100) {
          statusBadge = '<span class="badge badge-danger">Budget Exceeded!</span>';
          barClass = 'danger';
        } else if (overallBudget.utilizationPct >= 80) {
          statusBadge = '<span class="badge badge-warning">Near Limit (80%+)</span>';
          barClass = 'warning';
        }

        overallCard.innerHTML = `
          <div class="card-header">
            <div>
              <h3 class="card-title">Overall Monthly Budget</h3>
              <p class="card-subtitle">Monthly expenditure limit and utilization</p>
            </div>
            <div>${statusBadge}</div>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 0.75rem; flex-wrap: wrap; gap: 0.5rem;">
            <div>
              <span style="font-size: 0.8rem; color: var(--text-muted); display: block;">Total Budget</span>
              <span style="font-size: 1.5rem; font-weight: 800; color: var(--text-main);">${overallBudget.budgetFormatted}</span>
            </div>
            <div>
              <span style="font-size: 0.8rem; color: var(--text-muted); display: block;">Spent So Far</span>
              <span style="font-size: 1.5rem; font-weight: 800; color: var(--accent-600);">${overallBudget.spentFormatted}</span>
            </div>
            <div>
              <span style="font-size: 0.8rem; color: var(--text-muted); display: block;">Remaining</span>
              <span style="font-size: 1.5rem; font-weight: 800; color: ${overallBudget.remainingPaise < 0 ? 'var(--danger)' : 'var(--text-main)'};">${overallBudget.remainingFormatted}</span>
            </div>
          </div>
          <div class="budget-progress-track" style="height: 10px; margin-bottom: 0.75rem;">
            <div class="budget-progress-fill ${barClass}" style="width: ${Math.min(overallBudget.utilizationPct, 100)}%;"></div>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 0.82rem; color: var(--text-muted);">
            <span>${overallBudget.utilizationPct}% utilized</span>
            <button class="btn btn-secondary btn-sm" onclick="window.ExpensiaApp.openSetBudgetModal('overall', ${overallBudget.amount})">Edit Overall Budget</button>
          </div>
        `;
      } else {
        overallCard.innerHTML = `
          <div class="card-header">
            <div>
              <h3 class="card-title">Overall Monthly Budget</h3>
              <p class="card-subtitle">Set an overall budget limit to prevent overspending</p>
            </div>
          </div>
          <div class="empty-state" style="padding: 1.5rem 0;">
            <p class="empty-state-desc">No overall monthly budget set for ${utils.getMonthName(month)} ${year}.</p>
            <button class="btn btn-primary" onclick="window.ExpensiaApp.openSetBudgetModal('overall', 0)">Set Overall Budget</button>
          </div>
        `;
      }
    }

    // Category Budgets Grid
    const catGrid = document.getElementById('category-budgets-grid');
    if (catGrid) {
      catGrid.innerHTML = categories.map((cat) => {
        const catBudget = budgets.find((b) => b.category === cat.id);
        if (catBudget) {
          let barClass = '';
          if (catBudget.utilizationPct >= 100) barClass = 'danger';
          else if (catBudget.utilizationPct >= 80) barClass = 'warning';

          return `
            <div class="card" style="padding: 1.1rem;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.6rem;">
                <span style="font-weight: 700; display: flex; align-items: center; gap: 0.35rem;">
                  <span>${cat.icon}</span> ${cat.name}
                </span>
                <span class="badge ${catBudget.utilizationPct >= 100 ? 'badge-danger' : (catBudget.utilizationPct >= 80 ? 'badge-warning' : 'badge-neutral')}">${catBudget.utilizationPct}%</span>
              </div>
              <div style="font-size: 0.84rem; color: var(--text-muted); margin-bottom: 0.45rem;">
                ${catBudget.spentFormatted} / ${catBudget.budgetFormatted}
              </div>
              <div class="budget-progress-track" style="margin-bottom: 0.75rem;">
                <div class="budget-progress-fill ${barClass}" style="width: ${Math.min(catBudget.utilizationPct, 100)}%;"></div>
              </div>
              <div style="display: flex; justify-content: flex-end; gap: 0.4rem;">
                <button class="action-btn" title="Edit Budget" onclick="window.ExpensiaApp.openSetBudgetModal('${cat.id}', ${catBudget.amount})">✏️ Edit</button>
                <button class="action-btn btn-delete" title="Remove" onclick="window.ExpensiaApp.deleteBudget('${catBudget.id}')">🗑️</button>
              </div>
            </div>
          `;
        } else {
          return `
            <div class="card" style="padding: 1.1rem; border-style: dashed;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.6rem;">
                <span style="font-weight: 600; display: flex; align-items: center; gap: 0.35rem; color: var(--text-muted);">
                  <span>${cat.icon}</span> ${cat.name}
                </span>
              </div>
              <p style="font-size: 0.8rem; color: var(--text-light); margin-bottom: 0.75rem;">Budget not set</p>
              <button class="btn btn-secondary btn-sm" onclick="window.ExpensiaApp.openSetBudgetModal('${cat.id}', 0)">+ Set Budget</button>
            </div>
          `;
        }
      }).join('');
    }
  }

  // --- View: Analytics ---
  async function renderAnalyticsView() {
    const filterSelect = document.getElementById('analytics-period-select');
    const filterType = filterSelect ? filterSelect.value : 'this_month';

    const analytics = await analyticsMod.getAnalyticsData(filterType);
    if (!analytics) return;

    // Stat Cards
    document.getElementById('analytics-total-spend').textContent = analytics.totalFormatted;
    document.getElementById('analytics-daily-avg').textContent = analytics.avgDailyFormatted;
    document.getElementById('analytics-highest-day').textContent = analytics.highestDayFormatted;
    document.getElementById('analytics-top-cat').textContent = analytics.highestCategory ? expensesMod.getCategoryById(analytics.highestCategory).name : '—';

    // Spending Trend Chart
    const trendCanvas = document.getElementById('analytics-trend-chart');
    if (trendCanvas) {
      const dates = Object.keys(analytics.dailyTotals).sort();
      const labels = dates.map((d) => utils.formatDate(d, 'DD MMM'));
      const data = dates.map((d) => utils.fromPaise(analytics.dailyTotals[d]));
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

      chartsMod.renderBarChart(trendCanvas, labels, data, {
        color: '#10b981',
        colorSecondary: '#059669',
        isDark,
        emptyMessage: 'No spending in this date range.'
      });
    }

    // Category Doughnut Chart
    const catCanvas = document.getElementById('analytics-category-chart');
    if (catCanvas) {
      const catLabels = [];
      const catData = [];
      const catColors = [];

      for (const [catId, p] of Object.entries(analytics.categoryTotals)) {
        if (p > 0) {
          const c = expensesMod.getCategoryById(catId);
          catLabels.push(c.name);
          catData.push(utils.fromPaise(p));
          catColors.push(c.color || '#10b981');
        }
      }

      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      chartsMod.renderDoughnutChart(catCanvas, catLabels, catData, catColors, {
        isDark,
        emptyMessage: 'No category data in selected range'
      });
    }

    // Category Breakdown Bars
    const catBarsContainer = document.getElementById('analytics-category-bars');
    if (catBarsContainer) {
      const totalPaise = analytics.totalPaise || 1;
      const sortedCats = Object.entries(analytics.categoryTotals).sort((a, b) => b[1] - a[1]);

      if (!sortedCats.length) {
        catBarsContainer.innerHTML = '<p class="empty-state-desc">No category spending recorded.</p>';
      } else {
        catBarsContainer.innerHTML = sortedCats.map(([catId, p]) => {
          const cat = expensesMod.getCategoryById(catId);
          const pct = Math.round((p / totalPaise) * 100);
          return `
            <div class="category-bar-item">
              <div class="category-bar-header">
                <span class="category-bar-name"><span>${cat.icon}</span> ${cat.name}</span>
                <span class="category-bar-stats">${utils.formatINR(p, { isPaise: true })} (${pct}%)</span>
              </div>
              <div class="category-bar-track">
                <div class="category-bar-fill" style="width: ${pct}%; background-color: ${cat.color || '#10b981'};"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Payment Methods Breakdown Pills
    const pmContainer = document.getElementById('analytics-payment-methods');
    if (pmContainer) {
      const totalPaise = analytics.totalPaise || 1;
      const methods = Object.entries(analytics.paymentMethodTotals).sort((a, b) => b[1] - a[1]);

      if (!methods.length) {
        pmContainer.innerHTML = '<p class="empty-state-desc">No payment records available.</p>';
      } else {
        pmContainer.innerHTML = methods.map(([name, p]) => {
          const pct = Math.round((p / totalPaise) * 100);
          return `
            <div class="payment-pill-card">
              <span class="payment-pill-name">${utils.escapeHTML(name)}</span>
              <span class="payment-pill-amount">${utils.formatINR(p, { isPaise: true })}</span>
              <span class="payment-pill-share">${pct}% of total</span>
            </div>
          `;
        }).join('');
      }
    }
  }

  // --- View: Calendar ---
  async function renderCalendarView() {
    const calendarData = await calendarMod.getCalendarDaysData();
    const titleEl = document.getElementById('calendar-month-title');
    if (titleEl) {
      titleEl.textContent = `${calendarData.monthName} ${calendarData.year}`;
    }

    const grid = document.getElementById('calendar-grid');
    if (!grid) return;

    // Day of week headers
    const settings = storage.getSettings();
    const firstDayOfWeek = (settings && settings.firstDayOfWeek !== undefined) ? settings.firstDayOfWeek : 1;
    const dayHeaders = firstDayOfWeek === 1
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const headerHtml = dayHeaders.map((dh) => `
      <div style="font-weight: 700; font-size: 0.74rem; text-transform: uppercase; color: var(--text-muted); text-align: center; padding: 0.5rem 0;">${dh}</div>
    `).join('');

    const daysHtml = calendarData.days.map((d) => {
      if (d.isBlank) {
        return '<div style="background: transparent; min-height: 80px;"></div>';
      }

      return `
        <div class="calendar-day-cell ${d.isToday ? 'is-today' : ''} ${d.hasExpenses ? 'has-expenses' : ''}" 
             onclick="window.ExpensiaApp.openCalendarDayDetails('${d.dateISO}')"
             style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 0.45rem; min-height: 85px; cursor: pointer; transition: all var(--transition-fast); display: flex; flex-direction: column; justify-content: space-between;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.85rem; font-weight: ${d.isToday ? '800' : '600'}; color: ${d.isToday ? 'var(--accent-600)' : 'var(--text-main)'};">${d.dayNumber}</span>
            ${d.txCount > 0 ? `<span class="badge badge-neutral" style="font-size: 0.65rem;">${d.txCount}</span>` : ''}
          </div>
          ${d.totalFormatted ? `
            <div style="font-size: 0.78rem; font-weight: 700; color: var(--accent-600); text-align: right; margin-top: auto;">
              ${d.totalFormatted}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    grid.innerHTML = `
      <div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.5rem; margin-bottom: 0.5rem;">
        ${headerHtml}
      </div>
      <div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.5rem;">
        ${daysHtml}
      </div>
    `;
  }

  // --- View: History ---
  async function renderHistoryView() {
    const expTabBtn = document.getElementById('history-tab-expenses');
    const invTabBtn = document.getElementById('history-tab-invoices');
    const expList = document.getElementById('history-expenses-list');
    const invList = document.getElementById('history-invoices-list');

    if (expTabBtn && !expTabBtn.dataset.initialized) {
      expTabBtn.dataset.initialized = 'true';
      expTabBtn.addEventListener('click', () => {
        activeHistoryTab = 'expenses';
        expTabBtn.classList.add('active');
        invTabBtn.classList.remove('active');
        expList.style.display = 'block';
        invList.style.display = 'none';
        renderHistoryExpenses();
      });
    }

    if (invTabBtn && !invTabBtn.dataset.initialized) {
      invTabBtn.dataset.initialized = 'true';
      invTabBtn.addEventListener('click', () => {
        activeHistoryTab = 'invoices';
        invTabBtn.classList.add('active');
        expTabBtn.classList.remove('active');
        invList.style.display = 'block';
        expList.style.display = 'none';
        renderHistoryInvoices();
      });
    }

    if (activeHistoryTab === 'expenses') {
      await renderHistoryExpenses();
    } else {
      await renderHistoryInvoices();
    }
  }

  async function renderHistoryExpenses() {
    const expenses = await expensesMod.getAllExpenses();
    const tbody = document.getElementById('history-expenses-tbody');
    if (!tbody) return;

    if (!expenses.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center" style="padding: 2rem; color: var(--text-muted);">No expense history found.</td></tr>';
      return;
    }

    tbody.innerHTML = expenses.map((e, idx) => {
      const cat = expensesMod.getCategoryById(e.category);
      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${utils.formatDate(e.date, 'DD MMM YYYY')}</td>
          <td style="font-weight: 600;">${utils.escapeHTML(e.title)}</td>
          <td><span class="category-tag">${cat.icon} ${cat.name}</span></td>
          <td style="font-weight: 700;">${utils.formatINR(e.amount)}</td>
          <td style="text-align: right;">
            <button class="action-btn" title="View" onclick="window.ExpensiaApp.viewExpenseDetails('${e.id}')">👁️</button>
            <button class="action-btn" title="Edit" onclick="window.ExpensiaApp.openEditExpenseModal('${e.id}')">✏️</button>
            <button class="action-btn btn-delete" title="Delete" onclick="window.ExpensiaApp.deleteExpense('${e.id}')">🗑️</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  async function renderHistoryInvoices() {
    const invoices = await invoicesMod.getAllInvoices();
    const tbody = document.getElementById('history-invoices-tbody');
    if (!tbody) return;

    if (!invoices.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center" style="padding: 2rem; color: var(--text-muted);">No invoice history found.</td></tr>';
      return;
    }

    tbody.innerHTML = invoices.map((inv) => `
      <tr>
        <td style="font-weight: 700; color: var(--accent-600);">${utils.escapeHTML(inv.invoiceNumber || inv.statementNumber)}</td>
        <td><span class="badge ${inv.type === 'customer' ? 'badge-info' : 'badge-neutral'}">${inv.type === 'customer' ? 'Customer Invoice' : 'Expense Statement'}</span></td>
        <td style="font-weight: 600;">${utils.escapeHTML(inv.customerName || inv.preparedBy || '—')}</td>
        <td>${utils.formatDate(inv.issueDate || inv.generatedDateISO, 'DD MMM YYYY')}</td>
        <td style="font-weight: 700;">${utils.formatINR(inv.grandTotal)}</td>
        <td style="text-align: right;">
          <button class="action-btn" title="Preview / Print" onclick="window.ExpensiaApp.previewCustomerInvoice('${inv.id}')">🖨️</button>
          <button class="action-btn btn-delete" title="Delete" onclick="window.ExpensiaApp.deleteCustomerInvoice('${inv.id}')">🗑️</button>
        </td>
      </tr>
    `).join('');
  }

  // --- View: Reports & Export ---
  async function renderReportsView() {
    const expenses = await expensesMod.getAllExpenses();
    const invoices = await invoicesMod.getAllInvoices();

    const expCountEl = document.getElementById('report-expenses-count');
    if (expCountEl) expCountEl.textContent = `${expenses.length} records available`;
    const invCountEl = document.getElementById('report-invoices-count');
    if (invCountEl) invCountEl.textContent = `${invoices.length} records available`;
  }

  // --- View: Settings ---
  async function renderSettingsView() {
    const settings = storage.getSettings();

    // General Form
    const nameInput = document.getElementById('settings-user-name');
    if (nameInput) nameInput.value = settings.userName || '';

    const themeSelect = document.getElementById('settings-theme-select');
    if (themeSelect) themeSelect.value = settings.theme || 'system';

    const firstDaySelect = document.getElementById('settings-first-day-select');
    if (firstDaySelect) firstDaySelect.value = settings.firstDayOfWeek !== undefined ? settings.firstDayOfWeek : 1;

    // Business Info
    const bName = document.getElementById('settings-biz-name');
    if (bName) bName.value = settings.businessInfo.name || '';
    const bAddr = document.getElementById('settings-biz-address');
    if (bAddr) bAddr.value = settings.businessInfo.address || '';
    const bEmail = document.getElementById('settings-biz-email');
    if (bEmail) bEmail.value = settings.businessInfo.email || '';
    const bPhone = document.getElementById('settings-biz-phone');
    if (bPhone) bPhone.value = settings.businessInfo.phone || '';
    const bGst = document.getElementById('settings-biz-gst');
    if (bGst) bGst.value = settings.businessInfo.gstNumber || '';

    // Invoice Defaults
    const pfx = document.getElementById('settings-inv-prefix');
    if (pfx) pfx.value = settings.invoiceDefaults.prefix || 'INV';
    const tax = document.getElementById('settings-inv-tax');
    if (tax) tax.value = settings.invoiceDefaults.defaultTaxRate !== undefined ? settings.invoiceDefaults.defaultTaxRate : 18;
    const terms = document.getElementById('settings-inv-terms');
    if (terms) terms.value = settings.invoiceDefaults.defaultPaymentTerms || '';
    const notes = document.getElementById('settings-inv-notes');
    if (notes) notes.value = settings.invoiceDefaults.defaultNotes || '';

    // Storage Estimate
    const storageInfo = await db.getStorageEstimate();
    const meterEl = document.getElementById('settings-storage-meter');
    if (meterEl) {
      meterEl.textContent = `Used: ${storageInfo.usageFormatted} of available ${storageInfo.quotaFormatted} (${storageInfo.percentage}% estimated)`;
    }

    // Categories List
    await renderSettingsCategories();
  }

  async function renderSettingsCategories() {
    const categories = await expensesMod.loadCategories();
    const listContainer = document.getElementById('settings-categories-list');
    if (!listContainer) return;

    listContainer.innerHTML = categories.map((cat) => `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.6rem 0.8rem; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius-sm); margin-bottom: 0.4rem;">
        <span style="font-weight: 600; display: flex; align-items: center; gap: 0.4rem;">
          <span>${cat.icon}</span> ${cat.name}
          ${cat.isCustom ? '<span class="badge badge-info" style="font-size: 0.65rem;">Custom</span>' : ''}
        </span>
        ${cat.isCustom ? `
          <button class="action-btn btn-delete" title="Delete Category" onclick="window.ExpensiaApp.deleteCustomCategory('${cat.id}')">🗑️</button>
        ` : '<span style="font-size: 0.75rem; color: var(--text-light);">Default</span>'}
      </div>
    `).join('');
  }

  // --- Helper UI Updates ---
  function updateUserHeaderBadge(userName) {
    const nameEl = document.getElementById('header-user-name');
    const avatarEl = document.getElementById('header-user-avatar');
    const cleanName = (userName || '').trim() || 'User';

    if (nameEl) nameEl.textContent = cleanName;
    if (avatarEl) avatarEl.textContent = cleanName.charAt(0).toUpperCase();
  }

  function showMigrationBanner(result) {
    const banner = document.getElementById('migration-notice-banner');
    if (banner) {
      banner.style.display = 'flex';
      banner.innerHTML = `
        <div>
          <strong>Data Migration Successful!</strong> Migrated ${result.count} previous expenses from your legacy generator records into Expensia's IndexedDB database.
        </div>
        <button class="notice-banner-close" onclick="this.parentElement.style.display='none'">&times;</button>
      `;
    }
    utils.showToast(`Migrated ${result.count} legacy expense records safely.`, 'success', 5000);
  }

  function setupNetworkStatus() {
    function updateStatus() {
      const isOnline = navigator.onLine;
      const statusBadge = document.getElementById('offline-status-badge');
      if (statusBadge) {
        if (!isOnline) {
          statusBadge.style.display = 'inline-flex';
          statusBadge.textContent = 'Offline Mode';
        } else {
          statusBadge.style.display = 'none';
        }
      }
    }
    window.addEventListener('online', updateStatus);
    window.addEventListener('offline', updateStatus);
    updateStatus();
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && window.location && window.location.protocol.startsWith('http')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js')
          .then((reg) => {
            console.log('Expensia PWA Service Worker registered:', reg.scope);
          })
          .catch((err) => {
            console.warn('Service Worker registration skipped or failed:', err);
          });
      });
    }
  }

  function setupGlobalListeners() {
    // Quick Add Expense Button in Header
    const quickAddBtn = document.getElementById('btn-quick-add-expense');
    if (quickAddBtn) {
      quickAddBtn.addEventListener('click', () => openAddExpenseModal());
    }

    // Search input debouncer in Expenses View
    const searchInput = document.getElementById('filter-expense-search');
    if (searchInput) {
      searchInput.addEventListener('input', utils.debounce(async (e) => {
        expensesMod.currentFilters.search = e.target.value;
        await renderExpensesList();
      }, 250));
    }

    // Sort select
    const sortSelect = document.getElementById('filter-expense-sort');
    if (sortSelect) {
      sortSelect.addEventListener('change', async (e) => {
        expensesMod.currentFilters.sortBy = e.target.value;
        await renderExpensesList();
      });
    }

    // Payment method filter
    const paySelect = document.getElementById('filter-expense-payment');
    if (paySelect) {
      paySelect.addEventListener('change', async (e) => {
        expensesMod.currentFilters.paymentMethod = e.target.value;
        await renderExpensesList();
      });
    }

    // Date range inputs
    const startInput = document.getElementById('filter-expense-start-date');
    const endInput = document.getElementById('filter-expense-end-date');
    if (startInput) {
      startInput.addEventListener('change', async (e) => {
        expensesMod.currentFilters.startDate = e.target.value;
        await renderExpensesList();
      });
    }
    if (endInput) {
      endInput.addEventListener('change', async (e) => {
        expensesMod.currentFilters.endDate = e.target.value;
        await renderExpensesList();
      });
    }

    // Min / Max amount inputs
    const minAmt = document.getElementById('filter-expense-min');
    const maxAmt = document.getElementById('filter-expense-max');
    if (minAmt) {
      minAmt.addEventListener('input', utils.debounce(async (e) => {
        expensesMod.currentFilters.minAmount = e.target.value;
        await renderExpensesList();
      }, 300));
    }
    if (maxAmt) {
      maxAmt.addEventListener('input', utils.debounce(async (e) => {
        expensesMod.currentFilters.maxAmount = e.target.value;
        await renderExpensesList();
      }, 300));
    }

    // Calendar month navigation
    const prevMonthBtn = document.getElementById('calendar-prev-btn');
    const nextMonthBtn = document.getElementById('calendar-next-btn');
    const todayBtn = document.getElementById('calendar-today-btn');
    if (prevMonthBtn) {
      prevMonthBtn.addEventListener('click', async () => {
        calendarMod.prevMonth();
        await renderCalendarView();
      });
    }
    if (nextMonthBtn) {
      nextMonthBtn.addEventListener('click', async () => {
        calendarMod.nextMonth();
        await renderCalendarView();
      });
    }
    if (todayBtn) {
      todayBtn.addEventListener('click', async () => {
        calendarMod.goToToday();
        await renderCalendarView();
      });
    }
  }

  // --- Exposed App Actions & Modal Handlers ---
  function openAddExpenseModal(defaultDate = null) {
    const modal = document.getElementById('modal-expense-form');
    if (!modal) return;

    document.getElementById('modal-expense-title').textContent = 'Add New Expense';
    document.getElementById('expense-form-id').value = '';
    document.getElementById('expense-form-title').value = '';
    document.getElementById('expense-form-amount').value = '';
    document.getElementById('expense-form-date').value = defaultDate || utils.getTodayISO();
    document.getElementById('expense-form-desc').value = '';
    document.getElementById('expense-form-notes').value = '';
    document.getElementById('expense-form-ref').value = '';
    document.getElementById('expense-form-reimbursable').checked = false;
    document.getElementById('expense-form-receipt').value = '';

    // Populate category dropdown
    const catSel = document.getElementById('expense-form-category');
    catSel.innerHTML = expensesMod.DEFAULT_CATEGORIES ? '' : '';
    db.getAll('categories').then((cats) => {
      catSel.innerHTML = cats.map((c) => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
    });

    modal.classList.add('active');
  }

  async function openEditExpenseModal(id) {
    const expense = await db.getById('expenses', id);
    if (!expense) return;

    const modal = document.getElementById('modal-expense-form');
    document.getElementById('modal-expense-title').textContent = 'Edit Expense';
    document.getElementById('expense-form-id').value = expense.id;
    document.getElementById('expense-form-title').value = expense.title;
    document.getElementById('expense-form-amount').value = expense.amount;
    document.getElementById('expense-form-date').value = expense.date;
    document.getElementById('expense-form-desc').value = expense.description || '';
    document.getElementById('expense-form-notes').value = expense.notes || '';
    document.getElementById('expense-form-ref').value = expense.referenceNumber || '';
    document.getElementById('expense-form-reimbursable').checked = !!expense.isReimbursable;
    document.getElementById('expense-form-payment').value = expense.paymentMethod || 'Cash';

    const catSel = document.getElementById('expense-form-category');
    const cats = await db.getAll('categories');
    catSel.innerHTML = cats.map((c) => `<option value="${c.id}" ${c.id === expense.category ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('');

    modal.classList.add('active');
  }

  async function saveExpenseFromForm() {
    const id = document.getElementById('expense-form-id').value;
    const title = document.getElementById('expense-form-title').value;
    const amount = document.getElementById('expense-form-amount').value;
    const date = document.getElementById('expense-form-date').value;
    const category = document.getElementById('expense-form-category').value;
    const paymentMethod = document.getElementById('expense-form-payment').value;
    const description = document.getElementById('expense-form-desc').value;
    const notes = document.getElementById('expense-form-notes').value;
    const referenceNumber = document.getElementById('expense-form-ref').value;
    const isReimbursable = document.getElementById('expense-form-reimbursable').checked;

    const fileInput = document.getElementById('expense-form-receipt');
    const file = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;

    try {
      if (id) {
        await expensesMod.updateExpense(id, {
          title, amount, date, category, paymentMethod, description, notes, referenceNumber, isReimbursable
        }, file);
        utils.showToast('Expense updated successfully!', 'success');
      } else {
        await expensesMod.addExpense({
          title, amount, date, category, paymentMethod, description, notes, referenceNumber, isReimbursable
        }, file);
        utils.showToast('Expense added successfully!', 'success');
      }

      closeModal('modal-expense-form');
      if (currentView === 'expenses') await renderExpensesList();
      else if (currentView === 'dashboard') await renderDashboard();
      else if (currentView === 'calendar') await renderCalendarView();
    } catch (err) {
      utils.showToast(err.message, 'error', 4500);
    }
  }

  async function deleteExpense(id) {
    const confirmed = await utils.confirmDialog(
      'Delete Expense',
      'Are you sure you want to delete this expense record? This action can be undone from history.',
      { isDanger: true, confirmText: 'Delete' }
    );
    if (!confirmed) return;

    await expensesMod.deleteExpense(id, true);
    if (currentView === 'expenses') await renderExpensesList();
    else if (currentView === 'dashboard') await renderDashboard();
    else if (currentView === 'calendar') await renderCalendarView();
  }

  async function duplicateExpense(id) {
    try {
      const copy = await expensesMod.duplicateExpense(id);
      utils.showToast(`Duplicated "${copy.title}" successfully.`, 'success');
      if (currentView === 'expenses') await renderExpensesList();
      else if (currentView === 'dashboard') await renderDashboard();
    } catch (err) {
      utils.showToast(err.message, 'error');
    }
  }

  async function viewExpenseDetails(id) {
    const expense = await db.getById('expenses', id);
    if (!expense) return;

    const cat = expensesMod.getCategoryById(expense.category);
    let receiptHtml = '';
    if (expense.attachmentId) {
      const attachment = await db.getById('attachments', expense.attachmentId);
      if (attachment && attachment.data) {
        if (attachment.fileType === 'application/pdf') {
          receiptHtml = `
            <div style="margin-top: 1rem;">
              <label class="form-label">Receipt Attachment (PDF):</label>
              <a href="${attachment.data}" target="_blank" class="btn btn-secondary btn-sm" download="${attachment.fileName || 'receipt.pdf'}">📄 Download PDF (${attachment.fileName || 'Receipt'})</a>
            </div>
          `;
        } else {
          receiptHtml = `
            <div style="margin-top: 1rem;">
              <label class="form-label">Receipt Image:</label>
              <div class="receipt-preview-box">
                <img src="${attachment.data}" alt="Receipt"/>
              </div>
            </div>
          `;
        }
      }
    }

    const modal = document.getElementById('modal-expense-details');
    const body = document.getElementById('expense-details-body');
    body.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.2rem;">
        <div>
          <h2 style="font-size: 1.35rem; font-weight: 800; color: var(--text-main);">${utils.escapeHTML(expense.title)}</h2>
          <span style="font-size: 0.85rem; color: var(--text-muted);">${utils.formatDate(expense.date, 'DD MMMM YYYY')}</span>
        </div>
        <span style="font-size: 1.4rem; font-weight: 800; color: var(--accent-600);">${utils.formatINR(expense.amount)}</span>
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem;">
        <div>
          <span style="font-size: 0.72rem; text-transform: uppercase; color: var(--text-muted); font-weight: 700;">Category</span>
          <div style="margin-top: 0.2rem;"><span class="category-tag">${cat.icon} ${cat.name}</span></div>
        </div>
        <div>
          <span style="font-size: 0.72rem; text-transform: uppercase; color: var(--text-muted); font-weight: 700;">Payment Method</span>
          <div style="margin-top: 0.2rem;"><span class="badge badge-neutral">${utils.escapeHTML(expense.paymentMethod || 'Cash')}</span></div>
        </div>
      </div>
      ${expense.referenceNumber ? `
        <div style="margin-bottom: 0.75rem;">
          <span style="font-size: 0.72rem; text-transform: uppercase; color: var(--text-muted); font-weight: 700;">Reference Number</span>
          <div style="font-size: 0.88rem; color: var(--text-main); font-family: var(--font-mono);">${utils.escapeHTML(expense.referenceNumber)}</div>
        </div>
      ` : ''}
      ${expense.description ? `
        <div style="margin-bottom: 0.75rem;">
          <span style="font-size: 0.72rem; text-transform: uppercase; color: var(--text-muted); font-weight: 700;">Description</span>
          <div style="font-size: 0.88rem; color: var(--text-main);">${utils.escapeHTML(expense.description)}</div>
        </div>
      ` : ''}
      ${expense.notes ? `
        <div style="margin-bottom: 0.75rem;">
          <span style="font-size: 0.72rem; text-transform: uppercase; color: var(--text-muted); font-weight: 700;">Notes</span>
          <div style="font-size: 0.88rem; color: var(--text-main); background: var(--bg-surface); padding: 0.6rem; border-radius: 4px;">${utils.escapeHTML(expense.notes)}</div>
        </div>
      ` : ''}
      ${receiptHtml}
    `;

    modal.classList.add('active');
  }

  // --- Customer Invoice Creation Modal & Preview ---
  function openCreateInvoiceModal() {
    const modal = document.getElementById('modal-invoice-editor');
    const settings = storage.getSettings();

    const prefix = settings.invoiceDefaults.prefix || 'INV';
    const nextSeq = storage.getNextInvoiceSequence();
    const invoiceNum = utils.formatInvoiceNumber(prefix, nextSeq);

    document.getElementById('inv-edit-id').value = '';
    document.getElementById('inv-edit-number').value = invoiceNum;
    document.getElementById('inv-edit-status').value = 'Unpaid';
    document.getElementById('inv-edit-issue-date').value = utils.getTodayISO();
    document.getElementById('inv-edit-due-date').value = utils.getTodayISO();

    // Customer info
    document.getElementById('inv-edit-cust-name').value = '';
    document.getElementById('inv-edit-cust-address').value = '';
    document.getElementById('inv-edit-cust-email').value = '';
    document.getElementById('inv-edit-cust-phone').value = '';

    // Business info defaults
    document.getElementById('inv-edit-biz-name').value = settings.businessInfo.name || '';
    document.getElementById('inv-edit-biz-address').value = settings.businessInfo.address || '';
    document.getElementById('inv-edit-biz-email').value = settings.businessInfo.email || '';
    document.getElementById('inv-edit-biz-phone').value = settings.businessInfo.phone || '';
    document.getElementById('inv-edit-biz-gst').value = settings.businessInfo.gstNumber || '';

    // Defaults
    document.getElementById('inv-edit-tax-percent').value = settings.invoiceDefaults.defaultTaxRate !== undefined ? settings.invoiceDefaults.defaultTaxRate : 18;
    document.getElementById('inv-edit-discount').value = 0;
    document.getElementById('inv-edit-shipping').value = 0;
    document.getElementById('inv-edit-terms').value = settings.invoiceDefaults.defaultPaymentTerms || '';
    document.getElementById('inv-edit-notes').value = settings.invoiceDefaults.defaultNotes || '';

    // Reset line items table with 1 clean row
    const tbody = document.getElementById('inv-edit-items-tbody');
    tbody.innerHTML = `
      <tr>
        <td><input type="text" class="form-control item-desc-input" placeholder="Service or Item Description" required/></td>
        <td><input type="number" class="form-control item-num-input item-qty" value="1" min="1" step="1"/></td>
        <td><input type="number" class="form-control item-num-input item-price" value="0.00" min="0" step="0.01"/></td>
        <td class="item-total-display">₹0.00</td>
        <td style="text-align: center;"><button class="action-btn btn-delete" onclick="window.ExpensiaApp.removeInvoiceLineItem(this)">✕</button></td>
      </tr>
    `;

    recalcInvoiceEditorTotals();
    modal.classList.add('active');
  }

  function addInvoiceLineItemRow() {
    const tbody = document.getElementById('inv-edit-items-tbody');
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="text" class="form-control item-desc-input" placeholder="Service or Item Description" required/></td>
      <td><input type="number" class="form-control item-num-input item-qty" value="1" min="1" step="1"/></td>
      <td><input type="number" class="form-control item-num-input item-price" value="0.00" min="0" step="0.01"/></td>
      <td class="item-total-display">₹0.00</td>
      <td style="text-align: center;"><button class="action-btn btn-delete" onclick="window.ExpensiaApp.removeInvoiceLineItem(this)">✕</button></td>
    `;
    tbody.appendChild(tr);

    tr.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('input', recalcInvoiceEditorTotals);
    });
  }

  function removeInvoiceLineItem(btn) {
    const tbody = document.getElementById('inv-edit-items-tbody');
    if (tbody.querySelectorAll('tr').length <= 1) {
      utils.showToast('An invoice must have at least one line item.', 'warning');
      return;
    }
    btn.closest('tr').remove();
    recalcInvoiceEditorTotals();
  }

  function recalcInvoiceEditorTotals() {
    const tbody = document.getElementById('inv-edit-items-tbody');
    if (!tbody) return;

    let subtotalPaise = 0;
    tbody.querySelectorAll('tr').forEach((tr) => {
      const qty = parseFloat(tr.querySelector('.item-qty').value) || 0;
      const price = parseFloat(tr.querySelector('.item-price').value) || 0;
      const unitPaise = utils.toPaise(price);
      const rowTotalPaise = Math.round(qty * unitPaise);
      subtotalPaise += rowTotalPaise;
      tr.querySelector('.item-total-display').textContent = utils.formatINR(rowTotalPaise, { isPaise: true });
    });

    const discountAmt = parseFloat(document.getElementById('inv-edit-discount').value) || 0;
    const discountPaise = utils.toPaise(discountAmt);
    const discountedSubtotal = Math.max(0, subtotalPaise - discountPaise);

    const taxPct = parseFloat(document.getElementById('inv-edit-tax-percent').value) || 0;
    const taxPaise = Math.round((discountedSubtotal * taxPct) / 100);

    const shippingAmt = parseFloat(document.getElementById('inv-edit-shipping').value) || 0;
    const shippingPaise = utils.toPaise(shippingAmt);

    const grandTotalPaise = discountedSubtotal + taxPaise + shippingPaise;

    document.getElementById('inv-edit-subtotal-display').textContent = utils.formatINR(subtotalPaise, { isPaise: true });
    document.getElementById('inv-edit-tax-display').textContent = utils.formatINR(taxPaise, { isPaise: true });
    document.getElementById('inv-edit-grand-display').textContent = utils.formatINR(grandTotalPaise, { isPaise: true });
    document.getElementById('inv-edit-words-display').textContent = utils.amountToWords(utils.fromPaise(grandTotalPaise));
  }

  async function saveCustomerInvoiceFromEditor() {
    const id = document.getElementById('inv-edit-id').value;
    const invoiceNumber = document.getElementById('inv-edit-number').value;
    const status = document.getElementById('inv-edit-status').value;
    const issueDate = document.getElementById('inv-edit-issue-date').value;
    const dueDate = document.getElementById('inv-edit-due-date').value;

    const customerName = document.getElementById('inv-edit-cust-name').value;
    const customerAddress = document.getElementById('inv-edit-cust-address').value;
    const customerEmail = document.getElementById('inv-edit-cust-email').value;
    const customerPhone = document.getElementById('inv-edit-cust-phone').value;

    const businessName = document.getElementById('inv-edit-biz-name').value;
    const businessAddress = document.getElementById('inv-edit-biz-address').value;
    const businessEmail = document.getElementById('inv-edit-biz-email').value;
    const businessPhone = document.getElementById('inv-edit-biz-phone').value;
    const businessGst = document.getElementById('inv-edit-biz-gst').value;

    const discountAmount = parseFloat(document.getElementById('inv-edit-discount').value) || 0;
    const taxPercent = parseFloat(document.getElementById('inv-edit-tax-percent').value) || 0;
    const shippingCharges = parseFloat(document.getElementById('inv-edit-shipping').value) || 0;
    const paymentTerms = document.getElementById('inv-edit-terms').value;
    const notes = document.getElementById('inv-edit-notes').value;

    const items = [];
    document.querySelectorAll('#inv-edit-items-tbody tr').forEach((tr) => {
      const desc = tr.querySelector('.item-desc-input').value.trim();
      const qty = parseFloat(tr.querySelector('.item-qty').value) || 1;
      const unitPrice = parseFloat(tr.querySelector('.item-price').value) || 0;
      if (desc) {
        items.push({ description: desc, quantity: qty, unitPrice });
      }
    });

    try {
      const saved = await invoicesMod.saveCustomerInvoice({
        id: id || undefined,
        invoiceNumber,
        status,
        issueDate,
        dueDate,
        customerName,
        customerAddress,
        customerEmail,
        customerPhone,
        businessName,
        businessAddress,
        businessEmail,
        businessPhone,
        businessGst,
        items,
        discountAmount,
        taxPercent,
        shippingCharges,
        paymentTerms,
        notes
      });

      utils.showToast(`Invoice "${saved.invoiceNumber}" saved successfully!`, 'success');
      closeModal('modal-invoice-editor');
      await renderCustomerInvoicesList();
    } catch (err) {
      utils.showToast(err.message, 'error', 4500);
    }
  }

  async function previewCustomerInvoice(id) {
    const inv = await db.getById('invoices', id);
    if (!inv) return;

    const modal = document.getElementById('modal-invoice-preview');
    const container = document.getElementById('invoice-preview-container');

    container.innerHTML = `
      <div class="a4-document-wrapper">
        <div class="doc-header">
          <div>
            <div class="doc-brand-title">${utils.escapeHTML(inv.businessName || 'Expensia Invoicing')}</div>
            <div class="doc-brand-sub">${utils.escapeHTML(inv.businessAddress || '')}</div>
            ${inv.businessGst ? `<div class="doc-brand-sub">GSTIN: ${utils.escapeHTML(inv.businessGst)}</div>` : ''}
            ${inv.businessEmail ? `<div class="doc-brand-sub">Email: ${utils.escapeHTML(inv.businessEmail)} &middot; Phone: ${utils.escapeHTML(inv.businessPhone || '')}</div>` : ''}
          </div>
          <div class="doc-meta-block">
            <div class="doc-type-badge">TAX INVOICE</div>
            <div class="doc-meta-row"><strong>Invoice #:</strong> ${utils.escapeHTML(inv.invoiceNumber)}</div>
            <div class="doc-meta-row"><strong>Date:</strong> ${utils.formatDate(inv.issueDate, 'DD MMMM YYYY')}</div>
            <div class="doc-meta-row"><strong>Due Date:</strong> ${utils.formatDate(inv.dueDate, 'DD MMMM YYYY')}</div>
            <div class="doc-meta-row"><strong>Status:</strong> <span class="badge badge-neutral">${inv.status}</span></div>
          </div>
        </div>

        <div class="doc-parties-grid">
          <div class="party-box">
            <span class="party-title">Billed To:</span>
            <div class="party-name">${utils.escapeHTML(inv.customerName)}</div>
            <div class="party-detail">${utils.escapeHTML(inv.customerAddress || 'Address not specified')}</div>
            ${inv.customerEmail ? `<div class="party-detail">Email: ${utils.escapeHTML(inv.customerEmail)}</div>` : ''}
            ${inv.customerPhone ? `<div class="party-detail">Phone: ${utils.escapeHTML(inv.customerPhone)}</div>` : ''}
          </div>
          <div class="party-box" style="text-align: right;">
            <span class="party-title">Payment Terms:</span>
            <div class="party-detail">${utils.escapeHTML(inv.paymentTerms || 'Payment due upon receipt.')}</div>
          </div>
        </div>

        <table class="doc-table">
          <thead>
            <tr>
              <th style="width: 45px;">#</th>
              <th>Description</th>
              <th class="text-center" style="width: 80px;">Qty</th>
              <th class="text-right" style="width: 120px;">Unit Price</th>
              <th class="text-right" style="width: 120px;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${(inv.items || []).map((item, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td>${utils.escapeHTML(item.description)}</td>
                <td class="text-center">${item.quantity}</td>
                <td class="text-right">${utils.formatINR(item.unitPrice)}</td>
                <td class="text-right">${utils.formatINR(item.total)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="doc-summary-grid">
          <div class="doc-calc-box">
            <div class="doc-calc-row"><span>Subtotal:</span><span>${utils.formatINR(inv.subtotal)}</span></div>
            ${inv.discountAmount > 0 ? `<div class="doc-calc-row"><span>Discount:</span><span>-${utils.formatINR(inv.discountAmount)}</span></div>` : ''}
            ${inv.taxAmount > 0 ? `<div class="doc-calc-row"><span>Tax (${inv.taxPercent}%):</span><span>+${utils.formatINR(inv.taxAmount)}</span></div>` : ''}
            ${inv.shippingCharges > 0 ? `<div class="doc-calc-row"><span>Additional Charges:</span><span>+${utils.formatINR(inv.shippingCharges)}</span></div>` : ''}
            <div class="doc-calc-row grand-total"><span>Grand Total:</span><span>${utils.formatINR(inv.grandTotal)}</span></div>
            ${inv.amountPaid > 0 ? `<div class="doc-calc-row" style="color: var(--success); font-weight: 600;"><span>Amount Paid:</span><span>${utils.formatINR(inv.amountPaid)}</span></div>` : ''}
            ${inv.balanceDue > 0 ? `<div class="doc-calc-row" style="color: var(--danger); font-weight: 700;"><span>Balance Due:</span><span>${utils.formatINR(inv.balanceDue)}</span></div>` : ''}
          </div>
        </div>

        <div class="doc-words-box">
          <div class="doc-words-title">Amount in Words:</div>
          <div class="doc-words-value">${utils.escapeHTML(inv.amountInWords || utils.amountToWords(inv.grandTotal))}</div>
        </div>

        <div class="doc-footer-grid">
          <div class="doc-notes-block">
            <strong>Notes & Payment Instructions:</strong>
            <p>${utils.escapeHTML(inv.notes || 'Thank you for your business!')}</p>
          </div>
          <div class="doc-signature-block">
            <div class="doc-signature-line"></div>
            <div class="doc-signature-text">Authorized Signatory</div>
          </div>
        </div>
      </div>
    `;

    modal.classList.add('active');
  }

  // --- Monthly Statement Generator & Preview ---
  async function generateAndPreviewStatement() {
    const year = document.getElementById('stm-year-select').value;
    const month = document.getElementById('stm-month-select').value;
    const preparedBy = document.getElementById('stm-prepared-by').value;
    const notes = document.getElementById('stm-notes') ? document.getElementById('stm-notes').value : '';

    const selectedIds = [];
    document.querySelectorAll('.stm-item-check:checked').forEach((chk) => {
      selectedIds.push(chk.dataset.id);
    });

    try {
      const stm = await invoicesMod.generateMonthlyStatement(year, month, preparedBy, selectedIds, notes);

      // Save to statements history in IndexedDB
      await db.add('invoices', stm);

      const modal = document.getElementById('modal-invoice-preview');
      const container = document.getElementById('invoice-preview-container');

      container.innerHTML = `
        <div class="a4-document-wrapper">
          <div class="doc-header">
            <div>
              <div class="doc-brand-title">Monthly Expense Statement</div>
              <div class="doc-brand-sub">Period: <strong>${stm.period}</strong></div>
              <div class="doc-brand-sub">Prepared By: <strong>${utils.escapeHTML(stm.preparedBy)}</strong></div>
            </div>
            <div class="doc-meta-block">
              <div class="doc-type-badge" style="color: #0f172a;">STATEMENT</div>
              <div class="doc-meta-row"><strong>Statement #:</strong> ${stm.statementNumber}</div>
              <div class="doc-meta-row"><strong>Generated On:</strong> ${stm.generatedDate}</div>
            </div>
          </div>

          <table class="doc-table">
            <thead>
              <tr>
                <th style="width: 45px;">#</th>
                <th style="width: 100px;">Date</th>
                <th>Expense Title</th>
                <th style="width: 130px;">Category</th>
                <th class="text-right" style="width: 120px;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${stm.items.map((item, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td>${item.formattedDate}</td>
                  <td style="font-weight: 500;">${utils.escapeHTML(item.title)}</td>
                  <td><span class="category-tag">${expensesMod.getCategoryById(item.category).name}</span></td>
                  <td class="text-right" style="font-weight: 600;">${item.amountFormatted}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="doc-summary-grid">
            <div class="doc-calc-box">
              <div class="doc-calc-row"><span>Total Transactions:</span><span>${stm.items.length}</span></div>
              <div class="doc-calc-row grand-total"><span>Total Spent:</span><span>${stm.grandTotalFormatted}</span></div>
            </div>
          </div>

          <div class="doc-words-box">
            <div class="doc-words-title">Total Amount in Words:</div>
            <div class="doc-words-value">${stm.amountInWords}</div>
          </div>

          ${stm.notes ? `
            <div style="margin-bottom: 1.5rem; font-size: 0.85rem; color: #475569;">
              <strong>Notes:</strong>
              <p>${utils.escapeHTML(stm.notes)}</p>
            </div>
          ` : ''}

          <div class="doc-footer-grid">
            <div class="doc-notes-block">
              <p>Certified that the above expenses were incurred for the stated period.</p>
            </div>
            <div class="doc-signature-block">
              <div class="doc-signature-line"></div>
              <div class="doc-signature-text">${utils.escapeHTML(stm.preparedBy)}</div>
            </div>
          </div>
        </div>
      `;

      modal.classList.add('active');
      utils.showToast('Monthly Statement generated successfully!', 'success');
    } catch (err) {
      utils.showToast(err.message, 'error', 4500);
    }
  }

  // --- Budget Setting Modal ---
  function openSetBudgetModal(category = 'overall', currentAmount = 0) {
    const modal = document.getElementById('modal-budget-form');
    document.getElementById('budget-form-category').value = category;
    document.getElementById('budget-form-amount').value = currentAmount > 0 ? currentAmount : '';

    const catName = category === 'overall' ? 'Overall Monthly Budget' : expensesMod.getCategoryById(category).name;
    document.getElementById('budget-modal-title').textContent = `Set Budget for ${catName}`;

    modal.classList.add('active');
  }

  async function saveBudgetFromModal() {
    const { year, month } = dashboardMod.getSelectedPeriod();
    const category = document.getElementById('budget-form-category').value;
    const amount = document.getElementById('budget-form-amount').value;

    try {
      await budgetsMod.setBudget(year, month, category, amount);
      utils.showToast('Budget saved successfully!', 'success');
      closeModal('modal-budget-form');
      if (currentView === 'budgets') await renderBudgetsView();
      else if (currentView === 'dashboard') await renderDashboard();
    } catch (err) {
      utils.showToast(err.message, 'error');
    }
  }

  async function deleteBudget(id) {
    const confirmed = await utils.confirmDialog('Remove Budget', 'Are you sure you want to delete this budget limit?', { isDanger: true });
    if (!confirmed) return;
    await budgetsMod.deleteBudget(id);
    utils.showToast('Budget removed.', 'info');
    await renderBudgetsView();
  }

  // --- Record Invoice Payment Modal ---
  async function openRecordPaymentModal(invId) {
    const inv = await db.getById('invoices', invId);
    if (!inv) return;

    const modal = document.getElementById('modal-record-payment');
    document.getElementById('payment-form-inv-id').value = inv.id;
    document.getElementById('payment-form-inv-number').textContent = inv.invoiceNumber;
    document.getElementById('payment-form-balance').textContent = utils.formatINR(inv.balanceDue);
    document.getElementById('payment-form-amount').value = inv.balanceDue > 0 ? inv.balanceDue : '';
    document.getElementById('payment-form-date').value = utils.getTodayISO();
    document.getElementById('payment-form-notes').value = '';

    modal.classList.add('active');
  }

  async function savePaymentFromModal() {
    const invId = document.getElementById('payment-form-inv-id').value;
    const amount = document.getElementById('payment-form-amount').value;
    const method = document.getElementById('payment-form-method').value;
    const date = document.getElementById('payment-form-date').value;
    const notes = document.getElementById('payment-form-notes').value;

    try {
      await invoicesMod.recordInvoicePayment(invId, amount, method, date, notes);
      utils.showToast('Payment recorded successfully!', 'success');
      closeModal('modal-record-payment');
      await renderCustomerInvoicesList();
    } catch (err) {
      utils.showToast(err.message, 'error');
    }
  }

  // --- Calendar Day Drilldown Modal ---
  async function openCalendarDayDetails(dateISO) {
    const allExpenses = await expensesMod.getAllExpenses();
    const dayExpenses = allExpenses.filter((e) => e.date === dateISO);

    const modal = document.getElementById('modal-calendar-day');
    const titleEl = document.getElementById('calendar-day-modal-title');
    const listEl = document.getElementById('calendar-day-modal-list');

    titleEl.textContent = `Transactions on ${utils.formatDate(dateISO, 'DD MMMM YYYY')}`;

    if (!dayExpenses.length) {
      listEl.innerHTML = `
        <div class="empty-state" style="padding: 1rem 0;">
          <p class="empty-state-desc">No transactions recorded on this date.</p>
        </div>
      `;
    } else {
      listEl.innerHTML = dayExpenses.map((e) => {
        const cat = expensesMod.getCategoryById(e.category);
        return `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.65rem 0; border-bottom: 1px solid var(--border-color);">
            <div>
              <div style="font-weight: 600;">${utils.escapeHTML(e.title)}</div>
              <span class="category-tag">${cat.icon} ${cat.name} &middot; ${utils.escapeHTML(e.paymentMethod || 'Cash')}</span>
            </div>
            <div style="display: flex; align-items: center; gap: 0.75rem;">
              <span style="font-weight: 700; font-size: 0.95rem;">${utils.formatINR(e.amount)}</span>
              <button class="action-btn" title="Edit" onclick="closeModal('modal-calendar-day'); window.ExpensiaApp.openEditExpenseModal('${e.id}')">✏️</button>
            </div>
          </div>
        `;
      }).join('');
    }

    const addBtn = document.getElementById('calendar-day-add-btn');
    if (addBtn) {
      addBtn.onclick = () => {
        closeModal('modal-calendar-day');
        openAddExpenseModal(dateISO);
      };
    }

    modal.classList.add('active');
  }

  // --- Modal Helpers ---
  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('active');
  }

  // Export functions to global ExpensiaApp object
  window.ExpensiaApp = {
    initApp,
    navigateTo,
    openAddExpenseModal,
    openEditExpenseModal,
    saveExpenseFromForm,
    deleteExpense,
    duplicateExpense,
    viewExpenseDetails,
    openCreateInvoiceModal,
    addInvoiceLineItemRow,
    removeInvoiceLineItem,
    saveCustomerInvoiceFromEditor,
    previewCustomerInvoice,
    openRecordPaymentModal,
    savePaymentFromModal,
    deleteCustomerInvoice: async (id) => {
      const confirmed = await utils.confirmDialog('Delete Invoice', 'Are you sure you want to delete this invoice?', { isDanger: true });
      if (!confirmed) return;
      await invoicesMod.deleteInvoice(id);
      utils.showToast('Invoice deleted.', 'info');
      await renderCustomerInvoicesList();
    },
    duplicateCustomerInvoice: async (id) => {
      const copy = await invoicesMod.duplicateInvoice(id);
      utils.showToast(`Invoice duplicated as ${copy.invoiceNumber}`, 'success');
      await renderCustomerInvoicesList();
    },
    generateAndPreviewStatement,
    openSetBudgetModal,
    saveBudgetFromModal,
    deleteBudget,
    openCalendarDayDetails,
    closeModal,
    loadStatementExpensesPicker,
    recalcInvoiceEditorTotals,
    bulkDeleteExpenses: async () => {
      const ids = Array.from(expensesMod.selectedExpenseIds);
      if (!ids.length) {
        utils.showToast('No items selected for bulk deletion.', 'warning');
        return;
      }
      const confirmed = await utils.confirmDialog(
        'Bulk Delete Expenses',
        `Are you sure you want to delete ${ids.length} selected expense records?`,
        { isDanger: true, confirmText: 'Delete Selected' }
      );
      if (!confirmed) return;
      const count = await expensesMod.bulkDeleteExpenses(ids);
      utils.showToast(`Deleted ${count} expenses successfully.`, 'info');
      await renderExpensesList();
    },
    // Demo data
    loadDemoData: async () => {
      const confirmed = await utils.confirmDialog('Load Demo Data', 'This will add realistic sample expenses, a monthly budget, and a sample customer invoice for demonstration.');
      if (!confirmed) return;
      const count = await expensesMod.loadDemoData();
      utils.showToast(`Loaded ${count} sample transactions successfully!`, 'success');
      await navigateTo(currentView);
    },
    clearDemoData: async () => {
      const confirmed = await utils.confirmDialog('Clear Demo Data', 'This will remove all demo data items while keeping any personal records you added.', { isDanger: true });
      if (!confirmed) return;
      const res = await expensesMod.clearDemoData();
      utils.showToast(`Removed ${res.expensesCleared} demo transactions.`, 'info');
      await navigateTo(currentView);
    },
    // Backup & Restore
    createBackup: async () => {
      const stats = await backupMod.createFullBackup();
      utils.showToast(`Backup exported (${stats.expensesCount} expenses, ${stats.invoicesCount} invoices).`, 'success');
    },
    handleRestoreFile: async (input) => {
      const file = input.files && input.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const validationResult = window.ExpensiaValidation.validateBackupJSON(reader.result);
          if (!validationResult.isValid) {
            utils.showToast(validationResult.error, 'error', 5000);
            return;
          }

          const confirmed = await utils.confirmDialog(
            'Restore Backup',
            `Backup contains ${validationResult.summary.expenseCount} expenses and ${validationResult.summary.invoiceCount} invoices from ${validationResult.summary.exportedAt}. Click Confirm to merge this data with your current records.`,
            { confirmText: 'Merge & Restore' }
          );
          if (!confirmed) return;

          const res = await backupMod.restoreFromBackup(validationResult.data, 'merge');
          utils.showToast(`Restored ${res.restoredExpenses} new expenses (${res.skippedExpenses || 0} duplicates skipped).`, 'success', 5000);
          await navigateTo(currentView);
        } catch (err) {
          utils.showToast('Restore failed: ' + err.message, 'error', 5000);
        }
      };
      reader.readAsText(file);
      input.value = '';
    },
    // Exports
    exportExpensesCSV: async () => {
      const expenses = await expensesMod.getAllExpenses();
      reportsMod.exportExpensesToCSV(expenses);
      utils.showToast('Expenses exported to CSV.', 'success');
    },
    exportInvoicesCSV: async () => {
      const invoices = await invoicesMod.getAllInvoices();
      reportsMod.exportInvoicesToCSV(invoices);
      utils.showToast('Invoices exported to CSV.', 'success');
    },
    exportExpensesExcel: async () => {
      const expenses = await expensesMod.getAllExpenses();
      reportsMod.exportExpensesToExcel(expenses);
      utils.showToast('Expenses exported to Excel Spreadsheet.', 'success');
    },
    // Print action
    triggerPrint: () => {
      window.print();
    },
    // Save Settings
    saveGeneralSettings: () => {
      const userName = document.getElementById('settings-user-name').value.trim();
      const theme = document.getElementById('settings-theme-select').value;
      const firstDayOfWeek = parseInt(document.getElementById('settings-first-day-select').value, 10);

      storage.saveSettings({ userName, theme, firstDayOfWeek });
      settingsMod.applyTheme(theme);
      updateUserHeaderBadge(userName);
      utils.showToast('Preferences saved successfully!', 'success');
    },
    saveBusinessSettings: () => {
      const businessInfo = {
        name: document.getElementById('settings-biz-name').value.trim(),
        address: document.getElementById('settings-biz-address').value.trim(),
        email: document.getElementById('settings-biz-email').value.trim(),
        phone: document.getElementById('settings-biz-phone').value.trim(),
        gstNumber: document.getElementById('settings-biz-gst').value.trim()
      };
      const invoiceDefaults = {
        prefix: document.getElementById('settings-inv-prefix').value.trim(),
        defaultTaxRate: parseFloat(document.getElementById('settings-inv-tax').value) || 0,
        defaultPaymentTerms: document.getElementById('settings-inv-terms').value.trim(),
        defaultNotes: document.getElementById('settings-inv-notes').value.trim()
      };

      storage.saveSettings({ businessInfo, invoiceDefaults });
      utils.showToast('Business & invoice preferences saved!', 'success');
    },
    // Custom Categories
    addCustomCategory: async () => {
      const name = prompt('Enter custom category name:');
      if (!name) return;
      try {
        await expensesMod.addCustomCategory(name);
        utils.showToast(`Category "${name}" added!`, 'success');
        await renderSettingsCategories();
      } catch (e) {
        utils.showToast(e.message, 'error');
      }
    },
    deleteCustomCategory: async (id) => {
      const confirmed = await utils.confirmDialog('Delete Category', 'Delete this custom category?', { isDanger: true });
      if (!confirmed) return;
      try {
        await expensesMod.deleteCustomCategory(id);
        utils.showToast('Category deleted.', 'info');
        await renderSettingsCategories();
      } catch (e) {
        utils.showToast(e.message, 'error');
      }
    },
    // Clear All
    clearAllData: async () => {
      const val = prompt('WARNING: This will permanently delete ALL expenses, invoices, and budgets on this browser.\nType "DELETE" to confirm:');
      if (val === 'DELETE') {
        await settingsMod.clearAllApplicationData();
        utils.showToast('All application data cleared.', 'info');
        await navigateTo('dashboard');
      } else {
        utils.showToast('Deletion canceled.', 'info');
      }
    }
  };

  // Launch on DOMContentLoaded
  document.addEventListener('DOMContentLoaded', initApp);
})();
