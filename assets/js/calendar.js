/**
 * EXPENSIA - Interactive Calendar & Day Planner Module
 * Pure vanilla JavaScript, offline-first, store + event bus integrated.
 * Namespace: window.Expensia.calendar
 */

(function (E) {
  'use strict';

  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const MONTH_SHORT_NAMES = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  // State initialized from the real current date
  const now = new Date();
  let currentYear = now.getFullYear();
  let currentMonth = now.getMonth(); // 0 to 11
  let selectedDateISO = getTodayISOString();
  let isSidePanelOpen = false;
  let isSubscribedToEvents = false;

  function getTodayISOString() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getMonthInfo() {
    return {
      year: currentYear,
      month: currentMonth,
      monthName: MONTH_NAMES[currentMonth] || 'Month',
      monthShortName: MONTH_SHORT_NAMES[currentMonth] || 'M'
    };
  }

  function setMonth(year, month) {
    const y = parseInt(year, 10);
    const m = parseInt(month, 10);
    if (!isNaN(y)) currentYear = y;
    if (!isNaN(m) && m >= 0 && m <= 11) currentMonth = m;
    return getMonthInfo();
  }

  function nextMonth() {
    currentMonth++;
    if (currentMonth > 11) {
      currentMonth = 0;
      currentYear++;
    }
    return getMonthInfo();
  }

  function prevMonth() {
    currentMonth--;
    if (currentMonth < 0) {
      currentMonth = 11;
      currentYear--;
    }
    return getMonthInfo();
  }

  function goToToday() {
    const d = new Date();
    currentYear = d.getFullYear();
    currentMonth = d.getMonth();
    selectedDateISO = getTodayISOString();
    return getMonthInfo();
  }

  function getSelectedDate() {
    return selectedDateISO;
  }

  function closeSidePanel() {
    isSidePanelOpen = false;
    if (typeof document !== 'undefined') {
      const panel = document.getElementById('calendar-side-panel');
      const backdrop = document.getElementById('calendar-side-backdrop');
      if (panel) panel.classList.remove('active');
      if (backdrop) backdrop.classList.remove('active');
    }
  }

  function openSidePanel() {
    isSidePanelOpen = true;
    if (typeof document !== 'undefined') {
      const panel = document.getElementById('calendar-side-panel');
      const backdrop = document.getElementById('calendar-side-backdrop');
      if (panel) panel.classList.add('active');
      if (backdrop) backdrop.classList.add('active');
    }
  }

  /**
   * Compact Indian currency formatter for day cells
   * e.g. ₹500, ₹1.2K, ₹25K, ₹1.5L, ₹2Cr
   */
  function formatCompactINR(paise) {
    if (!paise || paise <= 0) return '';
    const rupees = paise / 100;
    if (rupees < 1000) {
      return '₹' + Math.round(rupees);
    }
    if (rupees < 100000) {
      const k = rupees / 1000;
      return '₹' + (k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)) + 'K';
    }
    if (rupees < 10000000) {
      const l = rupees / 100000;
      return '₹' + (l % 1 === 0 ? l.toFixed(0) : l.toFixed(1)) + 'L';
    }
    const cr = rupees / 10000000;
    return '₹' + (cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2)) + 'Cr';
  }

  /**
   * Calendar grid calculation logic (pure and node testable)
   */
  function buildGridData(year, month, expensesList = [], firstDayOfWeek = 1, todayISO = null) {
    const utils = E.utils;
    const y = parseInt(year, 10);
    const m = parseInt(month, 10);

    const isLeap = (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
    const daysInMonth = new Date(y, m + 1, 0).getDate();

    // First day of month (0 = Sun, 1 = Mon ... 6 = Sat)
    const firstDayIndex = new Date(y, m, 1).getDay();
    const startOffset = (firstDayIndex - firstDayOfWeek + 7) % 7;

    const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    const curTodayISO = todayISO || (utils ? utils.getTodayISO() : getTodayISOString());

    // Filter expenses for this month
    const monthExpenses = (expensesList || []).filter((e) => e.date && e.date.startsWith(monthKey));

    const dailyMap = {};
    let monthTotalPaise = 0;
    let maxDayPaise = 0;

    monthExpenses.forEach((e) => {
      const d = e.date;
      if (!dailyMap[d]) dailyMap[d] = [];
      dailyMap[d].push(e);

      const paise = e.amountPaise !== undefined ? e.amountPaise : (utils ? utils.toPaise(e.amount) : Math.round(Number(e.amount || 0) * 100));
      monthTotalPaise += paise;
    });

    // Compute max daily spend for 5-step heatmap
    Object.keys(dailyMap).forEach((dateKey) => {
      let daySum = 0;
      dailyMap[dateKey].forEach((e) => {
        const p = e.amountPaise !== undefined ? e.amountPaise : (utils ? utils.toPaise(e.amount) : Math.round(Number(e.amount || 0) * 100));
        daySum += p;
      });
      if (daySum > maxDayPaise) maxDayPaise = daySum;
    });

    const days = [];

    // 1. Leading blank cells
    for (let i = 0; i < startOffset; i++) {
      days.push({
        isBlank: true,
        dayNumber: null,
        dateISO: null
      });
    }

    // 2. Active month days
    for (let d = 1; d <= daysInMonth; d++) {
      const dateISO = `${monthKey}-${String(d).padStart(2, '0')}`;
      const dayTx = dailyMap[dateISO] || [];

      let dayPaise = 0;
      const categoryMap = {};

      dayTx.forEach((e) => {
        const p = e.amountPaise !== undefined ? e.amountPaise : (utils ? utils.toPaise(e.amount) : Math.round(Number(e.amount || 0) * 100));
        dayPaise += p;
        if (e.category) {
          categoryMap[e.category] = (categoryMap[e.category] || 0) + 1;
        }
      });

      // 5-level heat calculation (0: none, 1: <=25%, 2: <=50%, 3: <=75%, 4: >75%)
      let heatLevel = 0;
      if (dayPaise > 0 && maxDayPaise > 0) {
        const ratio = dayPaise / maxDayPaise;
        if (ratio <= 0.25) heatLevel = 1;
        else if (ratio <= 0.50) heatLevel = 2;
        else if (ratio <= 0.75) heatLevel = 3;
        else heatLevel = 4;
      }

      // Up to 3 unique category identifiers
      const uniqueCats = Object.keys(categoryMap).slice(0, 3);

      days.push({
        isBlank: false,
        dayNumber: d,
        dateISO,
        isToday: dateISO === curTodayISO,
        isSelected: dateISO === selectedDateISO,
        txCount: dayTx.length,
        totalPaise: dayPaise,
        compactTotal: formatCompactINR(dayPaise),
        totalFormatted: dayPaise > 0 ? (utils ? utils.formatINR(dayPaise, { isPaise: true }) : `₹${(dayPaise / 100).toFixed(2)}`) : '',
        categories: uniqueCats,
        heatLevel,
        transactions: dayTx
      });
    }

    // 3. Trailing blank cells to complete 7-day grid rows
    const totalSlots = days.length;
    const remainder = totalSlots % 7;
    const trailingCount = remainder === 0 ? 0 : 7 - remainder;

    for (let j = 0; j < trailingCount; j++) {
      days.push({
        isBlank: true,
        dayNumber: null,
        dateISO: null
      });
    }

    return {
      year: y,
      month: m,
      monthName: MONTH_NAMES[m] || 'Month',
      monthShortName: MONTH_SHORT_NAMES[m] || 'M',
      isLeap,
      daysInMonth,
      startOffset,
      leadingBlanks: startOffset,
      trailingBlanks: trailingCount,
      totalSlots: days.length,
      monthTotalPaise,
      maxDayPaise,
      days
    };
  }

  /**
   * Helper to fetch category color and display name
   */
  function getCategoryMeta(catId) {
    const store = E.store;
    const db = E.db;
    const categories = (store && store.state && store.state.categories && store.state.categories.length)
      ? store.state.categories
      : (db && db.DEFAULT_CATEGORIES ? db.DEFAULT_CATEGORIES : []);

    const found = categories.find((c) => c.id === catId || c.id === 'cat_' + catId || c.name.toLowerCase() === (catId || '').toLowerCase());
    if (found) {
      return {
        id: found.id,
        name: found.name,
        color: found.color || '#64748B',
        iconName: found.iconName || 'other'
      };
    }
    return {
      id: catId || 'cat_other',
      name: catId ? (catId.charAt(0).toUpperCase() + catId.slice(1).replace('cat_', '')) : 'Other',
      color: '#64748B',
      iconName: 'other'
    };
  }

  /**
   * Select a date and populate the side panel
   */
  function selectDay(dateISO) {
    if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return;

    selectedDateISO = dateISO;

    // Check if the selected date belongs to a different month/year
    const parts = dateISO.split('-');
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;

    if (y !== currentYear || m !== currentMonth) {
      currentYear = y;
      currentMonth = m;
    }

    openSidePanel();
    renderSidePanel();
    updateGridSelection();
  }

  /**
   * Fast update of selected highlight in existing grid cells
   */
  function updateGridSelection() {
    if (typeof document === 'undefined') return;
    const cells = document.querySelectorAll('.calendar-day-cell:not(.blank)');
    cells.forEach((cell) => {
      const cellDate = cell.getAttribute('data-date');
      if (cellDate === selectedDateISO) {
        cell.classList.add('selected');
        cell.focus();
      } else {
        cell.classList.remove('selected');
      }
    });
  }

  /**
   * Render the day details into the side panel
   */
  function renderSidePanel() {
    if (typeof document === 'undefined') return;
    const utils = E.utils;
    const store = E.store;

    const titleEl = document.getElementById('calendar-side-date-title');
    const subtitleEl = document.getElementById('calendar-side-subtitle');
    const totalValEl = document.getElementById('calendar-side-total-val');
    const addBtn = document.getElementById('calendar-side-add-btn');
    const listEl = document.getElementById('calendar-side-list');

    if (!titleEl || !listEl) return;

    const allExpenses = (store && store.state && store.state.expenses) ? store.state.expenses : [];
    const dayExpenses = allExpenses.filter((e) => e.date === selectedDateISO);

    // Formatted date title e.g. "Tuesday, 24 November 2026"
    const parts = selectedDateISO.split('-');
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    const dayOfWeek = new Date(y, m, d).getDay();
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const weekdayName = weekdays[dayOfWeek] || '';
    const formattedTitle = `${weekdayName}, ${d} ${MONTH_NAMES[m]} ${y}`;
    titleEl.textContent = formattedTitle;

    const txCount = dayExpenses.length;
    if (subtitleEl) {
      subtitleEl.textContent = `${txCount} transaction${txCount === 1 ? '' : 's'}`;
    }

    // Calculate day total in integer paise
    let dayTotalPaise = 0;
    dayExpenses.forEach((e) => {
      const p = e.amountPaise !== undefined ? e.amountPaise : (utils ? utils.toPaise(e.amount) : Math.round(Number(e.amount || 0) * 100));
      dayTotalPaise += p;
    });

    if (totalValEl) {
      totalValEl.textContent = utils ? utils.formatINR(dayTotalPaise, { isPaise: true }) : `₹${(dayTotalPaise / 100).toFixed(2)}`;
    }

    if (addBtn) {
      addBtn.setAttribute('data-param', selectedDateISO);
    }

    if (dayExpenses.length === 0) {
      listEl.innerHTML = `
        <div class="calendar-side-empty">
          <p style="color: var(--text-muted); font-size: 0.88rem; margin: 1.5rem 0;">No expenses recorded on this date.</p>
        </div>
      `;
      return;
    }

    const itemsHtml = dayExpenses.map((e) => {
      const meta = getCategoryMeta(e.category);
      const title = utils ? utils.escapeHTML(e.title || 'Expense') : (e.title || 'Expense');
      const payMethod = utils ? utils.escapeHTML(e.paymentMethod || 'Other') : (e.paymentMethod || 'Other');
      const amtPaise = e.amountPaise !== undefined ? e.amountPaise : (utils ? utils.toPaise(e.amount) : Math.round(Number(e.amount || 0) * 100));
      const amtFormatted = utils ? utils.formatINR(amtPaise, { isPaise: true }) : `₹${(amtPaise / 100).toFixed(2)}`;
      const iconSvg = utils && typeof utils.getSvgIcon === 'function' ? utils.getSvgIcon(meta.iconName, 13) : '';

      return `
        <div class="calendar-side-item" data-expense-id="${e.id}">
          <div class="calendar-side-item-top">
            <span class="calendar-side-cat-pill" style="background-color: ${meta.color}18; color: ${meta.color}; border: 1px solid ${meta.color}35;">
              ${iconSvg}
              <span>${utils ? utils.escapeHTML(meta.name) : meta.name}</span>
            </span>
            <span class="calendar-side-item-amount tabular-nums">${amtFormatted}</span>
          </div>

          <div class="calendar-side-item-title">${title}</div>

          <div class="calendar-side-item-bottom">
            <span>${payMethod}</span>
            <div class="calendar-side-item-actions">
              <button class="btn btn-ghost btn-sm" data-action="edit-expense" data-param="${e.id}" title="Edit Expense" style="padding: 0.2rem 0.4rem; height: auto;">
                ✏️
              </button>
              <button class="btn btn-ghost btn-sm" data-action="delete-expense" data-param="${e.id}" title="Delete Expense" style="padding: 0.2rem 0.4rem; height: auto; color: var(--danger-500);">
                🗑️
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    listEl.innerHTML = itemsHtml;
  }

  /**
   * Main Render Method for Calendar View
   */
  async function renderCalendar() {
    if (typeof document === 'undefined') return;
    const utils = E.utils;
    const store = E.store;
    const storage = E.storage;

    try {
      // 1. Resolve Settings (e.g. firstDayOfWeek: 0 = Sun, 1 = Mon)
      const settings = (store && store.state && store.state.settings)
        ? store.state.settings
        : (storage ? storage.getSettings() : null);

      const firstDayOfWeek = (settings && settings.firstDayOfWeek !== undefined) ? parseInt(settings.firstDayOfWeek, 10) : 1;

      // 2. Fetch expenses from in-memory reactive store or fallback
      const expensesList = (store && store.state && store.state.expenses) ? store.state.expenses : [];

      // 3. Compute Month Grid Data
      const gridData = buildGridData(currentYear, currentMonth, expensesList, firstDayOfWeek);

      // 4. Update Header Elements
      const monthLabel = document.getElementById('calendar-view-month-label');
      if (monthLabel) {
        monthLabel.textContent = `${gridData.monthName} ${gridData.year}`;
      }

      // Update Month dropdown
      const monthSelect = document.getElementById('calendar-month-select');
      if (monthSelect) {
        monthSelect.value = String(currentMonth);
      }

      // Update Year dropdown (populate range of ±5 years if needed)
      const yearSelect = document.getElementById('calendar-year-select');
      if (yearSelect) {
        if (!yearSelect.options || yearSelect.options.length === 0) {
          const startY = currentYear - 5;
          const endY = currentYear + 5;
          let yearOpts = '';
          for (let y = startY; y <= endY; y++) {
            yearOpts += `<option value="${y}" ${y === currentYear ? 'selected' : ''}>${y}</option>`;
          }
          yearSelect.innerHTML = yearOpts;
        } else {
          yearSelect.value = String(currentYear);
        }
      }

      // Update Monthly Total Chip
      const totalValEl = document.getElementById('calendar-month-total-val');
      if (totalValEl) {
        totalValEl.textContent = utils ? utils.formatINR(gridData.monthTotalPaise, { isPaise: true }) : `₹${(gridData.monthTotalPaise / 100).toFixed(2)}`;
      }

      // 5. Render Grid Container
      const gridBox = document.getElementById('calendar-grid-box');
      if (!gridBox) return;

      // Weekday headers
      const weekdayHeaders = firstDayOfWeek === 0
        ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
        : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

      const headersHtml = `
        <div class="calendar-weekdays-row" role="row">
          ${weekdayHeaders.map((d) => `<div class="calendar-weekday-cell" role="columnheader">${d}</div>`).join('')}
        </div>
      `;

      // Day cells
      const cellsHtml = gridData.days.map((d) => {
        if (d.isBlank) {
          return `<div class="calendar-day-cell blank" aria-hidden="true"></div>`;
        }

        // Up to 3 category colored dots
        const dotsHtml = (d.categories || []).map((catId) => {
          const meta = getCategoryMeta(catId);
          return `<span class="calendar-category-dot" style="background-color: ${meta.color};" title="${utils ? utils.escapeHTML(meta.name) : meta.name}"></span>`;
        }).join('');

        const isSelected = d.dateISO === selectedDateISO;

        return `
          <div class="calendar-day-cell heat-${d.heatLevel} ${d.isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}"
               role="gridcell"
               tabindex="0"
               data-action="calendar-select-day"
               data-param="${d.dateISO}"
               data-date="${d.dateISO}"
               aria-label="${d.dateISO}, ${d.txCount} transactions, total ${d.totalFormatted || 'zero'}">
            <div class="calendar-day-header">
              <span class="calendar-day-num">${d.dayNumber}</span>
              ${d.txCount > 0 ? `<span class="calendar-day-badge">${d.txCount}</span>` : ''}
            </div>

            <div class="calendar-day-dots">
              ${dotsHtml}
            </div>

            <div class="calendar-day-total tabular-nums">
              ${d.compactTotal || ''}
            </div>
          </div>
        `;
      }).join('');

      gridBox.innerHTML = `
        ${headersHtml}
        <div class="calendar-days-grid" role="grid">
          ${cellsHtml}
        </div>
      `;

      // 6. Handle Empty Month Hint
      const emptyHint = document.getElementById('calendar-empty-hint');
      if (emptyHint) {
        if (gridData.monthTotalPaise === 0) {
          emptyHint.style.display = 'block';
          emptyHint.innerHTML = `
            <span>No expenses recorded for <strong>${gridData.monthName} ${gridData.year}</strong>. Click any date or use the "+ Add Expense" button to record an expense.</span>
          `;
        } else {
          emptyHint.style.display = 'none';
        }
      }

      // 7. Render Side Panel for the currently selected date
      renderSidePanel();

    } catch (err) {
      console.error('[Expensia.calendar] Render error:', err);
      const container = document.getElementById('calendar-grid-box') || document.getElementById('view-calendar');
      if (container) {
        container.innerHTML = `
          <div class="calendar-error-card">
            <div class="calendar-error-icon">⚠️</div>
            <h4 class="calendar-error-title">Unable to render calendar</h4>
            <p class="calendar-error-desc">${utils ? utils.escapeHTML(err.message || 'An unexpected error occurred.') : 'An error occurred.'}</p>
            <button class="btn btn-primary btn-sm" data-action="calendar-retry">Retry</button>
          </div>
        `;
      }
    }
  }

  /**
   * Setup Event Bus and Keyboard Listeners
   */
  function setupSubscriptions() {
    if (isSubscribedToEvents) return;
    const bus = E.bus;

    if (bus && typeof bus.on === 'function') {
      bus.on('expenses:changed', () => {
        renderCalendar();
      });

      bus.on('budgets:changed', () => {
        renderCalendar();
      });

      bus.on('settings:changed', () => {
        renderCalendar();
      });

      bus.on('day:changed', () => {
        renderCalendar();
      });

      isSubscribedToEvents = true;
    }

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      // Month and Year dropdown changes
      const monthSel = document.getElementById('calendar-month-select');
      if (monthSel) {
        monthSel.addEventListener('change', (e) => {
          setMonth(currentYear, e.target.value);
          renderCalendar();
        });
      }

      const yearSel = document.getElementById('calendar-year-select');
      if (yearSel) {
        yearSel.addEventListener('change', (e) => {
          setMonth(e.target.value, currentMonth);
          renderCalendar();
        });
      }

      // Keyboard navigation
      document.addEventListener('keydown', handleKeyboardNav);
    }
  }

  /**
   * Keyboard Navigation handler:
   * Arrow keys move between days, Enter opens the day, PageUp/PageDown change month, T goes to today.
   */
  function handleKeyboardNav(e) {
    if (typeof document === 'undefined') return;

    // Only active when view-calendar is active
    const calendarView = document.getElementById('view-calendar');
    if (!calendarView || !calendarView.classList.contains('active')) return;

    // Do not interfere if user is typing into input or select
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
      return;
    }

    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    let curDay = 1;

    if (selectedDateISO) {
      const parts = selectedDateISO.split('-');
      if (parseInt(parts[0], 10) === currentYear && parseInt(parts[1], 10) - 1 === currentMonth) {
        curDay = parseInt(parts[2], 10) || 1;
      }
    }

    let handled = false;

    switch (e.key) {
      case 'ArrowLeft':
        curDay = Math.max(1, curDay - 1);
        selectDay(`${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(curDay).padStart(2, '0')}`);
        handled = true;
        break;

      case 'ArrowRight':
        curDay = Math.min(daysInMonth, curDay + 1);
        selectDay(`${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(curDay).padStart(2, '0')}`);
        handled = true;
        break;

      case 'ArrowUp':
        curDay = Math.max(1, curDay - 7);
        selectDay(`${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(curDay).padStart(2, '0')}`);
        handled = true;
        break;

      case 'ArrowDown':
        curDay = Math.min(daysInMonth, curDay + 7);
        selectDay(`${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(curDay).padStart(2, '0')}`);
        handled = true;
        break;

      case 'Enter':
      case ' ':
        if (selectedDateISO) {
          openSidePanel();
          renderSidePanel();
          handled = true;
        }
        break;

      case 'PageUp':
        prevMonth();
        renderCalendar();
        handled = true;
        break;

      case 'PageDown':
        nextMonth();
        renderCalendar();
        handled = true;
        break;

      case 't':
      case 'T':
        goToToday();
        renderCalendar();
        handled = true;
        break;

      case 'Escape':
        closeSidePanel();
        handled = true;
        break;
    }

    if (handled) {
      e.preventDefault();
    }
  }

  // --- 8. EXPOSE ON Expensia NAMESPACE & MODULE EXPORTS ---
  const calendar = {
    MONTH_NAMES,
    MONTH_SHORT_NAMES,
    getMonthInfo,
    setMonth,
    nextMonth,
    prevMonth,
    goToToday,
    getSelectedDate,
    selectDay,
    openSidePanel,
    closeSidePanel,
    formatCompactINR,
    buildGridData,
    renderCalendar,
    render: renderCalendar,
    init: setupSubscriptions
  };

  E.calendar = calendar;

  // Auto-setup subscriptions in browser environment
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', setupSubscriptions);
    } else {
      setupSubscriptions();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, calendar);
    module.exports.calendar = calendar;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
