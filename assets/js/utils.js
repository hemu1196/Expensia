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

    const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayOfWeek = new Date(y, m, d).getDay();
    const weekdayName = WEEKDAYS[dayOfWeek] || '';
    const weekdayShort = WEEKDAYS_SHORT[dayOfWeek] || '';

    return format
      .replace('YYYY', y)
      .replace('dddd', weekdayName)
      .replace('ddd', weekdayShort)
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
  function showToast(message, type = 'info', duration = 3500, actionOptions = null) {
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

    let actionHtml = '';
    if (actionOptions && actionOptions.actionText) {
      actionHtml = `<button class="toast-action-btn" type="button" style="margin-left: 0.75rem; padding: 0.2rem 0.6rem; border-radius: var(--radius-xs, 4px); background: rgba(255,255,255,0.25); color: inherit; font-weight: 700; font-size: 0.8rem; border: none; cursor: pointer;">${escapeHTML(actionOptions.actionText)}</button>`;
    }

    toast.innerHTML = `
      <span class="toast-msg">${escapeHTML(message)}</span>
      ${actionHtml}
      <button class="close-btn" aria-label="Close" style="color: inherit; background: none; border: none; font-size: 1.1rem; cursor: pointer; margin-left: 0.5rem;">&times;</button>
    `;

    if (actionOptions && actionOptions.onAction) {
      const actBtn = toast.querySelector('.toast-action-btn');
      if (actBtn) {
        actBtn.addEventListener('click', () => {
          try { actionOptions.onAction(); } catch (e) { console.error(e); }
          toast.remove();
        });
      }
    }

    toast.querySelector('.close-btn').addEventListener('click', () => toast.remove());
    shelf.appendChild(toast);

    const timer = setTimeout(() => {
      if (toast.parentElement) toast.remove();
    }, duration);
    if (timer && typeof timer.unref === 'function') timer.unref();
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

  // --- SVG Icon Provider ---
  function getSvgIcon(name, size = 18, className = '') {
    const s = size;
    const icons = {
      rupee: '<path d="M6 3h12M6 8h12M6 13l7.5 8M6 13h4a4 4 0 0 0 0-8"/>',
      edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
      trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
      copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
      eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
      plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
      printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
      download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
      upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
      calendar: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
      receipt: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
      check: '<polyline points="20 6 9 17 4 12"/>',
      alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
      creditCard: '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
      food: '<path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/>',
      transport: '<rect x="3" y="11" width="18" height="9" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/><circle cx="7.5" cy="15.5" r="1.5"/><circle cx="16.5" cy="15.5" r="1.5"/>',
      shopping: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
      bills: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
      health: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
      entertainment: '<rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="17" x2="22" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/>',
      education: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
      travel: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
      other: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'
    };

    const inner = icons[name] || icons.other;
    return `<svg width="${s}" height="${s}" class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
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
    getSvgIcon,
    MONTH_NAMES,
    MONTH_SHORT_NAMES
  };

  E.utils = utils;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, utils);
    module.exports.utils = utils;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
