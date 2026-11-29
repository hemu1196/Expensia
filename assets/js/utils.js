/**
 * EXPENSIA - Core Utilities & Financial Helpers
 * Namespace: window.Expensia.utils
 */

(function (E) {
  'use strict';

  // --- Financial & Currency Precision (Integer Paise Arithmetic) ---
  function toPaise(val) {
    if (val === null || val === undefined || val === '') return 0;
    const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/,/g, ''));
    if (isNaN(num)) return 0;
    return Math.round(num * 100);
  }

  function fromPaise(paise) {
    if (!paise || isNaN(paise)) return 0;
    return paise / 100;
  }

  function formatINR(val, options = {}) {
    const paise = typeof val === 'number' && Number.isInteger(val) && options.isPaise ? val : toPaise(val);
    const isNegative = paise < 0;
    const absPaise = Math.abs(paise);
    const rupees = Math.floor(absPaise / 100);
    const remainderPaise = absPaise % 100;

    let rupeeStr = rupees.toString();
    let lastThree = rupeeStr.substring(rupeeStr.length - 3);
    const otherNumbers = rupeeStr.substring(0, rupeeStr.length - 3);
    if (otherNumbers !== '') {
      lastThree = ',' + lastThree;
    }
    const formattedRupees = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + lastThree;
    const formattedPaise = remainderPaise.toString().padStart(2, '0');

    const showDecimals = options.decimals !== false;
    const symbol = options.symbol !== undefined ? options.symbol : '₹';
    const numStr = showDecimals ? `${formattedRupees}.${formattedPaise}` : formattedRupees;

    return `${isNegative ? '-' : ''}${symbol}${numStr}`;
  }

  // --- Indian Amount in Words Converter ---
  const ONES = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertTwoDigits(n) {
    if (n < 20) return ONES[n];
    const ten = Math.floor(n / 10);
    const rest = n % 10;
    return TENS[ten] + (rest ? ' ' + ONES[rest] : '');
  }

  function convertThreeDigits(n) {
    const hundred = Math.floor(n / 100);
    const rest = n % 100;
    let res = '';
    if (hundred > 0) {
      res += ONES[hundred] + ' Hundred';
      if (rest > 0) res += ' ';
    }
    if (rest > 0) {
      res += convertTwoDigits(rest);
    }
    return res;
  }

  function convertRupeesPart(n) {
    if (n === 0) return '';
    let result = '';

    const crore = Math.floor(n / 10000000);
    n %= 10000000;
    const lakh = Math.floor(n / 100000);
    n %= 100000;
    const thousand = Math.floor(n / 1000);
    n %= 1000;
    const remainder = n;

    if (crore > 0) {
      result += (crore >= 100 ? convertThreeDigits(crore) : convertTwoDigits(crore)) + ' Crore ';
    }
    if (lakh > 0) {
      result += convertTwoDigits(lakh) + ' Lakh ';
    }
    if (thousand > 0) {
      result += convertTwoDigits(thousand) + ' Thousand ';
    }
    if (remainder > 0) {
      result += convertThreeDigits(remainder) + ' ';
    }

    return result.trim();
  }

  function amountToWords(val) {
    const paise = toPaise(val);
    if (paise === 0) return 'Zero Rupees Only';

    const isNegative = paise < 0;
    const absPaise = Math.abs(paise);
    const rupees = Math.floor(absPaise / 100);
    const pPart = absPaise % 100;

    let words = '';
    if (rupees > 0) {
      words += convertRupeesPart(rupees);
      words += rupees === 1 ? ' Rupee' : ' Rupees';
    }

    if (pPart > 0) {
      if (words.length > 0) words += ' and ';
      words += convertTwoDigits(pPart);
      words += pPart === 1 ? ' Paisa' : ' Paise';
    }

    words += ' Only';
    return (isNegative ? 'Negative ' : '') + words.trim();
  }

  // --- Calendar & Leap Year Handling ---
  function isLeapYear(year) {
    const y = parseInt(year, 10);
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  }

  function getDaysInMonth(year, monthIndex) {
    const y = parseInt(year, 10);
    const m = parseInt(monthIndex, 10); // 0-based
    return new Date(y, m + 1, 0).getDate();
  }

  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const MONTH_SHORT_NAMES = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  function getMonthName(monthIndex, short = false) {
    const idx = ((monthIndex % 12) + 12) % 12;
    return short ? MONTH_SHORT_NAMES[idx] : MONTH_NAMES[idx];
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDate(dateStr, format = 'DD MMM YYYY') {
    if (!dateStr) return '—';
    const parts = String(dateStr).split('T')[0].split('-');
    if (parts.length !== 3) return dateStr;
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return dateStr;

    const dayPad = String(d).padStart(2, '0');
    const monthPad = String(m + 1).padStart(2, '0');
    const monthName = getMonthName(m);
    const monthShort = getMonthName(m, true);

    return format
      .replace('YYYY', y)
      .replace('DD', dayPad)
      .replace('MMMM', monthName)
      .replace('MMM', monthShort)
      .replace('MM', monthPad);
  }

  function getFirstDayOfMonth(year, monthIndex, firstDayOfWeek = 1) {
    const firstDay = new Date(year, monthIndex, 1).getDay(); // 0 = Sun, 1 = Mon
    return (firstDay - firstDayOfWeek + 7) % 7;
  }

  // --- HTML Sanitation ---
  function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- Unique IDs & Sequential Numbers ---
  function generateId(prefix = 'exp') {
    const timestamp = Date.now().toString(36);
    const rand = Math.random().toString(36).substring(2, 8);
    return `${prefix}_${timestamp}_${rand}`;
  }

  function formatInvoiceNumber(prefix = 'INV', sequence = 1, padLength = 4) {
    const cleanPrefix = (prefix || 'INV').trim().toUpperCase();
    const num = String(sequence).padStart(padLength, '0');
    return `${cleanPrefix}-${num}`;
  }

  function formatStatementNumber(year, monthIndex, sequence = 1) {
    const y = String(year);
    const m = String(monthIndex + 1).padStart(2, '0');
    const num = String(sequence).padStart(3, '0');
    return `STM-${y}${m}-${num}`;
  }

  // --- Debounce ---
  function debounce(fn, wait = 250) {
    let timeout;
    return function (...args) {
      clearTimeout(timeout);
      timeout = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  // --- Toast Notifications ---
  function showToast(message, type = 'info', duration = 3500) {
    if (typeof document === 'undefined') return;
    let shelf = document.getElementById('toast-shelf');
    if (!shelf) {
      shelf = document.createElement('div');
      shelf.id = 'toast-shelf';
      shelf.className = 'toast-shelf';
      document.body.appendChild(shelf);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'alert');
    toast.innerHTML = `
      <span class="toast-msg">${escapeHTML(message)}</span>
      <button class="close-btn" aria-label="Close" style="color: inherit;">&times;</button>
    `;

    toast.querySelector('.close-btn').addEventListener('click', () => toast.remove());
    shelf.appendChild(toast);

    setTimeout(() => {
      if (toast.parentElement) toast.remove();
    }, duration);
  }

  // --- Confirm Dialog ---
  function confirmDialog(title, message, options = {}) {
    return new Promise((resolve) => {
      if (typeof document === 'undefined') {
        resolve(true);
        return;
      }
      const existing = document.getElementById('expensia-confirm-modal');
      if (existing) existing.remove();

      const modal = document.createElement('div');
      modal.id = 'expensia-confirm-modal';
      modal.className = 'modal-backdrop active';
      modal.innerHTML = `
        <div class="modal-window modal-sm" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h4>${escapeHTML(title || 'Confirm Action')}</h4>
            <button class="close-btn" data-action="close-confirm">&times;</button>
          </div>
          <div class="modal-body">
            <p style="font-size: 0.9rem; color: var(--text-muted);">${escapeHTML(message)}</p>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary btn-sm" data-action="cancel-confirm">${escapeHTML(options.cancelText || 'Cancel')}</button>
            <button class="btn ${options.isDanger ? 'btn-danger' : 'btn-primary'} btn-sm" data-action="proceed-confirm">${escapeHTML(options.confirmText || 'Confirm')}</button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);

      const cleanup = (result) => {
        modal.classList.remove('active');
        setTimeout(() => modal.remove(), 150);
        resolve(result);
      };

      modal.addEventListener('click', (e) => {
        const actionBtn = e.target.closest('[data-action]');
        if (actionBtn) {
          const act = actionBtn.getAttribute('data-action');
          if (act === 'proceed-confirm') cleanup(true);
          else cleanup(false);
        } else if (e.target === modal) {
          cleanup(false);
        }
      });
    });
  }

  const utils = {
    toPaise,
    fromPaise,
    formatINR,
    amountToWords,
    isLeapYear,
    getDaysInMonth,
    getMonthName,
    getTodayISO,
    formatDate,
    getFirstDayOfMonth,
    escapeHTML,
    generateId,
    formatInvoiceNumber,
    formatStatementNumber,
    debounce,
    showToast,
    confirmDialog,
    MONTH_NAMES,
    MONTH_SHORT_NAMES
  };

  E.utils = utils;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, utils);
    module.exports.utils = utils;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
