/**
 * EXPENSIA - Central Controller, Reactive Router & Real-Time Event Delegator
 * Namespace: window.Expensia.app
 */

(function (E) {
  'use strict';

  const utils = E.utils;
  const db = E.db;
  const storage = E.storage;
  const migration = E.migration;
  const store = E.store;
  const bus = E.bus;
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

  // CSV Import State
  let stagedCsvExpenses = [];

  // --- 1. FAULT-TOLERANT SYNCHRONOUS STARTUP ---
  function initApp() {
    // Synchronous layout & theme setup
    const userSettings = storage ? storage.getSettings() : { theme: 'system', userName: 'User' };
    if (settingsMod) settingsMod.applyTheme(userSettings.theme);
    updateUserBadge(userSettings.userName);

    const yearDisplay = document.getElementById('footer-year');
    if (yearDisplay) yearDisplay.textContent = new Date().getFullYear();

    // Attach global event delegation and keyboard shortcuts
    attachGlobalEventDelegation();
    setupKeyboardShortcuts();
    setupFormsAndInputs();

    // Register service worker safely (HTTP/HTTPS only)
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && window.location && window.location.protocol.startsWith('http')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch(() => {});
      });
    }

    // Asynchronous DB & Store initialization
    initDatabaseAndStore();
  }

  async function initDatabaseAndStore() {
    try {
      if (store) {
        await store.init();

        // Restore persisted UI state
        if (store.state.ui) {
          if (typeof store.state.ui.selectedMonth === 'number') selectedMonth = store.state.ui.selectedMonth;
          if (typeof store.state.ui.selectedYear === 'number') selectedYear = store.state.ui.selectedYear;
          if (store.state.ui.currentView) currentView = store.state.ui.currentView;
          if (store.state.ui.invoiceSubtab) activeInvoiceTab = store.state.ui.invoiceSubtab;
        }

        // Setup reactive event subscriptions
        setupReactiveSubscriptions();
      }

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

      // First-Run Experience check
      checkFirstRunOnboarding();

      // Initial navigation
      await navigateTo(currentView || 'dashboard');
      updateSidebarBadges();
      updateLiveGreeting();
    } catch (err) {
      console.error('[Expensia.app] Startup warning:', err);
      if (utils) utils.showToast('Initialization note: ' + err.message, 'warning', 4000);
      await navigateTo('dashboard');
    }
  }

  // --- 2. REACTIVE EVENT BUS SUBSCRIPTIONS ---
  function setupReactiveSubscriptions() {
    if (!bus) return;

    // When expenses change (add, edit, delete, bulk delete, undo, csv import)
    bus.on('expenses:changed', async () => {
      await refreshActiveView();
      updateSidebarBadges();
    });

    // When budgets change
    bus.on('budgets:changed', async () => {
      if (currentView === 'dashboard' || currentView === 'budgets') {
        await refreshActiveView();
      }
    });

    // When invoices change (creation, payment, deletion)
    bus.on('invoices:changed', async () => {
      if (currentView === 'dashboard' || currentView === 'invoices') {
        await refreshActiveView();
      }
      updateSidebarBadges();
    });

    // When settings change
    bus.on('settings:changed', (e) => {
      if (e && e.settings) {
        updateUserBadge(e.settings.userName);
        updateLiveGreeting();
      }
      if (currentView === 'settings') renderSettingsView();
    });

    // When period changes
    bus.on('period:changed', async (data) => {
      selectedMonth = data.month;
      selectedYear = data.year;
      await refreshActiveView();
    });

    // When day rolls over at midnight or tab focus
    bus.on('day:changed', () => {
      updateLiveGreeting();
      if (currentView === 'calendar') renderCalendarView();
    });

    // Redraw charts on window resize
    window.addEventListener('resize', utils ? utils.debounce(() => {
      if (currentView === 'dashboard') renderDashboardCharts();
    }, 200) : () => {});
  }

  async function refreshActiveView() {
    switch (currentView) {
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
  }

  // --- 3. FIRST-RUN ONBOARDING & CSV IMPORT ---
  function checkFirstRunOnboarding() {
    if (typeof localStorage === 'undefined') return;
    const onboarded = localStorage.getItem('expensia_onboarded');
    const hasExpenses = store && store.state && store.state.expenses && store.state.expenses.length > 0;

    if (!onboarded && !hasExpenses) {
      openOnboardingModal();
    }
  }

  function openOnboardingModal() {
    const modal = document.getElementById('modal-onboarding');
    if (modal) modal.classList.add('active');
  }

  function openCsvImportModal() {
    stagedCsvExpenses = [];
    const input = document.getElementById('csv-file-input');
    if (input) input.value = '';
    const previewContainer = document.getElementById('csv-preview-container');
    if (previewContainer) previewContainer.style.display = 'none';
    const importBtn = document.getElementById('csv-do-import-btn');
    if (importBtn) importBtn.disabled = true;

    const modal = document.getElementById('modal-csv-import');
    if (modal) modal.classList.add('active');
  }

  function setupCsvDropzone() {
    const dropzone = document.getElementById('csv-upload-dropzone');
    const fileInput = document.getElementById('csv-file-input');
    if (!dropzone || !fileInput) return;

    dropzone.addEventListener('click', () => fileInput.click());

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.style.borderColor = 'var(--primary-500)';
      dropzone.style.background = 'var(--primary-50)';
    });

    dropzone.addEventListener('dragleave', () => {
      dropzone.style.borderColor = 'var(--border-subtle)';
      dropzone.style.background = 'var(--bg-surface)';
    });

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.style.borderColor = 'var(--border-subtle)';
      dropzone.style.background = 'var(--bg-surface)';
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleCsvFile(e.dataTransfer.files[0]);
      }
    });

    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        handleCsvFile(e.target.files[0]);
      }
    });

    const doImportBtn = document.getElementById('csv-do-import-btn');
    if (doImportBtn) {
      doImportBtn.addEventListener('click', async () => {
        if (!stagedCsvExpenses.length) return;
        try {
          doImportBtn.disabled = true;
          doImportBtn.textContent = 'Importing...';
          const res = await store.importCSV(stagedCsvExpenses);
          document.getElementById('modal-csv-import').classList.remove('active');
          if (utils) utils.showToast(`Successfully imported ${res.importedCount} expenses!`, 'success');
        } catch (err) {
          if (utils) utils.showToast('Import failed: ' + err.message, 'danger');
        } finally {
          doImportBtn.disabled = false;
          doImportBtn.textContent = 'Import Valid Rows';
        }
      });
    }
  }

  function handleCsvFile(file) {
    if (!file || !file.name.toLowerCase().endsWith('.csv')) {
      if (utils) utils.showToast('Please upload a valid .csv file.', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      parseAndPreviewCsv(text);
    };
    reader.onerror = () => {
      if (utils) utils.showToast('Could not read the CSV file.', 'danger');
    };
    reader.readAsText(file);
  }

  function parseAndPreviewCsv(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      if (utils) utils.showToast('CSV file is empty or missing data rows.', 'warning');
      return;
    }

    // Split CSV line handling quotes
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

    // Map column indices
    let dateIdx = headers.findIndex((h) => h.includes('date'));
    let titleIdx = headers.findIndex((h) => h.includes('title') || h.includes('name') || h.includes('item'));
    if (titleIdx === -1) titleIdx = headers.findIndex((h) => h.includes('desc'));
    let amountIdx = headers.findIndex((h) => h.includes('amount') || h.includes('cost') || h.includes('price') || h.includes('inr'));
    let catIdx = headers.findIndex((h) => h.includes('cat'));
    let methodIdx = headers.findIndex((h) => h.includes('method') || h.includes('pay') || h.includes('mode'));

    // Fallbacks if header names differ
    if (dateIdx === -1) dateIdx = 0;
    if (titleIdx === -1) titleIdx = 1;
    if (amountIdx === -1) amountIdx = 2;

    stagedCsvExpenses = [];
    const validRows = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      if (cols.length < 2) continue;

      const rawAmount = cols[amountIdx] || '';
      const numAmount = parseFloat(rawAmount.replace(/[^0-9.-]+/g, '')) || 0;
      if (numAmount <= 0) continue;

      let rawDate = cols[dateIdx] || '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
        rawDate = utils ? utils.getTodayISO() : new Date().toISOString().split('T')[0];
      }

      const title = cols[titleIdx] || 'Expense Item';
      const category = (cols[catIdx] || 'other').toLowerCase();
      const paymentMethod = cols[methodIdx] || 'Other';

      const rowObj = {
        date: rawDate,
        title,
        amount: numAmount,
        category,
        paymentMethod,
        description: cols[titleIdx] || ''
      };

      stagedCsvExpenses.push(rowObj);
      validRows.push(rowObj);
    }

    const previewContainer = document.getElementById('csv-preview-container');
    const tbody = document.getElementById('csv-preview-tbody');
    const countBadge = document.getElementById('csv-valid-count');
    const doImportBtn = document.getElementById('csv-do-import-btn');

    if (!validRows.length) {
      if (utils) utils.showToast('No valid expense rows could be parsed. Check column formats.', 'warning');
      return;
    }

    if (previewContainer && tbody) {
      previewContainer.style.display = 'block';
      tbody.innerHTML = validRows.slice(0, 50).map((r) => `
        <tr>
          <td>${r.date}</td>
          <td style="font-weight: 500;">${utils ? utils.escapeHTML(r.title) : r.title}</td>
          <td><span class="badge badge-neutral">${r.category}</span></td>
          <td class="text-right tabular-nums" style="font-weight: 700;">${utils ? utils.formatINR(r.amount) : '₹' + r.amount}</td>
          <td>${r.paymentMethod}</td>
        </tr>
      `).join('');

      if (countBadge) countBadge.textContent = `${validRows.length} valid rows found`;
      if (doImportBtn) {
        doImportBtn.disabled = false;
        doImportBtn.textContent = `Import ${validRows.length} Expenses`;
      }
    }
  }

  // --- 4. GLOBAL EVENT DELEGATION (NO INLINE ONCLICK) ---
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
            if (bus) bus.emit('theme:changed', { theme: next });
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

        case 'clear-expense-filters':
          clearExpenseFiltersAction();
          break;

        case 'open-csv-import':
          openCsvImportModal();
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
          if (calendarMod) {
            calendarMod.prevMonth();
            selectedMonth = calendarMod.getMonthInfo().month;
            selectedYear = calendarMod.getMonthInfo().year;
            await renderCalendarView();
          }
          break;

        case 'calendar-next':
          if (calendarMod) {
            calendarMod.nextMonth();
            selectedMonth = calendarMod.getMonthInfo().month;
            selectedYear = calendarMod.getMonthInfo().year;
            await renderCalendarView();
          }
          break;

        case 'calendar-today':
          if (calendarMod) {
            calendarMod.goToToday();
            selectedMonth = calendarMod.getMonthInfo().month;
            selectedYear = calendarMod.getMonthInfo().year;
            await renderCalendarView();
          }
          break;

        case 'calendar-day-drilldown':
          if (param) await openCalendarDayModal(param);
          break;

        case 'export-expenses-csv':
          if (reportsMod && store) {
            reportsMod.exportExpensesToCSV(store.state.expenses);
            if (utils) utils.showToast('Exported expenses to CSV.', 'success');
          }
          break;

        case 'export-invoices-csv':
          if (reportsMod && store) {
            reportsMod.exportInvoicesToCSV(store.state.invoices);
            if (utils) utils.showToast('Exported invoices to CSV.', 'success');
          }
          break;

        case 'export-expenses-excel':
          if (reportsMod && store) {
            reportsMod.exportExpensesToExcel(store.state.expenses);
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
          updateLiveInvoicePreview();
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
              updateLiveInvoicePreview();
            }
          }
          break;

        case 'generate-statement':
          await generateStatementAction();
          break;

        case 'load-demo-data':
          await loadDemoDataAction();
          break;

        case 'clear-demo-data':
          await clearDemoDataAction();
          break;
      }
    });
  }

  // --- 5. FORMS, LIVE PREVIEW & INPUT CONTROLLERS ---
  function setupFormsAndInputs() {
    // First-Run Onboarding Form
    const onboardForm = document.getElementById('onboarding-form');
    if (onboardForm) {
      onboardForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = (document.getElementById('onboard-user-name').value || '').trim() || 'User';
        const budgetVal = parseFloat(document.getElementById('onboard-monthly-budget').value) || 0;
        const pfx = (document.getElementById('onboard-invoice-prefix').value || 'EXP-').trim();

        if (store) {
          await store.updateSettings({ userName: name, invoicePrefix: pfx });
          if (budgetVal > 0) {
            await store.setBudget('overall', budgetVal);
          }
        }

        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('expensia_onboarded', 'true');
        }

        document.getElementById('modal-onboarding').classList.remove('active');
        if (utils) utils.showToast(`Welcome to Expensia, ${name}!`, 'success', 4000);
        await navigateTo('dashboard');
      });
    }

    // CSV Dropzone
    setupCsvDropzone();

    // Expense Form Submission (Drawer)
    const expenseForm = document.getElementById('expense-drawer-form');
    if (expenseForm) {
      expenseForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveExpenseFromDrawer();
      });
    }

    // Customer Invoice Form Submission & Live Input Preview
    const invoiceForm = document.getElementById('invoice-editor-form');
    if (invoiceForm) {
      invoiceForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveInvoiceFromModal();
      });

      invoiceForm.addEventListener('input', () => {
        recalcInvoiceEditorTotals();
        updateLiveInvoicePreview();
      });
    }

    // Budget Form
    const budgetForm = document.getElementById('budget-modal-form');
    if (budgetForm) {
      budgetForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveBudgetFromModal();
      });
    }

    // Payment Form
    const paymentForm = document.getElementById('record-payment-form');
    if (paymentForm) {
      paymentForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await savePaymentFromModal();
      });
    }

    // Settings Forms
    const generalSettingsForm = document.getElementById('general-settings-form');
    if (generalSettingsForm) {
      generalSettingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveGeneralSettings();
      });
    }

    const bizSettingsForm = document.getElementById('business-settings-form');
    if (bizSettingsForm) {
      bizSettingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveBusinessSettings();
      });
    }

    // Expense Search & Filters
    const expSearch = document.getElementById('filter-search-input');
    if (expSearch && utils) {
      expSearch.addEventListener('input', utils.debounce(async (e) => {
        if (store) {
          store.setUIState({ filters: { search: e.target.value } });
          await renderExpensesList();
        }
      }, 250));
    }

    const expCatFilter = document.getElementById('filter-cat-select');
    if (expCatFilter) {
      expCatFilter.addEventListener('change', async (e) => {
        if (store) {
          store.setUIState({ filters: { category: e.target.value } });
          await renderExpensesList();
        }
      });
    }

    const expPayFilter = document.getElementById('filter-pay-select');
    if (expPayFilter) {
      expPayFilter.addEventListener('change', async (e) => {
        if (store) {
          store.setUIState({ filters: { paymentMethod: e.target.value } });
          await renderExpensesList();
        }
      });
    }

    const expSortFilter = document.getElementById('filter-sort-select');
    if (expSortFilter) {
      expSortFilter.addEventListener('change', async (e) => {
        if (store) {
          store.setUIState({ filters: { sortBy: e.target.value } });
          await renderExpensesList();
        }
      });
    }

    // Dashboard Month & Year Selectors
    const dashMonthSelect = document.getElementById('dashboard-month-select');
    const dashYearSelect = document.getElementById('dashboard-year-select');
    if (dashMonthSelect) {
      dashMonthSelect.addEventListener('change', async () => {
        selectedMonth = parseInt(dashMonthSelect.value, 10);
        if (store) store.setUIState({ selectedMonth });
        await renderDashboardView();
      });
    }
    if (dashYearSelect) {
      dashYearSelect.addEventListener('change', async () => {
        selectedYear = parseInt(dashYearSelect.value, 10);
        if (store) store.setUIState({ selectedYear });
        await renderDashboardView();
      });
    }

    // Analytics Period Selector
    const analyticsPeriodSelect = document.getElementById('analytics-period-select');
    if (analyticsPeriodSelect) {
      analyticsPeriodSelect.addEventListener('change', async () => {
        await renderAnalyticsView();
      });
    }

    // Global Search trigger shortcut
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
  }

  // --- 6. KEYBOARD SHORTCUTS ---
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

  // --- 7. ROUTER & VIEW NAVIGATION ---
  async function navigateTo(viewId) {
    currentView = viewId;
    if (store) store.setUIState({ currentView: viewId });

    // Update active nav links
    document.querySelectorAll('.nav-link').forEach((link) => {
      link.classList.toggle('active', link.getAttribute('data-param') === viewId);
    });

    // Update view containers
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
      history: 'Activity Audit Trail',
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

  // --- 8. DASHBOARD VIEW CONTROLLER ---
  async function renderDashboardView() {
    if (!utils || !store) return;

    // Populate selectors if needed
    const mSel = document.getElementById('dashboard-month-select');
    const ySel = document.getElementById('dashboard-year-select');
    if (mSel && !mSel.dataset.init) {
      mSel.innerHTML = utils.MONTH_NAMES.map((m, i) => `<option value="${i}" ${i === selectedMonth ? 'selected' : ''}>${m}</option>`).join('');
      mSel.dataset.init = '1';
    } else if (mSel) {
      mSel.value = selectedMonth;
    }

    if (ySel && !ySel.dataset.init) {
      const curY = new Date().getFullYear();
      ySel.innerHTML = [curY - 1, curY, curY + 1].map((y) => `<option value="${y}" ${y === selectedYear ? 'selected' : ''}>${y}</option>`).join('');
      ySel.dataset.init = '1';
    } else if (ySel) {
      ySel.value = selectedYear;
    }

    // Derived Selectors
    const totals = store.selectors.getExpenseTotals(selectedYear, selectedMonth);
    const budgetSummary = store.selectors.getBudgetSummary(selectedYear, selectedMonth);
    const categoryBreakdown = store.selectors.getCategoryBreakdown(selectedYear, selectedMonth);

    // Row 1: Live Greeting & Date
    updateLiveGreeting();

    // Row 2: Metric Cards
    const totalMonthEl = document.getElementById('dash-stat-total');
    if (totalMonthEl) totalMonthEl.textContent = totals.totalFormatted;

    const momEl = document.getElementById('dash-stat-mom');
    if (momEl) {
      let pillClass = 'neutral';
      if (totals.momDirection === 'down') pillClass = 'down-good';
      else if (totals.momDirection === 'up') pillClass = 'up-bad';
      momEl.innerHTML = `<span class="metric-pill ${pillClass}">${totals.momText}</span>`;
    }

    const txCountEl = document.getElementById('dash-stat-tx-count');
    if (txCountEl) txCountEl.textContent = totals.txCount;

    const dailyAvgEl = document.getElementById('dash-stat-daily-avg');
    if (dailyAvgEl) dailyAvgEl.textContent = totals.dailyAvgFormatted;

    const budgetLeftEl = document.getElementById('dash-stat-budget-left');
    const budgetSubEl = document.getElementById('dash-stat-budget-sub');
    if (budgetLeftEl && budgetSubEl) {
      if (budgetSummary.hasBudget) {
        budgetLeftEl.textContent = (budgetSummary.remainingPaise >= 0 ? '' : '-') + budgetSummary.remainingFormatted;
        let pillClass = 'down-good';
        if (budgetSummary.status === 'exceeded') pillClass = 'up-bad';
        else if (budgetSummary.status === 'warning') pillClass = 'neutral';
        budgetSubEl.innerHTML = `<span class="metric-pill ${pillClass}">${budgetSummary.percentage}% of budget used</span>`;
      } else {
        budgetLeftEl.textContent = '—';
        budgetSubEl.innerHTML = '<span class="metric-pill neutral">No monthly budget set</span>';
      }
    }

    // Row 3 & 4: Charts
    renderDashboardCharts();

    // Row 4: Top Categories Ranked Bars
    const topBarsEl = document.getElementById('dash-top-cat-bars');
    if (topBarsEl) {
      if (categoryBreakdown.items.length === 0) {
        topBarsEl.innerHTML = '<div style="color: var(--text-muted); font-size: 0.85rem; padding: 1.5rem 0; text-align: center;">No category spending recorded for this month.</div>';
      } else {
        topBarsEl.innerHTML = categoryBreakdown.items.slice(0, 5).map((c) => `
          <div class="cat-ranked-item">
            <div class="cat-ranked-header">
              <span class="cat-ranked-name">
                <span class="cat-dot" style="background-color: ${c.color};"></span>
                <span>${utils.escapeHTML(c.name)}</span>
              </span>
              <span class="cat-ranked-val tabular-nums">${c.amountFormatted} (${c.percentage}%)</span>
            </div>
            <div class="cat-ranked-track">
              <div class="cat-ranked-bar" style="width: ${c.percentage}%; background-color: ${c.color};"></div>
            </div>
          </div>
        `).join('');
      }
    }

    // Row 5: Recent Transactions Table
    const recentEl = document.getElementById('dash-recent-list');
    if (recentEl) {
      const recentList = store.selectors.getRecentTransactions(8);
      if (recentList.length === 0) {
        recentEl.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 2rem;">No transactions recorded. Click "+ Add Expense" to log your first transaction.</td></tr>';
      } else {
        recentEl.innerHTML = recentList.map((tx) => {
          const cat = store.state.categories.find((c) => c.id === tx.category) || { name: 'Other', color: '#64748B', iconName: 'other' };
          const iconHtml = utils.getSvgIcon(cat.iconName || 'other', 18);
          return `
            <tr>
              <td style="width: 44px;">
                <div style="width: 34px; height: 34px; border-radius: var(--radius-sm); background: var(--bg-surface); display: flex; align-items: center; justify-content: center; color: ${cat.color};">
                  ${iconHtml}
                </div>
              </td>
              <td>
                <div class="recent-tx-title">${utils.escapeHTML(tx.title)}</div>
                <div class="recent-tx-meta">${utils.formatDate(tx.date, 'DD MMM YYYY')} &bull; ${utils.escapeHTML(tx.paymentMethod || 'Other')}</div>
              </td>
              <td>
                <span class="badge" style="background: ${cat.color}15; color: ${cat.color}; font-size: 0.75rem;">${utils.escapeHTML(cat.name)}</span>
              </td>
              <td class="text-right tabular-nums" style="font-weight: 700; font-size: 0.95rem;">
                ${utils.formatINR(tx.amount)}
              </td>
              <td style="width: 40px; text-align: right;">
                <button class="btn btn-ghost btn-sm" data-action="view-expense" data-param="${tx.id}" title="View details">
                  ${utils.getSvgIcon('eye', 14)}
                </button>
              </td>
            </tr>
          `;
        }).join('');
      }
    }
  }

  function renderDashboardCharts() {
    if (!chartsMod || !store) return;

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    // 1. Spending Trend Area Chart
    const trendCanvas = document.getElementById('dash-trend-canvas');
    if (trendCanvas) {
      const trendPoints = store.selectors.getSpendingTrend(selectedYear, selectedMonth);
      const labels = trendPoints.map((p) => String(p.day));
      const data = trendPoints.map((p) => p.cumulative);
      chartsMod.renderTrendChart(trendCanvas, labels, data, {
        isDark,
        emptyMessage: 'No expenses recorded for this month'
      });
    }

    // 2. Category Donut Chart
    const donutCanvas = document.getElementById('dash-donut-canvas');
    if (donutCanvas) {
      const catData = store.selectors.getCategoryBreakdown(selectedYear, selectedMonth);
      const labels = catData.items.map((c) => c.name);
      const values = catData.items.map((c) => c.amountPaise / 100);
      const colors = catData.items.map((c) => c.color);
      chartsMod.renderDonutChart(donutCanvas, labels, values, colors, {
        isDark,
        emptyMessage: 'No expenses to display'
      });
    }

    // 3. Budget vs Actual Bar Chart
    const budgetCanvas = document.getElementById('dash-budget-canvas');
    if (budgetCanvas && chartsMod.renderBarChart) {
      const budgetSummary = store.selectors.getBudgetSummary(selectedYear, selectedMonth);
      const bLabels = [];
      const bBudget = [];
      const bActual = [];

      if (budgetSummary.hasBudget) {
        bLabels.push('Overall');
        bBudget.push(budgetSummary.budgetPaise / 100);
        bActual.push(budgetSummary.spentPaise / 100);
      }

      budgetSummary.categoryBudgets.slice(0, 4).forEach((cb) => {
        const cat = store.state.categories.find((c) => c.id === cb.category);
        bLabels.push(cat ? cat.name : cb.category);
        bBudget.push(cb.amountPaise / 100);
        bActual.push(cb.spentPaise / 100);
      });

      if (bLabels.length > 0) {
        chartsMod.renderBarChart(budgetCanvas, bLabels, [
          { label: 'Budget', data: bBudget, color: '#6366F1' },
          { label: 'Spent', data: bActual, color: '#10B981' }
        ], { isDark });
      } else {
        chartsMod.renderBarChart(budgetCanvas, [], [], {
          emptyMessage: 'Set budgets to view comparison',
          isDark
        });
      }
    }
  }

  function updateLiveGreeting() {
    if (!store || !store.selectors) return;
    const greetingObj = store.selectors.getLiveGreeting(store.state.settings ? store.state.settings.userName : '');

    const heading = document.getElementById('dash-greeting-heading');
    if (heading) heading.textContent = greetingObj.greeting;

    const dateSub = document.getElementById('dash-live-date');
    if (dateSub) dateSub.textContent = `${greetingObj.todayDateString} • Real-Time Financial Overview`;
  }

  // --- 9. EXPENSES VIEW CONTROLLER ---
  async function renderExpensesList() {
    if (!store || !utils) return;

    // Populate category filter options if needed
    const catSelect = document.getElementById('filter-cat-select');
    if (catSelect && !catSelect.dataset.init) {
      catSelect.innerHTML = '<option value="">All Categories</option>' +
        store.state.categories.map((c) => `<option value="${c.id}">${utils.escapeHTML(c.name)}</option>`).join('');
      catSelect.dataset.init = '1';
    }

    const filteredExpenses = store.selectors.getExpenses();
    const countPill = document.getElementById('expenses-count-pill');
    if (countPill) countPill.textContent = `${filteredExpenses.length} expense${filteredExpenses.length === 1 ? '' : 's'}`;

    const tbody = document.getElementById('expenses-table-tbody');
    const tableCard = document.getElementById('expenses-table-card');
    const emptyState = document.getElementById('expenses-empty-state');
    const selectAllCheck = document.getElementById('expense-select-all');

    if (selectAllCheck) selectAllCheck.checked = false;
    updateBulkActionBar();

    if (!tbody) return;

    if (filteredExpenses.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) emptyState.style.display = 'block';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    tbody.innerHTML = filteredExpenses.map((e) => {
      const cat = store.state.categories.find((c) => c.id === e.category) || { name: 'Other', color: '#64748B', iconName: 'other' };
      const iconHtml = utils.getSvgIcon(cat.iconName || 'other', 15);
      return `
        <tr data-id="${e.id}">
          <td style="text-align: center;">
            <input type="checkbox" class="expense-row-check form-checkbox" data-id="${e.id}" aria-label="Select row"/>
          </td>
          <td class="tabular-nums" style="white-space: nowrap; color: var(--text-muted); font-size: 0.85rem;">
            ${utils.formatDate(e.date, 'DD MMM YYYY')}
          </td>
          <td>
            <div style="font-weight: 600; color: var(--text-main); font-size: 0.9rem;">${utils.escapeHTML(e.title)}</div>
            <div style="display: flex; gap: 0.4rem; align-items: center; margin-top: 3px;">
              <span class="badge" style="background: ${cat.color}15; color: ${cat.color}; font-size: 0.72rem;">
                ${iconHtml} ${utils.escapeHTML(cat.name)}
              </span>
              ${e.receiptAttachment ? `<span class="badge badge-info" style="font-size: 0.68rem;">Receipt</span>` : ''}
              ${e.referenceNumber ? `<span style="font-size: 0.72rem; color: var(--text-subtle);">#${utils.escapeHTML(e.referenceNumber)}</span>` : ''}
            </div>
          </td>
          <td style="font-size: 0.85rem; color: var(--text-muted);">${utils.escapeHTML(e.paymentMethod || 'Other')}</td>
          <td>
            ${e.reimbursable ? `<span class="badge badge-warning" style="font-size: 0.72rem;">Reimbursable</span>` : `<span style="font-size: 0.78rem; color: var(--text-subtle);">No</span>`}
          </td>
          <td class="text-right tabular-nums" style="font-weight: 700; font-size: 0.95rem; color: var(--text-main);">
            ${utils.formatINR(e.amount)}
          </td>
          <td class="text-right" style="white-space: nowrap;">
            <button class="btn btn-ghost btn-sm" data-action="view-expense" data-param="${e.id}" title="View Details">
              ${utils.getSvgIcon('eye', 14)}
            </button>
            <button class="btn btn-ghost btn-sm" data-action="edit-expense" data-param="${e.id}" title="Edit Expense">
              ${utils.getSvgIcon('edit', 14)}
            </button>
            <button class="btn btn-ghost btn-sm" data-action="duplicate-expense" data-param="${e.id}" title="Duplicate">
              ${utils.getSvgIcon('copy', 14)}
            </button>
            <button class="btn btn-ghost btn-sm" data-action="delete-expense" data-param="${e.id}" title="Delete" style="color: var(--danger-500);">
              ${utils.getSvgIcon('trash', 14)}
            </button>
          </td>
        </tr>
      `;
    }).join('');

    // Attach row check change listeners
    tbody.querySelectorAll('.expense-row-check').forEach((chk) => {
      chk.addEventListener('change', updateBulkActionBar);
    });

    if (selectAllCheck) {
      selectAllCheck.onclick = (ev) => {
        tbody.querySelectorAll('.expense-row-check').forEach((chk) => {
          chk.checked = ev.target.checked;
        });
        updateBulkActionBar();
      };
    }
  }

  function updateBulkActionBar() {
    const checked = document.querySelectorAll('.expense-row-check:checked');
    const bulkBar = document.getElementById('expenses-bulk-bar');
    const countLabel = document.getElementById('bulk-selected-count');
    if (!bulkBar) return;

    if (checked.length > 0) {
      bulkBar.style.display = 'flex';
      if (countLabel) countLabel.textContent = `${checked.length} item${checked.length === 1 ? '' : 's'} selected`;
    } else {
      bulkBar.style.display = 'none';
    }
  }

  function clearExpenseFiltersAction() {
    const s = document.getElementById('filter-search-input');
    const c = document.getElementById('filter-cat-select');
    const p = document.getElementById('filter-pay-select');
    const o = document.getElementById('filter-sort-select');

    if (s) s.value = '';
    if (c) c.value = '';
    if (p) p.value = '';
    if (o) o.value = 'date-desc';

    if (store) {
      store.setUIState({
        filters: { search: '', category: '', paymentMethod: '', dateFrom: '', dateTo: '', minAmount: '', maxAmount: '', sortBy: 'date-desc' }
      });
    }
    renderExpensesList();
  }

  // --- 10. INVOICES & STATEMENTS VIEW CONTROLLER ---
  async function renderInvoicesView() {
    if (activeInvoiceTab === 'customer') {
      await renderCustomerInvoicesList();
    } else {
      await renderMonthlyStatementSection();
    }
  }

  function switchInvoiceSubtab(tab) {
    activeInvoiceTab = tab;
    if (store) store.setUIState({ invoiceSubtab: tab });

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
    if (!store || !utils) return;

    const allInvoices = store.state.invoices.filter((i) => i.type === 'customer');
    const tbody = document.getElementById('invoices-table-tbody');
    const emptyState = document.getElementById('invoices-empty-state');
    if (!tbody) return;

    if (allInvoices.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) emptyState.style.display = 'block';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    const today = new Date().toISOString().split('T')[0];

    tbody.innerHTML = allInvoices.map((inv) => {
      const isOverdue = inv.status !== 'paid' && inv.status !== 'cancelled' && inv.dueDate && inv.dueDate < today;
      const statusBadge = isOverdue
        ? `<span class="badge badge-danger">Overdue</span>`
        : (inv.status === 'paid'
            ? `<span class="badge badge-success">Paid</span>`
            : (inv.status === 'partially_paid'
                ? `<span class="badge badge-warning">Partially Paid</span>`
                : `<span class="badge badge-neutral">${inv.status || 'Draft'}</span>`));

      return `
        <tr>
          <td style="font-weight: 700; color: var(--text-main); font-family: var(--font-mono);">
            ${utils.escapeHTML(inv.invoiceNumber)}
          </td>
          <td>
            <div style="font-weight: 600;">${utils.escapeHTML(inv.customerName || '—')}</div>
            ${inv.customerEmail ? `<div style="font-size: 0.75rem; color: var(--text-muted);">${utils.escapeHTML(inv.customerEmail)}</div>` : ''}
          </td>
          <td class="tabular-nums" style="font-size: 0.85rem; color: var(--text-muted);">${utils.formatDate(inv.issueDate, 'DD MMM YYYY')}</td>
          <td class="tabular-nums" style="font-size: 0.85rem; color: ${isOverdue ? 'var(--danger-500); font-weight: 700;' : 'var(--text-muted);'}">
            ${utils.formatDate(inv.dueDate, 'DD MMM YYYY')}
          </td>
          <td>${statusBadge}</td>
          <td class="text-right tabular-nums" style="font-weight: 700;">${utils.formatINR(inv.grandTotal)}</td>
          <td class="text-right tabular-nums" style="font-weight: 700; color: ${(inv.balanceDue || 0) > 0 ? 'var(--danger-500)' : 'var(--success-500)'};">
            ${utils.formatINR(inv.balanceDue || 0)}
          </td>
          <td class="text-right" style="white-space: nowrap;">
            <button class="btn btn-ghost btn-sm" data-action="preview-invoice" data-param="${inv.id}" title="View & Print A4 Sheet">
              ${utils.getSvgIcon('eye', 14)}
            </button>
            ${inv.status !== 'paid' ? `
              <button class="btn btn-ghost btn-sm" data-action="record-payment" data-param="${inv.id}" title="Record Payment">
                ${utils.getSvgIcon('rupee', 14)}
              </button>
            ` : ''}
            <button class="btn btn-ghost btn-sm" data-action="duplicate-invoice" data-param="${inv.id}" title="Duplicate">
              ${utils.getSvgIcon('copy', 14)}
            </button>
            <button class="btn btn-ghost btn-sm" data-action="delete-invoice" data-param="${inv.id}" title="Delete" style="color: var(--danger-500);">
              ${utils.getSvgIcon('trash', 14)}
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  async function renderMonthlyStatementSection() {
    const mSel = document.getElementById('stm-month-sel');
    const ySel = document.getElementById('stm-year-sel');
    const nameInp = document.getElementById('stm-prep-name');
    const settings = store ? store.state.settings : {};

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
    if (!mSel || !ySel || !box || !store) return;

    const m = parseInt(mSel.value, 10);
    const y = parseInt(ySel.value, 10);
    const monthExpenses = store.selectors.getExpensesForMonth(y, m);

    if (monthExpenses.length === 0) {
      box.innerHTML = '<div style="color: var(--text-muted); font-size: 0.88rem; padding: 1.5rem; background: var(--bg-surface); border-radius: var(--radius-sm); text-align: center;">No expenses recorded for this month to generate a statement.</div>';
      return;
    }

    box.innerHTML = `
      <div style="font-size: 0.82rem; font-weight: 600; margin-bottom: 0.5rem; display: flex; justify-content: space-between; align-items: center;">
        <span>Select expenses to include in statement (${monthExpenses.length} found):</span>
        <button type="button" class="btn btn-ghost btn-sm" id="stm-select-all-trigger">Select All</button>
      </div>
      <div class="table-responsive" style="max-height: 250px; overflow-y: auto; border: 1px solid var(--border-light); border-radius: var(--radius-sm);">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 40px; text-align: center;"><input type="checkbox" id="stm-all-check" checked class="form-checkbox"/></th>
              <th>Date</th>
              <th>Title</th>
              <th>Category</th>
              <th class="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${monthExpenses.map((e) => {
              const cat = store.state.categories.find((c) => c.id === e.category) || { name: 'Other' };
              return `
                <tr>
                  <td style="text-align: center;"><input type="checkbox" class="stm-row-check form-checkbox" data-id="${e.id}" checked/></td>
                  <td class="tabular-nums" style="font-size: 0.85rem;">${utils.formatDate(e.date, 'DD MMM YYYY')}</td>
                  <td style="font-weight: 500;">${utils.escapeHTML(e.title)}</td>
                  <td><span class="badge badge-neutral">${utils.escapeHTML(cat.name)}</span></td>
                  <td class="text-right tabular-nums" style="font-weight: 700;">${utils.formatINR(e.amount)}</td>
                </tr>
              `;
            }).join('')}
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

  // --- 11. BUDGETS VIEW CONTROLLER ---
  async function renderBudgetsView() {
    if (!store || !utils) return;

    const titleEl = document.getElementById('budgets-period-title');
    if (titleEl) {
      titleEl.textContent = `Monthly Budget Planner — ${utils.getMonthName(selectedMonth)} ${selectedYear}`;
    }

    const budgetSummary = store.selectors.getBudgetSummary(selectedYear, selectedMonth);
    const heroCard = document.getElementById('budget-overall-hero-card');
    if (heroCard) {
      if (budgetSummary.hasBudget) {
        let barColor = 'var(--primary-500)';
        if (budgetSummary.status === 'exceeded') barColor = 'var(--danger-500)';
        else if (budgetSummary.status === 'warning') barColor = 'var(--warning-500)';

        heroCard.innerHTML = `
          <div class="card" style="border-left: 4px solid ${barColor};">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.75rem; flex-wrap: wrap; gap: 0.5rem;">
              <div>
                <span style="font-size: 0.75rem; text-transform: uppercase; font-weight: 700; color: var(--text-muted);">Overall Monthly Budget</span>
                <div style="font-size: 1.8rem; font-weight: 800; color: var(--text-main);" class="tabular-nums">${budgetSummary.budgetFormatted}</div>
              </div>
              <div style="text-align: right;">
                <span class="badge ${budgetSummary.status === 'exceeded' ? 'badge-danger' : (budgetSummary.status === 'warning' ? 'badge-warning' : 'badge-success')}">
                  ${budgetSummary.percentage}% Utilized
                </span>
                <div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 4px;">
                  Remaining: <strong class="tabular-nums" style="color: ${budgetSummary.remainingPaise >= 0 ? 'var(--text-main)' : 'var(--danger-500)'};">${budgetSummary.remainingPaise >= 0 ? budgetSummary.remainingFormatted : '-' + budgetSummary.remainingFormatted}</strong>
                </div>
              </div>
            </div>
            <div style="height: 10px; background: var(--bg-surface); border-radius: var(--radius-full); overflow: hidden;">
              <div style="height: 100%; width: ${Math.min(100, budgetSummary.percentage)}%; background: ${barColor}; transition: width 0.4s ease;"></div>
            </div>
            <div style="display: flex; justify-content: space-between; margin-top: 0.75rem;">
              <span style="font-size: 0.8rem; color: var(--text-muted);">Spent: <strong>${budgetSummary.spentFormatted}</strong></span>
              <button class="btn btn-ghost btn-sm" data-action="open-set-budget" data-param="overall">Edit Budget</button>
            </div>
          </div>
        `;
      } else {
        heroCard.innerHTML = `
          <div class="card" style="text-align: center; padding: 2rem;">
            <h4 style="font-size: 1.1rem; font-weight: 700; margin-bottom: 0.25rem;">No Overall Budget Set</h4>
            <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 1rem;">Set a monthly limit to monitor overall spending pace and threshold alerts.</p>
            <button class="btn btn-primary btn-sm" data-action="open-set-budget" data-param="overall">🎯 Set Overall Budget</button>
          </div>
        `;
      }
    }

    const grid = document.getElementById('category-budgets-grid');
    if (!grid) return;

    grid.innerHTML = store.state.categories.map((cat) => {
      const cb = budgetSummary.categoryBudgets.find((b) => b.category === cat.id);
      const iconHtml = utils.getSvgIcon(cat.iconName || 'other', 18);
      if (cb) {
        let barColor = 'var(--primary-500)';
        if (cb.status === 'exceeded') barColor = 'var(--danger-500)';
        else if (cb.status === 'warning') barColor = 'var(--warning-500)';

        return `
          <div class="card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
              <span style="font-weight: 700; display: flex; align-items: center; gap: 0.5rem; color: var(--text-main);">
                <span style="color: ${cat.color};">${iconHtml}</span> ${utils.escapeHTML(cat.name)}
              </span>
              <span class="badge ${cb.status === 'exceeded' ? 'badge-danger' : (cb.status === 'warning' ? 'badge-warning' : 'badge-neutral')}">${cb.percentage}%</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 0.82rem; color: var(--text-muted); margin-bottom: 0.4rem;">
              <span>Spent: <strong class="tabular-nums" style="color: var(--text-main);">${cb.spentFormatted}</strong></span>
              <span>Limit: <strong class="tabular-nums">${cb.budgetFormatted}</strong></span>
            </div>
            <div style="height: 6px; background: var(--bg-surface); border-radius: var(--radius-full); overflow: hidden; margin-bottom: 0.75rem;">
              <div style="height: 100%; width: ${Math.min(100, cb.percentage)}%; background: ${barColor};"></div>
            </div>
            <div style="display: flex; justify-content: flex-end; gap: 0.5rem;">
              <button class="btn btn-ghost btn-sm" data-action="open-set-budget" data-param="${cat.id}">Edit</button>
              <button class="btn btn-ghost btn-sm" data-action="delete-budget" data-param="${cb.id}" style="color: var(--danger-500);">Remove</button>
            </div>
          </div>
        `;
      } else {
        return `
          <div class="card" style="opacity: 0.9;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
              <span style="font-weight: 600; display: flex; align-items: center; gap: 0.5rem;">
                <span style="color: ${cat.color};">${iconHtml}</span> ${utils.escapeHTML(cat.name)}
              </span>
              <span style="font-size: 0.75rem; color: var(--text-subtle);">No limit</span>
            </div>
            <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.75rem;">Set a category-specific spending cap.</p>
            <button class="btn btn-secondary btn-sm" data-action="open-set-budget" data-param="${cat.id}">Set Limit</button>
          </div>
        `;
      }
    }).join('');
  }

  // --- 12. ANALYTICS VIEW CONTROLLER ---
  async function renderAnalyticsView() {
    if (!store || !utils) return;

    const pSel = document.getElementById('analytics-period-select');
    if (pSel && !pSel.dataset.init) {
      pSel.innerHTML = `
        <option value="month">Current Month (${utils.getMonthName(selectedMonth)})</option>
        <option value="all">All Time</option>
      `;
      pSel.dataset.init = '1';
    }

    const isAllTime = pSel && pSel.value === 'all';
    let expenses = isAllTime ? store.state.expenses : store.selectors.getExpensesForMonth(selectedYear, selectedMonth);

    let totalPaise = expenses.reduce((sum, e) => sum + (e.amountPaise || 0), 0);
    const daysInMonth = isAllTime ? Math.max(1, expenses.length) : utils.getDaysInMonth(selectedYear, selectedMonth);
    const avgDailyPaise = Math.round(totalPaise / daysInMonth);

    const totalEl = document.getElementById('analytics-total-val');
    if (totalEl) totalEl.textContent = utils.formatINR(totalPaise, { isPaise: true });

    const avgEl = document.getElementById('analytics-avg-val');
    if (avgEl) avgEl.textContent = utils.formatINR(avgDailyPaise, { isPaise: true });

    // Plain-Language Smart Insights
    const insightsEl = document.getElementById('analytics-insights-list');
    if (insightsEl) {
      const insights = store.selectors.getSmartInsights(selectedYear, selectedMonth);
      insightsEl.innerHTML = insights.map((ins) => `
        <div style="padding: 0.85rem 1rem; border-radius: var(--radius-sm); background: var(--bg-surface); border-left: 4px solid var(--primary-500);">
          <div style="font-size: 0.88rem; font-weight: 700; color: var(--text-main); margin-bottom: 2px;">${utils.escapeHTML(ins.title)}</div>
          <div style="font-size: 0.82rem; color: var(--text-muted); line-height: 1.4;">${utils.escapeHTML(ins.text)}</div>
        </div>
      `).join('');
    }

    // Top 5 Largest Expenses
    const top5El = document.getElementById('analytics-top5-box');
    if (top5El) {
      const top5 = store.selectors.getTopExpenses(selectedYear, selectedMonth, 5);
      if (top5.length === 0) {
        top5El.innerHTML = '<div style="color: var(--text-muted); font-size: 0.85rem; padding: 1rem 0; text-align: center;">No transactions to rank.</div>';
      } else {
        top5El.innerHTML = top5.map((e, idx) => `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.65rem 0; border-bottom: 1px solid var(--border-light);">
            <div style="display: flex; align-items: center; gap: 0.65rem; min-width: 0;">
              <span style="font-size: 0.85rem; font-weight: 800; color: var(--primary-500); width: 18px;">#${idx + 1}</span>
              <div style="min-width: 0;">
                <div style="font-weight: 600; font-size: 0.88rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${utils.escapeHTML(e.title)}</div>
                <div style="font-size: 0.72rem; color: var(--text-muted);">${utils.formatDate(e.date, 'DD MMM YYYY')}</div>
              </div>
            </div>
            <span class="tabular-nums" style="font-weight: 700; font-size: 0.95rem;">${utils.formatINR(e.amount)}</span>
          </div>
        `).join('');
      }
    }

    // Category Breakdown Bars
    const catBarsEl = document.getElementById('analytics-cat-bars');
    if (catBarsEl) {
      const catData = store.selectors.getCategoryBreakdown(selectedYear, selectedMonth);
      if (catData.items.length === 0) {
        catBarsEl.innerHTML = '<div style="color: var(--text-muted); font-size: 0.85rem; padding: 1.5rem 0; text-align: center;">No category spending recorded.</div>';
      } else {
        catBarsEl.innerHTML = catData.items.map((c) => `
          <div style="margin-bottom: 0.75rem;">
            <div style="display: flex; justify-content: space-between; font-size: 0.85rem; margin-bottom: 0.35rem;">
              <span style="font-weight: 600;">${utils.escapeHTML(c.name)}</span>
              <span class="tabular-nums" style="font-weight: 700;">${c.amountFormatted} (${c.percentage}%)</span>
            </div>
            <div style="height: 8px; background: var(--bg-surface); border-radius: var(--radius-full); overflow: hidden;">
              <div style="height: 100%; width: ${c.percentage}%; background-color: ${c.color}; transition: width 0.4s ease;"></div>
            </div>
          </div>
        `).join('');
      }
    }
  }

  // --- 13. CALENDAR VIEW CONTROLLER ---
  async function renderCalendarView() {
    if (!calendarMod || !utils) return;

    const info = calendarMod.getMonthInfo();
    const label = document.getElementById('calendar-view-month-label');
    if (label) label.textContent = `${info.monthName} ${info.year}`;

    const grid = document.getElementById('calendar-grid-box');
    if (!grid) return;

    const daysData = await calendarMod.getDaysData();
    const dayHeaders = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const headersHtml = dayHeaders.map((d) => `<div style="font-size: 0.75rem; font-weight: 700; color: var(--text-muted); text-align: center; padding: 0.4rem;">${d}</div>`).join('');

    const daysHtml = daysData.map((d) => {
      if (!d.isActiveMonth) {
        return `<div style="min-height: 85px; padding: 0.5rem; background: var(--bg-surface); opacity: 0.35; border-radius: var(--radius-sm); border: 1px solid var(--border-light);"></div>`;
      }

      return `
        <div data-action="calendar-day-drilldown" data-param="${d.dateISO}" style="min-height: 85px; padding: 0.5rem; background: var(--bg-card); border-radius: var(--radius-sm); border: 1px solid ${d.isToday ? 'var(--primary-500)' : 'var(--border-light)'}; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; transition: all var(--transition-fast);">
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

  // --- 14. HISTORY AUDIT TRAIL ---
  function switchHistoryTab(tab) {
    activeHistoryTab = tab;
    renderHistoryView();
  }

  async function renderHistoryView() {
    if (!store || !utils) return;

    const listContainer = document.getElementById('history-activity-list');
    if (!listContainer) return;

    const logs = store.state.history.slice();
    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    if (!logs.length) {
      listContainer.innerHTML = '<div style="color: var(--text-muted); font-size: 0.88rem; padding: 2rem 0; text-align: center;">No activity recorded yet.</div>';
      return;
    }

    listContainer.innerHTML = logs.map((log) => {
      const iconName = log.action === 'add' ? 'plus' : (log.action === 'delete' ? 'trash' : 'edit');
      const iconSvg = utils.getSvgIcon(iconName, 15);
      return `
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.85rem 1rem; background: var(--bg-surface); border: 1px solid var(--border-light); border-radius: var(--radius-sm); margin-bottom: 0.5rem;">
          <div style="display: flex; align-items: center; gap: 0.75rem;">
            <span style="color: var(--primary-500);">${iconSvg}</span>
            <span style="font-size: 0.88rem; font-weight: 500;">${utils.escapeHTML(log.description)}</span>
          </div>
          <span style="font-size: 0.75rem; color: var(--text-muted); white-space: nowrap;">${utils.formatDate(log.timestamp.split('T')[0], 'DD MMM YYYY')}</span>
        </div>
      `;
    }).join('');
  }

  // --- 15. REPORTS VIEW CONTROLLER ---
  async function renderReportsView() {
    if (!store) return;
    const expCount = store.state.expenses.length;
    const invCount = store.state.invoices.length;

    const expPill = document.getElementById('report-exp-count');
    if (expPill) expPill.textContent = `${expCount}`;
    const invPill = document.getElementById('report-inv-count');
    if (invPill) invPill.textContent = `${invCount}`;
  }

  // --- 16. SETTINGS VIEW CONTROLLER ---
  async function renderSettingsView() {
    if (!store || !storage) return;

    const settings = store.state.settings || storage.getSettings();

    const nameInp = document.getElementById('settings-user-name');
    if (nameInp) nameInp.value = settings.userName || '';

    const themeSel = document.getElementById('settings-theme-select');
    if (themeSel) themeSel.value = settings.theme || 'system';

    const daySel = document.getElementById('settings-first-day');
    if (daySel) daySel.value = settings.firstDayOfWeek || '0';

    const bizNameInp = document.getElementById('settings-biz-name');
    if (bizNameInp) bizNameInp.value = settings.businessName || '';

    const bizGstInp = document.getElementById('settings-biz-gst');
    if (bizGstInp) bizGstInp.value = settings.businessGst || '';

    const bizEmailInp = document.getElementById('settings-biz-email');
    if (bizEmailInp) bizEmailInp.value = settings.businessEmail || '';

    const bizPhoneInp = document.getElementById('settings-biz-phone');
    if (bizPhoneInp) bizPhoneInp.value = settings.businessPhone || '';

    const bizAddrInp = document.getElementById('settings-biz-addr');
    if (bizAddrInp) bizAddrInp.value = settings.businessAddress || '';

    const invPfxInp = document.getElementById('settings-inv-pfx');
    if (invPfxInp) invPfxInp.value = settings.invoicePrefix || 'EXP-';

    const invTaxInp = document.getElementById('settings-inv-tax');
    if (invTaxInp) invTaxInp.value = settings.defaultTaxRate !== undefined ? settings.defaultTaxRate : 18;

    const invTermsInp = document.getElementById('settings-inv-terms');
    if (invTermsInp) invTermsInp.value = settings.defaultPaymentTerms || '';

    const invNotesInp = document.getElementById('settings-inv-notes');
    if (invNotesInp) invNotesInp.value = settings.defaultInvoiceNotes || '';

    // Render Categories
    renderSettingsCategories();

    // Render Storage Usage Meter
    renderSettingsStorageMeter();
  }

  async function renderSettingsStorageMeter() {
    const meterEl = document.getElementById('settings-storage-meter');
    if (!meterEl || !db) return;

    try {
      const estimate = await db.getStorageEstimate();
      meterEl.innerHTML = `
        <div style="display: flex; justify-content: space-between; font-size: 0.82rem; margin-bottom: 0.35rem;">
          <span>Browser Storage Quota</span>
          <span style="font-weight: 700;">${estimate.usageFormatted} of ${estimate.quotaFormatted} (${estimate.percentage}%)</span>
        </div>
        <div style="height: 6px; background: var(--bg-surface); border-radius: var(--radius-full); overflow: hidden;">
          <div style="height: 100%; width: ${Math.max(1, estimate.percentage)}%; background: var(--primary-500);"></div>
        </div>
      `;
    } catch (e) {
      meterEl.innerHTML = '';
    }
  }

  function renderSettingsCategories() {
    const catListEl = document.getElementById('settings-cat-list');
    if (!catListEl || !store) return;

    catListEl.innerHTML = store.state.categories.map((c) => {
      const iconHtml = utils.getSvgIcon(c.iconName || 'other', 16);
      return `
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 0.75rem; background: var(--bg-surface); border-radius: var(--radius-sm); border: 1px solid var(--border-light);">
          <span style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; font-weight: 500;">
            <span style="color: ${c.color};">${iconHtml}</span> ${utils.escapeHTML(c.name)}
            ${c.isCustom ? '<span class="badge badge-info" style="font-size: 0.65rem;">Custom</span>' : ''}
          </span>
          ${c.isCustom ? `
            <button class="btn btn-ghost btn-sm" data-action="delete-custom-category" data-param="${c.id}" title="Delete Category" style="color: var(--danger-500);">
              ${utils.getSvgIcon('trash', 14)}
            </button>
          ` : '<span style="font-size: 0.72rem; color: var(--text-subtle);">Default</span>'}
        </div>
      `;
    }).join('');
  }

  // --- 17. EXPENSE DRAWER ACTIONS ---
  function openExpenseDrawer(defaultDate = null) {
    const drawer = document.getElementById('expense-slide-drawer');
    const backdrop = document.getElementById('expense-drawer-backdrop');
    if (!drawer || !backdrop) return;

    // Populate category dropdown
    const catSelect = document.getElementById('drawer-expense-cat');
    if (catSelect && store) {
      catSelect.innerHTML = store.state.categories.map((c) => `<option value="${c.id}">${utils.escapeHTML(c.name)}</option>`).join('');
    }

    document.getElementById('drawer-title').textContent = 'Add New Expense';
    document.getElementById('drawer-expense-id').value = '';
    document.getElementById('drawer-expense-title').value = '';
    document.getElementById('drawer-expense-amount').value = '';
    document.getElementById('drawer-expense-date').value = defaultDate || (utils ? utils.getTodayISO() : new Date().toISOString().split('T')[0]);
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
    if (!store) return;
    const expense = store.state.expenses.find((e) => e.id === id);
    if (!expense) return;

    openExpenseDrawer();
    document.getElementById('drawer-title').textContent = 'Edit Expense';
    document.getElementById('drawer-expense-id').value = expense.id;
    document.getElementById('drawer-expense-title').value = expense.title;
    document.getElementById('drawer-expense-amount').value = expense.amount;
    document.getElementById('drawer-expense-date').value = expense.date;
    document.getElementById('drawer-expense-cat').value = expense.category;
    document.getElementById('drawer-expense-pay').value = expense.paymentMethod || 'UPI';
    document.getElementById('drawer-expense-desc').value = expense.description || '';
    document.getElementById('drawer-expense-notes').value = expense.notes || '';
    document.getElementById('drawer-expense-ref').value = expense.referenceNumber || '';
    document.getElementById('drawer-expense-reimbursable').checked = Boolean(expense.reimbursable);
  }

  async function saveExpenseFromDrawer() {
    const id = document.getElementById('drawer-expense-id').value;
    const title = document.getElementById('drawer-expense-title').value.trim();
    const amount = document.getElementById('drawer-expense-amount').value;
    const date = document.getElementById('drawer-expense-date').value;
    const category = document.getElementById('drawer-expense-cat').value;
    const paymentMethod = document.getElementById('drawer-expense-pay').value;
    const description = document.getElementById('drawer-expense-desc').value.trim();
    const notes = document.getElementById('drawer-expense-notes').value.trim();
    const referenceNumber = document.getElementById('drawer-expense-ref').value.trim();
    const reimbursable = document.getElementById('drawer-expense-reimbursable').checked;

    const receiptInput = document.getElementById('drawer-expense-receipt');
    let receiptAttachment = null;
    if (receiptInput && receiptInput.files && receiptInput.files[0]) {
      const file = receiptInput.files[0];
      const validation = E.validation;
      if (validation) {
        const v = validation.validateFileAttachment(file);
        if (!v.isValid) {
          utils.showToast(v.error, 'danger');
          return;
        }
      }
      try {
        receiptAttachment = await readFileAsDataURL(file);
      } catch (e) {}
    }

    try {
      if (id) {
        await store.updateExpense(id, {
          title,
          amount,
          date,
          category,
          paymentMethod,
          description,
          notes,
          referenceNumber,
          reimbursable,
          receiptAttachment
        });
        if (utils) utils.showToast('Expense updated successfully.', 'success');
      } else {
        await store.addExpense({
          title,
          amount,
          date,
          category,
          paymentMethod,
          description,
          notes,
          referenceNumber,
          reimbursable,
          receiptAttachment
        });
        if (utils) utils.showToast('Expense added successfully.', 'success');
      }
      closeExpenseDrawer();
    } catch (err) {
      if (utils) utils.showToast(err.message, 'danger');
    }
  }

  async function deleteExpenseAction(id) {
    if (!store) return;
    await store.deleteExpense(id);
  }

  async function bulkDeleteExpensesAction() {
    const checked = document.querySelectorAll('.expense-row-check:checked');
    const ids = Array.from(checked).map((c) => c.getAttribute('data-id'));
    if (!ids.length || !store) return;

    const ok = await utils.confirmDialog('Delete Selected Expenses', `Are you sure you want to delete ${ids.length} expense records?`, { isDanger: true, confirmText: 'Delete' });
    if (!ok) return;

    await store.bulkDeleteExpenses(ids);
  }

  async function duplicateExpenseAction(id) {
    if (!store || !utils) return;
    const exp = store.state.expenses.find((e) => e.id === id);
    if (!exp) return;

    try {
      await store.addExpense({
        ...exp,
        id: undefined,
        title: `${exp.title} (Copy)`,
        createdAt: new Date().toISOString()
      });
      utils.showToast('Expense duplicated.', 'success');
    } catch (err) {
      utils.showToast('Failed to duplicate: ' + err.message, 'danger');
    }
  }

  async function viewExpenseDetails(id) {
    if (!store || !utils) return;
    const exp = store.state.expenses.find((e) => e.id === id);
    if (!exp) return;

    const cat = store.state.categories.find((c) => c.id === exp.category) || { name: 'Other', color: '#64748B', iconName: 'other' };
    const modal = document.getElementById('expense-details-modal');
    const body = document.getElementById('expense-details-body');
    if (!modal || !body) return;

    body.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.25rem;">
        <div>
          <h3 style="font-size: 1.25rem; font-weight: 700; color: var(--text-main);">${utils.escapeHTML(exp.title)}</h3>
          <div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 2px;">
            ${utils.formatDate(exp.date, 'DD MMMM YYYY')} &bull; ${utils.escapeHTML(exp.paymentMethod || 'Other')}
          </div>
        </div>
        <div class="tabular-nums" style="font-size: 1.5rem; font-weight: 800; color: var(--primary-500);">
          ${utils.formatINR(exp.amount)}
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; background: var(--bg-surface); padding: 1rem; border-radius: var(--radius-sm); margin-bottom: 1rem;">
        <div>
          <span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700;">Category</span>
          <div style="font-weight: 600; margin-top: 2px;">${utils.escapeHTML(cat.name)}</div>
        </div>
        <div>
          <span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700;">Reimbursable</span>
          <div style="font-weight: 600; margin-top: 2px;">${exp.reimbursable ? 'Yes (Claim Pending)' : 'No'}</div>
        </div>
        ${exp.referenceNumber ? `
          <div style="grid-column: 1 / -1;">
            <span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700;">Reference / Receipt #</span>
            <div style="font-weight: 600; font-family: var(--font-mono); margin-top: 2px;">${utils.escapeHTML(exp.referenceNumber)}</div>
          </div>
        ` : ''}
      </div>

      ${exp.description ? `
        <div style="margin-bottom: 1rem;">
          <span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700;">Description</span>
          <p style="font-size: 0.9rem; color: var(--text-main); margin-top: 4px;">${utils.escapeHTML(exp.description)}</p>
        </div>
      ` : ''}

      ${exp.notes ? `
        <div style="margin-bottom: 1rem;">
          <span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700;">Notes</span>
          <p style="font-size: 0.9rem; color: var(--text-main); margin-top: 4px;">${utils.escapeHTML(exp.notes)}</p>
        </div>
      ` : ''}

      ${exp.receiptAttachment ? `
        <div style="margin-top: 1rem;">
          <span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 0.5rem;">Attached Receipt</span>
          ${exp.receiptAttachment.startsWith('data:image') ? `
            <img src="${exp.receiptAttachment}" alt="Receipt" style="max-width: 100%; max-height: 280px; border-radius: var(--radius-sm); border: 1px solid var(--border-light);"/>
          ` : `
            <a href="${exp.receiptAttachment}" target="_blank" class="btn btn-secondary btn-sm">Open Receipt Document</a>
          `}
        </div>
      ` : ''}
    `;

    modal.classList.add('active');
  }

  // --- 18. CUSTOMER INVOICES & LIVE TWO-PANE PREVIEW ---
  function openCreateInvoiceModal() {
    const modal = document.getElementById('invoice-editor-modal');
    if (!modal || !store || !utils) return;

    const settings = store.state.settings || {};
    const nextSeq = (storage ? storage.getNextInvoiceSequence() : 1);
    const pfx = settings.invoicePrefix || 'EXP-';
    const invNo = utils.formatInvoiceNumber(pfx, nextSeq);

    document.getElementById('inv-id').value = '';
    document.getElementById('inv-number').value = invNo;
    document.getElementById('inv-issue-date').value = utils.getTodayISO();
    document.getElementById('inv-due-date').value = utils.getTodayISO();
    document.getElementById('inv-status').value = 'draft';

    document.getElementById('inv-biz-name').value = settings.businessName || '';
    document.getElementById('inv-biz-gst').value = settings.businessGst || '';
    document.getElementById('inv-biz-email').value = settings.businessEmail || '';
    document.getElementById('inv-biz-addr').value = settings.businessAddress || '';

    document.getElementById('inv-cust-name').value = '';
    document.getElementById('inv-cust-email').value = '';
    document.getElementById('inv-cust-phone').value = '';
    document.getElementById('inv-cust-addr').value = '';

    document.getElementById('inv-discount').value = '0';
    document.getElementById('inv-tax-pct').value = settings.defaultTaxRate !== undefined ? settings.defaultTaxRate : 18;
    document.getElementById('inv-shipping').value = '0';
    document.getElementById('inv-terms').value = settings.defaultPaymentTerms || '';
    document.getElementById('inv-notes').value = settings.defaultInvoiceNotes || '';

    // Initialize one line item row
    const tbody = document.getElementById('inv-line-items-tbody');
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td><input type="text" class="form-control inv-item-desc" placeholder="Service / Item Description" required style="height: 34px;"/></td>
          <td><input type="number" class="form-control inv-item-qty" value="1" min="1" step="1" style="height: 34px;"/></td>
          <td><input type="number" class="form-control inv-item-price" placeholder="0.00" min="0" step="0.01" style="text-align: right; height: 34px;"/></td>
          <td class="text-right tabular-nums inv-item-total" style="font-weight: 700; font-size: 0.88rem;">₹0.00</td>
          <td style="text-align: center;"><button type="button" class="btn btn-ghost btn-sm" data-action="remove-invoice-line-item">&times;</button></td>
        </tr>
      `;
    }

    recalcInvoiceEditorTotals();
    updateLiveInvoicePreview();
    modal.classList.add('active');
  }

  function addInvoiceLineItemRow() {
    const tbody = document.getElementById('inv-line-items-tbody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="text" class="form-control inv-item-desc" placeholder="Service / Item Description" required style="height: 34px;"/></td>
      <td><input type="number" class="form-control inv-item-qty" value="1" min="1" step="1" style="height: 34px;"/></td>
      <td><input type="number" class="form-control inv-item-price" placeholder="0.00" min="0" step="0.01" style="text-align: right; height: 34px;"/></td>
      <td class="text-right tabular-nums inv-item-total" style="font-weight: 700; font-size: 0.88rem;">₹0.00</td>
      <td style="text-align: center;"><button type="button" class="btn btn-ghost btn-sm" data-action="remove-invoice-line-item">&times;</button></td>
    `;
    tbody.appendChild(tr);
  }

  function getInvoiceFormData() {
    const utils = E.utils;
    const id = document.getElementById('inv-id').value;
    const invoiceNumber = (document.getElementById('inv-number').value || '').trim();
    const issueDate = document.getElementById('inv-issue-date').value;
    const dueDate = document.getElementById('inv-due-date').value;
    const status = document.getElementById('inv-status').value;

    const businessName = (document.getElementById('inv-biz-name').value || '').trim();
    const businessGst = (document.getElementById('inv-biz-gst').value || '').trim();
    const businessEmail = (document.getElementById('inv-biz-email').value || '').trim();
    const businessAddress = (document.getElementById('inv-biz-addr').value || '').trim();

    const customerName = (document.getElementById('inv-cust-name').value || '').trim();
    const customerEmail = (document.getElementById('inv-cust-email').value || '').trim();
    const customerPhone = (document.getElementById('inv-cust-phone').value || '').trim();
    const customerAddress = (document.getElementById('inv-cust-addr').value || '').trim();

    const discountAmount = parseFloat(document.getElementById('inv-discount').value) || 0;
    const taxPercent = parseFloat(document.getElementById('inv-tax-pct').value) || 0;
    const shippingCharges = parseFloat(document.getElementById('inv-shipping').value) || 0;
    const paymentTerms = (document.getElementById('inv-terms').value || '').trim();
    const notes = (document.getElementById('inv-notes').value || '').trim();

    const items = [];
    let subtotalPaise = 0;
    document.querySelectorAll('#inv-line-items-tbody tr').forEach((tr) => {
      const desc = (tr.querySelector('.inv-item-desc').value || '').trim();
      const qty = parseFloat(tr.querySelector('.inv-item-qty').value) || 1;
      const price = parseFloat(tr.querySelector('.inv-item-price').value) || 0;
      const lineTotalPaise = Math.round(qty * (utils ? utils.toPaise(price) : price * 100));
      subtotalPaise += lineTotalPaise;

      items.push({
        description: desc || 'Item',
        quantity: qty,
        unitPrice: price,
        unitPricePaise: utils ? utils.toPaise(price) : Math.round(price * 100),
        total: utils ? utils.fromPaise(lineTotalPaise) : lineTotalPaise / 100,
        totalPaise: lineTotalPaise
      });
    });

    const discPaise = utils ? utils.toPaise(discountAmount) : Math.round(discountAmount * 100);
    const taxablePaise = Math.max(0, subtotalPaise - discPaise);
    const taxPaise = Math.round((taxablePaise * taxPercent) / 100);
    const shipPaise = utils ? utils.toPaise(shippingCharges) : Math.round(shippingCharges * 100);
    const grandTotalPaise = taxablePaise + taxPaise + shipPaise;

    return {
      id: id || undefined,
      type: 'customer',
      invoiceNumber,
      issueDate,
      dueDate,
      status,
      businessName,
      businessGst,
      businessEmail,
      businessAddress,
      customerName,
      customerEmail,
      customerPhone,
      customerAddress,
      items,
      subtotal: utils ? utils.fromPaise(subtotalPaise) : subtotalPaise / 100,
      subtotalPaise,
      discountAmount,
      discountAmountPaise: discPaise,
      taxPercent,
      taxAmount: utils ? utils.fromPaise(taxPaise) : taxPaise / 100,
      taxAmountPaise: taxPaise,
      shippingCharges,
      shippingChargesPaise: shipPaise,
      grandTotal: utils ? utils.fromPaise(grandTotalPaise) : grandTotalPaise / 100,
      grandTotalPaise,
      balanceDue: utils ? utils.fromPaise(grandTotalPaise) : grandTotalPaise / 100,
      balanceDuePaise: grandTotalPaise,
      paymentTerms,
      notes
    };
  }

  function recalcInvoiceEditorTotals() {
    const invData = getInvoiceFormData();
    document.querySelectorAll('#inv-line-items-tbody tr').forEach((tr, i) => {
      const item = invData.items[i];
      if (item) {
        tr.querySelector('.inv-item-total').textContent = utils ? utils.formatINR(item.total) : '₹' + item.total;
      }
    });

    const subEl = document.getElementById('inv-subtotal-disp');
    if (subEl) subEl.textContent = utils ? utils.formatINR(invData.subtotal) : '₹' + invData.subtotal;

    const taxEl = document.getElementById('inv-tax-disp');
    if (taxEl) taxEl.textContent = utils ? utils.formatINR(invData.taxAmount) : '₹' + invData.taxAmount;

    const grandEl = document.getElementById('inv-grand-disp');
    if (grandEl) grandEl.textContent = utils ? utils.formatINR(invData.grandTotal) : '₹' + invData.grandTotal;

    const wordsEl = document.getElementById('inv-words-disp');
    if (wordsEl) wordsEl.textContent = utils ? utils.amountToWords(invData.grandTotal) : '';
  }

  function updateLiveInvoicePreview() {
    const liveContainer = document.getElementById('inv-live-preview-sheet');
    if (!liveContainer) return;

    const invData = getInvoiceFormData();
    liveContainer.innerHTML = renderInvoiceDocumentHTML(invData);
  }

  async function saveInvoiceFromModal() {
    if (!store || !utils) return;
    const invData = getInvoiceFormData();

    try {
      const saved = await store.saveInvoice(invData);
      if (storage) storage.incrementInvoiceSequence();
      document.getElementById('invoice-editor-modal').classList.remove('active');
      utils.showToast(`Invoice "${saved.invoiceNumber}" saved successfully.`, 'success');
    } catch (err) {
      utils.showToast('Save failed: ' + err.message, 'danger');
    }
  }

  async function deleteInvoiceAction(id) {
    if (!store || !utils) return;
    const ok = await utils.confirmDialog('Delete Invoice', 'Are you sure you want to delete this invoice record?', { isDanger: true, confirmText: 'Delete' });
    if (!ok) return;

    await store.deleteInvoice(id);
    utils.showToast('Invoice deleted.', 'info');
  }

  async function duplicateInvoiceAction(id) {
    if (!store || !utils || !invoicesMod) return;
    try {
      const copy = await invoicesMod.duplicateInvoice(id);
      if (store.state.invoices) store.state.invoices.unshift(copy);
      if (bus) bus.emit('invoices:changed', { invoice: copy });
      utils.showToast(`Invoice duplicated as "${copy.invoiceNumber}".`, 'success');
    } catch (err) {
      utils.showToast('Duplicate failed: ' + err.message, 'danger');
    }
  }

  async function previewInvoiceAction(id) {
    if (!store) return;
    const inv = store.state.invoices.find((i) => i.id === id);
    if (!inv) return;

    const modal = document.getElementById('invoice-preview-modal');
    const container = document.getElementById('invoice-preview-sheet');
    if (!modal || !container) return;

    if (inv.type === 'customer') {
      container.innerHTML = renderInvoiceDocumentHTML(inv);
    } else {
      container.innerHTML = renderStatementDocumentHTML(inv);
    }

    modal.classList.add('active');
  }

  // --- 19. A4 DOCUMENT HTML GENERATORS ---
  function renderInvoiceDocumentHTML(inv) {
    const isOverdue = inv.status !== 'paid' && inv.status !== 'cancelled' && inv.dueDate && inv.dueDate < (utils ? utils.getTodayISO() : '');
    const statusText = isOverdue ? 'OVERDUE' : (inv.status || 'DRAFT').toUpperCase();

    return `
      <div class="a4-sheet">
        <div class="doc-top-bar">
          <div>
            <div class="doc-brand-h1">${utils.escapeHTML(inv.businessName || 'EXPENSIA')}</div>
            <div class="doc-brand-sub">${utils.escapeHTML(inv.businessAddress || 'Tax / Commercial Invoice')}</div>
            ${inv.businessGst ? `<div class="doc-brand-sub">GSTIN / Tax ID: ${utils.escapeHTML(inv.businessGst)}</div>` : ''}
            ${inv.businessEmail ? `<div class="doc-brand-sub">Email: ${utils.escapeHTML(inv.businessEmail)}</div>` : ''}
          </div>
          <div class="doc-meta-right">
            <div class="doc-type-badge">${statusText}</div>
            <div><strong>Invoice #:</strong> ${utils.escapeHTML(inv.invoiceNumber || 'INV-0001')}</div>
            <div><strong>Date:</strong> ${utils.formatDate(inv.issueDate, 'DD MMMM YYYY')}</div>
            <div><strong>Due Date:</strong> ${utils.formatDate(inv.dueDate, 'DD MMMM YYYY')}</div>
          </div>
        </div>

        <div class="doc-parties-grid">
          <div class="doc-party-col">
            <div class="doc-party-label">Billed To (Client):</div>
            <div class="doc-party-name">${utils.escapeHTML(inv.customerName || 'Customer Name')}</div>
            ${inv.customerEmail ? `<div style="font-size: 0.82rem; color: #475569;">${utils.escapeHTML(inv.customerEmail)}</div>` : ''}
            ${inv.customerPhone ? `<div style="font-size: 0.82rem; color: #475569;">${utils.escapeHTML(inv.customerPhone)}</div>` : ''}
            ${inv.customerAddress ? `<div style="font-size: 0.82rem; color: #475569; margin-top: 2px;">${utils.escapeHTML(inv.customerAddress)}</div>` : ''}
          </div>
          <div class="doc-party-col">
            <div class="doc-party-label">Payment Summary:</div>
            <div style="font-size: 0.85rem; color: #334155;"><strong>Balance Due:</strong> <span class="tabular-nums" style="color: #E11D48; font-weight: 800;">${utils.formatINR(inv.balanceDue !== undefined ? inv.balanceDue : inv.grandTotal)}</span></div>
            <div style="font-size: 0.85rem; color: #334155;"><strong>Total Paid:</strong> <span class="tabular-nums">${utils.formatINR(inv.totalPaid || 0)}</span></div>
          </div>
        </div>

        <table class="doc-items-table">
          <thead>
            <tr>
              <th>Description</th>
              <th style="width: 70px; text-align: center;">Qty</th>
              <th style="width: 130px;" class="text-right">Unit Price</th>
              <th style="width: 140px;" class="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            ${(inv.items || []).map((it) => `
              <tr>
                <td style="font-weight: 500;">${utils.escapeHTML(it.description)}</td>
                <td style="text-align: center;">${it.quantity}</td>
                <td class="text-right tabular-nums">${utils.formatINR(it.unitPrice)}</td>
                <td class="text-right tabular-nums" style="font-weight: 700;">${utils.formatINR(it.total)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="doc-calc-summary">
          <div class="doc-calc-box">
            <div class="doc-calc-row">
              <span>Subtotal:</span>
              <span class="tabular-nums" style="font-weight: 600;">${utils.formatINR(inv.subtotal || 0)}</span>
            </div>
            ${(inv.discountAmount || 0) > 0 ? `
              <div class="doc-calc-row">
                <span>Discount:</span>
                <span class="tabular-nums" style="color: #E11D48;">-${utils.formatINR(inv.discountAmount)}</span>
              </div>
            ` : ''}
            ${(inv.taxAmount || 0) > 0 ? `
              <div class="doc-calc-row">
                <span>GST / Tax (${inv.taxPercent || 0}%):</span>
                <span class="tabular-nums" style="font-weight: 600;">${utils.formatINR(inv.taxAmount)}</span>
              </div>
            ` : ''}
            ${(inv.shippingCharges || 0) > 0 ? `
              <div class="doc-calc-row">
                <span>Shipping / Handling:</span>
                <span class="tabular-nums">${utils.formatINR(inv.shippingCharges)}</span>
              </div>
            ` : ''}
            <div class="doc-calc-row grand-total">
              <span>Grand Total:</span>
              <span class="tabular-nums" style="color: #4F46E5;">${utils.formatINR(inv.grandTotal || 0)}</span>
            </div>
          </div>
        </div>

        <div class="doc-words-banner">
          <div class="doc-words-label">Amount in Words:</div>
          <div class="doc-words-value">${utils.amountToWords(inv.grandTotal || 0)}</div>
        </div>

        <div class="doc-bottom-grid">
          <div>
            ${inv.paymentTerms ? `<div style="font-size: 0.8rem; margin-bottom: 0.5rem;"><strong>Terms:</strong> ${utils.escapeHTML(inv.paymentTerms)}</div>` : ''}
            ${inv.notes ? `<div style="font-size: 0.8rem; color: #475569;"><strong>Notes & Bank Details:</strong> ${utils.escapeHTML(inv.notes)}</div>` : ''}
          </div>
          <div style="text-align: right;">
            <div class="doc-signature-line" style="margin-left: auto;"></div>
            <div style="font-size: 0.78rem; font-weight: 700; color: #0F172A;">Authorized Signatory</div>
            <div style="font-size: 0.7rem; color: #64748B;">${utils.escapeHTML(inv.businessName || 'Expensia')}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderStatementDocumentHTML(stm) {
    return `
      <div class="a4-sheet">
        <div class="doc-top-bar">
          <div>
            <div class="doc-brand-h1">EXPENSIA</div>
            <div class="doc-brand-sub">Monthly Expense Statement & Reimbursement Sheet</div>
            <div class="doc-brand-sub">Period: <strong>${utils.escapeHTML(stm.period)}</strong></div>
          </div>
          <div class="doc-meta-right">
            <div class="doc-type-badge">STATEMENT</div>
            <div><strong>Statement #:</strong> ${utils.escapeHTML(stm.statementNumber)}</div>
            <div><strong>Generated:</strong> ${utils.formatDate(stm.generatedDateISO || utils.getTodayISO(), 'DD MMMM YYYY')}</div>
            <div><strong>Prepared By:</strong> ${utils.escapeHTML(stm.preparedBy || 'Finance')}</div>
          </div>
        </div>

        <table class="doc-items-table">
          <thead>
            <tr>
              <th style="width: 100px;">Date</th>
              <th>Expense Item</th>
              <th>Category</th>
              <th>Payment Method</th>
              <th class="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${(stm.items || []).map((it) => `
              <tr>
                <td class="tabular-nums">${utils.formatDate(it.date, 'DD MMM YYYY')}</td>
                <td style="font-weight: 500;">${utils.escapeHTML(it.title)}</td>
                <td><span class="badge badge-neutral">${it.category}</span></td>
                <td>${it.paymentMethod || 'Cash'}</td>
                <td class="text-right tabular-nums" style="font-weight: 700;">${utils.formatINR(it.amount)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="doc-calc-summary">
          <div class="doc-calc-box">
            <div class="doc-calc-row grand-total">
              <span>Total Reimbursement:</span>
              <span class="tabular-nums" style="color: #4F46E5;">${utils.formatINR(stm.grandTotal)}</span>
            </div>
          </div>
        </div>

        <div class="doc-words-banner">
          <div class="doc-words-label">Amount in Words:</div>
          <div class="doc-words-value">${utils.amountToWords(stm.grandTotal)}</div>
        </div>

        ${stm.notes ? `
          <div style="font-size: 0.85rem; color: #475569; margin-bottom: 1.5rem;">
            <strong>Memo / Notes:</strong> ${utils.escapeHTML(stm.notes)}
          </div>
        ` : ''}

        <div class="doc-bottom-grid">
          <div>
            <div class="doc-signature-line"></div>
            <div style="font-size: 0.78rem; font-weight: 700; color: #0F172A;">Employee / Claimant Signature</div>
            <div style="font-size: 0.7rem; color: #64748B;">${utils.escapeHTML(stm.preparedBy || '')}</div>
          </div>
          <div style="text-align: right;">
            <div class="doc-signature-line" style="margin-left: auto;"></div>
            <div style="font-size: 0.78rem; font-weight: 700; color: #0F172A;">Approval Authority Signature</div>
            <div style="font-size: 0.7rem; color: #64748B;">Accounts / Finance Department</div>
          </div>
        </div>
      </div>
    `;
  }

  // --- 20. STATEMENT GENERATOR ACTION ---
  async function generateStatementAction() {
    const y = document.getElementById('stm-year-sel').value;
    const m = document.getElementById('stm-month-sel').value;
    const name = document.getElementById('stm-prep-name').value;
    const notes = document.getElementById('stm-notes-inp') ? document.getElementById('stm-notes-inp').value : '';

    const ids = [];
    document.querySelectorAll('.stm-row-check:checked').forEach((c) => ids.push(c.getAttribute('data-id')));

    try {
      const stm = await invoicesMod.generateMonthlyStatement(y, m, name, ids, notes);
      if (store) await store.saveInvoice(stm);
      utils.showToast('Monthly statement generated!', 'success');
      await previewInvoiceAction(stm.id);
    } catch (err) {
      utils.showToast(err.message, 'danger');
    }
  }

  // --- 21. PAYMENT & BUDGET ACTIONS ---
  async function openRecordPaymentModal(invId) {
    if (!store || !utils) return;
    const inv = store.state.invoices.find((i) => i.id === invId);
    if (!inv) return;

    const modal = document.getElementById('payment-record-modal');
    if (!modal) return;

    document.getElementById('pay-inv-id').value = inv.id;
    document.getElementById('pay-inv-num-disp').textContent = inv.invoiceNumber;
    document.getElementById('pay-balance-disp').textContent = utils.formatINR(inv.balanceDue || 0);
    document.getElementById('pay-amount-inp').value = inv.balanceDue || 0;
    document.getElementById('pay-date-inp').value = utils.getTodayISO();
    document.getElementById('pay-notes-inp').value = '';

    modal.classList.add('active');
  }

  async function savePaymentFromModal() {
    const invId = document.getElementById('pay-inv-id').value;
    const amount = document.getElementById('pay-amount-inp').value;
    const method = document.getElementById('pay-method-sel').value;
    const date = document.getElementById('pay-date-inp').value;
    const notes = document.getElementById('pay-notes-inp').value;

    try {
      await store.recordPayment(invId, { amount, method, date, notes });
      document.getElementById('payment-record-modal').classList.remove('active');
      utils.showToast('Payment recorded successfully.', 'success');
    } catch (err) {
      utils.showToast(err.message, 'danger');
    }
  }

  function openSetBudgetModal(category = 'overall') {
    const modal = document.getElementById('budget-modal');
    if (!modal || !store) return;

    document.getElementById('budget-cat-inp').value = category;
    const catName = category === 'overall' ? 'Monthly Overall Budget' : (store.state.categories.find((c) => c.id === category) || {}).name || category;
    document.getElementById('budget-modal-title').textContent = `Set Budget for ${catName}`;

    const monthKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
    const existing = store.state.budgets.find((b) => b.monthYear === monthKey && b.category === category);
    document.getElementById('budget-amt-inp').value = existing ? existing.amount : '';

    modal.classList.add('active');
  }

  async function saveBudgetFromModal() {
    const cat = document.getElementById('budget-cat-inp').value || 'overall';
    const amt = document.getElementById('budget-amt-inp').value;

    try {
      await store.setBudget(cat, amt);
      document.getElementById('budget-modal').classList.remove('active');
      utils.showToast('Budget saved.', 'success');
    } catch (err) {
      utils.showToast(err.message, 'danger');
    }
  }

  async function deleteBudgetAction(budgetId) {
    if (!store || !utils) return;
    const ok = await utils.confirmDialog('Delete Budget', 'Remove this budget limit?', { isDanger: true });
    if (!ok) return;

    await store.deleteBudget(budgetId);
    utils.showToast('Budget removed.', 'info');
  }

  async function openCalendarDayModal(dateISO) {
    if (!store || !utils) return;
    const modal = document.getElementById('calendar-day-modal');
    const titleEl = document.getElementById('calendar-day-title');
    const listEl = document.getElementById('calendar-day-list');
    const addBtn = document.getElementById('calendar-day-add-trigger');
    if (!modal) return;

    titleEl.textContent = `Expenses on ${utils.formatDate(dateISO, 'DD MMMM YYYY')}`;
    const dayExpenses = store.state.expenses.filter((e) => e.date === dateISO);

    if (dayExpenses.length === 0) {
      listEl.innerHTML = '<div style="color: var(--text-muted); font-size: 0.88rem; padding: 1.5rem 0; text-align: center;">No transactions on this day.</div>';
    } else {
      listEl.innerHTML = dayExpenses.map((e) => `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.65rem 0; border-bottom: 1px solid var(--border-light);">
          <div>
            <div style="font-weight: 600;">${utils.escapeHTML(e.title)}</div>
            <div style="font-size: 0.75rem; color: var(--text-muted);">${utils.escapeHTML(e.category)} &bull; ${utils.escapeHTML(e.paymentMethod || 'Other')}</div>
          </div>
          <span class="tabular-nums" style="font-weight: 700;">${utils.formatINR(e.amount)}</span>
        </div>
      `).join('');
    }

    if (addBtn) {
      addBtn.onclick = () => {
        modal.classList.remove('active');
        openExpenseDrawer(dateISO);
      };
    }

    modal.classList.add('active');
  }

  // --- 22. SETTINGS ACTIONS ---
  async function saveGeneralSettings() {
    const name = document.getElementById('settings-user-name').value.trim();
    const theme = document.getElementById('settings-theme-select').value;
    const firstDay = document.getElementById('settings-first-day').value;

    if (settingsMod) settingsMod.applyTheme(theme);
    if (store) {
      await store.updateSettings({ userName: name, theme, firstDayOfWeek: firstDay });
    }
    updateUserBadge(name);
    if (utils) utils.showToast('General preferences saved.', 'success');
  }

  async function saveBusinessSettings() {
    const businessName = document.getElementById('settings-biz-name').value.trim();
    const businessGst = document.getElementById('settings-biz-gst').value.trim();
    const businessEmail = document.getElementById('settings-biz-email').value.trim();
    const businessPhone = document.getElementById('settings-biz-phone').value.trim();
    const businessAddress = document.getElementById('settings-biz-addr').value.trim();
    const invoicePrefix = document.getElementById('settings-inv-pfx').value.trim();
    const defaultTaxRate = parseFloat(document.getElementById('settings-inv-tax').value) || 0;
    const defaultPaymentTerms = document.getElementById('settings-inv-terms').value.trim();
    const defaultInvoiceNotes = document.getElementById('settings-inv-notes').value.trim();

    if (store) {
      await store.updateSettings({
        businessName,
        businessGst,
        businessEmail,
        businessPhone,
        businessAddress,
        invoicePrefix,
        defaultTaxRate,
        defaultPaymentTerms,
        defaultInvoiceNotes
      });
    }
    if (utils) utils.showToast('Business details saved.', 'success');
  }

  async function addCustomCategoryAction() {
    const name = prompt('Enter custom category name:');
    if (!name || !name.trim()) return;

    if (expensesMod) {
      try {
        await expensesMod.addCustomCategory(name.trim(), '#6366F1', 'other');
        if (store) store.state.categories = await db.getAll('categories');
        renderSettingsCategories();
        utils.showToast(`Category "${name}" added.`, 'success');
      } catch (err) {
        utils.showToast(err.message, 'danger');
      }
    }
  }

  async function deleteCustomCategoryAction(catId) {
    if (!utils || !expensesMod) return;
    const ok = await utils.confirmDialog('Delete Category', 'Delete this custom category? Expenses using it will be remapped to "Other".', { isDanger: true });
    if (!ok) return;

    await expensesMod.deleteCustomCategory(catId);
    if (store) store.state.categories = await db.getAll('categories');
    renderSettingsCategories();
    utils.showToast('Category deleted.', 'info');
  }

  async function resetAllDataAction() {
    const ok1 = await utils.confirmDialog('Reset All Application Data', 'This will permanently wipe all expenses, invoices, and budgets from this browser. Are you sure?', { isDanger: true, confirmText: 'Proceed to Reset' });
    if (!ok1) return;

    const ok2 = await utils.confirmDialog('Final Confirmation', 'Confirming data reset. Download a full JSON backup first if you need to keep your records.', { isDanger: true, confirmText: 'Permanently Erase All Data' });
    if (!ok2) return;

    if (settingsMod) {
      await settingsMod.resetAllApplicationData();
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('expensia_onboarded');
        localStorage.removeItem('expensia_ui_state');
      }
      if (store) {
        store.state.expenses = [];
        store.state.invoices = [];
        store.state.budgets = [];
        store.state.history = [];
        store.state.categories = db.DEFAULT_CATEGORIES ? db.DEFAULT_CATEGORIES.slice() : [];
      }
      utils.showToast('All application data cleared.', 'info');
      await navigateTo('dashboard');
    }
  }

  async function loadDemoDataAction() {
    if (expensesMod) {
      await expensesMod.loadDemoData();
      if (store) {
        store.state.expenses = await db.getAll('expenses');
        store.state.budgets = await db.getAll('budgets');
      }
      if (bus) bus.emit('expenses:changed', { action: 'demo_loaded' });
      utils.showToast('Test demo data loaded.', 'success');
    }
  }

  async function clearDemoDataAction() {
    if (expensesMod) {
      await expensesMod.clearDemoData();
      if (store) {
        store.state.expenses = await db.getAll('expenses');
      }
      if (bus) bus.emit('expenses:changed', { action: 'demo_cleared' });
      utils.showToast('Test demo data cleared.', 'info');
    }
  }

  async function handleRestoreFile(input) {
    if (!input || !input.files || !input.files[0] || !backupMod) return;
    const file = input.files[0];
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const text = e.target.result;
        const res = await backupMod.restoreFromBackup(text, 'merge');
        if (store) {
          store.state.expenses = await db.getAll('expenses');
          store.state.invoices = await db.getAll('invoices');
          store.state.budgets = await db.getAll('budgets');
        }
        if (bus) {
          bus.emit('expenses:changed', { action: 'restore' });
          bus.emit('invoices:changed', { action: 'restore' });
          bus.emit('budgets:changed', { action: 'restore' });
        }
        utils.showToast(`Restored ${res.restoredExpenses} expenses, ${res.restoredInvoices} invoices.`, 'success');
      } catch (err) {
        utils.showToast('Restore failed: ' + err.message, 'danger');
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file);
  }

  // --- 23. UI & SIDEBAR HELPERS ---
  function updateUserBadge(name) {
    const clean = (name || '').trim() || 'User';
    const avatar = document.getElementById('user-avatar-badge');
    const label = document.getElementById('user-name-badge');
    if (avatar) avatar.textContent = clean.charAt(0).toUpperCase();
    if (label) label.textContent = clean;
  }

  function updateSidebarBadges() {
    if (!store || !store.selectors) return;
    const overdueList = store.selectors.getOverdueInvoices();
    const pill = document.getElementById('nav-overdue-pill');
    if (!pill) return;

    if (overdueList.length > 0) {
      pill.style.display = 'inline-flex';
      pill.textContent = String(overdueList.length);
    } else {
      pill.style.display = 'none';
    }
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

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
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
