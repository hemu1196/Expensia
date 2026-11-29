/**
 * EXPENSIA - Interactive Calendar Module
 * Namespace: window.Expensia.calendar
 */

(function (E) {
  'use strict';

  let currentYear = new Date().getFullYear();
  let currentMonth = new Date().getMonth();

  function getMonthInfo() {
    return { year: currentYear, month: currentMonth };
  }

  function setMonth(year, month) {
    currentYear = parseInt(year, 10);
    currentMonth = parseInt(month, 10);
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
    const now = new Date();
    currentYear = now.getFullYear();
    currentMonth = now.getMonth();
    return getMonthInfo();
  }

  async function getDaysData() {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    const storage = E.storage || (typeof window !== 'undefined' && window.Expensia && window.Expensia.storage);
    if (!db || !utils) return [];

    const settings = storage ? storage.getSettings() : null;
    const firstDayOfWeek = (settings && settings.firstDayOfWeek !== undefined) ? settings.firstDayOfWeek : 1;

    const daysInMonth = utils.getDaysInMonth(currentYear, currentMonth);
    const startOffset = utils.getFirstDayOfMonth(currentYear, currentMonth, firstDayOfWeek);
    const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;

    const allExpenses = await db.getAll('expenses');
    const monthExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(monthKey));

    const dailyMap = {};
    monthExpenses.forEach((e) => {
      if (!dailyMap[e.date]) dailyMap[e.date] = [];
      dailyMap[e.date].push(e);
    });

    const todayISO = utils.getTodayISO();
    const days = [];

    // Leading offset slots
    for (let i = 0; i < startOffset; i++) {
      days.push({ isBlank: true });
    }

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

  const calendar = {
    getMonthInfo,
    setMonth,
    nextMonth,
    prevMonth,
    goToToday,
    getDaysData
  };

  E.calendar = calendar;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, calendar);
    module.exports.calendar = calendar;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
