/**
 * EXPENSIA - Native High-DPI Canvas Charts Module
 * 100% Offline, no external libraries, retina-crisp rendering
 * Namespace: window.Expensia.charts
 */

(function (E) {
  'use strict';

  function setupCanvas(canvas) {
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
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
   * Render Line / Trend Chart (Monthly 6-month or Daily Spending)
   */
  function renderTrendChart(canvas, labels, data, options = {}) {
    if (!canvas) return;
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    if (!data || data.length === 0 || data.every((v) => v === 0)) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(options.emptyMessage || 'No expense data for this period', width / 2, height / 2);
      return;
    }

    const pad = { top: 25, right: 25, bottom: 35, left: 55 };
    const chartW = width - pad.left - pad.right;
    const chartH = height - pad.top - pad.bottom;

    const maxVal = Math.max(...data, 100);
    const stepCount = 4;
    const stepVal = Math.ceil(maxVal / stepCount / 100) * 100 || 100;
    const chartMax = stepVal * stepCount;

    // Grid lines & Y-axis labels
    ctx.lineWidth = 1;
    ctx.strokeStyle = options.isDark ? '#1E293B' : '#E2E8F0';
    ctx.fillStyle = options.isDark ? '#64748B' : '#94A3B8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';

    for (let i = 0; i <= stepCount; i++) {
      const yVal = chartMax - (i * stepVal);
      const yPos = pad.top + (i / stepCount) * chartH;

      ctx.beginPath();
      ctx.moveTo(pad.left, yPos);
      ctx.lineTo(width - pad.right, yPos);
      ctx.stroke();

      const labelStr = yVal >= 100000 ? `₹${(yVal / 100000).toFixed(1)}L` : (yVal >= 1000 ? `₹${(yVal / 1000).toFixed(0)}k` : `₹${yVal}`);
      ctx.fillText(labelStr, pad.left - 8, yPos + 4);
    }

    // Points
    const count = data.length;
    const spacing = chartW / Math.max(count - 1, 1);
    const points = data.map((val, i) => ({
      x: pad.left + (count === 1 ? chartW / 2 : i * spacing),
      y: pad.top + chartH - (val / chartMax) * chartH
    }));

    // Draw Gradient Area
    const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + chartH);
    grad.addColorStop(0, 'rgba(99, 102, 241, 0.35)');
    grad.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

    ctx.beginPath();
    ctx.moveTo(points[0].x, pad.top + chartH);
    ctx.lineTo(points[0].x, points[0].y);
    for (let i = 1; i < count; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.lineTo(points[count - 1].x, pad.top + chartH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Draw Smooth Line
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < count; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#6366F1';
    ctx.stroke();

    // Points & X Labels
    ctx.textAlign = 'center';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = options.isDark ? '#94A3B8' : '#64748B';

    points.forEach((pt, i) => {
      // Dot
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.5, 0, 2 * Math.PI);
      ctx.fillStyle = '#6366F1';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      // Label (step if too crowded)
      if (count > 15 && i % 2 !== 0 && i !== count - 1) return;
      ctx.fillText(labels[i] || '', pt.x, height - pad.bottom + 18);
    });
  }

  /**
   * Render Category Donut Chart
   */
  function renderDonutChart(canvas, labels, data, colors, options = {}) {
    if (!canvas) return;
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const total = data.reduce((acc, v) => acc + (v || 0), 0);
    if (!data || data.length === 0 || total === 0) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(options.emptyMessage || 'No expenses recorded', width / 2, height / 2);
      return;
    }

    const hasLegend = width > 320;
    const centerX = hasLegend ? width * 0.38 : width * 0.5;
    const centerY = height * 0.5;
    const radius = Math.min(centerX, centerY) - 15;
    const innerRadius = radius * 0.6;

    let startAngle = -0.5 * Math.PI;

    data.forEach((val, i) => {
      if (val <= 0) return;
      const sliceAngle = (val / total) * 2 * Math.PI;
      const endAngle = startAngle + sliceAngle;

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, startAngle, endAngle);
      ctx.arc(centerX, centerY, innerRadius, endAngle, startAngle, true);
      ctx.closePath();

      ctx.fillStyle = (colors && colors[i]) || '#6366F1';
      ctx.fill();

      startAngle = endAngle;
    });

    // Center total label
    ctx.fillStyle = options.isDark ? '#F8FAFC' : '#0F172A';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const totalFmt = total >= 100000 ? `₹${(total / 100000).toFixed(1)}L` : (total >= 1000 ? `₹${(total / 1000).toFixed(0)}k` : `₹${total}`);
    ctx.fillText(totalFmt, centerX, centerY + 5);

    // Legend on the right side if space allows
    if (hasLegend) {
      const legendX = width * 0.68;
      let legendY = Math.max(25, centerY - (labels.length * 11));
      const maxItems = Math.min(labels.length, 5);

      ctx.textAlign = 'left';
      ctx.font = '11px system-ui, sans-serif';

      for (let i = 0; i < maxItems; i++) {
        if (data[i] <= 0) continue;
        const pct = Math.round((data[i] / total) * 100);

        ctx.fillStyle = (colors && colors[i]) || '#6366F1';
        ctx.beginPath();
        ctx.arc(legendX - 10, legendY, 4.5, 0, 2 * Math.PI);
        ctx.fill();

        ctx.fillStyle = options.isDark ? '#94A3B8' : '#475569';
        ctx.fillText(`${labels[i]} (${pct}%)`, legendX, legendY + 4);
        legendY += 22;
      }
    }
  }

  /**
   * Render Budget vs Actual Bar Chart
   */
  function renderBarChart(canvas, labels, datasets, options = {}) {
    if (!canvas) return;
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    if (!labels || labels.length === 0 || !datasets || datasets.length === 0) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(options.emptyMessage || 'No budget comparisons available', width / 2, height / 2);
      return;
    }

    const pad = { top: 25, right: 20, bottom: 35, left: 55 };
    const chartW = width - pad.left - pad.right;
    const chartH = height - pad.top - pad.bottom;

    let maxVal = 100;
    datasets.forEach((ds) => {
      ds.data.forEach((v) => { if (v > maxVal) maxVal = v; });
    });

    const stepCount = 4;
    const stepVal = Math.ceil(maxVal / stepCount / 100) * 100 || 100;
    const chartMax = stepVal * stepCount;

    // Y Grid lines
    ctx.lineWidth = 1;
    ctx.strokeStyle = options.isDark ? '#1E293B' : '#E2E8F0';
    ctx.fillStyle = options.isDark ? '#64748B' : '#94A3B8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';

    for (let i = 0; i <= stepCount; i++) {
      const yVal = chartMax - (i * stepVal);
      const yPos = pad.top + (i / stepCount) * chartH;
      ctx.beginPath();
      ctx.moveTo(pad.left, yPos);
      ctx.lineTo(width - pad.right, yPos);
      ctx.stroke();

      const labelStr = yVal >= 100000 ? `₹${(yVal / 100000).toFixed(1)}L` : (yVal >= 1000 ? `₹${(yVal / 1000).toFixed(0)}k` : `₹${yVal}`);
      ctx.fillText(labelStr, pad.left - 8, yPos + 4);
    }

    // Bars
    const groupCount = labels.length;
    const groupW = chartW / groupCount;
    const dsCount = datasets.length;
    const barW = Math.min(22, (groupW * 0.7) / dsCount);
    const innerPad = 4;

    labels.forEach((label, gIdx) => {
      const groupCenterX = pad.left + (gIdx * groupW) + (groupW / 2);
      const startX = groupCenterX - ((dsCount * barW + (dsCount - 1) * innerPad) / 2);

      datasets.forEach((ds, dsIdx) => {
        const val = ds.data[gIdx] || 0;
        const bH = (val / chartMax) * chartH;
        const xPos = startX + dsIdx * (barW + innerPad);
        const yPos = pad.top + chartH - bH;

        ctx.fillStyle = ds.color || '#6366F1';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(xPos, yPos, barW, Math.max(2, bH), [4, 4, 0, 0]) : ctx.rect(xPos, yPos, barW, Math.max(2, bH));
        ctx.fill();
      });

      // Group X Label
      ctx.textAlign = 'center';
      ctx.fillStyle = options.isDark ? '#94A3B8' : '#64748B';
      ctx.font = '11px system-ui, sans-serif';
      const cleanLbl = label.length > 9 ? label.substr(0, 8) + '…' : label;
      ctx.fillText(cleanLbl, groupCenterX, height - pad.bottom + 18);
    });
  }

  const charts = {
    renderTrendChart,
    renderDonutChart,
    renderBarChart
  };

  E.charts = charts;
  if (typeof module !== 'undefined' && module.exports) {
    Object.assign(module.exports, charts);
    module.exports.charts = charts;
  }
})(typeof window !== 'undefined' ? (window.Expensia = window.Expensia || {}) : (module.exports = {}));
