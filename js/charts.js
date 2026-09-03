/* =========================================================================
   CHARTS.JS — themed Chart.js factory helpers
   ========================================================================= */

const Charts = (() => {

  const PALETTE = ["#17A98C", "#D8B44E", "#5B9BD5", "#EF6461", "#F2A65A", "#8E7CC3", "#2DD4B3", "#7688A3"];

  function isLight() { return document.documentElement.getAttribute("data-theme") === "light"; }
  function gridColor() { return isLight() ? "rgba(16,26,44,0.08)" : "rgba(174,192,214,0.10)"; }
  function textColor() { return isLight() ? "#3E5066" : "#AEC0D6"; }

  const registry = {};

  function destroy(id) { if (registry[id]) { registry[id].destroy(); delete registry[id]; } }

  function pie(canvasId, labels, data) {
    destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    registry[canvasId] = new Chart(ctx, {
      type: "doughnut",
      data: { labels, datasets: [{ data, backgroundColor: PALETTE, borderWidth: 2, borderColor: isLight() ? "#fff" : "#0F1B2E" }] },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: "62%",
        plugins: { legend: { position: "right", labels: { color: textColor(), boxWidth: 10, font: { size: 11 }, usePointStyle: true } } }
      }
    });
  }

  function bar(canvasId, labels, datasets, stacked = false) {
    destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    registry[canvasId] = new Chart(ctx, {
      type: "bar",
      data: { labels, datasets: datasets.map((d, i) => ({ ...d, backgroundColor: d.color || PALETTE[i % PALETTE.length], borderRadius: 6, maxBarThickness: 34 })) },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          x: { stacked, grid: { display: false }, ticks: { color: textColor(), font: { size: 11 } } },
          y: { stacked, beginAtZero: true, grid: { color: gridColor() }, ticks: { color: textColor(), font: { size: 11 }, precision: 0 } }
        },
        plugins: { legend: { display: datasets.length > 1, labels: { color: textColor(), boxWidth: 10, font: { size: 11 } } } }
      }
    });
  }

  function line(canvasId, labels, datasets) {
    destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    registry[canvasId] = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: datasets.map((d, i) => ({
          ...d, borderColor: d.color || PALETTE[i % PALETTE.length],
          backgroundColor: (d.color || PALETTE[i % PALETTE.length]) + "22",
          tension: .35, fill: true, pointRadius: 3, pointHoverRadius: 5, borderWidth: 2.4
        }))
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          x: { grid: { display: false }, ticks: { color: textColor(), font: { size: 11 } } },
          y: { beginAtZero: true, grid: { color: gridColor() }, ticks: { color: textColor(), font: { size: 11 }, precision: 0 } }
        },
        plugins: { legend: { display: datasets.length > 1, labels: { color: textColor(), boxWidth: 10, font: { size: 11 } } } }
      }
    });
  }

  function horizontalBar(canvasId, labels, data) {
    destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    registry[canvasId] = new Chart(ctx, {
      type: "bar",
      data: { labels, datasets: [{ data, backgroundColor: PALETTE, borderRadius: 6, maxBarThickness: 20 }] },
      options: {
        indexAxis: "y", responsive: true, maintainAspectRatio: false,
        scales: {
          x: { beginAtZero: true, grid: { color: gridColor() }, ticks: { color: textColor(), font: { size: 11 }, precision: 0 } },
          y: { grid: { display: false }, ticks: { color: textColor(), font: { size: 11.5 } } }
        },
        plugins: { legend: { display: false } }
      }
    });
  }

  return { pie, bar, line, horizontalBar, destroy, PALETTE };
})();
