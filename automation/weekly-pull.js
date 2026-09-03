/* =========================================================================
   WEEKLY-PULL.JS
   Runs on a schedule (via GitHub Actions — see .github/workflows/weekly-pull.yml)
   with nobody needing to have the app open. It:
     1. Fetches the source file (see fetchSourceWorkbook() below — this is
        the one part that needs YOUR specifics: URL? API? Google Drive?)
     2. Merges it into the current shared workbook using the EXACT same
        sheet-by-sheet merge rule as a manual admin upload in the app
        (matching sheet names get replaced, new ones get added, everything
        else is left untouched).
     3. Archives a pre-pull snapshot first (same rolling 10-snapshot history
        used by the app's Settings → Weekly Archive).
     4. Pushes the result to the same Firestore document the app already
        reads on every page load — so this requires ZERO changes to the
        website itself. The next person to open the app just sees the new
        data, exactly like after a manual admin upload.

   WHAT YOU STILL NEED TO FILL IN:
     - fetchSourceWorkbook() — currently a placeholder. Tell me how/where
       the file becomes available (a public URL? an API needing a key?
       a Google Sheet/Drive file? something else?) and I'll wire this in.
     - PULL_DEPARTMENT below, if this automated source should auto-assign
       its sheets to a specific department (same as the in-app upload flow).
     - The schedule in .github/workflows/weekly-pull.yml (currently a
       placeholder — tell me the exact day/time/timezone you want).
   ========================================================================= */

const admin = require("firebase-admin");
const XLSX = require("xlsx");

// ----------------------------------------------------------------------
// CONFIG — mirrors the constants in js/auth.js. Keep these in sync if you
// ever change the admin email or department IDs there.
// ----------------------------------------------------------------------
const ADMIN_LABEL = "automated weekly pull"; // just a display label for the "updatedBy" field — not used for access control
const WORKBOOK_COLLECTION = "shared_data";
const WORKBOOK_DOC = "workbook";
const HISTORY_COLLECTION = "shared_data_history";
const CONFIG_COLLECTION = "app_config";
const DEPT_MAPPING_DOC = "department_mapping";
const MAX_SNAPSHOTS = 10;

// Set this if every sheet pulled by THIS automation should be auto-assigned
// to one department (e.g. "bdu" or "atech") — same idea as picking a
// department in the in-app upload modal. Leave as null to skip auto-assignment
// (sheets will show as "— Unassigned —" in Department Mapping until someone
// assigns them manually in Settings).
const PULL_DEPARTMENT = null; // e.g. "atech"

// ----------------------------------------------------------------------
// 1) FETCH THE SOURCE FILE — placeholder, fill in once you tell me the
//    actual source. Must return a Node Buffer of the .xlsx file's bytes.
// ----------------------------------------------------------------------
async function fetchSourceWorkbook() {
  throw new Error(
    "fetchSourceWorkbook() is not configured yet. " +
    "Tell Claude where/how this file becomes available each week " +
    "(a public URL, an API + key, a Google Sheet/Drive export, etc.) " +
    "and this function will be filled in to match."
  );

  // Once configured, this will look something like ONE of these patterns:
  //
  // -- Pattern A: a plain HTTPS URL that serves the current file --
  // const res = await fetch(process.env.SOURCE_FILE_URL);
  // if (!res.ok) throw new Error(`Source fetch failed: ${res.status}`);
  // return Buffer.from(await res.arrayBuffer());
  //
  // -- Pattern B: an API that needs an auth header/key --
  // const res = await fetch(process.env.SOURCE_API_URL, {
  //   headers: { Authorization: `Bearer ${process.env.SOURCE_API_KEY}` }
  // });
  // return Buffer.from(await res.arrayBuffer());
  //
  // -- Pattern C: a Google Sheet, exported as .xlsx --
  // const sheetId = process.env.SOURCE_GOOGLE_SHEET_ID;
  // const url = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=xlsx`;
  // const res = await fetch(url, { headers: { Authorization: `Bearer ${googleAccessToken}` } });
  // return Buffer.from(await res.arrayBuffer());
}

