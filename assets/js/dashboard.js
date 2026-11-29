/**
 * Expensia - Financial Dashboard Module
 * Real-time metrics, dynamic charts, recent transactions & budget progress.
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaDashboard = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  let selectedYear = new Date().getFullYear();
  let selectedMonth = new Date().getMonth(); // 0-based

  function getSelectedPeriod() {
    return {
      year: selectedYear,
      month: selectedMonth,
      monthKey: `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`
    };
  }

  function setPeriod(year, month) {
    selectedYear = parseInt(year, 10);
    selectedMonth = parseInt(month, 10);
  }

  async function calculateDashboardMetrics() {
    const db = root.ExpensiaDB;
    const utils = root.ExpensiaUtils;
    if (!db || !utils) return null;

    const allExpenses = await db.getAll('expenses');
    const { year, month, monthKey } = getSelectedPeriod();

    // Previous month info
    const prevMonthIdx = (month - 1 + 12) % 12;
    const prevYear = month === 0 ? year - 1 : year;
    const prevMonthKey = `${prevYear}-${String(prevMonthIdx + 1).padStart(2, '0')}`;

    // Filter current month
    const currentMonthExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(monthKey));
    // Filter previous month
    const prevMonthExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(prevMonthKey));
    // Filter current year
    const currentYearExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(String(year)));

    // Total paise calculations
    let totalMonthPaise = 0;
    currentMonthExpenses.forEach((e) => {
      totalMonthPaise += e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
    });

    let totalPrevMonthPaise = 0;
    prevMonthExpenses.forEach((e) => {
      totalPrevMonthPaise += e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
    });

    let totalYearPaise = 0;
    currentYearExpenses.forEach((e) => {
      totalYearPaise += e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
    });

    // Month-over-month comparison %
    let momPercentage = null;
    if (totalPrevMonthPaise > 0) {
      momPercentage = Math.round(((totalMonthPaise - totalPrevMonthPaise) / totalPrevMonthPaise) * 100);
    }

    // Daily average spending
    const daysInCurrentMonth = utils.getDaysInMonth(year, month);
    const now = new Date();
    const isCurrentCalendarMonth = (now.getFullYear() === year && now.getMonth() === month);
    const elapsedDays = isCurrentCalendarMonth ? Math.max(1, now.getDate()) : daysInCurrentMonth;
    const dailyAveragePaise = Math.round(totalMonthPaise / elapsedDays);

    // Category breakdown
    const categoryTotals = {};
    currentMonthExpenses.forEach((e) => {
      const c = e.category || 'cat_other';
      const p = e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
      categoryTotals[c] = (categoryTotals[c] || 0) + p;
    });

    let highestCategory = null;
    let highestCategoryPaise = 0;
    for (const [catId, p] of Object.entries(categoryTotals)) {
      if (p > highestCategoryPaise) {
        highestCategoryPaise = p;
        highestCategory = catId;
      }
    }

    // Budget calculation
    const overallBudget = await db.getById('budgets', `b_overall_${monthKey}`);
    const budgetPaise = overallBudget ? (overallBudget.amountPaise || utils.toPaise(overallBudget.amount)) : 0;
    const remainingBudgetPaise = budgetPaise > 0 ? (budgetPaise - totalMonthPaise) : null;
    const budgetUtilizationPct = budgetPaise > 0 ? Math.round((totalMonthPaise / budgetPaise) * 100) : null;

    // Daily spending timeline for current month
    const dailySpending = new Array(daysInCurrentMonth).fill(0);
    currentMonthExpenses.forEach((e) => {
      const dayNum = parseInt(e.date.split('-')[2], 10);
      if (dayNum >= 1 && dayNum <= daysInCurrentMonth) {
        dailySpending[dayNum - 1] += (e.amount || 0);
      }
    });

    // Recent 5 transactions across all time
    const recentTransactions = allExpenses
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 5);

    return {
      totalMonthPaise,
      totalMonthFormatted: utils.formatINR(totalMonthPaise, { isPaise: true }),
      totalYearPaise,
      totalYearFormatted: utils.formatINR(totalYearPaise, { isPaise: true }),
      transactionCount: currentMonthExpenses.length,
      dailyAverageFormatted: utils.formatINR(dailyAveragePaise, { isPaise: true }),
      momPercentage,
      highestCategory,
      highestCategoryFormatted: highestCategoryPaise > 0 ? utils.formatINR(highestCategoryPaise, { isPaise: true }) : '—',
      budgetPaise,
      budgetFormatted: budgetPaise > 0 ? utils.formatINR(budgetPaise, { isPaise: true }) : 'Not set',
      remainingBudgetPaise,
      remainingBudgetFormatted: remainingBudgetPaise !== null ? utils.formatINR(remainingBudgetPaise, { isPaise: true }) : '—',
      budgetUtilizationPct,
      dailySpending,
      categoryTotals,
      recentTransactions
    };
  }

  return {
    getSelectedPeriod,
    setPeriod,
    calculateDashboardMetrics
  };
});
