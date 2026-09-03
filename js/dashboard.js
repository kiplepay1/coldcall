/* =========================================================================
   DASHBOARD.JS
   ========================================================================= */

const Dashboard = (() => {

  function statCard(icon, value, label, suffix = "") {
    return `
      <div class="card stat-card reveal">
        <div class="stat-icon">${UI.iconSvg(icon)}</div>
        <div class="stat-value" data-count="${value}" data-suffix="${suffix}">0${suffix}</div>
        <div class="stat-label">${label}</div>
      </div>`;
  }

  function topReachStatuses(reachCounts, n = 6) {
    return Object.entries(reachCounts).sort((a, b) => b[1] - a[1]).slice(0, n);
  }

  function gaugeSvg(pct) {
    const r = 64, c = 2 * Math.PI * r;
    const offset = c - (Math.min(Math.max(pct, 0), 100) / 100) * c;
    return `
      <div class="gauge-ring">
        <svg viewBox="0 0 148 148">
          <defs>
            <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="var(--teal-400)"/>
              <stop offset="100%" stop-color="var(--gold-400)"/>
            </linearGradient>
          </defs>
          <circle class="gauge-track" cx="74" cy="74" r="${r}"/>
          <circle class="gauge-fill" id="gauge-fill-circle" cx="74" cy="74" r="${r}"
            stroke-dasharray="${c}" stroke-dashoffset="${c}"/>
        </svg>
        <div class="gauge-center">
          <div class="gauge-value" id="gauge-value-text">0%</div>
          <div class="gauge-caption">Success Rate</div>
        </div>
      </div>`;
  }

  function render() {
    const stats = CCC.computeStats();
    const root = document.getElementById("page-root");

    const topPerformer = stats.perPic.slice().sort((a, b) => b.meetingsWon - a.meetingsWon || b.conversion - a.conversion)[0];
    const engagementRate = stats.totalCompanies ? Math.round((stats.totalInterested / stats.totalCompanies) * 1000) / 10 : 0;
    const reachRate = stats.totalCompanies ? Math.round((stats.totalReached / stats.totalCompanies) * 1000) / 10 : 0;

    root.innerHTML = `
      <div class="card card-pad reveal" style="margin-bottom:16px;">
        <div class="flex items-center justify-between" style="flex-wrap:wrap; gap:20px;">
          <div class="gauge-wrap">
            ${gaugeSvg(stats.successRate)}
            <div class="gauge-legend">
              <div class="gauge-legend-row"><span class="lbl"><span class="swatch" style="background:var(--teal-400)"></span>Meetings secured</span><span class="val">${stats.totalMeetings}</span></div>
              <div class="gauge-legend-row"><span class="lbl"><span class="swatch" style="background:var(--gold-400)"></span>Engagement rate</span><span class="val">${engagementRate}%</span></div>
              <div class="gauge-legend-row"><span class="lbl"><span class="swatch" style="background:var(--blue-400)"></span>Reach rate</span><span class="val">${reachRate}%</span></div>
              <div class="gauge-legend-row"><span class="lbl"><span class="swatch" style="background:var(--text-low)"></span>Top performer</span><span class="val">${UI.escapeHtml(topPerformer ? topPerformer.pic : "—")}</span></div>
            </div>
          </div>
          <div class="text-sm muted" style="max-width:260px; text-align:right;">Live snapshot across <strong style="color:var(--text-hi)">${stats.totalPic}</strong> PICs and <strong style="color:var(--text-hi)">${stats.totalCompanies}</strong> companies in the pipeline.</div>
        </div>
      </div>

      <div class="grid grid-4">
        ${statCard("building", stats.totalCompanies, "Total Companies")}
        ${statCard("user", stats.totalPic, "Active PICs")}
        ${statCard("chart", stats.totalReached, "Companies Reached")}
        ${statCard("check", stats.totalMeetings, "Meetings Won")}
      </div>

      <div class="grid grid-4 mt-4">
        ${statCard("plus", stats.notReached, "Not Reached Yet")}
        ${statCard("chart", stats.totalInterested, "Engaged / Interested")}
        ${statCard("check", stats.successRate, "Success Rate", "%")}
        ${statCard("user", stats.perPic.reduce((s,p)=>s+p.total,0), "Leads in Pipeline")}
      </div>

      <div class="grid grid-3 mt-6">
        <div class="card card-pad reveal">
          <div class="card-title">Reach Status Breakdown</div>
          <div class="card-sub">All companies, all PICs</div>
          <div style="height:230px; margin-top:14px;"><canvas id="chart-reach"></canvas></div>
        </div>
        <div class="card card-pad reveal" style="grid-column: span 2;">
          <div class="card-title">Meeting Pipeline by PIC</div>
          <div class="card-sub">Stacked meeting-status outcomes per PIC</div>
          <div style="height:230px; margin-top:14px;"><canvas id="chart-pipeline"></canvas></div>
        </div>
      </div>

      <div class="grid grid-3 mt-4">
        <div class="card card-pad reveal" style="grid-column: span 2;">
          <div class="card-title">Conversion Rate by PIC</div>
          <div class="card-sub">Meetings scheduled/completed ÷ total leads assigned</div>
          <div style="height:220px; margin-top:14px;"><canvas id="chart-conversion"></canvas></div>
        </div>
        <div class="card card-pad reveal">
          <div class="card-title">Contact Channel Mix</div>
          <div class="card-sub">How companies were reached</div>
          <div style="height:220px; margin-top:14px;"><canvas id="chart-channel"></canvas></div>
        </div>
      </div>

      <div class="grid grid-3 mt-4">
        <div class="card card-pad reveal">
          <div class="card-title">Leaderboard</div>
          <div class="card-sub">Ranked by meetings secured</div>
          <div id="leaderboard" class="mt-3"></div>
        </div>
        <div class="card card-pad reveal">
          <div class="card-title">Recent Activity</div>
          <div class="card-sub">Latest rows with a logged status</div>
          <div id="recent-activity" class="mt-3"></div>
        </div>
        <div class="card card-pad reveal">
          <div class="card-title">Upcoming Follow-Ups</div>
          <div class="card-sub">Detected from date-type columns, if any</div>
          <div id="follow-ups" class="mt-3"></div>
        </div>
      </div>
    `;

    // Reach status doughnut
    const reachTop = topReachStatuses(stats.reachCounts, 7);
    Charts.pie("chart-reach", reachTop.map(r => r[0]), reachTop.map(r => r[1]));

    // Meeting pipeline stacked bar per PIC
    const meetingKeys = Array.from(new Set(
      CCC.getAllData().flatMap(sheet => {
        const col = CCC.findRoleColumn(sheet.headers, sheet.roles, "meetingStatus");
        return col ? sheet.rows.map(r => String(r[col] || "N/A - Not Applicable").trim() || "N/A - Not Applicable") : [];
      })
    )).slice(0, 6);
    const picNames = stats.perPic.map(p => p.pic);
    const meetingDatasets = meetingKeys.map(key => ({
      label: key,
      data: CCC.getAllData().map(sheet => {
        const col = CCC.findRoleColumn(sheet.headers, sheet.roles, "meetingStatus");
        return sheet.rows.filter(r => (String(r[col] || "N/A - Not Applicable").trim() || "N/A - Not Applicable") === key).length;
      })
    }));
    Charts.bar("chart-pipeline", picNames, meetingDatasets, true);

    // Conversion line
    Charts.line("chart-conversion", picNames, [{ label: "Conversion %", data: stats.perPic.map(p => p.conversion) }]);

    // Channel mix pie
    const chanEntries = Object.entries(stats.channelCounts).sort((a, b) => b[1] - a[1]);
    if (chanEntries.length) Charts.pie("chart-channel", chanEntries.map(c => c[0]), chanEntries.map(c => c[1]));
    else document.getElementById("chart-channel").parentElement.innerHTML = emptyState("No contact-channel data logged yet.");

    renderLeaderboard(stats);
    renderRecentActivity();
    renderFollowUps();

    // Signature moment: draw the gauge ring in and count every KPI up from zero
    requestAnimationFrame(() => {
      const r = 64, c = 2 * Math.PI * r;
      const fillCircle = document.getElementById("gauge-fill-circle");
      if (fillCircle) {
        const offset = c - (Math.min(Math.max(stats.successRate, 0), 100) / 100) * c;
        requestAnimationFrame(() => { fillCircle.style.strokeDashoffset = offset; });
      }
      const gaugeText = document.getElementById("gauge-value-text");
      if (gaugeText) UI.animateCount(gaugeText, stats.successRate, { suffix: "%", decimals: 1, duration: 1100 });
      document.querySelectorAll(".stat-value[data-count]").forEach(el => {
        const val = parseFloat(el.dataset.count);
        const suffix = el.dataset.suffix || "";
        UI.animateCount(el, val, { suffix, decimals: suffix === "%" && val % 1 !== 0 ? 1 : 0, duration: 850 });
      });
    });

    UI.staggerReveal(".reveal", root);
  }

  function emptyState(msg) {
    return `<div class="empty-state">${UI.iconSvg("chart")}<div>${msg}</div></div>`;
  }

  function renderLeaderboard(stats) {
    const el = document.getElementById("leaderboard");
    const ranked = stats.perPic.slice().sort((a, b) => b.meetingsWon - a.meetingsWon || b.conversion - a.conversion);
    if (!ranked.length) { el.innerHTML = emptyState("No PIC data yet."); return; }
    const rankClass = i => i === 0 ? "gold" : i === 1 ? "silver" : i === 2 ? "bronze" : "";
    el.innerHTML = ranked.map((p, i) => `
      <div class="leader-row">
        <div class="leader-rank ${rankClass(i)}">${i + 1}</div>
        <div class="leader-name">${UI.escapeHtml(p.pic)}</div>
        <div class="leader-meta">${p.meetingsWon} meetings · ${p.conversion}%</div>
      </div>`).join("");
  }

  function renderRecentActivity() {
    const el = document.getElementById("recent-activity");
    const all = CCC.getAllData();
    const activity = [];
    all.forEach(sheet => {
      const rsCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "reachStatus");
      const msCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "meetingStatus");
      const compCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "company") || sheet.headers[1];
      sheet.rows.forEach(row => {
        const rs = rsCol ? String(row[rsCol] || "").trim() : "";
        const ms = msCol ? String(row[msCol] || "").trim() : "";
        if (rs || ms) activity.push({ company: row[compCol], status: ms || rs, pic: sheet.name, row: row.__row });
      });
    });
    if (!activity.length) { el.innerHTML = emptyState("No activity logged yet — start updating statuses in Companies."); return; }
    const recent = activity.sort((a, b) => b.row - a.row).slice(0, 6);
    el.innerHTML = recent.map(a => `
      <div class="leader-row">
        <div class="leader-name" style="flex:2;">${UI.escapeHtml(a.company || "Untitled")}<div class="text-xs muted">${UI.escapeHtml(a.pic)}</div></div>
        <div>${UI.badge(a.status)}</div>
      </div>`).join("");
  }

  function renderFollowUps() {
    const el = document.getElementById("follow-ups");
    const all = CCC.getAllData();
    const hasFollowCol = all.some(sheet => CCC.findRoleColumn(sheet.headers, sheet.roles, "followUp"));
    if (!hasFollowCol) {
      el.innerHTML = `<div class="empty-state">${UI.iconSvg("chart")}<div>No follow-up date column detected in the workbook yet. Add a "Next Follow Up" column to any PIC sheet to activate this panel.</div></div>`;
      return;
    }
    const today = new Date(); today.setHours(0,0,0,0);
    const items = [];
    all.forEach(sheet => {
      const col = CCC.findRoleColumn(sheet.headers, sheet.roles, "followUp");
      const compCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "company") || sheet.headers[1];
      sheet.rows.forEach(row => {
        const raw = row[col];
        if (!raw) return;
        const d = raw instanceof Date ? raw : new Date(raw);
        if (isNaN(d)) return;
        items.push({ company: row[compCol], date: d, pic: sheet.name, overdue: d < today });
      });
    });
    if (!items.length) { el.innerHTML = emptyState("No follow-up dates entered yet."); return; }
    items.sort((a, b) => a.date - b.date);
    el.innerHTML = items.slice(0, 6).map(it => `
      <div class="leader-row">
        <div class="leader-name">${UI.escapeHtml(it.company)}<div class="text-xs muted">${UI.escapeHtml(it.pic)}</div></div>
        <div class="badge ${it.overdue ? "badge-red" : "badge-blue"}"><span class="dot"></span>${it.date.toLocaleDateString()}</div>
      </div>`).join("");
  }

  return { render };
})();
