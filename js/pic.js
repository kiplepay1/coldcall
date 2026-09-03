/* =========================================================================
   PIC.JS — per-PIC scorecards
   ========================================================================= */

const PicPage = (() => {

  let activePic = null;

  function init() {
    const pics = CCC.getPicNames();
    activePic = pics[0] || null;
    document.getElementById("page-root").innerHTML = `
      <div class="tabs" id="pic-select"></div>
      <div id="pic-body"></div>
    `;
    renderTabs();
    renderBody();
  }

  function renderTabs() {
    const el = document.getElementById("pic-select");
    const pics = CCC.getPicNames();
    if (!pics.length) { el.innerHTML = `<span class="muted">No PIC sheets found.</span>`; return; }
    el.innerHTML = pics.map(p => `<button class="tab-btn ${p === activePic ? "active" : ""}" data-pic="${UI.escapeHtml(p)}">${UI.escapeHtml(p)}</button>`).join("");
    el.querySelectorAll(".tab-btn").forEach(btn => btn.addEventListener("click", () => { activePic = btn.dataset.pic; renderTabs(); renderBody(); }));
  }

  function summarize(sheet) {
    const reachCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "reachStatus");
    const meetCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "meetingStatus");
    let notStarted = 0, engaged = 0, meetingProposed = 0, meetingScheduled = 0, won = 0, lost = 0;
    sheet.rows.forEach(row => {
      const rs = reachCol ? String(row[reachCol] || "").trim() : "";
      const ms = meetCol ? String(row[meetCol] || "").trim() : "";
      if (!rs) notStarted++;
      if (/engaged/i.test(rs)) engaged++;
      if (/requested|proposed|pending/i.test(rs) || /proposed|pending/i.test(ms)) meetingProposed++;
      if (/scheduled/i.test(ms)) meetingScheduled++;
      if (/completed/i.test(ms)) won++;
      if (/reject|no-show|wrong|block/i.test(rs) || /no-show/i.test(ms)) lost++;
    });
    const total = sheet.rows.length;
    return { total, notStarted, engaged, meetingProposed, meetingScheduled, won, lost, conversion: total ? Math.round((won / total) * 1000) / 10 : 0 };
  }

  function progressRow(label, value, total, colorVar) {
    const pct = total ? Math.round((value / total) * 100) : 0;
    return `
      <div class="mt-3">
        <div class="flex justify-between text-sm"><span>${label}</span><span class="muted">${value} · ${pct}%</span></div>
        <div class="progress-track mt-2"><div class="progress-fill" data-target-width="${pct}" style="width:0%; background:${colorVar}"></div></div>
      </div>`;
  }

  function renderBody() {
    const body = document.getElementById("pic-body");
    if (!activePic) { body.innerHTML = `<div class="empty-state">${UI.iconSvg("user")}<div>No PIC data available.</div></div>`; return; }

    const sheet = CCC.getSheetData(activePic);
    const s = summarize(sheet);
    const allStats = CCC.computeStats();
    const rank = allStats.perPic.slice().sort((a, b) => b.meetingsWon - a.meetingsWon).findIndex(p => p.pic === activePic) + 1;

    body.innerHTML = `
      <div class="grid grid-4">
        <div class="card stat-card reveal"><div class="stat-value" data-count="${s.total}">0</div><div class="stat-label">Total Leads Assigned</div></div>
        <div class="card stat-card reveal"><div class="stat-value" data-count="${s.total - s.notStarted}">0</div><div class="stat-label">Contacted</div></div>
        <div class="card stat-card reveal"><div class="stat-value" data-count="${s.conversion}" data-suffix="%">0%</div><div class="stat-label">Conversion Rate</div></div>
        <div class="card stat-card reveal"><div class="stat-value">#${rank}</div><div class="stat-label">Company Rank</div></div>
      </div>

      <div class="grid grid-3 mt-4">
        <div class="card card-pad reveal" style="grid-column: span 2;">
          <div class="card-title">${UI.escapeHtml(activePic)} — Funnel Progress</div>
          <div class="card-sub">Where this PIC's leads currently sit</div>
          ${progressRow("Not Started", s.notStarted, s.total, "var(--text-low)")}
          ${progressRow("Engaged / Interested", s.engaged, s.total, "var(--blue-400)")}
          ${progressRow("Meeting Proposed / Pending", s.meetingProposed, s.total, "var(--gold-400)")}
          ${progressRow("Meeting Scheduled", s.meetingScheduled, s.total, "var(--amber-400)")}
          ${progressRow("Meeting Completed (Won)", s.won, s.total, "var(--teal-400)")}
          ${progressRow("Lost / Rejected / No-show", s.lost, s.total, "var(--red-400)")}
        </div>
        <div class="card card-pad reveal">
          <div class="card-title">Reach Status Split</div>
          <div style="height:210px; margin-top:14px;"><canvas id="pic-pie"></canvas></div>
        </div>
      </div>

      <div class="card card-pad mt-4 reveal">
        <div class="card-title">Company-Wide Leaderboard</div>
        <div class="card-sub">All PICs, ranked by meetings secured</div>
        <div class="mt-3">
          ${allStats.perPic.slice().sort((a,b)=>b.meetingsWon-a.meetingsWon).map((p,i)=>`
            <div class="leader-row">
              <div class="leader-rank ${i===0?"gold":i===1?"silver":i===2?"bronze":""}">${i+1}</div>
              <div class="leader-name">${UI.escapeHtml(p.pic)} ${p.pic===activePic?'<span class="badge badge-teal"><span class="dot"></span>Viewing</span>':""}</div>
              <div style="width:160px;"><div class="progress-track"><div class="progress-fill" data-target-width="${p.conversion}" style="width:0%"></div></div></div>
              <div class="leader-meta" style="width:110px; text-align:right;">${p.meetingsWon} won · ${p.conversion}%</div>
            </div>`).join("")}
        </div>
      </div>
    `;

    const reachCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "reachStatus");
    const counts = {};
    sheet.rows.forEach(row => {
      const rs = reachCol ? String(row[reachCol] || "Not Reached Yet").trim() || "Not Reached Yet" : "Not Reached Yet";
      counts[rs] = (counts[rs] || 0) + 1;
    });
    Charts.pie("pic-pie", Object.keys(counts), Object.values(counts));

    requestAnimationFrame(() => {
      body.querySelectorAll(".stat-value[data-count]").forEach(el => {
        UI.animateCount(el, parseFloat(el.dataset.count), { suffix: el.dataset.suffix || "", duration: 750 });
      });
      body.querySelectorAll(".progress-fill[data-target-width]").forEach(el => {
        requestAnimationFrame(() => { el.style.width = el.dataset.targetWidth + "%"; });
      });
    });
    UI.staggerReveal(".reveal", body);
  }

  return { init };
})();
