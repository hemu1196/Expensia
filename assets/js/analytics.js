/**
 * EXPENSIA - Analytics & Plain-Language Insights Module
 * Namespace: window.Expensia.analytics
 */

(function (E) {
  'use strict';

  async function getAnalyticsData(filterType = 'this_month') {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    const expensesMod = E.expenses || (typeof window !== 'undefined' && window.Expensia && window.Expensia.expenses);
    if (!db || !utils) return null;

    const allExpenses = await db.getAll('expenses');
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    function pad2(n) { return String(n).padStart(2, '0'); }

    let startDate = '';
    let endDate = '';

    switch (filterType) {
      case 'last_month': {
        const pMonth = (curMonth - 1 + 12) % 12;
        const pYear = curMonth === 0 ? curYear - 1 : curYear;
        const days = utils.getDaysInMonth(pYear, pMonth);
        startDate = `${pYear}-${pad2(pMonth + 1)}-01`;
        endDate = `${pYear}-${pad2(pMonth + 1)}-${pad2(days)}`;
        break;
      }
      case 'last_3_months': {
        const threeAgo = new Date(curYear, curMonth - 2, 1);
        startDate = `${threeAgo.getFullYear()}-${pad2(threeAgo.getMonth() + 1)}-01`;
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
      case 'this_month':
      default: {
        const days = utils.getDaysInMonth(curYear, curMonth);
        startDate = `${curYear}-${pad2(curMonth + 1)}-01`;
        endDate = `${curYear}-${pad2(curMonth + 1)}-${pad2(days)}`;
        break;
      }
    }

    const filtered = allExpenses.filter((e) => e.date && e.date >= startDate && e.date <= endDate);

    let totalPaise = 0;
    const catMap = {};
    const methodMap = {};
    const dailyMap = {};
    const weekdayMap = [0, 0, 0, 0, 0, 0, 0];

    filtered.forEach((e) => {
      const p = e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
      totalPaise += p;

      const c = e.category || 'cat_other';
      catMap[c] = (catMap[c] || 0) + p;

      const m = e.paymentMethod || 'Cash';
      methodMap[m] = (methodMap[m] || 0) + p;

      dailyMap[e.date] = (dailyMap[e.date] || 0) + p;

      const d = new Date(e.date);
      if (!isNaN(d.getTime())) {
        weekdayMap[d.getDay()] += p;
      }
    });

    // Top 5 individual expenses
    const top5Expenses = filtered.slice().sort((a, b) => (b.amount || 0) - (a.amount || 0)).slice(0, 5);

    // Auto-generate plain-language insights
    const insights = [];
    const sortedCats = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    if (sortedCats.length > 0) {
      const topCatName = expensesMod ? expensesMod.getCategoryById(sortedCats[0][0]).name : 'Category';
      const pct = Math.round((sortedCats[0][1] / (totalPaise || 1)) * 100);
      insights.push(`Your highest spending category is ${topCatName}, accounting for ${pct}% of total expenses.`);
    }

    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    let maxDayIdx = 0;
    let maxDayPaise = 0;
    weekdayMap.forEach((p, idx) => {
      if (p > maxDayPaise) {
        maxDayPaise = p;
        maxDayIdx = idx;
      }
    });
    if (maxDayPaise > 0) {
      insights.push(`You spend the most on ${weekdays[maxDayIdx]}s (${utils.formatINR(maxDayPaise, { isPaise: true })} total).`);
    }

    const activeDays = Object.keys(dailyMap).length || 1;
    const avgDailyPaise = Math.round(totalPaise / activeDays);
    insights.push(`Your daily average spend is ${utils.formatINR(avgDailyPaise, { isPaise: true })} across ${activeDays} active spending day${activeDays === 1 ? '' : 's'}.`);

    return {
      totalPaise,
      totalFormatted: utils.formatINR(totalPaise, { isPaise: true }),
      avgDailyFormatted: utils.formatINR(avgDailyPaise, { isPaise: true }),
      categoryTotals: catMap,
      paymentMethodTotals: methodMap,
      dailyTotals: dailyMap,
      weekdayTotals: weekdayMap,
      top5Expenses,
      insights,
      count: filtered.length
    };
  }

  const analytics = {
    getAnalyticsData
  };

  E.analytics = analytics;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, analytics);
    module.exports.analytics = analytics;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
