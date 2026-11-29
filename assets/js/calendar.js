/**
 * Expensia - Calendar Expense View Module
 * Full Interactive Monthly Calendar with Daily Totals & Transaction Drilldown
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaCalendar = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  let currentYear = new Date().getFullYear();
  let currentMonth = new Date().getMonth(); // 0-based

  function getCalendarMonth() {
    return { year: currentYear, month: currentMonth };
  }

  function setCalendarMonth(year, month) {
    currentYear = parseInt(year, 10);
    currentMonth = parseInt(month, 10);
  }

  function nextMonth() {
    currentMonth++;
    if (currentMonth > 11) {
      currentMonth = 0;
      currentYear++;
    }
    return getCalendarMonth();
  }

  function prevMonth() {
    currentMonth--;
    if (currentMonth < 0) {
      currentMonth = 11;
      currentYear--;
    }
    return getCalendarMonth();
  }

  function goToToday() {
    const now = new Date();
    currentYear = now.getFullYear();
    currentMonth = now.getMonth();
    return getCalendarMonth();
  }

  async function getCalendarDaysData() {
    const db = root.ExpensiaDB;
    const utils = root.ExpensiaUtils;
    const storage = root.ExpensiaStorage;
    if (!db || !utils) return [];

    const settings = storage ? storage.getSettings() : null;
    const firstDayOfWeek = (settings && settings.firstDayOfWeek !== undefined) ? settings.firstDayOfWeek : 1; // 1 = Monday

    const daysInMonth = utils.getDaysInMonth(currentYear, currentMonth);
    const startOffset = utils.getFirstDayOfMonth(currentYear, currentMonth, firstDayOfWeek);

    const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
    const allExpenses = await db.getAll('expenses');
    const monthExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(monthKey));

    // Group expenses by date
    const dailyMap = {};
    monthExpenses.forEach((e) => {
      if (!dailyMap[e.date]) dailyMap[e.date] = [];
      dailyMap[e.date].push(e);
    });

    const todayISO = utils.getTodayISO();
    const days = [];

    // Leading empty/offset slots
    for (let i = 0; i < startOffset; i++) {
      days.push({ isBlank: true });
    }

    // Days of the month
    for (let d = 1; d <= daysInMonth; d++) {
      const dayPad = String(d).padStart(2, '0');
      const dateISO = `${monthKey}-${dayPad}`;
      const dayTx = dailyMap[dateISO] || [];

      let totalPaise = 0;
      dayTx.forEach((e) => {
        totalPaise += e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
      });

      days.push({
        isBlank: false,
        dayNumber: d,
        dateISO,
        isToday: dateISO === todayISO,
        hasExpenses: dayTx.length > 0,
        txCount: dayTx.length,
        totalPaise,
        totalFormatted: totalPaise > 0 ? utils.formatINR(totalPaise, { isPaise: true }) : '',
        transactions: dayTx
      });
    }

    return {
      year: currentYear,
      month: currentMonth,
      monthName: utils.getMonthName(currentMonth),
      days
    };
  }

  return {
    getCalendarMonth,
    setCalendarMonth,
    nextMonth,
    prevMonth,
    goToToday,
    getCalendarDaysData
  };
});