// ----------------------------------------------------------------------
// Firestore setup — uses a service account (Admin SDK), NOT the public
// client apiKey from js/auth.js. This is a separate, more privileged
// credential — see the README section on setting FIREBASE_SERVICE_ACCOUNT.
// ----------------------------------------------------------------------
function initFirebase() {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountJson) throw new Error("Missing FIREBASE_SERVICE_ACCOUNT environment variable/secret.");
  const serviceAccount = JSON.parse(serviceAccountJson);
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  return admin.firestore();
}

// ----------------------------------------------------------------------
// The same merge rule as js/core.js's ingest(): matching sheet names get
// replaced, new sheet names get added, everything else untouched.
// ----------------------------------------------------------------------
function mergeWorkbooks(currentBuffer, incomingBuffer) {
  const incoming = XLSX.read(incomingBuffer, { type: "buffer", cellDates: true });
  const incomingSheetNames = incoming.SheetNames.slice();

  let workbook;
  if (!currentBuffer) {
    workbook = incoming;
  } else {
    workbook = XLSX.read(currentBuffer, { type: "buffer", cellDates: true });
    incoming.SheetNames.forEach(name => {
      if (!workbook.Sheets[name]) workbook.SheetNames.push(name);
      workbook.Sheets[name] = incoming.Sheets[name];
    });
  }

  const outBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  return { outBuffer, incomingSheetNames };
}

async function saveSnapshot(db, base64, label) {
  await db.collection(HISTORY_COLLECTION).add({
    b64: base64,
    label,
    savedAt: admin.firestore.FieldValue.serverTimestamp(),
    savedBy: "automated-weekly-pull"
  });
  const snap = await db.collection(HISTORY_COLLECTION).orderBy("savedAt", "desc").get();
  if (snap.docs.length > MAX_SNAPSHOTS) {
    await Promise.all(snap.docs.slice(MAX_SNAPSHOTS).map(d => d.ref.delete()));
  }
}

async function assignSheetsToDepartment(db, sheetNames, departmentId) {
  if (!departmentId || !sheetNames.length) return;
  const ref = db.collection(CONFIG_COLLECTION).doc(DEPT_MAPPING_DOC);
  const snap = await ref.get();
  const mapping = snap.exists ? (snap.data().mapping || {}) : {};
  sheetNames.forEach(name => { mapping[name] = departmentId; });
  await ref.set({ mapping, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
}

// ----------------------------------------------------------------------
// Main
// ----------------------------------------------------------------------
async function run() {
  console.log(`[weekly-pull] Starting at ${new Date().toISOString()}`);

  const db = initFirebase();

  console.log("[weekly-pull] Fetching source file...");
  const sourceBuffer = await fetchSourceWorkbook();
  console.log(`[weekly-pull] Fetched ${sourceBuffer.length} bytes.`);

  const currentDoc = await db.collection(WORKBOOK_COLLECTION).doc(WORKBOOK_DOC).get();
  const currentBase64 = currentDoc.exists ? currentDoc.data().b64 : null;
  const currentBuffer = currentBase64 ? Buffer.from(currentBase64, "base64") : null;

  if (currentBase64) {
    console.log("[weekly-pull] Archiving pre-pull snapshot...");
    await saveSnapshot(db, currentBase64, `Before automated weekly pull — ${new Date().toLocaleDateString()}`);
  }

  console.log("[weekly-pull] Merging...");
  const { outBuffer, incomingSheetNames } = mergeWorkbooks(currentBuffer, sourceBuffer);
  const mergedBase64 = outBuffer.toString("base64");

  console.log("[weekly-pull] Pushing merged workbook to Firestore...");
  await db.collection(WORKBOOK_COLLECTION).doc(WORKBOOK_DOC).set({
    b64: mergedBase64,
    name: `weekly-auto-pull-${new Date().toISOString().slice(0, 10)}.xlsx`,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedBy: ADMIN_LABEL
  });

  if (PULL_DEPARTMENT) {
    console.log(`[weekly-pull] Auto-assigning sheets [${incomingSheetNames.join(", ")}] to department "${PULL_DEPARTMENT}"...`);
    await assignSheetsToDepartment(db, incomingSheetNames, PULL_DEPARTMENT);
  }

  console.log(`[weekly-pull] Done. Sheets in this pull: ${incomingSheetNames.join(", ")}`);
}

run().catch(err => {
  console.error("[weekly-pull] FAILED:", err.message);
  process.exit(1);
});
