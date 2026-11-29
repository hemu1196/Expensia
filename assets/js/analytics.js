/**
 * Expensia - Analytics & Spending Insights Module
 * Multi-dimensional analysis, spending trends & payment method breakdown
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaAnalytics = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  async function getAnalyticsData(filterType = 'this_month', customStart = null, customEnd = null) {
    const db = root.ExpensiaDB;
    const utils = root.ExpensiaUtils;
    if (!db || !utils) return null;

    const allExpenses = await db.getAll('expenses');
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    let startDate = '';
    let endDate = '';

    function pad2(n) { return String(n).padStart(2, '0'); }

    switch (filterType) {
      case 'last_month': {
        const pMonth = (curMonth - 1 + 12) % 12;
        const pYear = curMonth === 0 ? curYear - 1 : curYear;
        const daysInPMonth = utils.getDaysInMonth(pYear, pMonth);
        startDate = `${pYear}-${pad2(pMonth + 1)}-01`;
        endDate = `${pYear}-${pad2(pMonth + 1)}-${pad2(daysInPMonth)}`;
        break;
      }
      case 'last_3_months': {
        const threeMonthsAgo = new Date(curYear, curMonth - 2, 1);
        startDate = `${threeMonthsAgo.getFullYear()}-${pad2(threeMonthsAgo.getMonth() + 1)}-01`;
        endDate = utils.getTodayISO();
        break;
      }
      case 'this_year': {
        startDate = `${curYear}-01-01`;
        endDate = `${curYear}-12-31`;
        break;
      }
      case 'all_time': {
        startDate = '1970-01-01';
        endDate = '2099-12-31';
        break;
      }
      case 'custom': {
        startDate = customStart || `${curYear}-${pad2(curMonth + 1)}-01`;
        endDate = customEnd || utils.getTodayISO();
        break;
      }
      case 'this_month':
      default: {
        const daysInMonth = utils.getDaysInMonth(curYear, curMonth);
        startDate = `${curYear}-${pad2(curMonth + 1)}-01`;
        endDate = `${curYear}-${pad2(curMonth + 1)}-${pad2(daysInMonth)}`;
        break;
      }
    }

    const filteredExpenses = allExpenses.filter((e) => e.date && e.date >= startDate && e.date <= endDate);

    let totalPaise = 0;
    const categoryTotals = {};
    const paymentMethodTotals = {};
    const dailyTotals = {};
    const dayOfWeekTotals = [0, 0, 0, 0, 0, 0, 0]; // Sun=0, Mon=1...

    filteredExpenses.forEach((e) => {
      const p = e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
      totalPaise += p;

      // Category
      const cat = e.category || 'cat_other';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + p;

      // Payment method
      const method = e.paymentMethod || 'Cash';
      paymentMethodTotals[method] = (paymentMethodTotals[method] || 0) + p;

      // Daily totals
      dailyTotals[e.date] = (dailyTotals[e.date] || 0) + p;

      // Day of week
      const d = new Date(e.date);
      if (!isNaN(d.getTime())) {
        const dow = d.getDay();
        dayOfWeekTotals[dow] += p;
      }
    });

    // Highest spending day
    let highestDayDate = null;
    let highestDayPaise = 0;
    for (const [dateStr, p] of Object.entries(dailyTotals)) {
      if (p > highestDayPaise) {
        highestDayPaise = p;
        highestDayDate = dateStr;
      }
    }

    // Highest category
    let highestCat = null;
    let highestCatPaise = 0;
    for (const [catId, p] of Object.entries(categoryTotals)) {
      if (p > highestCatPaise) {
        highestCatPaise = p;
        highestCat = catId;
      }
    }

    // Number of active unique days with expenses
    const activeDaysCount = Object.keys(dailyTotals).length || 1;
    const avgDailyPaise = Math.round(totalPaise / activeDaysCount);

    return {
      filterType,
      startDate,
      endDate,
      totalExpensesCount: filteredExpenses.length,
      totalPaise,
      totalFormatted: utils.formatINR(totalPaise, { isPaise: true }),
      avgDailyFormatted: utils.formatINR(avgDailyPaise, { isPaise: true }),
      highestDayFormatted: highestDayDate ? `${utils.formatDate(highestDayDate, 'DD MMM')} (${utils.formatINR(highestDayPaise, { isPaise: true })})` : '—',
      highestCategory: highestCat,
      highestCategoryFormatted: highestCatPaise > 0 ? utils.formatINR(highestCatPaise, { isPaise: true }) : '—',
      categoryTotals,
      paymentMethodTotals,
      dailyTotals,
      dayOfWeekTotals,
      expenses: filteredExpenses
    };
  }

  return {
    getAnalyticsData
  };
});
