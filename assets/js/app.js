/**
 * EXPENSIA - Central Controller, Router & Event Delegator
 * Namespace: window.Expensia.app
 */

(function (E) {
  'use strict';

  const utils = E.utils;
  const db = E.db;
  const storage = E.storage;
  const migration = E.migration;
  const expensesMod = E.expenses;
  const budgetsMod = E.budgets;
  const invoicesMod = E.invoices;
  const analyticsMod = E.analytics;
  const chartsMod = E.charts;
  const calendarMod = E.calendar;
  const reportsMod = E.reports;
  const backupMod = E.backup;
  const settingsMod = E.settings;

  let currentView = 'dashboard';
  let activeInvoiceTab = 'customer';
  let activeHistoryTab = 'expenses';
  let selectedMonth = new Date().getMonth();
  let selectedYear = new Date().getFullYear();

  // --- FAULT-TOLERANT SYNCHRONOUS STARTUP ---
  function initApp() {
    // 1. Synchronous layout & theme setup
    const userSettings = storage ? storage.getSettings() : { theme: 'system', userName: 'User' };
    if (settingsMod) settingsMod.applyTheme(userSettings.theme);
    updateUserBadge(userSettings.userName);

    const yearDisplay = document.getElementById('footer-year');
    if (yearDisplay) yearDisplay.textContent = new Date().getFullYear();

    // 2. Attach global event delegation and keyboard shortcuts
    attachGlobalEventDelegation();
    setupKeyboardShortcuts();

    // 3. Register service worker safely (HTTP/HTTPS only)
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && window.location && window.location.protocol.startsWith('http')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch(() => {});
      });
    }

    // 4. Asynchronous DB initialization & initial render
    initDatabaseAndViews();
  }

  async function initDatabaseAndViews() {
    try {
      if (db) await db.openDatabase();

      if (db && db.isFallbackActive()) {
        const banner = document.getElementById('storage-fallback-banner');
        if (banner) banner.style.display = 'flex';
      }

      if (migration) {
        const mig = await migration.checkAndMigrate();
        if (mig.migrated && utils) {
          utils.showToast(`Migrated ${mig.count} legacy expense records safely into Expensia.`, 'success', 5000);
        }
      }

      await navigateTo('dashboard');
    } catch (err) {
      console.error('Initialization warning:', err);
      if (utils) utils.showToast('Storage initialization note: ' + err.message, 'warning', 4000);
      await navigateTo('dashboard');
    }
  }

  // --- EVENT DELEGATION (NO INLINE ONCLICK) ---
  function attachGlobalEventDelegation() {
    document.addEventListener('click', async (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl) return;

      const action = actionEl.getAttribute('data-action');
      const param = actionEl.getAttribute('data-param');

      switch (action) {
        case 'navigate':
          e.preventDefault();
          if (param) await navigateTo(param);
          closeMobileSidebar();
          break;

        case 'toggle-theme':
          if (settingsMod) {
            const next = settingsMod.toggleTheme();
            if (utils) utils.showToast(`Switched to ${next} theme`, 'info', 1800);
          }
          break;

        case 'toggle-mobile-menu':
          toggleMobileSidebar();
          break;

        case 'open-expense-drawer':
          openExpenseDrawer(param || null);
          break;

        case 'close-drawer':
          closeExpenseDrawer();
          break;

        case 'close-modal':
          const modalBackdrop = actionEl.closest('.modal-backdrop');
          if (modalBackdrop) modalBackdrop.classList.remove('active');
          break;

        case 'view-expense':
          if (param) await viewExpenseDetails(param);
          break;

        case 'edit-expense':
          if (param) await editExpenseInDrawer(param);
          break;

        case 'delete-expense':
          if (param) await deleteExpenseAction(param);
          break;

        case 'duplicate-expense':
          if (param) await duplicateExpenseAction(param);
          break;

        case 'bulk-delete-expenses':
          await bulkDeleteExpensesAction();
          break;

        case 'open-create-invoice':
          openCreateInvoiceModal();
          break;

        case 'preview-invoice':
          if (param) await previewInvoiceAction(param);
          break;

        case 'record-payment':
          if (param) await openRecordPaymentModal(param);
          break;

        case 'delete-invoice':
          if (param) await deleteInvoiceAction(param);
          break;

        case 'duplicate-invoice':
          if (param) await duplicateInvoiceAction(param);
          break;

        case 'open-set-budget':
          openSetBudgetModal(param || 'overall');
          break;

        case 'delete-budget':
          if (param) await deleteBudgetAction(param);
          break;

        case 'calendar-prev':
          if (calendarMod) { calendarMod.prevMonth(); await renderCalendarView(); }
          break;

        case 'calendar-next':
          if (calendarMod) { calendarMod.nextMonth(); await renderCalendarView(); }
          break;

        case 'calendar-today':
          if (calendarMod) { calendarMod.goToToday(); await renderCalendarView(); }
          break;

        case 'calendar-day-drilldown':
          if (param) await openCalendarDayModal(param);
          break;

        case 'load-demo-data':
          await loadDemoDataAction();
          break;

        case 'clear-demo-data':
          await clearDemoDataAction();
          break;

        case 'export-expenses-csv':
          if (reportsMod && expensesMod) {
            const exp = await expensesMod.getAllExpenses();
            reportsMod.exportExpensesToCSV(exp);
            if (utils) utils.showToast('Exported expenses to CSV.', 'success');
          }
          break;

        case 'export-invoices-csv':
          if (reportsMod && invoicesMod) {
            const inv = await invoicesMod.getAllInvoices();
            reportsMod.exportInvoicesToCSV(inv);
            if (utils) utils.showToast('Exported invoices to CSV.', 'success');
          }
          break;

        case 'export-expenses-excel':
          if (reportsMod && expensesMod) {
            const exp = await expensesMod.getAllExpenses();
            reportsMod.exportExpensesToExcel(exp);
            if (utils) utils.showToast('Exported genuine Excel (.xls) file.', 'success');
          }
          break;

        case 'trigger-print':
          window.print();
          break;

        case 'create-backup':
          if (backupMod && utils) {
            const stats = await backupMod.createFullBackup();
            utils.showToast(`Backup exported (${stats.stats.expensesCount} expenses, ${stats.stats.invoicesCount} invoices).`, 'success');
          }
          break;

        case 'trigger-restore-click':
          const fileInput = document.getElementById('restore-file-input');
          if (fileInput) fileInput.click();
          break;

        case 'add-custom-category':
          await addCustomCategoryAction();
          break;

        case 'delete-custom-category':
          if (param) await deleteCustomCategoryAction(param);
          break;

        case 'reset-all-data':
          await resetAllDataAction();
          break;

        case 'switch-invoice-subtab':
          if (param) switchInvoiceSubtab(param);
          break;

        case 'switch-history-tab':
          if (param) switchHistoryTab(param);
          break;

        case 'add-invoice-line-item':
          addInvoiceLineItemRow();
          break;

        case 'remove-invoice-line-item':
          const tr = actionEl.closest('tr');
          if (tr) {
            const tbody = tr.parentElement;
            if (tbody.querySelectorAll('tr').length <= 1) {
              if (utils) utils.showToast('Invoice requires at least one line item.', 'warning');
            } else {
              tr.remove();
              recalcInvoiceEditorTotals();
            }
          }
          break;

        case 'generate-statement':
          await generateStatementAction();
          break;
      }
    });

    // Form Submissions
    const expenseForm = document.getElementById('expense-drawer-form');
    if (expenseForm) {
      expenseForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveExpenseFromDrawer();
      });
    }

    const invoiceForm = document.getElementById('invoice-editor-form');
    if (invoiceForm) {
      invoiceForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveInvoiceFromModal();
      });
    }

    const budgetForm = document.getElementById('budget-modal-form');
    if (budgetForm) {
      budgetForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveBudgetFromModal();
      });
    }

    const paymentForm = document.getElementById('record-payment-form');
    if (paymentForm) {
      paymentForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await savePaymentFromModal();
      });
    }

    const generalSettingsForm = document.getElementById('general-settings-form');
    if (generalSettingsForm) {
      generalSettingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        saveGeneralSettings();
      });
    }

    const bizSettingsForm = document.getElementById('business-settings-form');
    if (bizSettingsForm) {
      bizSettingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        saveBusinessSettings();
      });
    }

    // Expense Filters
    const expSearch = document.getElementById('filter-search-input');
    if (expSearch && utils) {
      expSearch.addEventListener('input', utils.debounce(async (e) => {
        if (expensesMod) {
          expensesMod.currentFilters.search = e.target.value;
          await renderExpensesList();
        }
      }, 250));
    }

    const expCatFilter = document.getElementById('filter-cat-select');
    if (expCatFilter) {
      expCatFilter.addEventListener('change', async (e) => {
        if (expensesMod) {
          expensesMod.currentFilters.category = e.target.value;
          await renderExpensesList();
        }
      });
    }

    const expPayFilter = document.getElementById('filter-pay-select');
    if (expPayFilter) {
      expPayFilter.addEventListener('change', async (e) => {
        if (expensesMod) {
          expensesMod.currentFilters.paymentMethod = e.target.value;
          await renderExpensesList();
        }
      });
    }

    const expSortFilter = document.getElementById('filter-sort-select');
    if (expSortFilter) {
      expSortFilter.addEventListener('change', async (e) => {
        if (expensesMod) {
          expensesMod.currentFilters.sortBy = e.target.value;
          await renderExpensesList();
        }
      });
    }

    // Dashboard Month Selector
    const dashMonthSelect = document.getElementById('dashboard-month-select');
    const dashYearSelect = document.getElementById('dashboard-year-select');
    if (dashMonthSelect) {
      dashMonthSelect.addEventListener('change', async () => {
        selectedMonth = parseInt(dashMonthSelect.value, 10);
        await renderDashboardView();
      });
    }
    if (dashYearSelect) {
      dashYearSelect.addEventListener('change', async () => {
        selectedYear = parseInt(dashYearSelect.value, 10);
        await renderDashboardView();
      });
    }

    // Global Search focus
    const searchTrigger = document.getElementById('global-search-trigger');
    if (searchTrigger) {
      searchTrigger.addEventListener('click', () => {
        navigateTo('expenses').then(() => {
          const inp = document.getElementById('filter-search-input');
          if (inp) inp.focus();
        });
      });
    }

    // Backup File Restore
    const restoreInput = document.getElementById('restore-file-input');
    if (restoreInput) {
      restoreInput.addEventListener('change', (e) => handleRestoreFile(e.target));
    }

    // Redraw charts on window resize
    window.addEventListener('resize', utils.debounce(() => {
      if (currentView === 'dashboard') renderDashboardCharts();
    }, 200));
  }

  // --- KEYBOARD SHORTCUTS ---
  function setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeExpenseDrawer();
        document.querySelectorAll('.modal-backdrop.active').forEach((m) => m.classList.remove('active'));
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        e.preventDefault();
        navigateTo('expenses').then(() => {
          const inp = document.getElementById('filter-search-input');
          if (inp) inp.focus();
        });
      } else if ((e.key === 'n' || e.key === 'N') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        e.preventDefault();
        openExpenseDrawer();
      }
    });
  }

  // --- ROUTER & VIEW RENDERING ---
  async function navigateTo(viewId) {
    currentView = viewId;

    // Update active nav links
    document.querySelectorAll('.nav-link').forEach((link) => {
      link.classList.toggle('active', link.getAttribute('data-param') === viewId);
    });

    // Update views
    document.querySelectorAll('.app-view').forEach((view) => {
      view.classList.remove('active');
    });

    const targetView = document.getElementById(`view-${viewId}`);
    if (targetView) targetView.classList.add('active');

    const titleEl = document.getElementById('topbar-page-title');
    const titles = {
      dashboard: 'Financial Overview',
      expenses: 'Expense Management',
      invoices: 'Invoices & Statements',
      budgets: 'Monthly Budget Planner',
      analytics: 'Spending Analytics',
      calendar: 'Expense Calendar',
      history: 'Activity & Record History',
      reports: 'Reports & Data Export',
      settings: 'Application Settings'
    };
    if (titleEl) titleEl.textContent = titles[viewId] || 'Expensia';

    switch (viewId) {
      case 'dashboard': await renderDashboardView(); break;
      case 'expenses': await renderExpensesList(); break;
      case 'invoices': await renderInvoicesView(); break;
      case 'budgets': await renderBudgetsView(); break;
      case 'analytics': await renderAnalyticsView(); break;
      case 'calendar': await renderCalendarView(); break;
      case 'history': await renderHistoryView(); break;
      case 'reports': await renderReportsView(); break;
      case 'settings': await renderSettingsView(); break;
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- 1. DASHBOARD ---
  let lastDashboardMetrics = null;

  async function renderDashboardView() {
    if (!db || !utils) return;

    // Populate selectors if needed
    const mSel = document.getElementById('dashboard-month-select');
    const ySel = document.getElementById('dashboard-year-select');
    if (mSel && !mSel.dataset.init) {
      mSel.innerHTML = utils.MONTH_NAMES.map((m, i) => `<option value="${i}" ${i === selectedMonth ? 'selected' : ''}>${m}</option>`).join('');
      mSel.dataset.init = '1';
    }
    if (ySel && !ySel.dataset.init) {
      const curY = new Date().getFullYear();
      ySel.innerHTML = [curY - 1, curY, curY + 1].map((y) => `<option value="${y}" ${y === selectedYear ? 'selected' : ''}>${y}</option>`).join('');
      ySel.dataset.init = '1';
    }

    const monthKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
    const pMonth = (selectedMonth - 1 + 12) % 12;
    const pYear = selectedMonth === 0 ? selectedYear - 1 : selectedYear;
    const prevMonthKey = `${pYear}-${String(pMonth + 1).padStart(2, '0')}`;

    const allExpenses = await db.getAll('expenses');
    const curExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(monthKey));
    const prevExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(prevMonthKey));

    let curPaise = 0;
    curExpenses.forEach((e) => { curPaise += (e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount)); });
    let prevPaise = 0;
    prevExpenses.forEach((e) => { prevPaise += (e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount)); });

    let momChange = null;
    if (prevPaise > 0) {
      momChange = Math.round(((curPaise - prevPaise) / prevPaise) * 100);
    }

    // Days & daily average
    const daysInMonth = utils.getDaysInMonth(selectedYear, selectedMonth);
    const now = new Date();
    const isCurrent = (now.getFullYear() === selectedYear && now.getMonth() === selectedMonth);
    const elapsedDays = isCurrent ? Math.max(1, now.getDate()) : daysInMonth;
    const avgDailyPaise = Math.round(curPaise / elapsedDays);

    // Budget
    const overallBudget = await db.getById('budgets', `b_overall_${monthKey}`);
    const budgetPaise = overallBudget ? (overallBudget.amountPaise || utils.toPaise(overallBudget.amount)) : 0;
    const budgetLeftPaise = budgetPaise > 0 ? (budgetPaise - curPaise) : null;
    const budgetPct = budgetPaise > 0 ? Math.round((curPaise / budgetPaise) * 100) : null;

    // Category breakdown
    const catTotals = {};
    curExpenses.forEach((e) => {
      const c = e.category || 'cat_other';
      const p = e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
      catTotals[c] = (catTotals[c] || 0) + p;
    });

    // 6-Month Spending Trend Data
    const trendLabels = [];
    const trendData = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(selectedYear, selectedMonth - offset, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const mKey = `${y}-${String(m + 1).padStart(2, '0')}`;
      trendLabels.push(utils.getMonthName(m, true));

      let mTotal = 0;
      allExpenses.filter((e) => e.date && e.date.startsWith(mKey)).forEach((e) => {
        mTotal += (e.amount || 0);
      });
      trendData.push(mTotal);
    }

    lastDashboardMetrics = {
      curPaise,
      prevPaise,
      momChange,
      avgDailyPaise,
      budgetPaise,
      budgetLeftPaise,
      budgetPct,
      txCount: curExpenses.length,
      catTotals,
      trendLabels,
      trendData,
      recentExpenses: allExpenses.slice(0, 5)
    };

    // Update DOM Metrics
    const totalMonthEl = document.getElementById('dash-stat-total');
    if (totalMonthEl) totalMonthEl.textContent = utils.formatINR(curPaise, { isPaise: true });

    const momEl = document.getElementById('dash-stat-mom');
    if (momEl) {
      if (momChange !== null) {
        const isUp = momChange > 0;
        momEl.className = `stat-change ${isUp ? 'up-bad' : 'down-good'}`;
        momEl.textContent = `${isUp ? '▲' : '▼'} ${Math.abs(momChange)}% vs last month`;
      } else {
        momEl.className = 'stat-change neutral';
        momEl.textContent = 'No previous month data';
      }
    }

    const budgetLeftEl = document.getElementById('dash-stat-budget-left');
    if (budgetLeftEl) {
      budgetLeftEl.textContent = budgetLeftPaise !== null ? utils.formatINR(budgetLeftPaise, { isPaise: true }) : 'Not set';
    }

    const budgetPctEl = document.getElementById('dash-stat-budget-sub');
    if (budgetPctEl) {
      budgetPctEl.textContent = budgetPct !== null ? `${budgetPct}% of monthly budget used` : 'Set a budget to track limits';
    }

    const dailyAvgEl = document.getElementById('dash-stat-daily-avg');
    if (dailyAvgEl) dailyAvgEl.textContent = utils.formatINR(avgDailyPaise, { isPaise: true });

    const txCountEl = document.getElementById('dash-stat-tx-count');
    if (txCountEl) txCountEl.textContent = curExpenses.length;

    // Render Recent Transactions List
    const recentListEl = document.getElementById('dash-recent-list');
    if (recentListEl) {
      if (!lastDashboardMetrics.recentExpenses.length) {
        recentListEl.innerHTML = '<div class="empty-state" style="padding: 1.5rem 0;"><p class="empty-state-desc">No expenses recorded yet. Click "+ Add Expense" or load demo data.</p></div>';
      } else {
        recentListEl.innerHTML = lastDashboardMetrics.recentExpenses.map((tx) => {
          const cat = expensesMod ? expensesMod.getCategoryById(tx.category) : { name: 'Expense', icon: '💳' };
          return `
            <div class="recent-tx-row">
              <div class="tx-main-info">
                <span class="tx-category-icon">${cat.icon || '💳'}</span>
                <div class="tx-text-wrap">
                  <span class="tx-title">${utils.escapeHTML(tx.title)}</span>
                  <span class="tx-meta">${utils.formatDate(tx.date, 'DD MMM')} &middot; ${cat.name}</span>
                </div>
              </div>
              <span class="tx-amount tabular-nums">${utils.formatINR(tx.amount)}</span>
            </div>
          `;
        }).join('');
      }
    }

    // Render Budget Progress Bar on Dashboard
    const budgetBoxEl = document.getElementById('dash-budget-meter-box');
    if (budgetBoxEl) {
      const pct = budgetPct || 0;
      let fillClass = '';
      if (pct >= 100) fillClass = 'danger';
      else if (pct >= 80) fillClass = 'warning';

      budgetBoxEl.innerHTML = `
        <div class="budget-meter-row">
          <div class="budget-header-flex">
            <span class="budget-name">Monthly Overall Budget</span>
            <span class="budget-amounts tabular-nums">${utils.formatINR(curPaise, { isPaise: true })} / ${budgetPaise > 0 ? utils.formatINR(budgetPaise, { isPaise: true }) : 'Not set'} (${pct}%)</span>
          </div>
          <div class="budget-bar-track">
            <div class="budget-bar-fill ${fillClass}" style="width: ${Math.min(pct, 100)}%;"></div>
          </div>
        </div>
      `;
    }

    renderDashboardCharts();
  }

  function renderDashboardCharts() {
    if (!chartsMod || !lastDashboardMetrics) return;

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    // 1. 6-Month Trend Chart
    const trendCanvas = document.getElementById('dash-trend-canvas');
    if (trendCanvas) {
      chartsMod.renderTrendChart(
        trendCanvas,
        lastDashboardMetrics.trendLabels,
        lastDashboardMetrics.trendData,
        { isDark, emptyMessage: 'No spending trend recorded' }
      );
    }

    // 2. Category Donut
    const donutCanvas = document.getElementById('dash-donut-canvas');
    if (donutCanvas) {
      const labels = [];
      const data = [];
      const colors = [];

      for (const [catId, p] of Object.entries(lastDashboardMetrics.catTotals)) {
        if (p > 0) {
          const c = expensesMod.getCategoryById(catId);
          labels.push(c.name);
          data.push(utils.fromPaise(p));
          colors.push(c.color || '#6366F1');
        }
      }

      chartsMod.renderDonutChart(donutCanvas, labels, data, colors, {
        isDark,
        emptyMessage: 'No expenses this month'
      });
    }
  }

  // --- 2. EXPENSES LIST ---
  async function renderExpensesList() {
    if (!expensesMod || !utils) return;

    const categories = await expensesMod.loadCategories();
    const catSelect = document.getElementById('filter-cat-select');
    if (catSelect && !catSelect.dataset.init) {
      catSelect.innerHTML = `<option value="all">All Categories</option>${categories.map((c) => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('')}`;
      catSelect.dataset.init = '1';
    }

    const drawerCatSelect = document.getElementById('drawer-expense-cat');
    if (drawerCatSelect && !drawerCatSelect.dataset.init) {
      drawerCatSelect.innerHTML = categories.map((c) => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
      drawerCatSelect.dataset.init = '1';
    }

    const filtered = await expensesMod.getFilteredExpenses();
    const tbody = document.getElementById('expenses-table-tbody');
    const emptyState = document.getElementById('expenses-empty-state');
    const tableCard = document.getElementById('expenses-table-card');
    const countDisplay = document.getElementById('expenses-count-pill');
    const bulkBar = document.getElementById('expenses-bulk-bar');

    if (countDisplay) countDisplay.textContent = `${filtered.length} expense${filtered.length === 1 ? '' : 's'}`;

    if (!filtered.length) {
      if (tableCard) tableCard.style.display = 'none';
      if (emptyState) emptyState.style.display = 'flex';
      if (bulkBar) bulkBar.style.display = 'none';
      return;
    }

    if (tableCard) tableCard.style.display = 'block';
    if (emptyState) emptyState.style.display = 'none';

    tbody.innerHTML = filtered.map((e, idx) => {
      const cat = expensesMod.getCategoryById(e.category);
      const isChecked = expensesMod.selectedExpenseIds.has(e.id);
      return `
        <tr data-id="${e.id}">
          <td class="checkbox-cell">
            <input type="checkbox" class="row-checkbox exp-check" data-id="${e.id}" ${isChecked ? 'checked' : ''} aria-label="Select row"/>
          </td>
          <td style="color: var(--text-muted); font-size: 0.8rem;">${idx + 1}</td>
          <td style="white-space: nowrap; font-weight: 500;">${utils.formatDate(e.date, 'DD MMM YYYY')}</td>
          <td>
            <div style="font-weight: 600; color: var(--text-main);">${utils.escapeHTML(e.title)}</div>
            ${e.description ? `<div style="font-size: 0.78rem; color: var(--text-muted);">${utils.escapeHTML(e.description)}</div>` : ''}
          </td>
          <td>
            <span class="category-pill">
              <span class="category-dot" style="background-color: ${cat.color || '#6366F1'};"></span>
              <span>${cat.name}</span>
            </span>
          </td>
          <td class="text-right tabular-nums" style="font-weight: 700;">${utils.formatINR(e.amount)}</td>
          <td>
            <span class="badge badge-neutral">${utils.escapeHTML(e.paymentMethod || 'Cash')}</span>
            ${e.isReimbursable ? '<span class="badge badge-info" title="Reimbursable">Reimbursable</span>' : ''}
            ${e.attachmentId ? '<span style="font-size: 0.95rem; margin-left: 2px;" title="Receipt Attached">📎</span>' : ''}
          </td>
          <td class="action-cell">
            <div class="action-cluster">
              <button class="table-action-btn" data-action="view-expense" data-param="${e.id}" title="View Details">👁️</button>
              <button class="table-action-btn" data-action="edit-expense" data-param="${e.id}" title="Edit">✏️</button>
              <button class="table-action-btn" data-action="duplicate-expense" data-param="${e.id}" title="Duplicate">📋</button>
              <button class="table-action-btn delete" data-action="delete-expense" data-param="${e.id}" title="Delete">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Wire row checkboxes
    tbody.querySelectorAll('.exp-check').forEach((chk) => {
      chk.addEventListener('change', (ev) => {
        const id = ev.target.getAttribute('data-id');
        if (ev.target.checked) expensesMod.selectedExpenseIds.add(id);
        else expensesMod.selectedExpenseIds.delete(id);
        updateBulkBarState();
      });
    });

    const selectAll = document.getElementById('expense-select-all');
    if (selectAll) {
      selectAll.checked = filtered.length > 0 && filtered.every((e) => expensesMod.selectedExpenseIds.has(e.id));
      selectAll.onchange = (ev) => {
        filtered.forEach((e) => {
          if (ev.target.checked) expensesMod.selectedExpenseIds.add(e.id);
          else expensesMod.selectedExpenseIds.delete(e.id);
        });
        tbody.querySelectorAll('.exp-check').forEach((chk) => { chk.checked = ev.target.checked; });
        updateBulkBarState();
      };
    }

    updateBulkBarState();
  }

  function updateBulkBarState() {
    const bulkBar = document.getElementById('expenses-bulk-bar');
    const label = document.getElementById('bulk-selected-count');
    if (!bulkBar) return;
    const count = expensesMod.selectedExpenseIds.size;
    if (count > 0) {
      bulkBar.style.display = 'flex';
      if (label) label.textContent = `${count} item${count === 1 ? '' : 's'} selected`;
    } else {
      bulkBar.style.display = 'none';
    }
  }

  // --- 3. INVOICES & STATEMENTS ---
  async function renderInvoicesView() {
    if (activeInvoiceTab === 'customer') {
      await renderCustomerInvoicesList();
    } else {
      await renderMonthlyStatementSection();
    }
  }

  function switchInvoiceSubtab(tab) {
    activeInvoiceTab = tab;
    document.querySelectorAll('.subnav-tabs .subnav-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-param') === tab);
    });
    const custWrap = document.getElementById('invoices-customer-wrap');
    const stmWrap = document.getElementById('invoices-statement-wrap');
    if (custWrap) custWrap.style.display = tab === 'customer' ? 'block' : 'none';
    if (stmWrap) stmWrap.style.display = tab === 'statement' ? 'block' : 'none';
    renderInvoicesView();
  }

  async function renderCustomerInvoicesList() {
    if (!invoicesMod || !utils) return;

    const all = await invoicesMod.getAllInvoices();
    const customerInvoices = all.filter((i) => i.type === 'customer');
    const tbody = document.getElementById('invoices-table-tbody');
    const emptyState = document.getElementById('invoices-empty-state');
    const tableCard = document.getElementById('invoices-table-card');

    if (!customerInvoices.length) {
      if (tableCard) tableCard.style.display = 'none';
      if (emptyState) emptyState.style.display = 'flex';
      return;
    }

    if (tableCard) tableCard.style.display = 'block';
    if (emptyState) emptyState.style.display = 'none';

    tbody.innerHTML = customerInvoices.map((inv) => {
      const statusBadges = {
        Paid: 'badge-success',
        'Partially Paid': 'badge-warning',
        Unpaid: 'badge-info',
        Overdue: 'badge-danger',
        Draft: 'badge-neutral'
      };
      const badgeCls = statusBadges[inv.status] || 'badge-neutral';

      return `
        <tr>
          <td style="font-weight: 700; color: var(--primary-500);">${utils.escapeHTML(inv.invoiceNumber)}</td>
          <td>
            <div style="font-weight: 600;">${utils.escapeHTML(inv.customerName)}</div>
            ${inv.customerEmail ? `<div style="font-size: 0.75rem; color: var(--text-muted);">${utils.escapeHTML(inv.customerEmail)}</div>` : ''}
          </td>
          <td>${utils.formatDate(inv.issueDate, 'DD MMM YYYY')}</td>
          <td>${utils.formatDate(inv.dueDate, 'DD MMM YYYY')}</td>
          <td class="text-right tabular-nums" style="font-weight: 700;">${utils.formatINR(inv.grandTotal)}</td>
          <td class="text-right tabular-nums" style="font-weight: 700; color: ${inv.balanceDue > 0 ? 'var(--danger-500)' : 'var(--success-500)'};">
            ${utils.formatINR(inv.balanceDue)}
          </td>
          <td><span class="badge ${badgeCls}">${inv.status}</span></td>
          <td class="action-cell">
            <div class="action-cluster">
              <button class="table-action-btn" data-action="preview-invoice" data-param="${inv.id}" title="Preview / Print A4">🖨️</button>
              <button class="table-action-btn" data-action="record-payment" data-param="${inv.id}" title="Record Payment">💳</button>
              <button class="table-action-btn" data-action="duplicate-invoice" data-param="${inv.id}" title="Duplicate">📋</button>
              <button class="table-action-btn delete" data-action="delete-invoice" data-param="${inv.id}" title="Delete">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  async function renderMonthlyStatementSection() {
    const mSel = document.getElementById('stm-month-sel');
    const ySel = document.getElementById('stm-year-sel');
    const nameInp = document.getElementById('stm-prep-name');
    const settings = storage.getSettings();

    if (nameInp && !nameInp.value) nameInp.value = settings.userName || '';

    const now = new Date();
    if (mSel && !mSel.dataset.init) {
      mSel.innerHTML = utils.MONTH_NAMES.map((m, i) => `<option value="${i}" ${i === now.getMonth() ? 'selected' : ''}>${m}</option>`).join('');
      mSel.dataset.init = '1';
      mSel.addEventListener('change', loadStatementExpensesChecklist);
    }
    if (ySel && !ySel.dataset.init) {
      const curY = now.getFullYear();
      ySel.innerHTML = [curY - 1, curY, curY + 1].map((y) => `<option value="${y}" ${y === curY ? 'selected' : ''}>${y}</option>`).join('');
      ySel.dataset.init = '1';
      ySel.addEventListener('change', loadStatementExpensesChecklist);
    }

    await loadStatementExpensesChecklist();
  }

  async function loadStatementExpensesChecklist() {
    const mSel = document.getElementById('stm-month-sel');
    const ySel = document.getElementById('stm-year-sel');
    const box = document.getElementById('stm-checklist-box');
    if (!mSel || !ySel || !box || !db) return;

    const m = mSel.value;
    const y = ySel.value;
    const monthKey = `${y}-${String(parseInt(m, 10) + 1).padStart(2, '0')}`;

    const allExpenses = await db.getAll('expenses');
    const monthExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(monthKey));

    if (!monthExpenses.length) {
      box.innerHTML = `<div class="empty-state" style="padding: 1.5rem 0;"><p class="empty-state-desc">No expense records found for ${utils.getMonthName(parseInt(m, 10))} ${y}.</p></div>`;
      return;
    }

    box.innerHTML = `
      <div style="font-size: 0.82rem; font-weight: 600; margin-bottom: 0.5rem; display: flex; justify-content: space-between;">
        <span>Select expenses to include in statement (${monthExpenses.length} found):</span>
        <button type="button" class="btn btn-ghost btn-sm" id="stm-select-all-trigger">Select All</button>
      </div>
      <div class="table-responsive" style="max-height: 250px; overflow-y: auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 40px; text-align: center;"><input type="checkbox" id="stm-all-check" checked/></th>
              <th>Date</th>
              <th>Title</th>
              <th>Category</th>
              <th class="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${monthExpenses.map((e) => `
              <tr>
                <td style="text-align: center;"><input type="checkbox" class="stm-row-check" data-id="${e.id}" checked/></td>
                <td>${utils.formatDate(e.date, 'DD MMM YYYY')}</td>
                <td style="font-weight: 500;">${utils.escapeHTML(e.title)}</td>
                <td>${expensesMod.getCategoryById(e.category).name}</td>
                <td class="text-right tabular-nums" style="font-weight: 700;">${utils.formatINR(e.amount)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const allCheck = document.getElementById('stm-all-check');
    if (allCheck) {
      allCheck.onchange = (ev) => {
        box.querySelectorAll('.stm-row-check').forEach((chk) => { chk.checked = ev.target.checked; });
      };
    }
    const selectAllBtn = document.getElementById('stm-select-all-trigger');
    if (selectAllBtn) {
      selectAllBtn.onclick = () => {
        box.querySelectorAll('.stm-row-check').forEach((chk) => { chk.checked = true; });
        if (allCheck) allCheck.checked = true;
      };
    }
  }

  // --- 4. BUDGETS ---
  async function renderBudgetsView() {
    if (!budgetsMod || !utils) return;

    const budgets = await budgetsMod.getBudgetsForMonth(selectedYear, selectedMonth);
    const categories = await expensesMod.loadCategories();

    const label = document.getElementById('budgets-period-title');
    if (label) label.textContent = `${utils.getMonthName(selectedMonth)} ${selectedYear}`;

    const overallBudget = budgets.find((b) => b.category === 'overall');
    const heroCard = document.getElementById('budget-overall-hero-card');

    if (heroCard) {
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

        heroCard.innerHTML = `
          <div class="card-header">
            <div>
              <h3 class="card-title">Overall Monthly Budget</h3>
              <p class="card-subtitle">Global spending threshold for ${utils.getMonthName(selectedMonth)}</p>
            </div>
            <div>${statusBadge}</div>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 0.75rem; flex-wrap: wrap; gap: 0.5rem;">
            <div>
              <span style="font-size: 0.8rem; color: var(--text-muted); display: block;">Total Budget</span>
              <span style="font-size: 1.6rem; font-weight: 800;" class="tabular-nums">${overallBudget.budgetFormatted}</span>
            </div>
            <div>
              <span style="font-size: 0.8rem; color: var(--text-muted); display: block;">Spent So Far</span>
              <span style="font-size: 1.6rem; font-weight: 800; color: var(--primary-500);" class="tabular-nums">${overallBudget.spentFormatted}</span>
            </div>
            <div>
              <span style="font-size: 0.8rem; color: var(--text-muted); display: block;">Remaining</span>
              <span style="font-size: 1.6rem; font-weight: 800; color: ${overallBudget.remainingPaise < 0 ? 'var(--danger-500)' : 'var(--text-main)'};" class="tabular-nums">${overallBudget.remainingFormatted}</span>
            </div>
          </div>
          <div class="budget-bar-track" style="height: 10px; margin-bottom: 0.75rem;">
            <div class="budget-bar-fill ${barClass}" style="width: ${Math.min(overallBudget.utilizationPct, 100)}%;"></div>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 0.82rem; color: var(--text-muted);">
            <span>${overallBudget.utilizationPct}% utilized</span>
            <button class="btn btn-secondary btn-sm" data-action="open-set-budget" data-param="overall">Edit Overall Budget</button>
          </div>
        `;
      } else {
        heroCard.innerHTML = `
          <div class="card-header">
            <div>
              <h3 class="card-title">Overall Monthly Budget</h3>
              <p class="card-subtitle">Set an overall monthly spending limit</p>
            </div>
          </div>
          <div class="empty-state" style="padding: 1.5rem 0;">
            <p class="empty-state-desc">No overall budget set for ${utils.getMonthName(selectedMonth)} ${selectedYear}.</p>
            <button class="btn btn-primary" data-action="open-set-budget" data-param="overall">Set Monthly Budget</button>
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
            <div class="card" style="padding: 1.15rem;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.6rem;">
                <span style="font-weight: 700; display: flex; align-items: center; gap: 0.4rem;">
                  <span>${cat.icon}</span> ${cat.name}
                </span>
                <span class="badge ${catBudget.utilizationPct >= 100 ? 'badge-danger' : (catBudget.utilizationPct >= 80 ? 'badge-warning' : 'badge-neutral')}">${catBudget.utilizationPct}%</span>
              </div>
              <div style="font-size: 0.84rem; color: var(--text-muted); margin-bottom: 0.45rem;" class="tabular-nums">
                ${catBudget.spentFormatted} / ${catBudget.budgetFormatted}
              </div>
              <div class="budget-bar-track" style="margin-bottom: 0.75rem;">
                <div class="budget-bar-fill ${barClass}" style="width: ${Math.min(catBudget.utilizationPct, 100)}%;"></div>
              </div>
              <div style="display: flex; justify-content: flex-end; gap: 0.4rem;">
                <button class="table-action-btn" data-action="open-set-budget" data-param="${cat.id}" title="Edit Budget">✏️ Edit</button>
                <button class="table-action-btn delete" data-action="delete-budget" data-param="${catBudget.id}" title="Remove">🗑️</button>
              </div>
            </div>
          `;
        } else {
          return `
            <div class="card" style="padding: 1.15rem; border-style: dashed;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.6rem;">
                <span style="font-weight: 600; display: flex; align-items: center; gap: 0.4rem; color: var(--text-muted);">
                  <span>${cat.icon}</span> ${cat.name}
                </span>
              </div>
              <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.75rem;">Budget not set</p>
              <button class="btn btn-secondary btn-sm" data-action="open-set-budget" data-param="${cat.id}">+ Set Budget</button>
            </div>
          `;
        }
      }).join('');
    }
  }

  // --- 5. ANALYTICS ---
  async function renderAnalyticsView() {
    if (!analyticsMod || !utils) return;

    const filterSel = document.getElementById('analytics-period-select');
    const filterType = filterSel ? filterSel.value : 'this_month';
    const data = await analyticsMod.getAnalyticsData(filterType);
    if (!data) return;

    const totalEl = document.getElementById('analytics-total-val');
    if (totalEl) totalEl.textContent = data.totalFormatted;
    const avgEl = document.getElementById('analytics-avg-val');
    if (avgEl) avgEl.textContent = data.avgDailyFormatted;

    // Plain-Language Insights
    const insightsList = document.getElementById('analytics-insights-list');
    if (insightsList) {
      if (!data.insights.length) {
        insightsList.innerHTML = '<div class="insight-item">Add more transactions to view automated spending insights.</div>';
      } else {
        insightsList.innerHTML = data.insights.map((ins) => `
          <div class="insight-item">
            <span>✨</span>
            <span>${utils.escapeHTML(ins)}</span>
          </div>
        `).join('');
      }
    }

    // Top 5 Expenses
    const top5Box = document.getElementById('analytics-top5-box');
    if (top5Box) {
      if (!data.top5Expenses.length) {
        top5Box.innerHTML = '<div class="empty-state" style="padding: 1rem 0;"><p class="empty-state-desc">No transactions in selected period.</p></div>';
      } else {
        top5Box.innerHTML = `
          <div class="top5-list">
            ${data.top5Expenses.map((e, idx) => `
              <div class="top5-item">
                <div style="display: flex; align-items: center; gap: 0.75rem;">
                  <span class="top5-rank">${idx + 1}</span>
                  <div>
                    <div style="font-weight: 600; font-size: 0.88rem;">${utils.escapeHTML(e.title)}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">${utils.formatDate(e.date, 'DD MMM')}</div>
                  </div>
                </div>
                <span class="tabular-nums" style="font-weight: 700;">${utils.formatINR(e.amount)}</span>
              </div>
            `).join('')}
          </div>
        `;
      }
    }

    // Category Ranking Bars
    const catBars = document.getElementById('analytics-cat-bars');
    if (catBars) {
      const totalP = data.totalPaise || 1;
      const sorted = Object.entries(data.categoryTotals).sort((a, b) => b[1] - a[1]);
      if (!sorted.length) {
        catBars.innerHTML = '<p class="empty-state-desc">No category spending recorded.</p>';
      } else {
        catBars.innerHTML = sorted.map(([catId, p]) => {
          const cat = expensesMod.getCategoryById(catId);
          const pct = Math.round((p / totalP) * 100);
          return `
            <div style="margin-bottom: 0.85rem;">
              <div style="display: flex; justify-content: space-between; font-size: 0.84rem; margin-bottom: 0.25rem;">
                <span style="font-weight: 600;">${cat.icon} ${cat.name}</span>
                <span class="tabular-nums" style="font-weight: 600; color: var(--text-muted);">${utils.formatINR(p, { isPaise: true })} (${pct}%)</span>
              </div>
              <div class="budget-bar-track" style="height: 6px;">
                <div class="budget-bar-fill" style="width: ${pct}%; background-color: ${cat.color || '#6366F1'};"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }
  }

  // --- 6. CALENDAR ---
  async function renderCalendarView() {
    if (!calendarMod || !utils) return;

    const data = await calendarMod.getDaysData();
    const titleEl = document.getElementById('calendar-view-month-label');
    if (titleEl) titleEl.textContent = `${data.monthName} ${data.year}`;

    const grid = document.getElementById('calendar-grid-box');
    if (!grid) return;

    const dayHeaders = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const headersHtml = dayHeaders.map((dh) => `
      <div style="font-weight: 700; font-size: 0.72rem; text-transform: uppercase; color: var(--text-muted); text-align: center; padding: 0.4rem 0;">${dh}</div>
    `).join('');

    const daysHtml = data.days.map((d) => {
      if (d.isBlank) return '<div style="background: transparent; min-height: 80px;"></div>';

      return `
        <div data-action="calendar-day-drilldown" data-param="${d.dateISO}"
             style="background: var(--bg-card); border: 1px solid var(--border-light); border-radius: var(--radius-sm); padding: 0.5rem; min-height: 85px; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; transition: all var(--transition-fast);">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.85rem; font-weight: ${d.isToday ? '800' : '600'}; color: ${d.isToday ? 'var(--primary-500)' : 'var(--text-main)'};">${d.dayNumber}</span>
            ${d.txCount > 0 ? `<span class="badge badge-neutral" style="font-size: 0.65rem;">${d.txCount}</span>` : ''}
          </div>
          ${d.totalFormatted ? `
            <div class="tabular-nums" style="font-size: 0.78rem; font-weight: 700; color: var(--primary-500); text-align: right;">
              ${d.totalFormatted}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    grid.innerHTML = `
      <div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.5rem; margin-bottom: 0.5rem;">${headersHtml}</div>
      <div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.5rem;">${daysHtml}</div>
    `;
  }

  // --- 7. HISTORY ACTIVITY LOG ---
  function switchHistoryTab(tab) {
    activeHistoryTab = tab;
    renderHistoryView();
  }

  async function renderHistoryView() {
    if (!db || !utils) return;

    const listContainer = document.getElementById('history-activity-list');
    if (!listContainer) return;

    const logs = await db.getAll('history');
    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    if (!logs.length) {
      listContainer.innerHTML = '<div class="empty-state"><p class="empty-state-desc">No activity logs recorded yet.</p></div>';
      return;
    }

    listContainer.innerHTML = logs.map((log) => {
      const icons = { add: '➕', edit: '✏️', delete: '🗑️' };
      return `
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.85rem; background: var(--bg-surface); border: 1px solid var(--border-light); border-radius: var(--radius-sm); margin-bottom: 0.5rem;">
          <div style="display: flex; align-items: center; gap: 0.75rem;">
            <span>${icons[log.action] || '📌'}</span>
            <span style="font-size: 0.88rem; font-weight: 500;">${utils.escapeHTML(log.description)}</span>
          </div>
          <span style="font-size: 0.75rem; color: var(--text-muted);">${utils.formatDate(log.timestamp.split('T')[0], 'DD MMM YYYY')}</span>
        </div>
      `;
    }).join('');
  }

  // --- 8. REPORTS ---
  async function renderReportsView() {
    if (!db) return;
    const expCount = await db.getCount('expenses');
    const invCount = await db.getCount('invoices');

    const expPill = document.getElementById('report-exp-count');
    if (expPill) expPill.textContent = `${expCount} records available`;
    const invPill = document.getElementById('report-inv-count');
    if (invPill) invPill.textContent = `${invCount} records available`;
  }

  // --- 9. SETTINGS ---
  async function renderSettingsView() {
    if (!storage) return;

    const settings = storage.getSettings();

    const nameInp = document.getElementById('settings-user-name');
    if (nameInp) nameInp.value = settings.userName || '';

    const themeSel = document.getElementById('settings-theme-select');
    if (themeSel) themeSel.value = settings.theme || 'system';

    const daySel = document.getElementById('settings-first-day');
    if (daySel) daySel.value = settings.firstDayOfWeek !== undefined ? settings.firstDayOfWeek : 1;

    // Business
    const bName = document.getElementById('settings-biz-name');
    if (bName) bName.value = settings.businessInfo.name || '';
    const bAddr = document.getElementById('settings-biz-addr');
    if (bAddr) bAddr.value = settings.businessInfo.address || '';
    const bEmail = document.getElementById('settings-biz-email');
    if (bEmail) bEmail.value = settings.businessInfo.email || '';
    const bPhone = document.getElementById('settings-biz-phone');
    if (bPhone) bPhone.value = settings.businessInfo.phone || '';
    const bGst = document.getElementById('settings-biz-gst');
    if (bGst) bGst.value = settings.businessInfo.gstNumber || '';

    // Invoice defaults
    const pfx = document.getElementById('settings-inv-pfx');
    if (pfx) pfx.value = settings.invoiceDefaults.prefix || 'INV';
    const tax = document.getElementById('settings-inv-tax');
    if (tax) tax.value = settings.invoiceDefaults.defaultTaxRate !== undefined ? settings.invoiceDefaults.defaultTaxRate : 18;
    const terms = document.getElementById('settings-inv-terms');
    if (terms) terms.value = settings.invoiceDefaults.defaultPaymentTerms || '';
    const notes = document.getElementById('settings-inv-notes');
    if (notes) notes.value = settings.invoiceDefaults.defaultNotes || '';

    // Storage Estimate
    const est = await db.getStorageEstimate();
    const meterEl = document.getElementById('settings-storage-meter');
    if (meterEl) {
      meterEl.textContent = `Storage usage: ${est.usageFormatted} / ${est.quotaFormatted} (${est.percentage}% quota)${est.isFallback ? ' (LocalStorage fallback active)' : ''}`;
    }

    // Categories list in settings
    await renderSettingsCategoryList();
  }

  async function renderSettingsCategoryList() {
    const categories = await expensesMod.loadCategories();
    const box = document.getElementById('settings-cat-list');
    if (!box) return;

    box.innerHTML = categories.map((c) => `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.6rem 0.8rem; background: var(--bg-surface); border: 1px solid var(--border-light); border-radius: var(--radius-sm); margin-bottom: 0.4rem;">
        <span style="font-weight: 600; font-size: 0.88rem; display: flex; align-items: center; gap: 0.4rem;">
          <span>${c.icon}</span> ${c.name}
          ${c.isCustom ? '<span class="badge badge-info" style="font-size: 0.65rem;">Custom</span>' : ''}
        </span>
        ${c.isCustom ? `<button class="table-action-btn delete" data-action="delete-custom-category" data-param="${c.id}" title="Delete Category">🗑️</button>` : '<span style="font-size: 0.75rem; color: var(--text-muted);">Default</span>'}
      </div>
    `).join('');
  }

  // --- ACTIONS & MODAL CONTROLLERS ---
  function openExpenseDrawer(defaultDate = null) {
    const drawer = document.getElementById('expense-slide-drawer');
    const backdrop = document.getElementById('expense-drawer-backdrop');
    if (!drawer || !backdrop) return;

    document.getElementById('drawer-title').textContent = 'Add New Expense';
    document.getElementById('drawer-expense-id').value = '';
    document.getElementById('drawer-expense-title').value = '';
    document.getElementById('drawer-expense-amount').value = '';
    document.getElementById('drawer-expense-date').value = defaultDate || utils.getTodayISO();
    document.getElementById('drawer-expense-desc').value = '';
    document.getElementById('drawer-expense-notes').value = '';
    document.getElementById('drawer-expense-ref').value = '';
    document.getElementById('drawer-expense-reimbursable').checked = false;
    document.getElementById('drawer-expense-receipt').value = '';

    drawer.classList.add('active');
    backdrop.classList.add('active');
  }

  function closeExpenseDrawer() {
    const drawer = document.getElementById('expense-slide-drawer');
    const backdrop = document.getElementById('expense-drawer-backdrop');
    if (drawer) drawer.classList.remove('active');
    if (backdrop) backdrop.classList.remove('active');
  }

  async function editExpenseInDrawer(id) {
    const expense = await db.getById('expenses', id);
    if (!expense) return;

    openExpenseDrawer();
    document.getElementById('drawer-title').textContent = 'Edit Expense';
    document.getElementById('drawer-expense-id').value = expense.id;
    document.getElementById('drawer-expense-title').value = expense.title;
    document.getElementById('drawer-expense-amount').value = expense.amount;
    document.getElementById('drawer-expense-date').value = expense.date;
    document.getElementById('drawer-expense-cat').value = expense.category;
    document.getElementById('drawer-expense-pay').value = expense.paymentMethod || 'Cash';
    document.getElementById('drawer-expense-desc').value = expense.description || '';
    document.getElementById('drawer-expense-notes').value = expense.notes || '';
    document.getElementById('drawer-expense-ref').value = expense.referenceNumber || '';
    document.getElementById('drawer-expense-reimbursable').checked = !!expense.isReimbursable;
  }

  async function saveExpenseFromDrawer() {
    const id = document.getElementById('drawer-expense-id').value;
    const title = document.getElementById('drawer-expense-title').value;
    const amount = document.getElementById('drawer-expense-amount').value;
    const date = document.getElementById('drawer-expense-date').value;
    const category = document.getElementById('drawer-expense-cat').value;
    const paymentMethod = document.getElementById('drawer-expense-pay').value;
    const description = document.getElementById('drawer-expense-desc').value;
    const notes = document.getElementById('drawer-expense-notes').value;
    const referenceNumber = document.getElementById('drawer-expense-ref').value;
    const isReimbursable = document.getElementById('drawer-expense-reimbursable').checked;

    const receiptInput = document.getElementById('drawer-expense-receipt');
    const file = receiptInput && receiptInput.files ? receiptInput.files[0] : null;

    try {
      if (id) {
        await expensesMod.updateExpense(id, {
          title, amount, date, category, paymentMethod, description, notes, referenceNumber, isReimbursable
        }, file);
        utils.showToast('Expense updated successfully.', 'success');
      } else {
        await expensesMod.addExpense({
          title, amount, date, category, paymentMethod, description, notes, referenceNumber, isReimbursable
        }, file);
        utils.showToast('Expense added successfully.', 'success');
      }

      closeExpenseDrawer();
      if (currentView === 'expenses') await renderExpensesList();
      else if (currentView === 'dashboard') await renderDashboardView();
      else if (currentView === 'calendar') await renderCalendarView();
    } catch (err) {
      utils.showToast(err.message, 'danger');
    }
  }

  async function deleteExpenseAction(id) {
    const confirmed = await utils.confirmDialog('Delete Expense', 'Are you sure you want to delete this expense record?', { isDanger: true });
    if (!confirmed) return;
    await expensesMod.deleteExpense(id);
    if (currentView === 'expenses') await renderExpensesList();
    else if (currentView === 'dashboard') await renderDashboardView();
    else if (currentView === 'calendar') await renderCalendarView();
  }

  async function duplicateExpenseAction(id) {
    try {
      const copy = await expensesMod.duplicateExpense(id);
      utils.showToast(`Duplicated "${copy.title}".`, 'success');
      if (currentView === 'expenses') await renderExpensesList();
      else if (currentView === 'dashboard') await renderDashboardView();
    } catch (e) {
      utils.showToast(e.message, 'danger');
    }
  }

  async function bulkDeleteExpensesAction() {
    const ids = Array.from(expensesMod.selectedExpenseIds);
    if (!ids.length) return;
    const confirmed = await utils.confirmDialog('Delete Selected', `Delete ${ids.length} selected expense records?`, { isDanger: true });
    if (!confirmed) return;
    const count = await expensesMod.bulkDeleteExpenses(ids);
    utils.showToast(`Deleted ${count} expenses.`, 'info');
    await renderExpensesList();
  }

  async function viewExpenseDetails(id) {
    const expense = await db.getById('expenses', id);
    if (!expense) return;

    const cat = expensesMod.getCategoryById(expense.category);
    let receiptHtml = '';
    if (expense.attachmentId) {
      const att = await db.getById('attachments', expense.attachmentId);
      if (att && att.data) {
        if (att.fileType === 'application/pdf') {
          receiptHtml = `<div style="margin-top: 1rem;"><a href="${att.data}" target="_blank" class="btn btn-secondary btn-sm" download="${att.fileName}">📄 Download Receipt (${att.fileName})</a></div>`;
        } else {
          receiptHtml = `<div style="margin-top: 1rem;"><label class="form-label">Receipt Image:</label><div style="max-height: 400px; overflow: auto; border: 1px solid var(--border-light); border-radius: var(--radius-sm); padding: 0.5rem;"><img src="${att.data}" alt="Receipt" style="max-width: 100%; border-radius: 4px;"/></div></div>`;
        }
      }
    }

    const modal = document.getElementById('expense-details-modal');
    const body = document.getElementById('expense-details-body');
    if (!modal || !body) return;

    body.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.25rem;">
        <div>
          <h2 style="font-size: 1.35rem; font-weight: 800;">${utils.escapeHTML(expense.title)}</h2>
          <span style="font-size: 0.85rem; color: var(--text-muted);">${utils.formatDate(expense.date, 'DD MMMM YYYY')}</span>
        </div>
        <span class="tabular-nums" style="font-size: 1.45rem; font-weight: 800; color: var(--primary-500);">${utils.formatINR(expense.amount)}</span>
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem;">
        <div>
          <span class="form-hint" style="text-transform: uppercase; font-weight: 700;">Category</span>
          <div style="margin-top: 0.2rem;"><span class="category-pill">${cat.icon} ${cat.name}</span></div>
        </div>
        <div>
          <span class="form-hint" style="text-transform: uppercase; font-weight: 700;">Payment Method</span>
          <div style="margin-top: 0.2rem;"><span class="badge badge-neutral">${utils.escapeHTML(expense.paymentMethod || 'Cash')}</span></div>
        </div>
      </div>
      ${expense.referenceNumber ? `<div style="margin-bottom: 0.75rem;"><span class="form-hint" style="text-transform: uppercase; font-weight: 700;">Reference</span><div style="font-family: var(--font-mono); font-size: 0.88rem;">${utils.escapeHTML(expense.referenceNumber)}</div></div>` : ''}
      ${expense.description ? `<div style="margin-bottom: 0.75rem;"><span class="form-hint" style="text-transform: uppercase; font-weight: 700;">Description</span><div>${utils.escapeHTML(expense.description)}</div></div>` : ''}
      ${expense.notes ? `<div style="margin-bottom: 0.75rem;"><span class="form-hint" style="text-transform: uppercase; font-weight: 700;">Notes</span><div style="background: var(--bg-surface); padding: 0.6rem; border-radius: 4px; font-size: 0.88rem;">${utils.escapeHTML(expense.notes)}</div></div>` : ''}
      ${receiptHtml}
    `;

    modal.classList.add('active');
  }

  // --- CUSTOMER INVOICES ---
  function openCreateInvoiceModal() {
    const modal = document.getElementById('invoice-editor-modal');
    const settings = storage.getSettings();
    const pfx = settings.invoiceDefaults.prefix || 'INV';
    const seq = storage.getNextInvoiceSequence();
    const invNo = utils.formatInvoiceNumber(pfx, seq);

    document.getElementById('inv-id').value = '';
    document.getElementById('inv-number').value = invNo;
    document.getElementById('inv-status').value = 'Unpaid';
    document.getElementById('inv-issue-date').value = utils.getTodayISO();
    document.getElementById('inv-due-date').value = utils.getTodayISO();

    document.getElementById('inv-cust-name').value = '';
    document.getElementById('inv-cust-addr').value = '';
    document.getElementById('inv-cust-email').value = '';
    document.getElementById('inv-cust-phone').value = '';

    document.getElementById('inv-biz-name').value = settings.businessInfo.name || '';
    document.getElementById('inv-biz-addr').value = settings.businessInfo.address || '';
    document.getElementById('inv-biz-email').value = settings.businessInfo.email || '';
    document.getElementById('inv-biz-gst').value = settings.businessInfo.gstNumber || '';

    document.getElementById('inv-tax-pct').value = settings.invoiceDefaults.defaultTaxRate !== undefined ? settings.invoiceDefaults.defaultTaxRate : 18;
    document.getElementById('inv-discount').value = 0;
    document.getElementById('inv-shipping').value = 0;
    document.getElementById('inv-terms').value = settings.invoiceDefaults.defaultPaymentTerms || '';
    document.getElementById('inv-notes').value = settings.invoiceDefaults.defaultNotes || '';

    const tbody = document.getElementById('inv-line-items-tbody');
    tbody.innerHTML = `
      <tr>
        <td><input type="text" class="form-input item-desc" placeholder="Service or Item Description" required/></td>
        <td><input type="number" class="form-input item-qty" value="1" min="1" step="1" style="width: 80px; text-align: right;"/></td>
        <td><input type="number" class="form-input item-rate" value="0.00" min="0" step="0.01" style="width: 110px; text-align: right;"/></td>
        <td class="text-right tabular-nums item-row-total" style="font-weight: 600;">₹0.00</td>
        <td style="text-align: center;"><button type="button" class="table-action-btn delete" data-action="remove-invoice-line-item">✕</button></td>
      </tr>
    `;

    tbody.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', recalcInvoiceEditorTotals));
    recalcInvoiceEditorTotals();

    modal.classList.add('active');
  }

  function addInvoiceLineItemRow() {
    const tbody = document.getElementById('inv-line-items-tbody');
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="text" class="form-input item-desc" placeholder="Service or Item Description" required/></td>
      <td><input type="number" class="form-input item-qty" value="1" min="1" step="1" style="width: 80px; text-align: right;"/></td>
      <td><input type="number" class="form-input item-rate" value="0.00" min="0" step="0.01" style="width: 110px; text-align: right;"/></td>
      <td class="text-right tabular-nums item-row-total" style="font-weight: 600;">₹0.00</td>
      <td style="text-align: center;"><button type="button" class="table-action-btn delete" data-action="remove-invoice-line-item">✕</button></td>
    `;
    tbody.appendChild(tr);
    tr.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', recalcInvoiceEditorTotals));
  }

  function recalcInvoiceEditorTotals() {
    const tbody = document.getElementById('inv-line-items-tbody');
    if (!tbody) return;

    let subtotalPaise = 0;
    tbody.querySelectorAll('tr').forEach((tr) => {
      const qty = parseFloat(tr.querySelector('.item-qty').value) || 0;
      const rate = parseFloat(tr.querySelector('.item-rate').value) || 0;
      const rowPaise = Math.round(qty * utils.toPaise(rate));
      subtotalPaise += rowPaise;
      tr.querySelector('.item-row-total').textContent = utils.formatINR(rowPaise, { isPaise: true });
    });

    const discAmt = parseFloat(document.getElementById('inv-discount').value) || 0;
    const discPaise = utils.toPaise(discAmt);
    const discountedSubtotal = Math.max(0, subtotalPaise - discPaise);

    const taxPct = parseFloat(document.getElementById('inv-tax-pct').value) || 0;
    const taxPaise = Math.round((discountedSubtotal * taxPct) / 100);

    const shipAmt = parseFloat(document.getElementById('inv-shipping').value) || 0;
    const shipPaise = utils.toPaise(shipAmt);

    const grandTotalPaise = discountedSubtotal + taxPaise + shipPaise;

    document.getElementById('inv-subtotal-disp').textContent = utils.formatINR(subtotalPaise, { isPaise: true });
    document.getElementById('inv-tax-disp').textContent = utils.formatINR(taxPaise, { isPaise: true });
    document.getElementById('inv-grand-disp').textContent = utils.formatINR(grandTotalPaise, { isPaise: true });
    document.getElementById('inv-words-disp').textContent = utils.amountToWords(utils.fromPaise(grandTotalPaise));
  }

  async function saveInvoiceFromModal() {
    const id = document.getElementById('inv-id').value;
    const invoiceNumber = document.getElementById('inv-number').value;
    const status = document.getElementById('inv-status').value;
    const issueDate = document.getElementById('inv-issue-date').value;
    const dueDate = document.getElementById('inv-due-date').value;

    const customerName = document.getElementById('inv-cust-name').value;
    const customerAddress = document.getElementById('inv-cust-addr').value;
    const customerEmail = document.getElementById('inv-cust-email').value;
    const customerPhone = document.getElementById('inv-cust-phone').value;

    const businessName = document.getElementById('inv-biz-name').value;
    const businessAddress = document.getElementById('inv-biz-addr').value;
    const businessEmail = document.getElementById('inv-biz-email').value;
    const businessGst = document.getElementById('inv-biz-gst').value;

    const discountAmount = parseFloat(document.getElementById('inv-discount').value) || 0;
    const taxPercent = parseFloat(document.getElementById('inv-tax-pct').value) || 0;
    const shippingCharges = parseFloat(document.getElementById('inv-shipping').value) || 0;
    const paymentTerms = document.getElementById('inv-terms').value;
    const notes = document.getElementById('inv-notes').value;

    const items = [];
    document.querySelectorAll('#inv-line-items-tbody tr').forEach((tr) => {
      const desc = tr.querySelector('.item-desc').value.trim();
      const qty = parseFloat(tr.querySelector('.item-qty').value) || 1;
      const unitPrice = parseFloat(tr.querySelector('.item-rate').value) || 0;
      if (desc) items.push({ description: desc, quantity: qty, unitPrice });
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
        businessGst,
        items,
        discountAmount,
        taxPercent,
        shippingCharges,
        paymentTerms,
        notes
      });

      utils.showToast(`Invoice "${saved.invoiceNumber}" saved.`, 'success');
      document.getElementById('invoice-editor-modal').classList.remove('active');
      await renderCustomerInvoicesList();
    } catch (err) {
      utils.showToast(err.message, 'danger');
    }
  }

  async function previewInvoiceAction(id) {
    const inv = await db.getById('invoices', id);
    if (!inv) return;

    const modal = document.getElementById('invoice-preview-modal');
    const container = document.getElementById('invoice-preview-sheet');

    if (inv.type === 'customer') {
      container.innerHTML = `
        <div class="a4-sheet">
          <div class="doc-top-bar">
            <div>
              <div class="doc-brand-h1">${utils.escapeHTML(inv.businessName || 'Expensia')}</div>
              <div class="doc-brand-sub">${utils.escapeHTML(inv.businessAddress || '')}</div>
              ${inv.businessGst ? `<div class="doc-brand-sub">GSTIN: ${utils.escapeHTML(inv.businessGst)}</div>` : ''}
              ${inv.businessEmail ? `<div class="doc-brand-sub">Email: ${utils.escapeHTML(inv.businessEmail)}</div>` : ''}
            </div>
            <div class="doc-meta-right">
              <div class="doc-type-badge">TAX INVOICE</div>
              <div><strong>Invoice #:</strong> ${utils.escapeHTML(inv.invoiceNumber)}</div>
              <div><strong>Date:</strong> ${utils.formatDate(inv.issueDate, 'DD MMMM YYYY')}</div>
              <div><strong>Due Date:</strong> ${utils.formatDate(inv.dueDate, 'DD MMMM YYYY')}</div>
              <div><strong>Status:</strong> <span class="badge badge-neutral">${inv.status}</span></div>
            </div>
          </div>

          <div class="doc-parties-grid">
            <div class="doc-party-col">
              <span class="doc-party-label">Billed To:</span>
              <div class="doc-party-name">${utils.escapeHTML(inv.customerName)}</div>
              <div>${utils.escapeHTML(inv.customerAddress || '')}</div>
              ${inv.customerEmail ? `<div>Email: ${utils.escapeHTML(inv.customerEmail)}</div>` : ''}
            </div>
            <div class="doc-party-col text-right">
              <span class="doc-party-label">Payment Terms:</span>
              <div>${utils.escapeHTML(inv.paymentTerms || 'Payment due upon receipt.')}</div>
            </div>
          </div>

          <table class="doc-items-table">
            <thead>
              <tr>
                <th style="width: 45px;">#</th>
                <th>Description</th>
                <th class="text-right" style="width: 80px;">Qty</th>
                <th class="text-right" style="width: 120px;">Unit Price</th>
                <th class="text-right" style="width: 120px;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${(inv.items || []).map((item, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td>${utils.escapeHTML(item.description)}</td>
                  <td class="text-right">${item.quantity}</td>
                  <td class="text-right tabular-nums">${utils.formatINR(item.unitPrice)}</td>
                  <td class="text-right tabular-nums">${utils.formatINR(item.total)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="doc-calc-summary">
            <div class="doc-calc-box">
              <div class="doc-calc-row"><span>Subtotal:</span><span class="tabular-nums">${utils.formatINR(inv.subtotal)}</span></div>
              ${inv.discountAmount > 0 ? `<div class="doc-calc-row"><span>Discount:</span><span class="tabular-nums">-${utils.formatINR(inv.discountAmount)}</span></div>` : ''}
              ${inv.taxAmount > 0 ? `<div class="doc-calc-row"><span>Tax (${inv.taxPercent}%):</span><span class="tabular-nums">+${utils.formatINR(inv.taxAmount)}</span></div>` : ''}
              ${inv.shippingCharges > 0 ? `<div class="doc-calc-row"><span>Shipping / Fees:</span><span class="tabular-nums">+${utils.formatINR(inv.shippingCharges)}</span></div>` : ''}
              <div class="doc-calc-row grand-total"><span>Grand Total:</span><span class="tabular-nums">${utils.formatINR(inv.grandTotal)}</span></div>
              ${inv.amountPaid > 0 ? `<div class="doc-calc-row" style="color: var(--success-600); font-weight: 600;"><span>Amount Paid:</span><span class="tabular-nums">${utils.formatINR(inv.amountPaid)}</span></div>` : ''}
              ${inv.balanceDue > 0 ? `<div class="doc-calc-row" style="color: var(--danger-500); font-weight: 700;"><span>Balance Due:</span><span class="tabular-nums">${utils.formatINR(inv.balanceDue)}</span></div>` : ''}
            </div>
          </div>

          <div class="doc-words-banner">
            <div class="doc-words-label">Amount in Words:</div>
            <div class="doc-words-value">${utils.escapeHTML(inv.amountInWords || utils.amountToWords(inv.grandTotal))}</div>
          </div>

          <div class="doc-bottom-grid">
            <div>
              <strong>Notes & Payment Instructions:</strong>
              <p style="font-size: 0.85rem; color: #475569; margin-top: 0.25rem;">${utils.escapeHTML(inv.notes || 'Thank you for your business!')}</p>
            </div>
            <div style="text-align: right; display: flex; flex-direction: column; align-items: flex-end;">
              <div class="doc-signature-line"></div>
              <div style="font-size: 0.82rem; font-weight: 600;">Authorized Signatory</div>
            </div>
          </div>
        </div>
      `;
    } else {
      // Monthly Statement
      container.innerHTML = `
        <div class="a4-sheet">
          <div class="doc-top-bar">
            <div>
              <div class="doc-brand-h1">Monthly Expense Statement</div>
              <div class="doc-brand-sub">Period: <strong>${inv.period}</strong></div>
              <div class="doc-brand-sub">Prepared By: <strong>${utils.escapeHTML(inv.preparedBy)}</strong></div>
            </div>
            <div class="doc-meta-right">
              <div class="doc-type-badge" style="color: #0F172A;">STATEMENT</div>
              <div><strong>Statement #:</strong> ${inv.statementNumber}</div>
              <div><strong>Generated Date:</strong> ${inv.generatedDate}</div>
            </div>
          </div>

          <table class="doc-items-table">
            <thead>
              <tr>
                <th style="width: 45px;">#</th>
                <th style="width: 100px;">Date</th>
                <th>Expense Title</th>
                <th style="width: 140px;">Category</th>
                <th class="text-right" style="width: 120px;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${inv.items.map((item, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td>${item.formattedDate}</td>
                  <td style="font-weight: 500;">${utils.escapeHTML(item.title)}</td>
                  <td><span class="category-pill">${expensesMod.getCategoryById(item.category).name}</span></td>
                  <td class="text-right tabular-nums" style="font-weight: 700;">${item.amountFormatted}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="doc-calc-summary">
            <div class="doc-calc-box">
              <div class="doc-calc-row"><span>Total Items:</span><span class="tabular-nums">${inv.items.length}</span></div>
              <div class="doc-calc-row grand-total"><span>Total Spent:</span><span class="tabular-nums">${inv.grandTotalFormatted}</span></div>
            </div>
          </div>

          <div class="doc-words-banner">
            <div class="doc-words-label">Total Amount in Words:</div>
            <div class="doc-words-value">${inv.amountInWords}</div>
          </div>

          <div class="doc-bottom-grid">
            <div>
              <p style="font-size: 0.85rem; color: #475569;">Certified that all listed expenses were accurately incurred for the stated period.</p>
            </div>
            <div style="text-align: right; display: flex; flex-direction: column; align-items: flex-end;">
              <div class="doc-signature-line"></div>
              <div style="font-size: 0.82rem; font-weight: 600;">${utils.escapeHTML(inv.preparedBy)}</div>
            </div>
          </div>
        </div>
      `;
    }

    modal.classList.add('active');
  }

  async function generateStatementAction() {
    const y = document.getElementById('stm-year-sel').value;
    const m = document.getElementById('stm-month-sel').value;
    const name = document.getElementById('stm-prep-name').value;
    const notes = document.getElementById('stm-notes-inp') ? document.getElementById('stm-notes-inp').value : '';

    const ids = [];
    document.querySelectorAll('.stm-row-check:checked').forEach((c) => ids.push(c.getAttribute('data-id')));

    try {
      const stm = await invoicesMod.generateMonthlyStatement(y, m, name, ids, notes);
      await db.add('invoices', stm);
      utils.showToast('Monthly statement generated!', 'success');
      await previewInvoiceAction(stm.id);
    } catch (e) {
      utils.showToast(e.message, 'danger');
    }
  }

  async function openRecordPaymentModal(id) {
    const inv = await db.getById('invoices', id);
    if (!inv) return;

    const modal = document.getElementById('payment-record-modal');
    document.getElementById('pay-inv-id').value = inv.id;
    document.getElementById('pay-inv-num-disp').textContent = inv.invoiceNumber;
    document.getElementById('pay-balance-disp').textContent = utils.formatINR(inv.balanceDue);
    document.getElementById('pay-amount-inp').value = inv.balanceDue > 0 ? inv.balanceDue : '';
    document.getElementById('pay-date-inp').value = utils.getTodayISO();
    document.getElementById('pay-notes-inp').value = '';

    modal.classList.add('active');
  }

  async function savePaymentFromModal() {
    const id = document.getElementById('pay-inv-id').value;
    const amt = document.getElementById('pay-amount-inp').value;
    const method = document.getElementById('pay-method-sel').value;
    const date = document.getElementById('pay-date-inp').value;
    const notes = document.getElementById('pay-notes-inp').value;

    try {
      await invoicesMod.recordInvoicePayment(id, amt, method, date, notes);
      utils.showToast('Payment recorded successfully.', 'success');
      document.getElementById('payment-record-modal').classList.remove('active');
      await renderCustomerInvoicesList();
    } catch (e) {
      utils.showToast(e.message, 'danger');
    }
  }

  async function deleteInvoiceAction(id) {
    const confirmed = await utils.confirmDialog('Delete Invoice', 'Are you sure you want to delete this invoice?', { isDanger: true });
    if (!confirmed) return;
    await invoicesMod.deleteInvoice(id);
    utils.showToast('Invoice deleted.', 'info');
    await renderCustomerInvoicesList();
  }

  async function duplicateInvoiceAction(id) {
    try {
      const copy = await invoicesMod.duplicateInvoice(id);
      utils.showToast(`Invoice duplicated as ${copy.invoiceNumber}.`, 'success');
      await renderCustomerInvoicesList();
    } catch (e) {
      utils.showToast(e.message, 'danger');
    }
  }

  // --- BUDGET ACTIONS ---
  function openSetBudgetModal(category = 'overall') {
    const modal = document.getElementById('budget-modal');
    document.getElementById('budget-cat-inp').value = category;
    document.getElementById('budget-amt-inp').value = '';

    const catName = category === 'overall' ? 'Monthly Overall Budget' : expensesMod.getCategoryById(category).name;
    document.getElementById('budget-modal-title').textContent = `Set Budget for ${catName}`;

    modal.classList.add('active');
  }

  async function saveBudgetFromModal() {
    const cat = document.getElementById('budget-cat-inp').value;
    const amt = document.getElementById('budget-amt-inp').value;

    try {
      await budgetsMod.setBudget(selectedYear, selectedMonth, cat, amt);
      utils.showToast('Budget saved.', 'success');
      document.getElementById('budget-modal').classList.remove('active');
      if (currentView === 'budgets') await renderBudgetsView();
      else if (currentView === 'dashboard') await renderDashboardView();
    } catch (e) {
      utils.showToast(e.message, 'danger');
    }
  }

  async function deleteBudgetAction(id) {
    const confirmed = await utils.confirmDialog('Remove Budget', 'Delete this budget limit?', { isDanger: true });
    if (!confirmed) return;
    await budgetsMod.deleteBudget(id);
    utils.showToast('Budget removed.', 'info');
    await renderBudgetsView();
  }

  // --- CALENDAR DAY DRILLDOWN ---
  async function openCalendarDayModal(dateISO) {
    const all = await expensesMod.getAllExpenses();
    const dayExpenses = all.filter((e) => e.date === dateISO);

    const modal = document.getElementById('calendar-day-modal');
    const titleEl = document.getElementById('calendar-day-title');
    const listEl = document.getElementById('calendar-day-list');
    const addBtn = document.getElementById('calendar-day-add-trigger');

    if (titleEl) titleEl.textContent = `Expenses on ${utils.formatDate(dateISO, 'DD MMMM YYYY')}`;

    if (!dayExpenses.length) {
      listEl.innerHTML = '<div class="empty-state" style="padding: 1.5rem 0;"><p class="empty-state-desc">No transactions on this date.</p></div>';
    } else {
      listEl.innerHTML = dayExpenses.map((e) => {
        const cat = expensesMod.getCategoryById(e.category);
        return `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.65rem 0; border-bottom: 1px solid var(--border-light);">
            <div>
              <div style="font-weight: 600;">${utils.escapeHTML(e.title)}</div>
              <span class="category-pill">${cat.icon} ${cat.name} &middot; ${utils.escapeHTML(e.paymentMethod || 'Cash')}</span>
            </div>
            <span class="tabular-nums" style="font-weight: 700;">${utils.formatINR(e.amount)}</span>
          </div>
        `;
      }).join('');
    }

    if (addBtn) {
      addBtn.onclick = () => {
        modal.classList.remove('active');
        openExpenseDrawer(dateISO);
      };
    }

    modal.classList.add('active');
  }

  // --- DEMO DATA & SETTINGS ---
  async function loadDemoDataAction() {
    const confirmed = await utils.confirmDialog('Load Demo Data', 'This will populate realistic transactions, monthly budget, and sample invoice for previewing.');
    if (!confirmed) return;
    const count = await expensesMod.loadDemoData();
    utils.showToast(`Loaded ${count} sample transactions!`, 'success');
    await navigateTo(currentView);
  }

  async function clearDemoDataAction() {
    const confirmed = await utils.confirmDialog('Clear Demo Data', 'Remove all demo records while keeping your personal expenses?', { isDanger: true });
    if (!confirmed) return;
    const res = await expensesMod.clearDemoData();
    utils.showToast(`Removed ${res.expensesCleared} demo transactions.`, 'info');
    await navigateTo(currentView);
  }

  function saveGeneralSettings() {
    const userName = document.getElementById('settings-user-name').value.trim();
    const theme = document.getElementById('settings-theme-select').value;
    const firstDayOfWeek = parseInt(document.getElementById('settings-first-day').value, 10);

    storage.saveSettings({ userName, theme, firstDayOfWeek });
    settingsMod.applyTheme(theme);
    updateUserBadge(userName);
    utils.showToast('General preferences saved.', 'success');
  }

  function saveBusinessSettings() {
    const businessInfo = {
      name: document.getElementById('settings-biz-name').value.trim(),
      address: document.getElementById('settings-biz-addr').value.trim(),
      email: document.getElementById('settings-biz-email').value.trim(),
      phone: document.getElementById('settings-biz-phone').value.trim(),
      gstNumber: document.getElementById('settings-biz-gst').value.trim()
    };
    const invoiceDefaults = {
      prefix: document.getElementById('settings-inv-pfx').value.trim(),
      defaultTaxRate: parseFloat(document.getElementById('settings-inv-tax').value) || 0,
      defaultPaymentTerms: document.getElementById('settings-inv-terms').value.trim(),
      defaultNotes: document.getElementById('settings-inv-notes').value.trim()
    };

    storage.saveSettings({ businessInfo, invoiceDefaults });
    utils.showToast('Business & invoicing identity saved.', 'success');
  }

  async function addCustomCategoryAction() {
    const name = prompt('Enter custom category name:');
    if (!name) return;
    try {
      await expensesMod.addCustomCategory(name);
      utils.showToast(`Category "${name}" added.`, 'success');
      await renderSettingsCategoryList();
    } catch (e) {
      utils.showToast(e.message, 'danger');
    }
  }

  async function deleteCustomCategoryAction(id) {
    const confirmed = await utils.confirmDialog('Delete Category', 'Delete this custom category?', { isDanger: true });
    if (!confirmed) return;
    try {
      await expensesMod.deleteCustomCategory(id);
      utils.showToast('Category deleted.', 'info');
      await renderSettingsCategoryList();
    } catch (e) {
      utils.showToast(e.message, 'danger');
    }
  }

  async function resetAllDataAction() {
    const input = prompt('WARNING: This permanently removes ALL local expenses, invoices, and budgets on this browser.\nType "DELETE" to confirm:');
    if (input === 'DELETE') {
      await settingsMod.resetAllApplicationData();
      utils.showToast('All local application data wiped.', 'info');
      await navigateTo('dashboard');
    } else {
      utils.showToast('Reset canceled.', 'info');
    }
  }

  async function handleRestoreFile(input) {
    const file = input.files && input.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const valRes = E.validation.validateBackupJSON(reader.result);
        if (!valRes.isValid) {
          utils.showToast(valRes.error, 'danger');
          return;
        }

        const confirmed = await utils.confirmDialog(
          'Restore Backup',
          `Found ${valRes.summary.expenseCount} expenses and ${valRes.summary.invoiceCount} invoices from ${valRes.summary.exportedAt}. Click Confirm to merge this backup data.`,
          { confirmText: 'Merge & Restore' }
        );
        if (!confirmed) return;

        const res = await backupMod.restoreFromBackup(valRes.data, 'merge');
        utils.showToast(`Restored ${res.restoredExpenses} new records (${res.skippedExpenses || 0} duplicates skipped).`, 'success', 5000);
        await navigateTo(currentView);
      } catch (err) {
        utils.showToast('Restore error: ' + err.message, 'danger');
      }
    };
    reader.readAsText(file);
    input.value = '';
  }

  // --- UI HELPERS ---
  function updateUserBadge(name) {
    const clean = (name || '').trim() || 'User';
    const avatar = document.getElementById('user-avatar-badge');
    const label = document.getElementById('user-name-badge');
    if (avatar) avatar.textContent = clean.charAt(0).toUpperCase();
    if (label) label.textContent = clean;
  }

  function toggleMobileSidebar() {
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('mobile-sidebar-overlay');
    if (sidebar) sidebar.classList.toggle('mobile-open');
    if (overlay) overlay.classList.toggle('active');
  }

  function closeMobileSidebar() {
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('mobile-sidebar-overlay');
    if (sidebar) sidebar.classList.remove('mobile-open');
    if (overlay) overlay.classList.remove('active');
  }

  // Self launch on DOMContentLoaded
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', initApp);
  }

  const app = {
    initApp,
    navigateTo
  };

  E.app = app;
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
