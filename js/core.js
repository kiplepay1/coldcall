/* =========================================================================
   CORE.JS — Cold Calling Command Center
   Workbook engine: loads the Excel master database, detects every PIC
   worksheet dynamically (no hard-coded sheet or column names), keeps an
   in-memory + localStorage-persisted copy so edits survive page navigation,
   and exposes a small API the other pages build on.
   ========================================================================= */

const CCC = (() => {

  const STORAGE_KEY   = "ccc_workbook_b64_v1";
  const META_KEY       = "ccc_workbook_meta_v1";
  const REF_SHEET_HINT = "sheet1"; // legend / dropdown-source sheet, excluded from PIC list
  const DEFAULT_WORKBOOK_PATH = "data/leads.xlsx";

  let workbook = null;      // live SheetJS workbook object
  let picSheets = [];       // ordered list of sheet names treated as PIC leads
  let refSheetName = null;  // legend sheet name, if present
  let refLists = {};        // { columnLabel: [values...] } parsed from the legend sheet
  let lastImportedName = "leads.xlsx";

  /* ---------------------------------------------------------------------
     Helpers: header + row detection (column-agnostic)
  --------------------------------------------------------------------- */

  // Find the row index (0-based, within the sheet's json array) that looks
  // like the real header row. Most sheets have a merged title row ("WEEK 31
  // 2026") above the actual headers, so we scan for the first row that has
  // more than one non-empty string cell and no purely-numeric first cell.
  function detectHeaderRow(rows) {
    for (let i = 0; i < Math.min(rows.length, 5); i++) {
      const row = rows[i] || [];
      const filled = row.filter(c => c !== null && c !== undefined && String(c).trim() !== "");
      if (filled.length >= 2) {
        const looksLikeTitle = filled.length === 1;
        if (!looksLikeTitle) return i;
      }
    }
    return 0;
  }

  function colLettersFor(headers) {
    // Stable synthetic ids for columns without names
    return headers.map((h, i) => (h && String(h).trim()) ? String(h).trim() : `Column ${i + 1}`);
  }

  function guessColumnRole(header) {
    const h = (header || "").toLowerCase();
    if (h.includes("company")) return "company";
    if (h.includes("contact") && h.includes("channel")) return "channel";
    if (h.includes("reach status") || h.includes("outcome")) return "reachStatus";
    if (h.includes("meeting status")) return "meetingStatus";
    if (h.includes("pic") && h.includes("name")) return "pic";
    if (h.includes("email")) return "email";
    if (h.includes("phone") || h.includes("number")) return "phone";
    if (h.includes("staff")) return "staff";
    if (h.includes("nature") || h.includes("business") || h.includes("industry")) return "industry";
    if (h.includes("follow") && (h.includes("date") || h.includes("up"))) return "followUp";
    if (h.includes("last contact") || (h.includes("date") && h.includes("contact"))) return "lastContact";
    if (h.includes("remark") || h.includes("note")) return "remarks";
    if (h === "no" || h === "no.") return "index";
    return "other";
  }

  /* ---------------------------------------------------------------------
     Parse the legend/reference sheet (dropdown value lists), if present
  --------------------------------------------------------------------- */
  function parseRefSheet(sheetName) {
    const ws = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    if (!rows.length) return {};
    const headers = rows[0].map(h => String(h || "").trim());
    const lists = {};
    headers.forEach((h, ci) => {
      if (!h) return;
      const values = [];
      for (let ri = 1; ri < rows.length; ri++) {
        const v = rows[ri][ci];
        if (v !== null && v !== undefined && String(v).trim() !== "") values.push(String(v).trim());
      }
      lists[h] = values;
    });
    return lists;
  }

  /* ---------------------------------------------------------------------
     Parse a single PIC sheet into { headers, roles, rows[] }
  --------------------------------------------------------------------- */
  function parseSheet(sheetName) {
    const ws = workbook.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    const headerRowIdx = detectHeaderRow(raw);
    const rawHeaders = raw[headerRowIdx] || [];
    const allHeaders = colLettersFor(rawHeaders);

    // Drop columns that are pure formatting artifacts: no real header text
    // AND no data in any row below it. Anything with a header OR any actual
    // value is always kept, so no real data can ever be silently dropped.
    const dataRowsRaw = raw.slice(headerRowIdx + 1);
    const keepIdx = allHeaders.map((h, ci) => {
      const hadRealHeader = rawHeaders[ci] !== undefined && rawHeaders[ci] !== null && String(rawHeaders[ci]).trim() !== "";
      if (hadRealHeader) return true;
      const hasAnyData = dataRowsRaw.some(row => {
        const v = row ? row[ci] : undefined;
        return v !== undefined && v !== null && String(v).trim() !== "";
      });
      return hasAnyData;
    });

    const headers = allHeaders.filter((_, ci) => keepIdx[ci]);
    // colIndices[i] = the column's actual position in the raw worksheet —
    // needed so edits/writes still land in the right place after we've
    // hidden empty columns from the filtered `headers` list above.
    const colIndices = allHeaders.map((_, ci) => ci).filter(ci => keepIdx[ci]);

    // Any surviving column that has real data but no header text in Excel
    // (e.g. a trailing "Status" column someone forgot to label) gets a
    // sensible name instead of showing as "Column 42".
    let unnamedCount = 0;
    const renamedHeaders = headers.map(h => {
      if (!/^Column \d+$/.test(h)) return h;
      unnamedCount++;
      return unnamedCount === 1 ? "Status" : `Status ${unnamedCount}`;
    });

    const roles = renamedHeaders.map(guessColumnRole);

    const rows = [];
    for (let r = headerRowIdx + 1; r < raw.length; r++) {
      const rawRow = raw[r] || [];
      const isEmpty = rawRow.every(c => c === null || c === undefined || String(c).trim() === "");
      if (isEmpty) continue;
      const obj = { __row: r, __sheet: sheetName };
      renamedHeaders.forEach((h, fi) => { obj[h] = rawRow[colIndices[fi]] !== undefined ? rawRow[colIndices[fi]] : ""; });
      rows.push(obj);
    }

    return { name: sheetName, headers: renamedHeaders, roles, headerRowIdx, colIndices, rows };
  }

  /* ---------------------------------------------------------------------
     Load workbook (from ArrayBuffer) and rebuild derived structures
  --------------------------------------------------------------------- */
  function rebuildDerivedState() {
    const allSheets = workbook.SheetNames;
    refSheetName = allSheets.find(n => n.toLowerCase().replace(/\s/g, "") === REF_SHEET_HINT) || null;
    picSheets = allSheets.filter(n => n !== refSheetName);
    refLists = refSheetName ? parseRefSheet(refSheetName) : {};
  }

  // Merges an uploaded workbook into whatever's already loaded: sheets with
  // a matching name are replaced (that department's weekly refresh), sheets
  // with a new name are added (a brand-new PIC), and every sheet NOT present
  // in the uploaded file is left completely untouched. This lets each
  // department upload their own weekly file independently without wiping
  // out the other department's data.
  function ingest(arrayBuffer, sourceName) {
    const incoming = XLSX.read(arrayBuffer, { type: "array", cellDates: true });
    // PIC sheets actually contained in THIS upload (excludes a legend sheet
    // like "Sheet1") — returned so the caller can auto-assign exactly these
    // sheets to a department, without guessing from the merged whole.
    const incomingPicSheets = incoming.SheetNames.filter(n => n.toLowerCase().replace(/\s/g, "") !== REF_SHEET_HINT);

    if (!workbook) {
      workbook = incoming; // very first load — nothing to merge into yet
    } else {
      incoming.SheetNames.forEach(name => {
        if (!workbook.Sheets[name]) workbook.SheetNames.push(name);
        workbook.Sheets[name] = incoming.Sheets[name];
      });
    }

    if (sourceName) lastImportedName = sourceName;
    rebuildDerivedState();
    persist();
    return incomingPicSheets;
  }

  // ------------------------------------------------------------------------
  // Cloud sync — pluggable. auth.js registers push/pull handlers (backed by
  // Firestore) once Firebase is ready, so core.js itself has zero direct
  // dependency on Firebase and still works standalone/offline if no cloud
  // sync is configured. When registered: every persist() also pushes to the
  // cloud, and init() prefers pulling the shared copy over the local cache.
  // ------------------------------------------------------------------------
  let cloudSync = null; // { push: async (b64, meta) => {}, pull: async () => ({b64, meta}) | null }
  function setCloudSync(handlers) { cloudSync = handlers; }

  function cacheLocalOnly(b64, name) {
    try {
      localStorage.setItem(STORAGE_KEY, b64);
      localStorage.setItem(META_KEY, JSON.stringify({ name: name || lastImportedName, savedAt: Date.now() }));
    } catch (e) { /* quota or private-browsing — non-fatal, cloud copy is still safe */ }
  }

  function persist() {
    try {
      const out = XLSX.write(workbook, { type: "array", bookType: "xlsx" });
      const b64 = arrayBufferToBase64(out);
      localStorage.setItem(STORAGE_KEY, b64);
      localStorage.setItem(META_KEY, JSON.stringify({ name: lastImportedName, savedAt: Date.now() }));
      if (cloudSync && typeof cloudSync.push === "function") {
        cloudSync.push(b64, { name: lastImportedName }).catch(e => console.warn("Cloud sync push failed", e));
      }
    } catch (e) {
      console.warn("Persist failed (storage quota?)", e);
    }
  }

  function arrayBufferToBase64(buf) {
    let binary = "";
    const bytes = new Uint8Array(buf);
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  function base64ToArrayBuffer(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  /* ---------------------------------------------------------------------
     Boot sequence: localStorage > bundled default workbook
  --------------------------------------------------------------------- */
  async function init() {
    if (cloudSync && typeof cloudSync.pull === "function") {
      try {
        const cloud = await cloudSync.pull();
        if (cloud && cloud.b64) {
          ingestSilently(base64ToArrayBuffer(cloud.b64));
          if (cloud.meta && cloud.meta.name) lastImportedName = cloud.meta.name;
          cacheLocalOnly(cloud.b64, lastImportedName); // keep a local cache too, but don't re-push (would just echo the same data back)
          return true;
        }
      } catch (e) {
        console.warn("Cloud pull failed, falling back to local cache / bundled default.", e);
      }
    }

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        ingestSilently(base64ToArrayBuffer(saved));
        const meta = JSON.parse(localStorage.getItem(META_KEY) || "{}");
        if (meta.name) lastImportedName = meta.name;
        return true;
      } catch (e) {
        console.warn("Could not restore saved workbook, falling back to default.", e);
      }
    }
    try {
      const res = await fetch(DEFAULT_WORKBOOK_PATH);
      if (!res.ok) throw new Error("default workbook fetch failed");
      const buf = await res.arrayBuffer();
      ingest(buf, "leads.xlsx"); // also seeds the cloud copy via persist(), if cloud sync is registered but was empty
      return true;
    } catch (e) {
      console.error("No workbook available.", e);
      return false;
    }
  }

  // like ingest() but does not re-persist immediately (avoids write loop on load)
  function ingestSilently(arrayBuffer) {
    workbook = XLSX.read(arrayBuffer, { type: "array", cellDates: true });
    rebuildDerivedState();
  }

  /* ---------------------------------------------------------------------
     Department scoping — when set, every reader below (and therefore every
     page: Dashboard, Companies, PIC Performance, Reports, Settings) only
     sees the PIC sheets in this list. Set once at boot by auth.js based on
     the signed-in user's department; admins never get scoped.
  --------------------------------------------------------------------- */
  let activePicFilter = null;

  function setActivePics(list) {
    activePicFilter = Array.isArray(list) ? list.slice() : null;
  }
  function clearActivePics() { activePicFilter = null; }
  function getActivePicFilter() { return activePicFilter ? activePicFilter.slice() : null; }

  /* ---------------------------------------------------------------------
     Public data accessors
  --------------------------------------------------------------------- */
  function getPicNames() {
    const all = picSheets.slice();
    return activePicFilter ? all.filter(n => activePicFilter.includes(n)) : all;
  }

  function getAllPicNamesUnscoped() { return picSheets.slice(); } // for admin config UIs that must see every sheet regardless of scoping

  function getSheetData(sheetName) { return parseSheet(sheetName); }

  function getAllData() {
    return getPicNames().map(n => parseSheet(n));
  }

  function getRefLists() { return refLists; }

  function findRoleColumn(headers, roles, role) {
    const idx = roles.indexOf(role);
    return idx >= 0 ? headers[idx] : null;
  }

  /* ---------------------------------------------------------------------
     Editing: write a cell value back into the live workbook + persist
  --------------------------------------------------------------------- */
  function updateCell(sheetName, rowIndexInSheet, header, value) {
    const ws = workbook.Sheets[sheetName];
    const parsed = parseSheet(sheetName);
    const fi = parsed.headers.indexOf(header);
    if (fi === -1) return false;
    const colIdx = parsed.colIndices[fi]; // real worksheet column, not the filtered display position
    const cellAddr = XLSX.utils.encode_cell({ r: rowIndexInSheet, c: colIdx });
    XLSX.utils.sheet_add_aoa(ws, [[value]], { origin: cellAddr });
    persist();
    return true;
  }

  function addRow(sheetName, values) {
    const parsed = parseSheet(sheetName);
    const ws = workbook.Sheets[sheetName];
    const newRowIdx = (parsed.rows.length ? parsed.rows[parsed.rows.length - 1].__row : parsed.headerRowIdx) + 1;
    // Write each value at its real worksheet column (colIndices), not a
    // contiguous 0-based array, so rows stay aligned with hidden/empty
    // columns that were filtered out of the display.
    parsed.headers.forEach((h, fi) => {
      const val = values[h] !== undefined ? values[h] : "";
      const addr = XLSX.utils.encode_cell({ r: newRowIdx, c: parsed.colIndices[fi] });
      XLSX.utils.sheet_add_aoa(ws, [[val]], { origin: addr });
    });
    persist();
    return newRowIdx;
  }

  function deleteRow(sheetName, rowIndexInSheet) {
    const ws = workbook.Sheets[sheetName];
    const range = XLSX.utils.decode_range(ws["!ref"]);
    const cols = range.e.c;
    for (let c = 0; c <= cols; c++) {
      const addr = XLSX.utils.encode_cell({ r: rowIndexInSheet, c });
      delete ws[addr];
    }
    persist();
  }

  /* ---------------------------------------------------------------------
     Stats aggregation across all PIC sheets
  --------------------------------------------------------------------- */
  function computeStats() {
    const data = getAllData();
    let totalCompanies = 0;
    const reachCounts = {};
    const meetingCounts = {};
    const channelCounts = {};
    const perPic = [];

    data.forEach(sheet => {
      const reachCol = findRoleColumn(sheet.headers, sheet.roles, "reachStatus");
      const meetCol = findRoleColumn(sheet.headers, sheet.roles, "meetingStatus");
      const chanCol = findRoleColumn(sheet.headers, sheet.roles, "channel");

      let reached = 0, meetingsWon = 0, notReached = 0, interested = 0;
      sheet.rows.forEach(row => {
        totalCompanies++;
        const rs = reachCol ? String(row[reachCol] || "").trim() : "";
        const ms = meetCol ? String(row[meetCol] || "").trim() : "";
        const ch = chanCol ? String(row[chanCol] || "").trim() : "";
        if (rs) reachCounts[rs] = (reachCounts[rs] || 0) + 1; else reachCounts["Not Reached Yet"] = (reachCounts["Not Reached Yet"] || 0) + 1;
        if (ms) meetingCounts[ms] = (meetingCounts[ms] || 0) + 1; else meetingCounts["N/A - Not Applicable"] = (meetingCounts["N/A - Not Applicable"] || 0) + 1;
        if (ch) channelCounts[ch] = (channelCounts[ch] || 0) + 1;

        if (rs && rs.toLowerCase() !== "not reached yet") reached++;
        if (/engaged|interested|meeting requested/i.test(rs)) interested++;
        if (/scheduled|completed/i.test(ms)) meetingsWon++;
      });

      perPic.push({
        pic: sheet.name,
        total: sheet.rows.length,
        reached,
        interested,
        meetingsWon,
        conversion: sheet.rows.length ? Math.round((meetingsWon / sheet.rows.length) * 1000) / 10 : 0
      });
    });

    const totalReached = perPic.reduce((s, p) => s + p.reached, 0);
    const totalMeetings = perPic.reduce((s, p) => s + p.meetingsWon, 0);
    const totalInterested = perPic.reduce((s, p) => s + p.interested, 0);

    return {
      totalPic: data.length,
      totalCompanies,
      reachCounts, meetingCounts, channelCounts,
      perPic,
      totalReached, totalMeetings, totalInterested,
      successRate: totalCompanies ? Math.round((totalMeetings / totalCompanies) * 1000) / 10 : 0,
      notReached: totalCompanies - totalReached
    };
  }

  /* ---------------------------------------------------------------------
     Export helpers
  --------------------------------------------------------------------- */
  function exportWorkbook(filename) {
    XLSX.writeFile(workbook, filename || lastImportedName || "cold-calling-database.xlsx");
  }

  // Returns the CURRENT workbook as base64 — used by auth.js to take a
  // point-in-time snapshot before a new weekly file gets merged in.
  function exportCurrentBase64() {
    if (!workbook) return null;
    const out = XLSX.write(workbook, { type: "array", bookType: "xlsx" });
    return arrayBufferToBase64(out);
  }

  // Loads a past snapshot as the new CURRENT workbook (a clean replace, not
  // a merge — restoring a past week should fully roll back to that state).
  // Also pushes it to the cloud copy via the normal persist()/ingest() path,
  // so restoring is immediately visible to the whole team, not just admin.
  function restoreFromBase64(b64, name) {
    workbook = null;
    ingest(base64ToArrayBuffer(b64), name || "restored-snapshot.xlsx");
  }

  // Lets a downloaded snapshot be saved as a plain .xlsx without disturbing
  // the live workbook currently loaded in memory.
  function downloadSnapshot(b64, filename) {
    const bytes = base64ToArrayBuffer(b64);
    const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename || "snapshot.xlsx";
    link.click();
  }

  function exportSheetCSV(sheetName, filename) {
    const ws = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename || `${sheetName}.csv`;
    link.click();
  }

  function importFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => {
        try {
          const incomingPicSheets = ingest(e.target.result, file.name);
          resolve(incomingPicSheets);
        } catch (err) { reject(err); }
      };
      reader.onerror = reject;
      reader.readAsArrayBuffer(file);
    });
  }

  function backupToLocalStorage() { persist(); }

  // Wipes the local cache AND re-seeds from the bundled default — including
  // pushing that reset back up to the cloud copy (if cloud sync is active),
  // since otherwise a "reset" would just re-pull the old shared data right
  // back on the next load and look like it did nothing.
  async function resetToDefault() {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(META_KEY);
    try {
      const res = await fetch(DEFAULT_WORKBOOK_PATH);
      if (!res.ok) throw new Error("default workbook fetch failed");
      const buf = await res.arrayBuffer();
      workbook = null; // force a clean load rather than a merge
      ingest(buf, "leads.xlsx");
    } catch (e) {
      console.warn("Reset could not reload the bundled default", e);
    }
  }

  function getWorkbookMeta() {
    const meta = JSON.parse(localStorage.getItem(META_KEY) || "{}");
    return { name: lastImportedName, savedAt: meta.savedAt || null, picCount: getPicNames().length, companyCount: getAllData().reduce((s,d)=>s+d.rows.length,0) };
  }

  return {
    init, getPicNames, getAllPicNamesUnscoped, getSheetData, getAllData, getRefLists,
    findRoleColumn, updateCell, addRow, deleteRow,
    setActivePics, clearActivePics, getActivePicFilter,
    setCloudSync,
    computeStats, exportWorkbook, exportSheetCSV, importFile,
    exportCurrentBase64, restoreFromBase64, downloadSnapshot,
    backupToLocalStorage, resetToDefault, getWorkbookMeta
  };
})();
