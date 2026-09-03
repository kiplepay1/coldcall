/* =========================================================================
   UI.JS — shared shell: sidebar nav, theme toggle, toasts, small helpers
   ========================================================================= */

const UI = (() => {

  const NAV_ITEMS = [
    { href: "index.html",      label: "Dashboard",  icon: "grid" },
    { href: "companies.html",  label: "Companies",  icon: "building" },
    { href: "pic.html",        label: "PIC Performance", icon: "user" },
    { href: "reports.html",    label: "Reports",    icon: "chart" },
    { href: "settings.html",   label: "Settings",   icon: "gear" }
  ];

  const ICONS = {
    grid: `<path d="M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/>`,
    building: `<path d="M4 21V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v16M13 21V9a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v12M4 21h17M7 8h1M7 11h1M7 14h1M7 17h1M10 8h1M10 11h1M10 14h1M10 17h1" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
    user: `<circle cx="12" cy="8" r="3.4" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M4.5 20c1.4-4 4-6 7.5-6s6.1 2 7.5 6" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
    chart: `<path d="M4 20V10M10 20V4M16 20v-7M4 20h16" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    gear: `<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.5-2-3.4-2.3.9a7.5 7.5 0 0 0-1.7-1L15 3.6h-4l-.4 2.4a7.5 7.5 0 0 0-1.7 1l-2.3-.9-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.5 2 3.4 2.3-.9c.5.4 1.1.75 1.7 1l.4 2.4h4l.4-2.4c.6-.25 1.2-.6 1.7-1l2.3.9 2-3.4-2-1.5Z" stroke="currentColor" stroke-width="1.3" fill="none" stroke-linejoin="round"/>`,
    search: `<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M21 21l-4.3-4.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`,
    plus: `<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
    download: `<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    upload: `<path d="M12 21V9m0 0 4 4m-4-4-4 4M4 5h16" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    trash: `<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-9 0 1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    edit: `<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/>`,
    printer: `<path d="M6 9V4h12v5M6 18H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-2M6 14h12v6H6v-6Z" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/>`,
    menu: `<path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`,
    check: `<path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  };

  function iconSvg(name) {
    return `<svg viewBox="0 0 24 24">${ICONS[name] || ""}</svg>`;
  }

  function renderShell(activeHref, title, subtitle) {
    const shell = document.getElementById("app-shell");
    const navHtml = NAV_ITEMS.map(item => `
      <a class="nav-link ${item.href === activeHref ? "active" : ""}" href="${item.href}">
        ${iconSvg(item.icon)}<span>${item.label}</span>
      </a>`).join("");

    shell.innerHTML = `
      <aside class="sidebar" id="sidebar">
        <div class="sidebar-brand">
          <div>
            <div class="brand-name">Cold Calling Progress</div>
            <div class="brand-sub" id="brand-dept-tag"><span class="live-dot"></span><span id="brand-dept-text">Cold Calling Ops</span></div>
          </div>
        </div>
        <nav class="nav-group">
          <div class="nav-label">Workspace</div>
          ${navHtml}
        </nav>
        <div class="sidebar-progress" id="sidebar-progress"></div>
        <div class="sidebar-foot" id="sidebar-meta">Loading workbook…</div>
        <div style="padding:0 20px 16px;">
          <div class="text-xs muted" id="signed-in-as" style="margin-bottom:10px; word-break:break-all;"></div>
          <button class="btn btn-ghost btn-sm" id="sign-out-btn" style="width:100%;">Sign out</button>
        </div>
      </aside>
      <div class="main">
        <div class="topbar">
          <div class="flex items-center gap-3">
            <button class="icon-btn mobile-toggle" id="mobile-nav-toggle">${iconSvg("menu")}</button>
            <div>
              <h1>${title}</h1>
              <div class="sub">${subtitle || ""}</div>
            </div>
          </div>
          <div class="flex items-center gap-3">
            <label class="switch" title="Toggle theme">
              <input type="checkbox" id="theme-toggle">
              <span class="slider"></span>
            </label>
          </div>
        </div>
        <div class="page" id="page-root"></div>
      </div>
      <div class="toast-stack" id="toast-stack"></div>
    `;

    document.getElementById("mobile-nav-toggle")?.addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("open");
    });
    document.getElementById("sign-out-btn")?.addEventListener("click", () => {
      if (typeof Auth !== "undefined" && typeof Auth.signOutUser === "function") Auth.signOutUser();
    });

    initTheme();
    refreshSidebarMeta();
  }

  function initTheme() {
    const saved = localStorage.getItem("ccc_theme") || "dark";
    document.documentElement.setAttribute("data-theme", saved);
    const toggle = document.getElementById("theme-toggle");
    if (toggle) {
      toggle.checked = saved === "light";
      toggle.addEventListener("change", () => {
        const mode = toggle.checked ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", mode);
        localStorage.setItem("ccc_theme", mode);
      });
    }
  }

  function refreshSidebarMeta() {
    const el = document.getElementById("sidebar-meta");
    if (!el || typeof CCC === "undefined") return;
    try {
      const meta = CCC.getWorkbookMeta();
      const when = meta.savedAt ? new Date(meta.savedAt).toLocaleString() : "just now";
      el.innerHTML = `
        <div class="flex items-center gap-2" style="margin-bottom:4px;"><span class="dot" style="width:6px;height:6px;border-radius:50%;background:var(--teal-400);"></span>${meta.name}</div>
        <div>${meta.picCount} PICs · ${meta.companyCount} companies</div>
        <div style="opacity:.7;">Synced ${when}</div>`;
    } catch (e) { el.textContent = "Workbook ready."; }
    renderSidebarProgress();
  }

  function renderSidebarProgress() {
    const el = document.getElementById("sidebar-progress");
    if (!el || typeof CCC === "undefined" || typeof CCC.computeStats !== "function") return;
    try {
      const stats = CCC.computeStats();
      const reachedPct = stats.totalCompanies ? Math.round((stats.totalReached / stats.totalCompanies) * 100) : 0;
      el.innerHTML = `
        <div class="sidebar-progress-label">
          <span>Overall Progress</span>
          <span class="sidebar-progress-pct">${reachedPct}%</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${reachedPct}%"></div></div>
        <div class="sidebar-progress-sub">${stats.totalReached} of ${stats.totalCompanies} companies reached</div>
        <div class="sidebar-progress-row">
          <span><span class="dot" style="background:var(--gold-400);"></span>${stats.totalMeetings} meetings</span>
          <span><span class="dot" style="background:var(--blue-400);"></span>${stats.successRate}% success</span>
        </div>`;
    } catch (e) { el.innerHTML = ""; }
  }

  function toast(message, type = "neutral") {
    const stack = document.getElementById("toast-stack");
    if (!stack) return;
    const colors = { neutral: "var(--text-low)", success: "var(--teal-400)", error: "var(--red-400)", warn: "var(--gold-400)" };
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<span class="dot" style="border-radius:50%;background:${colors[type]}"></span><span>${message}</span>`;
    stack.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .3s"; setTimeout(() => el.remove(), 300); }, 3200);
  }

  function statusToBadgeClass(value) {
    const v = (value || "").toLowerCase();
    if (!v || v.includes("not reached")) return "badge-neutral";
    if (v.includes("engaged") || v.includes("scheduled") || v.includes("completed")) return "badge-teal";
    if (v.includes("requested") || v.includes("proposed") || v.includes("pending")) return "badge-gold";
    if (v.includes("reject") || v.includes("no-show") || v.includes("wrong") || v.includes("block")) return "badge-red";
    if (v.includes("voicemail") || v.includes("no answer") || v.includes("rescheduled")) return "badge-amber";
    return "badge-blue";
  }

  function badge(value, fallback) {
    const text = value && String(value).trim() ? value : (fallback || "—");
    const cls = statusToBadgeClass(value);
    return `<span class="badge ${cls}"><span class="dot"></span>${escapeHtml(text)}</span>`;
  }

  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
  }

  function initials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
  }

  // Staggers a fade-up entrance across a set of elements — called after each
  // page render so cards/rows arrive in sequence instead of popping in at once.
  function staggerReveal(selector, root) {
    const scope = root || document;
    const els = scope.querySelectorAll(selector);
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    els.forEach((el, i) => {
      el.classList.remove("reveal");
      // force reflow so re-adding the class replays the animation on re-render
      void el.offsetWidth;
      el.classList.add("reveal");
      el.style.animationDelay = reduceMotion ? "0s" : `${Math.min(i * 55, 480)}ms`;
    });
  }

  // Animates a number from 0 (or its current displayed value) up to `end`,
  // preserving any suffix (%, text) already present after the leading digits.
  function animateCount(el, end, opts = {}) {
    if (!el) return;
    const duration = opts.duration || 900;
    const suffix = opts.suffix ?? (String(el.dataset.suffix || ""));
    const prefix = opts.prefix ?? (String(el.dataset.prefix || ""));
    const decimals = opts.decimals || 0;
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || typeof end !== "number" || isNaN(end)) {
      el.textContent = prefix + (typeof end === "number" ? end.toFixed(decimals) : end) + suffix;
      return;
    }
    const start = 0;
    const startTime = performance.now();
    function tick(now) {
      const p = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3); // ease-out cubic
      const val = start + (end - start) * eased;
      el.textContent = prefix + val.toFixed(decimals) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function setSignedInUser(email, departmentLabel) {
    const el = document.getElementById("signed-in-as");
    if (!el) return;
    if (!email) { el.textContent = ""; return; }
    el.textContent = departmentLabel ? `Signed in as ${email} · ${departmentLabel}` : `Signed in as ${email}`;
  }

  // Updates the prominent department tag at the top of the sidebar (under
  // the app name) so it's visible on every page, not just tucked into the
  // small "signed in as" line at the bottom.
  function setDepartmentTag(label) {
    const el = document.getElementById("brand-dept-text");
    if (!el) return;
    el.textContent = label || "Cold Calling Ops";
  }

  // Called once per page, right after Auth reveals the app. Applies the
  // signed-in user's department scope to CCC (so every page automatically
  // only sees their department's data) and updates the sidebar's identity
  // line. Admins are left unscoped. Safe to call even if Auth/CCC aren't
  // fully wired yet — it just no-ops.
  async function applyAuthScope() {
    if (typeof Auth === "undefined" || !Auth.getCurrentUser || !Auth.getCurrentUser()) return;
    const user = Auth.getCurrentUser();
    const isAdmin = Auth.isAdmin && Auth.isAdmin();
    let deptLabel = isAdmin ? "Admin — All Departments" : "";

    if (!isAdmin && Auth.getCurrentUserDepartment && Auth.getDepartmentLabel) {
      const deptId = Auth.getCurrentUserDepartment();
      if (deptId) deptLabel = Auth.getDepartmentLabel(deptId);
    }

    if (typeof CCC !== "undefined" && Auth.getScopedPics) {
      try {
        const scoped = await Auth.getScopedPics();
        if (scoped) CCC.setActivePics(scoped); else CCC.clearActivePics();
      } catch (e) { console.warn("Could not apply department scope", e); }
    }

    setSignedInUser(user.email, deptLabel);
    setDepartmentTag(deptLabel);
  }

  return { renderShell, toast, badge, statusToBadgeClass, escapeHtml, initials, iconSvg, refreshSidebarMeta, staggerReveal, animateCount, setSignedInUser, setDepartmentTag, applyAuthScope };
})();
