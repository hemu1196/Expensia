/**
 * EXPENSIA - Budget Planning & Threshold Alerts Module
 * Namespace: window.Expensia.budgets
 */

(function (E) {
  'use strict';

  async function getBudgetsForMonth(year, monthIndex) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    if (!db || !utils) return [];

    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const allBudgets = await db.getAll('budgets');
    const monthBudgets = allBudgets.filter((b) => b.monthYear === monthKey);

    const allExpenses = await db.getAll('expenses');
    const monthExpenses = allExpenses.filter((e) => e.date && e.date.startsWith(monthKey));

    let totalSpentPaise = 0;
    const catSpentMap = {};

    monthExpenses.forEach((e) => {
      const p = e.amountPaise !== undefined ? e.amountPaise : utils.toPaise(e.amount);
      totalSpentPaise += p;
      const cat = e.category || 'cat_other';
      catSpentMap[cat] = (catSpentMap[cat] || 0) + p;
    });

    return monthBudgets.map((b) => {
      const budgetPaise = b.amountPaise !== undefined ? b.amountPaise : utils.toPaise(b.amount);
      const spentPaise = b.category === 'overall' ? totalSpentPaise : (catSpentMap[b.category] || 0);
      const remainingPaise = budgetPaise - spentPaise;
      const utilizationPct = budgetPaise > 0 ? Math.round((spentPaise / budgetPaise) * 100) : 0;

      let status = 'normal';
      if (utilizationPct >= 100) status = 'exceeded';
      else if (utilizationPct >= 80) status = 'warning';

      return {
        ...b,
        budgetPaise,
        budgetFormatted: utils.formatINR(budgetPaise, { isPaise: true }),
        spentPaise,
        spentFormatted: utils.formatINR(spentPaise, { isPaise: true }),
        remainingPaise,
        remainingFormatted: utils.formatINR(remainingPaise, { isPaise: true }),
        utilizationPct,
        status
      };
    });
  }

  async function setBudget(year, monthIndex, category = 'overall', amount) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    const utils = E.utils || (typeof window !== 'undefined' && window.Expensia && window.Expensia.utils);
    if (!db || !utils) return false;

    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) {
      throw new Error('Budget amount must be a positive number greater than 0.');
    }

    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const id = category === 'overall' ? `b_overall_${monthKey}` : `b_cat_${monthKey}_${category}`;

    const budgetItem = {
      id,
      monthYear: monthKey,
      category,
      amount: amt,
      amountPaise: utils.toPaise(amt),
      updatedAt: new Date().toISOString()
    };

    await db.put('budgets', budgetItem);
    return budgetItem;
  }

  async function deleteBudget(budgetId) {
    const db = E.db || (typeof window !== 'undefined' && window.Expensia && window.Expensia.db);
    return await db.deleteItem('budgets', budgetId);
  }

  const budgets = {
    getBudgetsForMonth,
    setBudget,
    deleteBudget
  };

  E.budgets = budgets;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, budgets);
    module.exports.budgets = budgets;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
