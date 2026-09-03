/* =========================================================================
   REPORTS.JS — generated summary tables + export (Excel / CSV / print)
   ========================================================================= */

const Reports = (() => {

  function init() {
    const stats = CCC.computeStats();
    const root = document.getElementById("page-root");

    root.innerHTML = `
      <div class="toolbar reveal">
        <div class="card-sub" style="flex:1;">Report generated ${new Date().toLocaleString()}</div>
        <button class="btn btn-primary" id="btn-export-excel">${UI.iconSvg("download")}Export as Excel</button>
        <button class="btn btn-ghost" id="btn-export-csv">${UI.iconSvg("download")}Export as CSV</button>
        <button class="btn btn-ghost" id="btn-print">${UI.iconSvg("printer")}Print</button>
      </div>

      <div class="card card-pad reveal">
        <div class="card-title">PIC Performance Report</div>
        <div class="card-sub">Conversion, engagement and outcomes by Person In Charge</div>
        <div class="table-wrap mt-3">
          <table class="data-table table-fit" id="tbl-pic-perf">
            <thead><tr><th>PIC</th><th>Total Leads</th><th>Reached</th><th>Interested</th><th>Meetings Won</th><th>Conversion %</th></tr></thead>
            <tbody>
              ${stats.perPic.map(p => `<tr>
                <td>${UI.escapeHtml(p.pic)}</td><td>${p.total}</td><td>${p.reached}</td><td>${p.interested}</td><td>${p.meetingsWon}</td>
                <td>${UI.badge(p.conversion + "%", "")}</td>
              </tr>`).join("")}
              <tr style="font-weight:700;"><td>Total</td><td>${stats.totalCompanies}</td><td>${stats.totalReached}</td><td>${stats.totalInterested}</td><td>${stats.totalMeetings}</td><td>${stats.successRate}%</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="grid grid-2 mt-4">
        <div class="card card-pad reveal">
          <div class="card-title">Call / Reach Status Summary</div>
          <div class="card-sub">Distribution of Reach Status / Outcome across all leads</div>
          <div class="table-wrap mt-3">
            <table class="data-table table-compact"><thead><tr><th>Status</th><th>Count</th><th>Share</th></tr></thead>
            <tbody>${Object.entries(stats.reachCounts).sort((a,b)=>b[1]-a[1]).map(([k,v]) => `
              <tr><td>${UI.badge(k)}</td><td>${v}</td><td>${((v/stats.totalCompanies)*100).toFixed(1)}%</td></tr>`).join("")}</tbody></table>
          </div>
        </div>
        <div class="card card-pad reveal">
          <div class="card-title">Meeting / Pipeline Summary</div>
          <div class="card-sub">Distribution of Meeting Status across all leads</div>
          <div class="table-wrap mt-3">
            <table class="data-table table-compact"><thead><tr><th>Status</th><th>Count</th><th>Share</th></tr></thead>
            <tbody>${Object.entries(stats.meetingCounts).sort((a,b)=>b[1]-a[1]).map(([k,v]) => `
              <tr><td>${UI.badge(k)}</td><td>${v}</td><td>${((v/stats.totalCompanies)*100).toFixed(1)}%</td></tr>`).join("")}</tbody></table>
          </div>
        </div>
      </div>

      <div class="card card-pad mt-4">
        <div class="card-title">Appointment Report</div>
        <div class="card-sub">All leads with a meeting proposed, scheduled, or completed</div>
        <div class="table-wrap mt-3">
          <table class="data-table table-fit" id="tbl-appointments">
            <thead><tr><th>Company</th><th>PIC</th><th>Contact Person</th><th>Meeting Status</th></tr></thead>
            <tbody id="appointments-body"></tbody>
          </table>
        </div>
      </div>

      <div class="card card-pad mt-4">
        <div class="card-title">Won vs Lost</div>
        <div class="grid grid-2 mt-3">
          <div class="stat-card card"><div class="stat-value" style="color:var(--teal-400)">${countByRegex(stats, /completed/i, "meetingCounts")}</div><div class="stat-label">Closed Won (Meeting Completed)</div></div>
          <div class="stat-card card"><div class="stat-value" style="color:var(--red-400)">${countByRegex(stats, /reject|no-show/i, "meetingCounts") + countByRegex(stats, /reject/i, "reachCounts")}</div><div class="stat-label">Closed Lost (Rejected / No-show)</div></div>
        </div>
      </div>
    `;

    renderAppointments();
    UI.staggerReveal(".reveal", root);

    document.getElementById("btn-export-excel").addEventListener("click", exportExcel);
    document.getElementById("btn-export-csv").addEventListener("click", exportCSV);
    document.getElementById("btn-print").addEventListener("click", () => window.print());
  }

  function countByRegex(stats, re, key) {
    return Object.entries(stats[key]).filter(([k]) => re.test(k)).reduce((s, [, v]) => s + v, 0);
  }

  function renderAppointments() {
    const tbody = document.getElementById("appointments-body");
    const rows = [];
    CCC.getAllData().forEach(sheet => {
      const msCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "meetingStatus");
      const compCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "company") || sheet.headers[1];
      const picCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "pic");
      if (!msCol) return;
      sheet.rows.forEach(row => {
        const ms = String(row[msCol] || "").trim();
        if (/proposed|pending|scheduled|completed|rescheduled/i.test(ms)) {
          rows.push({ company: row[compCol], pic: sheet.name, contact: picCol ? row[picCol] : "", status: ms });
        }
      });
    });
    tbody.innerHTML = rows.length ? rows.map(r => `
      <tr><td>${UI.escapeHtml(r.company)}</td><td>${UI.escapeHtml(r.pic)}</td><td>${UI.escapeHtml(r.contact)}</td><td>${UI.badge(r.status)}</td></tr>
    `).join("") : `<tr><td colspan="4"><div class="empty-state">${UI.iconSvg("chart")}<div>No appointments logged yet.</div></div></td></tr>`;
  }

  function buildSummaryAOA() {
    const stats = CCC.computeStats();
    const aoa = [["PIC Performance Report"], ["PIC", "Total Leads", "Reached", "Interested", "Meetings Won", "Conversion %"]];
    stats.perPic.forEach(p => aoa.push([p.pic, p.total, p.reached, p.interested, p.meetingsWon, p.conversion]));
    aoa.push(["Total", stats.totalCompanies, stats.totalReached, stats.totalInterested, stats.totalMeetings, stats.successRate]);
    aoa.push([]);
    aoa.push(["Reach Status Summary"]); aoa.push(["Status", "Count"]);
    Object.entries(stats.reachCounts).forEach(([k, v]) => aoa.push([k, v]));
    aoa.push([]);
    aoa.push(["Meeting Status Summary"]); aoa.push(["Status", "Count"]);
    Object.entries(stats.meetingCounts).forEach(([k, v]) => aoa.push([k, v]));
    return aoa;
  }

  function exportExcel() {
    const aoa = buildSummaryAOA();
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Report Summary");
    XLSX.writeFile(wb, `cold-calling-report-${new Date().toISOString().slice(0,10)}.xlsx`);
    UI.toast("Report exported as Excel", "success");
  }

  function exportCSV() {
    const aoa = buildSummaryAOA();
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `cold-calling-report-${new Date().toISOString().slice(0,10)}.csv`;
    link.click();
    UI.toast("Report exported as CSV", "success");
  }

  return { init };
})();
