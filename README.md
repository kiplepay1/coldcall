# Cold Calling Command Center

A backend-free, Excel-powered cold calling management dashboard. Every PIC
(Person In Charge) worksheet in your workbook becomes a live, editable lead
list in the browser — no server, no database, just static files you can
deploy to Netlify in one drag-and-drop.

## What it does

- **Reads your workbook automatically.** Every sheet is treated as one PIC's
  lead list (a sheet literally named `Sheet1` is treated as a legend/dropdown
  reference sheet and excluded from the PIC list). Columns are detected by
  name, not hard-coded, so it adapts to whatever headers your sheet uses.
- **Dashboard** — company/PIC totals, reach-status and meeting-status
  breakdowns, conversion-rate chart, channel mix, leaderboard, recent
  activity, and an upcoming follow-ups panel that activates automatically if
  a "next follow up" style date column is present in any sheet.
- **Companies** — per-PIC tabs, search, sort, status filter, pagination,
  inline cell editing (click to type), one-click status pickers driven by
  your workbook's own dropdown list sheet, add/delete rows, undo/redo, and
  CSV / full-workbook export.
- **PIC Performance** — a scorecard per PIC: funnel progress, reach-status
  split chart, and a company-wide leaderboard.
- **Reports** — PIC performance table, call/reach-status summary, meeting
  pipeline summary, an appointment report, and won-vs-lost totals. Export as
  Excel, CSV, or print/PDF via the browser's print dialog.
- **Settings** — dark/light theme, import a new workbook, export/backup the
  current one, restore the bundled default, and inspect the detected
  dropdown reference lists.

## How data is stored

There is no backend. The workbook lives in the browser:

1. On first load, the app reads the bundled file at `data/leads.xlsx`.
2. Every edit updates an in-memory [SheetJS](https://sheetjs.com/) workbook
   object, which is immediately re-encoded and saved to `localStorage` so it
   survives page navigation and reloads.
3. **Export regularly.** `localStorage` is per-browser and can be cleared by
   the user or the OS — it is not a substitute for a real backup. Use
   Settings → Export Workbook (or Companies → Export Full Workbook) to save
   a durable `.xlsx` copy, and re-import it elsewhere with Settings → Import.

## Project structure

```
index.html          Dashboard
companies.html       Companies (editable leads table)
pic.html             PIC Performance
reports.html         Reports
settings.html        Settings
css/style.css        Design system (all pages share this)
js/core.js           Workbook engine: parsing, editing, stats, import/export
js/ui.js             Shared shell: sidebar, topbar, theme, toasts, badges
js/charts.js         Themed Chart.js factory helpers
js/dashboard.js      Dashboard page logic
js/companies.js      Companies page logic
js/pic.js            PIC Performance page logic
js/reports.js        Reports page logic
js/settings.js        Settings page logic
data/leads.xlsx       Bundled default workbook (your uploaded file)
```

## Deploying to Netlify

**Drag and drop:** zip or select this whole folder and drop it onto
[app.netlify.com/drop](https://app.netlify.com/drop). No build step, no
environment variables — it's static HTML/CSS/JS.

**Netlify CLI:**
```bash
npm install -g netlify-cli
cd coldcall-dashboard
netlify deploy --prod
```

## Notes on the current dataset

The bundled workbook has three PIC sheets (`Puteri`, `Ariff`, `Arifin`) plus
a `Sheet1` legend sheet with the valid dropdown values for **Contact Channel
/ Reach Method**, **Reach Status / Outcome**, and **Meeting Status**. Those
are the real status vocabularies used throughout the dashboard's badges,
filters, and quick-edit pickers.

The current sheets don't include date columns (e.g. "Last Contact" or "Next
Follow Up"), so the Dashboard's daily/weekly/monthly call-volume and
follow-up widgets show an honest empty state rather than invented numbers.
Add a date-type column with "follow up" or "date" in its header to any PIC
sheet and the Upcoming Follow-Ups panel will pick it up automatically —
no code changes required.

## Tech stack

HTML5, CSS3 (hand-rolled design system, no framework), vanilla ES6
JavaScript, [Chart.js](https://www.chartjs.org/) for charts, and
[SheetJS](https://sheetjs.com/) for all Excel reading/writing. Everything
runs client-side.
