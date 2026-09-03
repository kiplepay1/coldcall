/* =========================================================================
   SETTINGS.JS
   ========================================================================= */

const SettingsPage = (() => {

  // Shows a small modal asking which department this upload belongs to,
  // then runs the actual import pipeline: archive a pre-upload snapshot,
  // merge the file in, and auto-assign every sheet in that file to the
  // chosen department — so admin never has to separately visit Department
  // Mapping after a routine weekly upload.
  function promptDepartmentThenImport(file) {
    const departments = (typeof Auth !== "undefined" && Auth.getDepartments) ? Auth.getDepartments() : [];
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <div class="modal">
        <div class="card-title">Which department does this file belong to?</div>
        <div class="card-sub mt-2" style="word-break:break-all;">${UI.escapeHtml(file.name)}</div>
        <select class="input mt-4" id="import-dept-select" style="width:100%;">
          <option value="">Choose department…</option>
          ${departments.map(d => `<option value="${d.id}">${UI.escapeHtml(d.name)}</option>`).join("")}
        </select>
        <div class="text-xs muted mt-3">Every PIC sheet in this file will be assigned to whichever department you pick here — this replaces needing to do it separately in Department Mapping.</div>
        <div class="flex gap-3 mt-4" style="justify-content:flex-end;">
          <button class="btn btn-ghost" id="import-modal-cancel">Cancel</button>
          <button class="btn btn-primary" id="import-modal-continue">Continue</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
    document.getElementById("import-modal-cancel").addEventListener("click", close);
    document.getElementById("import-modal-continue").addEventListener("click", () => {
      const dept = document.getElementById("import-dept-select").value;
      if (!dept) { UI.toast("Pick a department before continuing", "warn"); return; }
      close();
      runImport(file, dept);
    });
  }

  async function runImport(file, departmentId) {
    try {
      // Archive the pre-upload state first — this is what gives you a
      // clean "end of week" record before this week's file lands.
      if (typeof Auth !== "undefined" && Auth.saveSnapshot) {
        try { await Auth.saveSnapshot(`Before ${file.name} — ${new Date().toLocaleDateString()}`); }
        catch (snapErr) { console.warn("Could not save pre-import snapshot", snapErr); }
      }

      const incomingPicSheets = await CCC.importFile(file);

      if (departmentId && incomingPicSheets && incomingPicSheets.length && typeof Auth !== "undefined" && Auth.assignSheetsToDepartment) {
        try { await Auth.assignSheetsToDepartment(incomingPicSheets, departmentId); }
        catch (mapErr) { console.warn("Could not auto-assign department mapping", mapErr); UI.toast("Imported, but couldn't auto-assign the department — set it manually below", "warn"); }
      }

      const deptLabel = (typeof Auth !== "undefined" && Auth.getDepartmentLabel) ? Auth.getDepartmentLabel(departmentId) : departmentId;
      UI.toast(`Merged ${file.name} into ${deptLabel}`, "success");
      init();
      UI.refreshSidebarMeta();
    } catch (err) {
      UI.toast("Failed to import — is this a valid .xlsx file?", "error");
    }
  }

  function init() {
    const root = document.getElementById("page-root");
    let meta = { name: "—", picCount: 0, companyCount: 0, savedAt: null };
    try { meta = CCC.getWorkbookMeta(); } catch (e) {}
    const isAdmin = typeof Auth !== "undefined" && Auth.isAdmin && Auth.isAdmin();

    const importCard = isAdmin ? `
        <div class="card card-pad reveal">
          <div class="card-title">Import Workbook</div>
          <div class="card-sub">Add or update PIC sheets — safe for weekly uploads from either department</div>
          <div class="mt-4">
            <input type="file" id="import-input" accept=".xlsx,.xls" style="display:none;">
            <button class="btn btn-primary" id="btn-import">${UI.iconSvg("upload")}Choose Excel File</button>
          </div>
          <div class="text-xs muted mt-3">Uploading a file <strong>merges</strong> it in: any sheet with a matching name gets replaced (this week's refresh), a new sheet name gets added (a new PIC), and every other department's existing sheets are left untouched. This pushes live to the whole team's shared copy — everyone sees it on their next page load.</div>
        </div>` : `
        <div class="card card-pad reveal">
          <div class="card-title">Import Workbook</div>
          <div class="card-sub">Add or update PIC sheets from a new .xlsx file</div>
          <div class="empty-state mt-3" style="padding:24px 12px;">
            ${UI.iconSvg("gear")}
            <div>Only the admin can upload new data. Contact your admin if this week's file needs updating.</div>
          </div>
        </div>`;

    const resetCard = isAdmin ? `
      <div class="card card-pad mt-4 reveal">
        <div class="flex justify-between items-center">
          <div>
            <div class="card-title">Restore Defaults</div>
            <div class="card-sub">Discards the shared workbook (for everyone) and reloads the original bundled data</div>
          </div>
          <button class="btn btn-danger" id="btn-reset">${UI.iconSvg("trash")}Reset to Default Workbook</button>
        </div>
      </div>` : "";

    root.innerHTML = `
      <div class="grid grid-2">
        <div class="card card-pad reveal">
          <div class="card-title">Appearance</div>
          <div class="card-sub">Choose how the Command Center looks</div>
          <div class="flex items-center justify-between mt-4">
            <div>
              <div style="font-weight:600; font-size:13.5px;">Dark Mode</div>
              <div class="text-xs muted">Power BI–style deep navy theme (default)</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="settings-theme-toggle">
              <span class="slider"></span>
            </label>
          </div>
        </div>

        <div class="card card-pad reveal">
          <div class="card-title">Workbook Status</div>
          <div class="card-sub">Currently loaded master database</div>
          <div class="mt-3 text-sm">
            <div class="flex justify-between mt-2"><span class="muted">File</span><span class="mono">${UI.escapeHtml(meta.name)}</span></div>
            <div class="flex justify-between mt-2"><span class="muted">PIC sheets</span><span>${meta.picCount}</span></div>
            <div class="flex justify-between mt-2"><span class="muted">Total companies</span><span>${meta.companyCount}</span></div>
            <div class="flex justify-between mt-2"><span class="muted">Last saved</span><span>${meta.savedAt ? new Date(meta.savedAt).toLocaleString() : "—"}</span></div>
          </div>
        </div>
      </div>

      <div class="grid grid-2 mt-4">
        ${importCard}

        <div class="card card-pad reveal">
          <div class="card-title">Export &amp; Backup</div>
          <div class="card-sub">Download the current state of the workbook</div>
          <div class="flex gap-3 mt-4" style="flex-wrap:wrap;">
            <button class="btn btn-gold" id="btn-export">${UI.iconSvg("download")}Export Workbook (.xlsx)</button>
            <button class="btn btn-ghost" id="btn-backup">${UI.iconSvg("download")}Force Save to Browser</button>
          </div>
          <div class="text-xs muted mt-3">Edits sync to the shared cloud copy automatically. Export regularly to also keep a durable local file.</div>
        </div>
      </div>

      ${resetCard}

      <div id="archive-slot"></div>

      <div id="department-mapping-slot"></div>

      <div id="admin-panel-slot"></div>

      <div class="card card-pad mt-4">
        <div class="card-title">Status Reference Lists</div>
        <div class="card-sub">Dropdown values read from the workbook's legend sheet — used to power status badges and quick-edit pickers</div>
        <div class="grid grid-3 mt-3" id="ref-lists"></div>
      </div>
    `;

    document.getElementById("settings-theme-toggle").checked = (localStorage.getItem("ccc_theme") || "dark") === "light";
    document.getElementById("settings-theme-toggle").addEventListener("change", e => {
      const mode = e.target.checked ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", mode);
      localStorage.setItem("ccc_theme", mode);
      document.getElementById("theme-toggle").checked = e.target.checked;
    });

    document.getElementById("btn-import")?.addEventListener("click", () => document.getElementById("import-input").click());
    document.getElementById("import-input")?.addEventListener("change", e => {
      const file = e.target.files[0];
      if (!file) return;
      promptDepartmentThenImport(file);
      e.target.value = ""; // reset so choosing the same file twice still fires 'change'
    });

    document.getElementById("btn-export").addEventListener("click", () => { CCC.exportWorkbook(); UI.toast("Workbook exported", "success"); });
    document.getElementById("btn-backup").addEventListener("click", () => { CCC.backupToLocalStorage(); UI.toast("Saved to browser storage", "success"); });
    document.getElementById("btn-reset")?.addEventListener("click", async () => {
      if (!confirm("This discards ALL data — local and shared/cloud — and reloads the original bundled workbook for everyone. Continue?")) return;
      UI.toast("Resetting…", "warn");
      await CCC.resetToDefault();
      setTimeout(() => location.reload(), 600);
    });

    renderRefLists();
    renderAdminPanel();
    renderDepartmentMapping();
    renderArchivePanel();
    UI.staggerReveal(".reveal", root);
  }

  async function renderArchivePanel() {
    const slot = document.getElementById("archive-slot");
    if (!slot) return;
    if (typeof Auth === "undefined" || typeof Auth.isAdmin !== "function" || !Auth.isAdmin()) { slot.innerHTML = ""; return; }

    slot.innerHTML = `
      <div class="card card-pad mt-4 reveal">
        <div class="flex justify-between items-center">
          <div>
            <div class="card-title">Weekly Archive</div>
            <div class="card-sub">Rolling history of past weeks — a snapshot is taken automatically before every import, keeping the most recent 10</div>
          </div>
          <button class="btn btn-ghost btn-sm" id="btn-save-snapshot">${UI.iconSvg("plus")}Save Snapshot Now</button>
        </div>
        <div class="mt-3" id="archive-list"><div class="empty-state">Loading…</div></div>
      </div>
    `;
    UI.staggerReveal(".reveal", slot);

    document.getElementById("btn-save-snapshot").addEventListener("click", async () => {
      const label = prompt("Label for this snapshot (e.g. \"End of Week 3\"):", `Snapshot — ${new Date().toLocaleDateString()}`);
      if (label === null) return; // cancelled
      try {
        await Auth.saveSnapshot(label);
        UI.toast("Snapshot saved", "success");
        loadArchive();
      } catch (e) {
        UI.toast("Couldn't save snapshot — check Firestore rules for shared_data_history", "error");
      }
    });

    loadArchive();
  }

  async function loadArchive() {
    const el = document.getElementById("archive-list");
    if (!el) return;
    let snapshots = [];
    try {
      snapshots = await Auth.listSnapshots();
    } catch (e) {
      el.innerHTML = `<div class="empty-state">${UI.iconSvg("gear")}<div>Couldn't load the archive — check your Firestore setup and security rules.</div></div>`;
      return;
    }
    if (!snapshots.length) { el.innerHTML = `<div class="empty-state">${UI.iconSvg("chart")}<div>No snapshots yet — one will be saved automatically the next time you import a file.</div></div>`; return; }

    el.innerHTML = snapshots.map((s, i) => {
      const when = s.savedAt && s.savedAt.toDate ? s.savedAt.toDate().toLocaleString() : "just now";
      return `
        <div class="leader-row">
          <div class="leader-name">${UI.escapeHtml(s.label || "Untitled snapshot")}
            <div class="text-xs muted">${when}${s.savedBy ? " · " + UI.escapeHtml(s.savedBy) : ""}${i === 0 ? " · <span style=\"color:var(--teal-400)\">most recent</span>" : ""}</div>
          </div>
          <div class="row-actions">
            <button class="btn btn-sm btn-ghost" data-download="${s.id}">${UI.iconSvg("download")}Download</button>
            <button class="btn btn-sm btn-danger" data-restore="${s.id}">Restore</button>
          </div>
        </div>`;
    }).join("");

    el.querySelectorAll("[data-download]").forEach(btn => btn.addEventListener("click", () => {
      const s = snapshots.find(x => x.id === btn.dataset.download);
      if (s) Auth.downloadSnapshot(s);
    }));
    el.querySelectorAll("[data-restore]").forEach(btn => btn.addEventListener("click", () => {
      const s = snapshots.find(x => x.id === btn.dataset.restore);
      if (!s) return;
      if (!confirm(`Restore "${s.label}"? This replaces the CURRENT shared workbook for the whole team — anything not in this snapshot will be lost. This can't be undone (though the current state will itself be auto-archived first).`)) return;
      Auth.saveSnapshot(`Before restoring "${s.label}" — ${new Date().toLocaleDateString()}`)
        .catch(() => {})
        .then(() => {
          Auth.restoreSnapshot(s);
          UI.toast(`Restored "${s.label}"`, "warn");
          setTimeout(() => location.reload(), 600);
        });
    }));
  }

  async function renderDepartmentMapping() {
    const slot = document.getElementById("department-mapping-slot");
    if (!slot) return;
    if (typeof Auth === "undefined" || typeof Auth.isAdmin !== "function" || !Auth.isAdmin()) { slot.innerHTML = ""; return; }

    slot.innerHTML = `
      <div class="card card-pad mt-4 reveal">
        <div class="flex justify-between items-center">
          <div>
            <div class="card-title">Department Mapping</div>
            <div class="card-sub">Decide which PIC (sheet) belongs to which department — this is what scopes every page for non-admin users</div>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-save-dept-mapping">Save Mapping</button>
        </div>
        <div class="mt-3" id="dept-mapping-list"><div class="empty-state">Loading…</div></div>
      </div>
    `;
    UI.staggerReveal(".reveal", slot);

    const listEl = document.getElementById("dept-mapping-list");
    const allPics = CCC.getAllPicNamesUnscoped ? CCC.getAllPicNamesUnscoped() : CCC.getPicNames();
    const departments = Auth.getDepartments();
    let mapping = {};
    try { mapping = await Auth.getDepartmentMapping(); } catch (e) {}

    if (!allPics.length) {
      listEl.innerHTML = `<div class="empty-state">${UI.iconSvg("building")}<div>No PIC sheets detected in the current workbook.</div></div>`;
    } else {
      listEl.innerHTML = allPics.map(name => `
        <div class="leader-row">
          <div class="leader-name">${UI.escapeHtml(name)}</div>
          <select class="input" data-pic-dept="${UI.escapeHtml(name)}" style="min-width:220px;">
            <option value="">— Unassigned —</option>
            ${departments.map(d => `<option value="${d.id}" ${mapping[name] === d.id ? "selected" : ""}>${UI.escapeHtml(d.name)}</option>`).join("")}
          </select>
        </div>`).join("");
    }

    document.getElementById("btn-save-dept-mapping").addEventListener("click", async () => {
      const newMapping = {};
      listEl.querySelectorAll("[data-pic-dept]").forEach(sel => {
        if (sel.value) newMapping[sel.dataset.picDept] = sel.value;
      });
      try {
        await Auth.saveDepartmentMapping(newMapping);
        UI.toast("Department mapping saved", "success");
      } catch (e) {
        UI.toast("Couldn't save mapping — check Firestore rules for app_config", "error");
      }
    });
  }

  async function renderAdminPanel() {
    const slot = document.getElementById("admin-panel-slot");
    if (!slot) return;
    if (typeof Auth === "undefined" || typeof Auth.isAdmin !== "function" || !Auth.isAdmin()) { slot.innerHTML = ""; return; }

    slot.innerHTML = `
      <div class="card card-pad mt-4 reveal">
        <div class="flex justify-between items-center">
          <div>
            <div class="card-title">Access Requests</div>
            <div class="card-sub">Approve or deny who can sign in to this dashboard</div>
          </div>
          <button class="btn btn-ghost btn-sm" id="btn-refresh-requests">${UI.iconSvg("search")}Refresh</button>
        </div>
        <div class="mt-3" id="access-requests-list"><div class="empty-state">Loading requests…</div></div>
      </div>
    `;
    document.getElementById("btn-refresh-requests").addEventListener("click", loadRequests);
    UI.staggerReveal(".reveal", slot);
    loadRequests();
  }

  async function loadRequests() {
    const el = document.getElementById("access-requests-list");
    if (!el) return;
    let requests = [];
    try {
      requests = await Auth.listRequests();
    } catch (e) {
      el.innerHTML = `<div class="empty-state">${UI.iconSvg("gear")}<div>Couldn't load requests — check your Firestore setup and security rules.</div></div>`;
      return;
    }
    if (!requests.length) { el.innerHTML = `<div class="empty-state">${UI.iconSvg("user")}<div>No sign-in requests yet.</div></div>`; return; }

    const statusBadge = s => {
      if (s === "approved") return `<span class="badge badge-teal"><span class="dot"></span>Approved</span>`;
      if (s === "denied") return `<span class="badge badge-red"><span class="dot"></span>Denied</span>`;
      return `<span class="badge badge-gold"><span class="dot"></span>Pending</span>`;
    };
    const departments = Auth.getDepartments ? Auth.getDepartments() : [];
    const deptSelect = r => `
      <select class="input btn-sm" data-dept-select="${r.id}" style="min-width:190px;">
        <option value="">Choose department…</option>
        ${departments.map(d => `<option value="${d.id}" ${r.department === d.id ? "selected" : ""}>${UI.escapeHtml(d.name)}</option>`).join("")}
      </select>`;

    el.innerHTML = requests.map(r => `
      <div class="leader-row" style="flex-wrap:wrap; gap:8px;">
        <div class="leader-name" style="flex:2; min-width:160px;">${UI.escapeHtml(r.displayName || r.email)}<div class="text-xs muted">${UI.escapeHtml(r.email)}</div></div>
        <div>${statusBadge(r.status)}</div>
        ${deptSelect(r)}
        <div class="row-actions" style="margin-left:auto;">
          <button class="btn btn-sm btn-primary" data-approve="${r.id}" ${r.status === "approved" ? "disabled" : ""}>Approve</button>
          <button class="btn btn-sm btn-danger" data-deny="${r.id}" ${r.status === "denied" ? "disabled" : ""}>Deny</button>
        </div>
      </div>`).join("");

    el.querySelectorAll("[data-approve]").forEach(btn => btn.addEventListener("click", async () => {
      const sel = el.querySelector(`[data-dept-select="${btn.dataset.approve}"]`);
      const dept = sel ? sel.value : "";
      if (!dept) { UI.toast("Pick a department before approving", "warn"); return; }
      await Auth.approve(btn.dataset.approve, dept);
      UI.toast("Access approved", "success");
      loadRequests();
    }));
    el.querySelectorAll("[data-deny]").forEach(btn => btn.addEventListener("click", async () => {
      await Auth.deny(btn.dataset.deny);
      UI.toast("Access denied", "warn");
      loadRequests();
    }));
    // Changing the department on an already-approved user re-scopes them
    // immediately (they'll see the new department's data on their next
    // page load / refresh) — no need to re-click Approve.
    el.querySelectorAll("[data-dept-select]").forEach(sel => sel.addEventListener("change", async () => {
      const req = requests.find(r => r.id === sel.dataset.deptSelect);
      if (req && req.status === "approved" && sel.value) {
        await Auth.setDepartment(sel.dataset.deptSelect, sel.value);
        UI.toast("Department updated", "success");
      }
    }));
  }

  function renderRefLists() {
    const el = document.getElementById("ref-lists");
    const lists = CCC.getRefLists();
    const keys = Object.keys(lists);
    if (!keys.length) { el.innerHTML = `<div class="empty-state">${UI.iconSvg("gear")}<div>No legend/reference sheet detected in this workbook.</div></div>`; return; }
    el.innerHTML = keys.map(k => `
      <div class="card card-pad" style="background:rgba(174,192,214,0.04);">
        <div style="font-weight:600; font-size:12.5px;">${UI.escapeHtml(k)}</div>
        <div class="mt-3">${lists[k].map(v => UI.badge(v)).join(" ")}</div>
      </div>`).join("");
  }

  return { init, promptDepartmentThenImport };
})();
