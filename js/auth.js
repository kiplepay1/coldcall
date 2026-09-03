/* =========================================================================
   AUTH.JS — Google Sign-In + admin-approval gate
   Flow: sign in with Google → look up (or create) a request record in
   Firestore → pending/denied users see a waiting screen; approved users
   see the dashboard. The admin gets an email the moment a new request
   comes in, and approves/denies from a panel in Settings.
   ========================================================================= */

const Auth = (() => {

  // ----------------------------------------------------------------------
  // 1) FIREBASE CONFIG — Firebase Console → Project Settings → Your apps
  // ----------------------------------------------------------------------
  const firebaseConfig = {
    apiKey: "AIzaSyBwxhFq4yF57PXflEnd9s2OwxZcZqzef0c",
    authDomain: "cold-calling-2c409.firebaseapp.com",
    projectId: "cold-calling-2c409",
    appId: "1:359745833394:web:f1e6181e40118e94cabcab"
  };

  // ----------------------------------------------------------------------
  // 2) YOUR EMAIL — the person who approves/denies access requests.
  //    Must be the exact Google account email you'll sign in with.
  // ----------------------------------------------------------------------
  // ----------------------------------------------------------------------
  // 2) ADMIN EMAILS — everyone listed here can approve/deny access, manage
  //    department mapping, upload data, and see the Settings admin panels.
  //    Add or remove emails freely — must match exactly what each person
  //    signs in with.
  // ----------------------------------------------------------------------
  const ADMIN_EMAILS = [
    "mohamedridzuan1988@gmail.com",
  ];

  // ----------------------------------------------------------------------
  // 3) EMAILJS — free email notifications, no backend required.
  //    Get these three values from emailjs.com after setup (see README).
  //    Leave PUBLIC_KEY as-is to skip email notifications (approvals
  //    still work from the Admin panel — you'll just have to check it
  //    yourself instead of getting an email ping).
  // ----------------------------------------------------------------------
  const EMAILJS_PUBLIC_KEY  = "H8CnnhTd8r1AaFtJl";
  const EMAILJS_SERVICE_ID  = "service_45lwcqj";
  const EMAILJS_TEMPLATE_ID = "template_p34dr2f";

  const COLLECTION = "access_requests";
  const CONFIG_COLLECTION = "app_config";
  const DEPT_MAPPING_DOC = "department_mapping";

  // ----------------------------------------------------------------------
  // 4) DEPARTMENTS — edit this list if department names ever change.
  //    Which PIC sheets belong to which department is configured live in
  //    the app (Settings → Department Mapping), not here.
  // ----------------------------------------------------------------------
  const DEPARTMENTS = [
    { id: "bdu",   name: "Kiplepay Business Unit" },
    { id: "atech", name: "A-Tech" }
  ];

  let db = null;
  let currentUser = null;
  let currentUserData = null; // the Firestore doc for the signed-in user (includes .department)
  let onAuthorized = null;

  function isFirebaseConfigured() { return firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("PASTE_"); }
  function isEmailConfigured() { return EMAILJS_PUBLIC_KEY && !EMAILJS_PUBLIC_KEY.startsWith("PASTE_"); }

  /* ------------------------------- Gate UI ------------------------------ */

  // Shown immediately, before we know whether the user is already signed in.
  // Deliberately minimal (no card, no button) so there's nothing to "flash"
  // once we find out — a second later this either disappears entirely
  // (already signed in) or morphs into the real sign-in card.
  function buildGate() {
    const gate = document.createElement("div");
    gate.id = "auth-gate";
    gate.innerHTML = `<div class="auth-spinner" id="auth-boot-spinner"></div>`;
    document.body.appendChild(gate);
    return gate;
  }

  // Swaps the loading spinner for the actual sign-in card. Only called once
  // Firebase has confirmed there is no logged-in user.
  function showSignInCard() {
    const gate = document.getElementById("auth-gate");
    if (!gate || document.getElementById("auth-card-inner")) return;
    gate.innerHTML = `
      <div class="auth-card" id="auth-card-inner">
        <div class="auth-title auth-title-lg">Cold Calling</div>
        <div class="auth-sub" id="auth-sub">Sign in with your Google account to request access.</div>
        <button class="google-btn" id="google-signin-btn">
          <svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.1 18.9 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.5 0 10.4-1.9 14.3-5.1l-6.6-5.4C29.7 35.4 27 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.6 39.6 16.3 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4.1 5.6l6.6 5.4C41.5 35.9 44 30.4 44 24c0-1.3-.1-2.7-.4-3.9z"/></svg>
          Sign in with Google
        </button>
        <div class="auth-spinner" id="auth-spinner" style="display:none;"></div>
        <div class="auth-error" id="auth-error"></div>
        <div class="auth-foot">Restricted to approved PRESMA team members only.</div>
      </div>
    `;
    document.getElementById("google-signin-btn").addEventListener("click", signIn);
  }

  function setCardState(mode, opts = {}) {
    // mode: "pending" | "denied"
    const gate = document.getElementById("auth-gate");
    if (!gate) return;
    let card = document.getElementById("auth-card-inner");
    if (!card) {
      // First time we need the card shell (e.g. user was already signed in
      // but is pending/denied) — build an empty one to fill in below.
      gate.innerHTML = `<div class="auth-card" id="auth-card-inner"></div>`;
      card = document.getElementById("auth-card-inner");
    }
    const iconOk = `<svg viewBox="0 0 24 24" style="width:26px;height:26px;"><circle cx="12" cy="12" r="10" stroke="var(--gold-400)" stroke-width="1.6" fill="none"/><path d="M12 7v6l4 2" stroke="var(--gold-400)" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`;
    const iconDenied = `<svg viewBox="0 0 24 24" style="width:26px;height:26px;"><circle cx="12" cy="12" r="10" stroke="var(--red-400)" stroke-width="1.6" fill="none"/><path d="M8 8l8 8M16 8l-8 8" stroke="var(--red-400)" stroke-width="1.6" stroke-linecap="round"/></svg>`;

    if (mode === "pending") {
      card.innerHTML = `
        <div class="auth-brand-mark">${iconOk}</div>
        <div class="auth-title">Request sent</div>
        <div class="auth-sub">Signed in as <strong style="color:var(--text-hi)">${escapeHtml(opts.email)}</strong>.<br>Waiting for an admin to approve your access — you'll be able to refresh this page once approved.</div>
        <button class="btn btn-ghost mt-4" id="auth-refresh-btn" style="width:100%;">Check again</button>
        <button class="btn btn-ghost btn-sm mt-2" id="auth-signout-link" style="width:100%;">Sign in with a different account</button>
      `;
    } else if (mode === "denied") {
      card.innerHTML = `
        <div class="auth-brand-mark" style="background:linear-gradient(135deg, var(--red-400), #7a2422);">${iconDenied}</div>
        <div class="auth-title">Access denied</div>
        <div class="auth-sub">${escapeHtml(opts.email)} isn't approved for this dashboard. Contact the admin if you believe this is a mistake.</div>
        <button class="btn btn-ghost mt-4" id="auth-signout-link" style="width:100%;">Sign in with a different account</button>
      `;
    }
    const refreshBtn = document.getElementById("auth-refresh-btn");
    if (refreshBtn) refreshBtn.addEventListener("click", () => checkAccess(currentUser, true));
    const signOutLink = document.getElementById("auth-signout-link");
    if (signOutLink) signOutLink.addEventListener("click", signOutUser);
  }

  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
  }

  function showError(msg) {
    // Make sure a card (with an error slot) actually exists — the very
    // first thing shown is just a bare spinner, no card, no #auth-error yet.
    if (!document.getElementById("auth-card-inner")) showSignInCard();
    const el = document.getElementById("auth-error");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
  }

  function setLoading(isLoading) {
    const btn = document.getElementById("google-signin-btn");
    const spinner = document.getElementById("auth-spinner");
    if (btn) btn.style.display = isLoading ? "none" : "flex";
    if (spinner) spinner.style.display = isLoading ? "block" : "none";
  }

  /* ------------------------------ Sign in/out ---------------------------- */

  function signIn() {
    setLoading(true);
    const provider = new firebase.auth.GoogleAuthProvider();
    firebase.auth().signInWithPopup(provider).catch(err => {
      setLoading(false);
      showError(err.code === "auth/popup-closed-by-user" ? "Sign-in was cancelled." : "Sign-in failed — please try again.");
    });
  }

  function signOutUser() {
    firebase.auth().signOut().then(() => location.reload());
  }

  /* --------------------------- Access request flow ------------------------ */

  function isAdminUser(user) {
    return !!user && user.email && ADMIN_EMAILS.some(e => e.toLowerCase() === user.email.toLowerCase());
  }

  async function checkAccess(user, forceRefresh) {
    currentUser = user;

    if (isAdminUser(user)) { reveal(); return; }

    const ref = db.collection(COLLECTION).doc(user.uid);
    let snap;
    try {
      snap = await ref.get(forceRefresh ? { source: "server" } : {});
    } catch (e) {
      showError("Couldn't reach the approval system — check your connection and try again.");
      return;
    }

    if (!snap.exists) {
      await ref.set({
        email: user.email,
        displayName: user.displayName || "",
        photoURL: user.photoURL || "",
        status: "pending",
        requestedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      notifyAdmin(user);
      setCardState("pending", { email: user.email });
      return;
    }

    const data = snap.data();
    if (data.status === "approved") { currentUserData = data; reveal(); }
    else if (data.status === "denied") { setCardState("denied", { email: user.email }); }
    else { setCardState("pending", { email: user.email }); }
  }

  function notifyAdmin(user) {
    if (!isEmailConfigured() || typeof emailjs === "undefined") return;
    // Send one notification per admin (rather than one email with multiple
    // recipients) so this works reliably regardless of how the EmailJS
    // template handles multiple "to" addresses.
    ADMIN_EMAILS.forEach(adminEmail => {
      emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
        to_email: adminEmail,
        requester_name: user.displayName || "(no name)",
        requester_email: user.email,
        app_name: "Cold Calling Command Center"
      }).catch(err => console.warn(`EmailJS notify failed for ${adminEmail}`, err));
    });
  }

  const WORKBOOK_COLLECTION = "shared_data";
  const WORKBOOK_DOC = "workbook";

  function registerCloudSync() {
    if (typeof CCC === "undefined" || typeof CCC.setCloudSync !== "function") return;
    CCC.setCloudSync({
      push: (b64, meta) => db.collection(WORKBOOK_COLLECTION).doc(WORKBOOK_DOC).set({
        b64,
        name: (meta && meta.name) || "",
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedBy: currentUser ? currentUser.email : ""
      }),
      pull: async () => {
        const snap = await db.collection(WORKBOOK_COLLECTION).doc(WORKBOOK_DOC).get();
        if (!snap.exists) return null;
        const d = snap.data();
        if (!d.b64) return null;
        return { b64: d.b64, meta: { name: d.name } };
      }
    });
  }

  function reveal() {
    registerCloudSync(); // must happen before the page's CCC.init() runs, so it's done here rather than in the onAuthorized callback
    const gate = document.getElementById("auth-gate");
    if (gate) gate.remove();
    document.getElementById("app-shell").classList.remove("auth-hidden");
    if (typeof onAuthorized === "function") onAuthorized();
  }

  /* ------------------------------ Weekly Archive ---------------------------- */
  // Keeps a rolling history of the workbook so nothing gets silently lost
  // when a new weekly file is merged in. Admin-only to write; anyone
  // approved can view/download so the whole team can look back if needed.

  const HISTORY_COLLECTION = "shared_data_history";
  const MAX_SNAPSHOTS = 10; // change this if you ever want a longer/shorter rolling window

  async function saveSnapshot(label) {
    if (typeof CCC === "undefined" || typeof CCC.exportCurrentBase64 !== "function") return;
    const b64 = CCC.exportCurrentBase64();
    if (!b64) return; // nothing loaded yet — nothing to snapshot
    await db.collection(HISTORY_COLLECTION).add({
      b64,
      label: label || `Snapshot — ${new Date().toLocaleDateString()}`,
      savedAt: firebase.firestore.FieldValue.serverTimestamp(),
      savedBy: currentUser ? currentUser.email : ""
    });
    await pruneOldSnapshots();
  }

  async function pruneOldSnapshots() {
    const snap = await db.collection(HISTORY_COLLECTION).orderBy("savedAt", "desc").get();
    const docs = snap.docs;
    if (docs.length <= MAX_SNAPSHOTS) return;
    const toDelete = docs.slice(MAX_SNAPSHOTS);
    await Promise.all(toDelete.map(d => d.ref.delete()));
  }

  async function listSnapshots() {
    const snap = await db.collection(HISTORY_COLLECTION).orderBy("savedAt", "desc").limit(MAX_SNAPSHOTS).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  function restoreSnapshot(snapshotData) {
    if (typeof CCC === "undefined" || typeof CCC.restoreFromBase64 !== "function") return;
    CCC.restoreFromBase64(snapshotData.b64, snapshotData.label);
  }

  function downloadSnapshot(snapshotData) {
    if (typeof CCC === "undefined" || typeof CCC.downloadSnapshot !== "function") return;
    const safeLabel = (snapshotData.label || "snapshot").replace(/[^\w\- ]/g, "").trim() || "snapshot";
    CCC.downloadSnapshot(snapshotData.b64, `${safeLabel}.xlsx`);
  }

  /* ------------------------------ Departments ------------------------------ */
  // Admins are never scoped — they always see every department's data.
  // Everyone else is restricted to the PIC sheets mapped to their department.

  async function getDepartmentMapping() {
    try {
      const snap = await db.collection(CONFIG_COLLECTION).doc(DEPT_MAPPING_DOC).get();
      return snap.exists ? (snap.data().mapping || {}) : {};
    } catch (e) {
      console.warn("Could not load department mapping", e);
      return {};
    }
  }

  function saveDepartmentMapping(mapping) {
    return db.collection(CONFIG_COLLECTION).doc(DEPT_MAPPING_DOC).set({
      mapping, updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  // Assigns a batch of sheet names to one department, merging into whatever
  // mapping already exists rather than overwriting it — used right after an
  // import, so the sheets in that file are auto-assigned without touching
  // any other department's existing sheets.
  async function assignSheetsToDepartment(sheetNames, departmentId) {
    const current = await getDepartmentMapping();
    sheetNames.forEach(name => { current[name] = departmentId; });
    await saveDepartmentMapping(current);
    return current;
  }

  // Returns the list of PIC sheet names the current user is allowed to see,
  // or null to mean "no restriction" (admins, or a user with no department
  // assigned yet — fails open to avoid locking someone out of everything
  // just because the admin hasn't finished configuring departments).
  async function getScopedPics() {
    if (isAdminUser(currentUser)) return null;
    if (!currentUserData || !currentUserData.department) return null;
    const mapping = await getDepartmentMapping();
    const dept = currentUserData.department;
    const pics = Object.keys(mapping).filter(sheet => mapping[sheet] === dept);
    return pics; // may be an empty array if admin hasn't assigned any sheets yet — that's a real "nothing to show" state, not "show everything"
  }

  function getDepartments() { return DEPARTMENTS.slice(); }
  function getDepartmentLabel(id) { const d = DEPARTMENTS.find(x => x.id === id); return d ? d.name : ""; }
  function getCurrentUserDepartment() { return currentUserData ? currentUserData.department || null : null; }

  /* --------------------------------- Admin API ---------------------------- */

  async function listRequests() {
    const snap = await db.collection(COLLECTION).orderBy("requestedAt", "desc").get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  function setStatus(uid, status, department) {
    const payload = { status, decidedAt: firebase.firestore.FieldValue.serverTimestamp() };
    if (department !== undefined) payload.department = department;
    return db.collection(COLLECTION).doc(uid).update(payload);
  }

  function setDepartment(uid, department) {
    return db.collection(COLLECTION).doc(uid).update({ department });
  }

  /* ----------------------------------- Init -------------------------------- */

  function init(callback) {
    onAuthorized = callback;
    document.getElementById("app-shell").classList.add("auth-hidden");
    buildGate();

    if (!isFirebaseConfigured()) {
      showError("Auth isn't configured yet — paste your Firebase config into js/auth.js. Showing the dashboard unlocked for now.");
      document.getElementById("google-signin-btn").style.display = "none";
      setTimeout(reveal, 1400); // fail-open in dev so you can keep building
      return;
    }

    // Safety net: if Firebase's SDK never loaded (blocked network, ad-blocker,
    // offline, etc.) don't leave the user staring at an infinite spinner.
    const bootTimeout = setTimeout(() => {
      if (typeof firebase === "undefined") {
        showError("Couldn't reach Google's sign-in service. Check your internet connection and reload the page.");
      }
    }, 6000);

    if (typeof firebase === "undefined") {
      showError("Couldn't reach Google's sign-in service. Check your internet connection and reload the page.");
      return;
    }

    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    if (isEmailConfigured() && typeof emailjs !== "undefined") emailjs.init(EMAILJS_PUBLIC_KEY);

    firebase.auth().onAuthStateChanged(user => {
      clearTimeout(bootTimeout);
      if (!user) { showSignInCard(); setLoading(false); return; }
      checkAccess(user);
    });
  }

  return {
    init,
    signOutUser,
    isAdmin: () => isAdminUser(currentUser),
    getCurrentUser: () => currentUser,
    listRequests,
    approve: (uid, department) => setStatus(uid, "approved", department),
    deny: uid => setStatus(uid, "denied"),
    setDepartment,
    getDepartments,
    getDepartmentLabel,
    getCurrentUserDepartment,
    getDepartmentMapping,
    saveDepartmentMapping,
    assignSheetsToDepartment,
    getScopedPics,
    saveSnapshot,
    listSnapshots,
    restoreSnapshot,
    downloadSnapshot,
  };
})();
