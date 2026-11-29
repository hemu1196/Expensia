/**
 * Expensia - Native High-DPI Chart Engine
 * 100% Offline-friendly, zero external dependencies, responsive canvas rendering.
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaCharts = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  function setupCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(rect.width || canvas.offsetWidth || canvas.clientWidth || 400, 200);
    const height = Math.max(rect.height || canvas.offsetHeight || canvas.clientHeight || 260, 150);

    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return { ctx, width, height };
  }

  /**
   * Render Bar Chart (e.g. Monthly / Daily Spending Trend)
   */
  function renderBarChart(canvas, labels, data, options = {}) {
    if (!canvas) return;
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    if (!data || data.length === 0 || data.every((v) => v === 0)) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(options.emptyMessage || 'No expense data for this period', width / 2, height / 2);
      return;
    }

    const padding = { top: 25, right: 20, bottom: 40, left: 55 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const maxVal = Math.max(...data, 100);
    // Nice rounded scale
    const stepCount = 4;
    const stepVal = Math.ceil(maxVal / stepCount / 100) * 100 || 100;
    const chartMax = stepVal * stepCount;

    // Grid lines
    ctx.lineWidth = 1;
    ctx.strokeStyle = options.isDark ? '#24324f' : '#f1f5f9';
    ctx.fillStyle = options.isDark ? '#64748b' : '#94a3b8';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';

    for (let i = 0; i <= stepCount; i++) {
      const yVal = chartMax - (i * stepVal);
      const yPos = padding.top + (i / stepCount) * chartH;
      ctx.beginPath();
      ctx.moveTo(padding.left, yPos);
      ctx.lineTo(width - padding.right, yPos);
      ctx.stroke();

      // Label in ₹
      const labelStr = yVal >= 100000 ? `₹${(yVal / 100000).toFixed(1)}L` : (yVal >= 1000 ? `₹${(yVal / 1000).toFixed(0)}k` : `₹${yVal}`);
      ctx.fillText(labelStr, padding.left - 8, yPos + 4);
    }

    // Bars
    const barCount = data.length;
    const barWidth = Math.min(Math.max(chartW / (barCount * 1.6), 8), 40);
    const spacing = chartW / barCount;

    data.forEach((val, i) => {
      const barH = (val / chartMax) * chartH;
      const x = padding.left + i * spacing + (spacing - barWidth) / 2;
      const y = padding.top + chartH - barH;

      // Gradient
      const grad = ctx.createLinearGradient(0, y, 0, padding.top + chartH);
      grad.addColorStop(0, options.color || '#10b981');
      grad.addColorStop(1, options.colorSecondary || '#059669');

      ctx.fillStyle = grad;
      // Rounded top
      const r = Math.min(4, barWidth / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + barWidth - r, y);
      ctx.quadraticCurveTo(x + barWidth, y, x + barWidth, y + r);
      ctx.lineTo(x + barWidth, padding.top + chartH);
      ctx.lineTo(x, padding.top + chartH);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      ctx.fill();

      // X Axis Label
      ctx.fillStyle = options.isDark ? '#94a3b8' : '#64748b';
      ctx.textAlign = 'center';
      ctx.font = '11px sans-serif';
      const xLabel = labels[i] || '';
      // Truncate or step labels if too many
      if (barCount > 15 && i % 2 !== 0 && i !== barCount - 1) return;
      ctx.fillText(xLabel, x + barWidth / 2, height - padding.bottom + 18);
    });
  }

  /**
   * Render Doughnut Chart (e.g. Category Breakdown)
   */
  function renderDoughnutChart(canvas, labels, data, colors, options = {}) {
    if (!canvas) return;
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const total = data.reduce((acc, v) => acc + (v || 0), 0);
    if (!data || data.length === 0 || total === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(options.emptyMessage || 'No expenses recorded', width / 2, height / 2);
      return;
    }

    const centerX = width * 0.4;
    const centerY = height * 0.5;
    const radius = Math.min(centerX, centerY) - 15;
    const innerRadius = radius * 0.58;

    let startAngle = -0.5 * Math.PI;

    data.forEach((val, i) => {
      if (val <= 0) return;
      const sliceAngle = (val / total) * 2 * Math.PI;
      const endAngle = startAngle + sliceAngle;

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, startAngle, endAngle);
      ctx.arc(centerX, centerY, innerRadius, endAngle, startAngle, true);
      ctx.closePath();

      ctx.fillStyle = (colors && colors[i]) || '#10b981';
      ctx.fill();

      startAngle = endAngle;
    });

    // Center total text
    ctx.fillStyle = options.isDark ? '#f8fafc' : '#0f172a';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    const totalFmt = total >= 100000 ? `₹${(total / 100000).toFixed(1)}L` : (total >= 1000 ? `₹${(total / 1000).toFixed(0)}k` : `₹${total}`);
    ctx.fillText(totalFmt, centerX, centerY + 5);

    // Legend on the right side
    const legendX = width * 0.72;
    let legendY = Math.max(20, centerY - (labels.length * 12));
    const maxItems = Math.min(labels.length, 6);

    ctx.textAlign = 'left';
    ctx.font = '11px sans-serif';

    for (let i = 0; i < maxItems; i++) {
      if (data[i] <= 0) continue;
      const pct = Math.round((data[i] / total) * 100);

      // Color swatch
      ctx.fillStyle = (colors && colors[i]) || '#10b981';
      ctx.beginPath();
      ctx.arc(legendX - 10, legendY, 5, 0, 2 * Math.PI);
      ctx.fill();

      // Label text
      ctx.fillStyle = options.isDark ? '#94a3b8' : '#334155';
      const labelText = `${labels[i]} (${pct}%)`;
      ctx.fillText(labelText, legendX, legendY + 4);

      legendY += 22;
    }
  }

  return {
    renderBarChart,
    renderDoughnutChart
  };
});
