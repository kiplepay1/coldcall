/* =========================================================================
   COMPANIES.JS — editable, searchable, sortable, paginated leads table
   ========================================================================= */

const Companies = (() => {

  let activePic = null;
  let sortState = { col: null, dir: 1 };
  let searchTerm = "";
  let statusFilter = "";
  let currentPage = 1;
  const PAGE_SIZE = 12;

  // Columns hidden from this table view specifically — the data still
  // exists in the workbook and exports untouched, this only declutters the
  // on-screen table. Match is case-insensitive; edit this list any time.
  const HIDDEN_COLUMNS = ["pic direct number", "email address"];
  const isHiddenColumn = header => HIDDEN_COLUMNS.includes(String(header || "").trim().toLowerCase());

  const undoStack = [];
  const redoStack = [];

  function init() {
    const pics = CCC.getPicNames();
    activePic = pics[0] || null;
    renderShellLayout();
    renderTabs();
    renderTable();
  }

  function renderShellLayout() {
    document.getElementById("page-root").innerHTML = `
      <div class="tabs" id="pic-tabs"></div>

      <div class="card card-pad reveal">
        <div class="toolbar">
          <div class="search-wrap">
            ${UI.iconSvg("search")}
            <input class="input" id="search-input" placeholder="Search company, contact, phone, email…" />
          </div>
          <select class="input" id="status-filter">
            <option value="">All reach statuses</option>
          </select>
          <button class="btn btn-ghost btn-sm" id="btn-undo">↶ Undo</button>
          <button class="btn btn-ghost btn-sm" id="btn-redo">↷ Redo</button>
          <button class="btn btn-primary" id="btn-add-row">${UI.iconSvg("plus")}Add Company</button>
          <button class="btn btn-gold" id="btn-export-sheet">${UI.iconSvg("download")}Export Sheet</button>
          <button class="btn btn-ghost" id="btn-export-workbook">${UI.iconSvg("download")}Export Full Workbook</button>
        </div>
        <div class="table-wrap"><table class="data-table table-fit" id="companies-table"></table></div>
        <div class="pagination" id="pagination"></div>
      </div>
    `;
    UI.staggerReveal(".reveal", document.getElementById("page-root"));

    document.getElementById("search-input").addEventListener("input", e => { searchTerm = e.target.value.toLowerCase(); currentPage = 1; renderTable(); });
    document.getElementById("status-filter").addEventListener("change", e => { statusFilter = e.target.value; currentPage = 1; renderTable(); });
    document.getElementById("btn-undo").addEventListener("click", undo);
    document.getElementById("btn-redo").addEventListener("click", redo);
    document.getElementById("btn-add-row").addEventListener("click", addCompanyRow);
    document.getElementById("btn-export-sheet").addEventListener("click", () => {
      CCC.exportSheetCSV(activePic, `${activePic}-leads.csv`);
      UI.toast(`Exported ${activePic} as CSV`, "success");
    });
    document.getElementById("btn-export-workbook").addEventListener("click", () => {
      CCC.exportWorkbook();
      UI.toast("Full workbook exported", "success");
    });
  }

  function renderTabs() {
    const tabsEl = document.getElementById("pic-tabs");
    const pics = CCC.getPicNames();
    if (!pics.length) { tabsEl.innerHTML = `<span class="muted">No PIC sheets detected.</span>`; return; }
    tabsEl.innerHTML = pics.map(p => {
      const count = CCC.getSheetData(p).rows.length;
      return `<button class="tab-btn ${p === activePic ? "active" : ""}" data-pic="${UI.escapeHtml(p)}">${UI.escapeHtml(p)} <span class="muted">(${count})</span></button>`;
    }).join("");
    tabsEl.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        activePic = btn.dataset.pic;
        currentPage = 1; searchTerm = ""; statusFilter = "";
        document.getElementById("search-input").value = "";
        renderTabs(); renderTable();
      });
    });
  }

  function getFilteredRows() {
    const sheet = CCC.getSheetData(activePic);
    const reachCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "reachStatus");

    // populate status filter dynamically once per render
    const filterSel = document.getElementById("status-filter");
    const uniqueStatuses = Array.from(new Set(sheet.rows.map(r => reachCol ? String(r[reachCol] || "Not Reached Yet").trim() || "Not Reached Yet" : null).filter(Boolean)));
    filterSel.innerHTML = `<option value="">All reach statuses</option>` + uniqueStatuses.map(s => `<option value="${UI.escapeHtml(s)}" ${s === statusFilter ? "selected" : ""}>${UI.escapeHtml(s)}</option>`).join("");

    let rows = sheet.rows.slice();
    if (searchTerm) {
      rows = rows.filter(row => sheet.headers.some(h => String(row[h] || "").toLowerCase().includes(searchTerm)));
    }
    if (statusFilter && reachCol) {
      rows = rows.filter(row => (String(row[reachCol] || "Not Reached Yet").trim() || "Not Reached Yet") === statusFilter);
    }
    if (sortState.col) {
      rows.sort((a, b) => {
        const av = a[sortState.col], bv = b[sortState.col];
        if (typeof av === "number" && typeof bv === "number") return (av - bv) * sortState.dir;
        return String(av || "").localeCompare(String(bv || "")) * sortState.dir;
      });
    }
    return { sheet, rows };
  }

  function renderTable() {
    if (!activePic) {
      document.getElementById("companies-table").innerHTML = "";
      document.querySelector(".table-wrap").innerHTML = `<div class="empty-state">${UI.iconSvg("building")}<div>No PIC sheets found in the workbook.</div></div>`;
      return;
    }
    const { sheet, rows } = getFilteredRows();
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    currentPage = Math.min(currentPage, totalPages);
    const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    const visibleIdx = sheet.headers.map((h, i) => i).filter(i => !isHiddenColumn(sheet.headers[i]));

    const statusRoles = ["reachStatus", "meetingStatus"];
    const headerRow = visibleIdx.map(i => {
      const h = sheet.headers[i];
      const arrow = sortState.col === h ? (sortState.dir === 1 ? " ▲" : " ▼") : "";
      return `<th data-col="${UI.escapeHtml(h)}">${UI.escapeHtml(h)}${arrow}</th>`;
    }).join("") + `<th>Actions</th>`;

    const bodyRows = pageRows.map(row => {
      const cells = visibleIdx.map(ci => {
        const h = sheet.headers[ci];
        const role = sheet.roles[ci];
        const val = row[h];
        if (statusRoles.includes(role)) {
          return `<td data-editable-status="${UI.escapeHtml(h)}" data-row="${row.__row}">${UI.badge(val, role === "reachStatus" ? "Not Reached Yet" : "N/A")}</td>`;
        }
        return `<td contenteditable="true" data-col="${UI.escapeHtml(h)}" data-row="${row.__row}">${UI.escapeHtml(val)}</td>`;
      }).join("");
      return `<tr data-row="${row.__row}">
        ${cells}
        <td class="row-actions">
          <button class="icon-btn btn-delete-row" data-row="${row.__row}" title="Delete">${UI.iconSvg("trash")}</button>
        </td>
      </tr>`;
    }).join("");

    const table = document.getElementById("companies-table");
    table.innerHTML = `<thead><tr>${headerRow}</tr></thead><tbody>${bodyRows || `<tr><td colspan="${visibleIdx.length + 1}"><div class="empty-state">${UI.iconSvg("building")}<div>No matching companies.</div></div></td></tr>`}</tbody>`;

    // sorting
    table.querySelectorAll("thead th[data-col]").forEach(th => {
      th.addEventListener("click", () => {
        const col = th.dataset.col;
        sortState = sortState.col === col ? { col, dir: -sortState.dir } : { col, dir: 1 };
        renderTable();
      });
    });

    // inline text editing
    table.querySelectorAll("td[contenteditable]").forEach(td => {
      let originalValue = td.textContent;
      td.addEventListener("focus", () => { originalValue = td.textContent; });
      td.addEventListener("blur", () => {
        const newVal = td.textContent;
        if (newVal !== originalValue) {
          const rowIdx = Number(td.dataset.row);
          const col = td.dataset.col;
          applyEdit(activePic, rowIdx, col, originalValue, newVal, true);
        }
      });
      td.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); td.blur(); } });
    });

    // status badge -> click to open a dropdown picker
    table.querySelectorAll("td[data-editable-status]").forEach(td => {
      td.addEventListener("click", () => {
        if (td.querySelector("select")) return; // already open — don't rebuild mid-interaction
        openStatusPicker(td);
      });
    });

    // delete row
    table.querySelectorAll(".btn-delete-row").forEach(btn => {
      btn.addEventListener("click", () => {
        const rowIdx = Number(btn.dataset.row);
        if (!confirm("Delete this company row? This can be undone.")) return;
        const before = CCC.getSheetData(activePic).rows.find(r => r.__row === rowIdx);
        CCC.deleteRow(activePic, rowIdx);
        pushUndo({ type: "delete", sheet: activePic, rowIdx, snapshot: before });
        UI.toast("Row deleted", "warn");
        renderTabs(); renderTable();
      });
    });

    renderPagination(totalPages, rows.length);
    UI.refreshSidebarMeta();
  }

  function openStatusPicker(td) {
    const header = td.dataset.editableStatus;
    const rowIdx = Number(td.dataset.row);
    const refLists = CCC.getRefLists();
    const listKey = Object.keys(refLists).find(k => k.toLowerCase() === header.toLowerCase()) || header;
    const options = refLists[listKey] || refLists[header] || [];
    if (!options.length) { UI.toast("No preset options found for this column — edit via export if needed.", "warn"); return; }

    const select = document.createElement("select");
    select.className = "input";
    select.style.minWidth = "220px";
    select.innerHTML = `<option value="">—</option>` + options.map(o => `<option value="${UI.escapeHtml(o)}">${UI.escapeHtml(o)}</option>`).join("");
    const sheet = CCC.getSheetData(activePic);
    const current = sheet.rows.find(r => r.__row === rowIdx)[header];
    select.value = current || "";

    td.innerHTML = "";
    td.appendChild(select);
    // Clicking the select (to open its dropdown, or picking an option) was
    // bubbling up to the td's own click listener above, which immediately
    // tore the select down and rebuilt a fresh one mid-interaction — that's
    // exactly why a normal click seemed to make it "disappear." Stopping
    // propagation here keeps the select alive for the whole interaction.
    select.addEventListener("click", e => e.stopPropagation());
    select.addEventListener("mousedown", e => e.stopPropagation());
    select.focus();
    const commit = () => {
      const newVal = select.value;
      if (newVal !== (current || "")) applyEdit(activePic, rowIdx, header, current, newVal, true);
      else renderTable();
    };
    select.addEventListener("change", commit);
    select.addEventListener("blur", () => renderTable());
  }

  function applyEdit(sheetName, rowIdx, col, oldVal, newVal, record) {
    CCC.updateCell(sheetName, rowIdx, col, newVal);
    if (record) pushUndo({ type: "edit", sheet: sheetName, rowIdx, col, oldVal, newVal });
    UI.toast("Saved", "success");
    renderTable();
  }

  function pushUndo(action) {
    undoStack.push(action);
    redoStack.length = 0;
    if (undoStack.length > 100) undoStack.shift();
  }

  function undo() {
    const action = undoStack.pop();
    if (!action) { UI.toast("Nothing to undo", "neutral"); return; }
    if (action.type === "edit") {
      CCC.updateCell(action.sheet, action.rowIdx, action.col, action.oldVal);
      redoStack.push(action);
    } else if (action.type === "delete") {
      CCC.addRow(action.sheet, action.snapshot);
      redoStack.push(action);
    } else if (action.type === "add-undo") {
      CCC.deleteRow(action.sheet, action.rowIdx);
      redoStack.push(action);
    }
    activePic = action.sheet;
    renderTabs(); renderTable();
    UI.toast("Undone", "neutral");
  }

  function redo() {
    const action = redoStack.pop();
    if (!action) { UI.toast("Nothing to redo", "neutral"); return; }
    if (action.type === "edit") {
      CCC.updateCell(action.sheet, action.rowIdx, action.col, action.newVal);
      undoStack.push(action);
    } else if (action.type === "delete") {
      CCC.deleteRow(action.sheet, action.rowIdx);
      undoStack.push(action);
    } else if (action.type === "add-undo") {
      CCC.addRow(action.sheet, {});
      undoStack.push(action);
    }
    activePic = action.sheet;
    renderTabs(); renderTable();
    UI.toast("Redone", "neutral");
  }

  function addCompanyRow() {
    if (!activePic) return;
    const sheet = CCC.getSheetData(activePic);
    const companyCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "company") || sheet.headers[1];
    const idxCol = CCC.findRoleColumn(sheet.headers, sheet.roles, "index");
    const values = {};
    if (idxCol) values[idxCol] = sheet.rows.length + 1;
    values[companyCol] = "New Company";
    const newRow = CCC.addRow(activePic, values);
    pushUndo({ type: "delete", sheet: activePic, rowIdx: newRow, snapshot: null });
    // note: undo of an "add" is itself a delete — handled by generic delete action, but skip snapshot restore
    undoStack[undoStack.length - 1] = { type: "add-undo", sheet: activePic, rowIdx: newRow };
    UI.toast("Company added — start editing its row", "success");
    renderTabs(); renderTable();
  }

  function renderPagination(totalPages, total) {
    const el = document.getElementById("pagination");
    if (!total) { el.innerHTML = ""; return; }
    let pageButtons = "";
    for (let i = 1; i <= totalPages; i++) {
      if (totalPages > 8 && Math.abs(i - currentPage) > 2 && i !== 1 && i !== totalPages) {
        if (i === 2 || i === totalPages - 1) pageButtons += `<span class="muted">…</span>`;
        continue;
      }
      pageButtons += `<button class="page-btn ${i === currentPage ? "active" : ""}" data-page="${i}">${i}</button>`;
    }
    el.innerHTML = `<div>${total} companies · page ${currentPage} of ${totalPages}</div><div class="pages">${pageButtons}</div>`;
    el.querySelectorAll("[data-page]").forEach(btn => btn.addEventListener("click", () => { currentPage = Number(btn.dataset.page); renderTable(); }));
  }

  return { init };
})();
