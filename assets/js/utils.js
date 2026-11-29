/**
 * Expensia - Core Utilities & Financial Helpers
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaUtils = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  // --- Financial & Currency Precision (Paise Math) ---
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

    // Indian numbering format: 3 digits from right, then groups of 2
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
    const m = parseInt(monthIndex, 10); // 0-based (0 = Jan, 1 = Feb, etc.)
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
    return short ? MONTH_SHORT_NAMES[monthIndex] : MONTH_NAMES[monthIndex];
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

  function getFirstDayOfMonth(year, monthIndex, firstDayOfWeek = 0) {
    const firstDay = new Date(year, monthIndex, 1).getDay(); // 0 = Sun, 1 = Mon
    // Adjust for firstDayOfWeek (0 = Sunday, 1 = Monday)
    return (firstDay - firstDayOfWeek + 7) % 7;
  }

  // --- Security & Sanitation ---
  function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- Unique IDs ---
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
  function debounce(fn, wait = 300) {
    let timeout;
    return function (...args) {
      clearTimeout(timeout);
      timeout = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  // --- Toast Notifications ---
  function showToast(message, type = 'info', duration = 3500) {
    if (typeof document === 'undefined') return;
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast-item toast-${type}`;
    
    const icons = {
      success: '✓',
      error: '✕',
      warning: '⚠',
      info: 'ℹ'
    };
    
    toast.innerHTML = `
      <span class="toast-icon">${icons[type] || 'ℹ'}</span>
      <span class="toast-message">${escapeHTML(message)}</span>
      <button class="toast-close" aria-label="Close">&times;</button>
    `;

    const closeBtn = toast.querySelector('.toast-close');
    closeBtn.addEventListener('click', () => {
      toast.classList.add('toast-fadeout');
      setTimeout(() => toast.remove(), 250);
    });

    container.appendChild(toast);

    setTimeout(() => {
      if (toast.parentElement) {
        toast.classList.add('toast-fadeout');
        setTimeout(() => toast.remove(), 250);
      }
    }, duration);
  }

  // --- Confirmation Modal Helper ---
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
        <div class="modal-dialog modal-sm" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
          <div class="modal-header">
            <h3 id="confirm-modal-title">${escapeHTML(title || 'Confirm Action')}</h3>
            <button class="modal-close" id="confirm-modal-close" aria-label="Close">&times;</button>
          </div>
          <div class="modal-body">
            <p class="confirm-message">${escapeHTML(message)}</p>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" id="confirm-modal-cancel">${escapeHTML(options.cancelText || 'Cancel')}</button>
            <button class="btn ${options.isDanger ? 'btn-danger' : 'btn-primary'}" id="confirm-modal-proceed">${escapeHTML(options.confirmText || 'Confirm')}</button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);

      const cleanup = (result) => {
        modal.classList.remove('active');
        setTimeout(() => modal.remove(), 200);
        resolve(result);
      };

      modal.querySelector('#confirm-modal-close').addEventListener('click', () => cleanup(false));
      modal.querySelector('#confirm-modal-cancel').addEventListener('click', () => cleanup(false));
      modal.querySelector('#confirm-modal-proceed').addEventListener('click', () => cleanup(true));
      modal.addEventListener('click', (e) => {
        if (e.target === modal) cleanup(false);
      });
    });
  }

  return {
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
});
