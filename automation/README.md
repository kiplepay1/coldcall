# Weekly Automated Pull — Setup Guide

This folder makes the Cold Calling Command Center pull its data automatically
on a schedule, instead of requiring admin to manually click "Choose Excel
File" every week. It runs on GitHub Actions (free) and writes straight into
the same Firestore document the live app already reads — so the website
itself needs zero changes.

## Status: scaffolded, not yet active

Everything here is built and the merge logic is tested, but **it will not
run successfully yet** — `fetchSourceWorkbook()` in `weekly-pull.js` is a
placeholder until you tell Claude where/how the source file becomes
available each week. See the comments at the top of `weekly-pull.js` for
the three common patterns it can be wired into.

## One-time setup (do this whenever you're ready to activate it)

### 1. Generate a Firebase service account key

This is a different, more powerful credential than the `apiKey` used in the
website itself — it lets a server-side script act with full admin rights,
so treat it like a password.

1. Firebase Console → your project → gear icon → **Project settings**
2. **Service accounts** tab
3. Click **Generate new private key** → confirm → a `.json` file downloads

### 2. Add it as a GitHub Actions secret (never commit this file)

1. Your GitHub repo → **Settings** → **Secrets and variables** → **Actions**
2. **New repository secret**
3. Name: `FIREBASE_SERVICE_ACCOUNT`
4. Value: open the downloaded `.json` file in a text editor, copy the
   **entire contents**, paste it in
5. **Add secret**

### 3. Add any source-specific secrets the same way

Once the actual source is configured (e.g. `SOURCE_FILE_URL`,
`SOURCE_API_KEY`), add those as additional repository secrets the same way,
then reference them in `.github/workflows/weekly-pull.yml` under `env:`
(a couple of examples are already commented in there).

### 4. Set the real schedule

Open `.github/workflows/weekly-pull.yml` and change the `cron:` line.
GitHub Actions schedules run in **UTC** — the current placeholder
(`0 9 * * 1`) is every Monday 09:00 UTC (5:00 PM Malaysia time). Tell
Claude your real desired day and time and this gets updated for you.

### 5. Test it manually before trusting the schedule

1. GitHub repo → **Actions** tab → **Weekly Data Pull** (left sidebar)
2. **Run workflow** button (this uses the `workflow_dispatch` trigger built
   into the workflow file — no need to wait for the real schedule)
3. Watch the run's logs to confirm it fetched, merged, and pushed
   successfully
4. Open the live app and confirm the new data actually shows up

## What it does, every time it runs

1. Fetches the source file
2. Archives the *current* shared workbook as a snapshot first (shows up in
   Settings → Weekly Archive, same 10-snapshot rolling history as manual
   uploads)
3. Merges the new file in — matching sheet names get replaced, new sheet
   names get added, every other department's existing sheets are left
   completely untouched (identical rule to a manual admin upload)
4. Pushes the result to Firestore — live for the whole team on their next
   page load, nobody needs to do anything

## What Claude still needs from you to finish this

- **Where the file comes from** — a public URL? An API that needs a key?
  A Google Sheet or Drive file? Something else entirely?
- **The file format** — assumed to be `.xlsx` like everything else so far;
  say so if it's different (CSV, Google Sheet natively, etc.)
- **The real schedule** — exact day of week + time + timezone
- **Department**, if this automated source should auto-assign its sheets to
  Kiplepay Business Unit or A-Tech automatically (set `PULL_DEPARTMENT` in
  `weekly-pull.js`) — or leave unassigned and assign manually in Settings
