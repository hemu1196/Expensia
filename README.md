# EXPENSIA — Complete Expense Management & Invoice Generator

> **Track Smarter. Spend Wiser. Stay Organized.**  
> Designed & Developed by **Hemchandra**.

---

Expensia is a professional, production-grade, offline-first Expense Management and Invoice Generation web application. Built with pure modern web standards, Expensia operates entirely in the user's browser with **zero dependencies**, **zero npm build steps**, **zero CDNs**, and **zero external servers**.

Expensia runs flawlessly:
1. **Directly via `file://`**: Simply double-click `index.html` in any browser.
2. **Via any local static web server**: `python3 -m http.server` or `npx serve`.
3. **On static hosting platforms**: Vercel, Netlify, or GitHub Pages.

---

## ⚡ Real-Time Architecture & Core Innovations

### 1. Centralized Reactive Store (`Expensia.store`)
- In-memory single source of truth for expenses, invoices, budgets, categories, settings, and UI states.
- Optimistic UI updates with instant re-render across all views.
- Automatic background persistence to IndexedDB (`expensia_db`) with safe LocalStorage fallback.

### 2. Event-Driven Pub/Sub Bus (`Expensia.bus`)
- Decoupled event system emitting granular events (`expenses:changed`, `budgets:changed`, `invoices:changed`, `settings:changed`, `theme:changed`, `day:changed`).
- Components re-render only the affected sub-trees rather than blocking full page reloads.

### 3. Cross-Tab Real-Time Synchronization
- Uses `BroadcastChannel` with an automatic `localStorage` storage-event fallback.
- Edits made in one browser tab update open tabs in real-time without refreshing. Works seamlessly across `http:`, `https:`, and `file://`.

### 4. Live Customer Invoice Two-Pane Studio
- Real-time side-by-side editing: edit form on the left, live A4 document sheet on the right updating with every keystroke.
- Instant subtotal, GST tax, discount, shipping, total, balance due, and Indian Words conversion (`Lakh`, `Crore`, `Rupees and Paise Only`).
- Printable A4 output optimized for browser PDF export.

### 5. CSV Import & Bulk Data Engine
- Drag-and-drop CSV import modal with automatic header detection and live table preview.
- Supports flexible column headers (e.g. `cost`, `val`, `mode`, `txn_date`), comma escaping, and currency parsing into integer paise.

### 6. Interactive 6-Second Undo Deletion
- Accidental deletion prevention: deleting a single expense or performing a bulk deletion displays a 6-second interactive toast with an **Undo** button that restores records seamlessly.

### 7. First-Run Personalized Onboarding
- When launched with empty data, presents a clean modal onboarding flow: business/personal name, currency default, monthly budget limit, and invoice prefix.
- Zero fake dummy numbers or lorem ipsum in production; clean, actionable empty states with quick action triggers.

### 8. Live Date & Overdue Invoice Watcher
- Dynamic greeting based on live hour ("Good morning / afternoon / evening, [Name]").
- Live date watcher triggers on window focus and at midnight rollover.
- Dynamic overdue invoice computation (`dueDate < today && status !== 'paid' && status !== 'cancelled'`) with an animated indicator badge on the navigation bar.

---

## 🚀 Application Modules

### 1. Financial Overview Dashboard
- **Real-Time Summary Metrics**: Total expenses this month, transaction count, daily average spending, remaining budget, and highest spending category.
- **Period Switcher**: Switch across any month and year with instant local metric recalculation.
- **Month-over-Month (MoM) Comparison**: Displays percentage change versus preceding calendar month.
- **Spending Trend & Category Charts**: Zero-dependency native HTML5 Canvas charts with high-DPI retina rendering and dark-mode adaptation.
- **Live Budget Progress & Recent Transactions**: Instant visual meters and transaction shortcuts.

### 2. Expense Management
- **Accurate Calendar Arithmetic**: Standard ISO calendar dates (`YYYY-MM-DD`), genuine leap year arithmetic, and exact month day calculations. Deleting records never renumbers other records.
- **Rich Data Fields**: Title, detailed description, category, amount, payment method (UPI, Net Banking, Credit/Debit Card, Cash, Other), reference number, notes, receipt attachment, and reimbursable tag.
- **Search & Multi-Filtering**: Full-text search with debounce across title, description, notes, and reference numbers. Instant category, payment method, and multi-option sorting.
- **Bulk Operations**: Multi-selection bar with one-click bulk deletion with confirmation.
- **Receipts**: Client-side image/PDF handling in IndexedDB with MIME verification and 5 MB size limit enforcement.

### 3. Customer Invoices & Monthly Statements
- **Customer Invoices**:
  - Full business & client details (Name, GSTIN, Email, Phone, Address).
  - Configurable sequential invoice numbering (`EXP-0001`).
  - Dynamic line items with instant quantity & rate recalculation.
  - Tax (GST %), discount, and shipping fee adjustments.
  - Payment tracking ledger: Draft, Sent, Paid, Partially Paid, and Cancelled.
- **Monthly Expense Statements**:
  - Consolidates all categorized expenses for any chosen month with approval notes.
  - Generates official company/personal reimbursement statements.
- **Printable A4 Output**:
  - Strict `@media print` rules formatted for A4 portrait paper and PDF generation.
  - Converts rupee amounts to official Indian Words (`Lakh`, `Crore`, `Rupees and Paise Only`).

### 4. Monthly Budget Planner
- Overall monthly spending limit with real-time utilization progress bar.
- Category-level budgets with automatic threshold alerts:
  - **Normal**: < 80%
  - **Warning**: 80% – 100% (Amber highlight)
  - **Exceeded**: > 100% (Rose/Red highlight)

### 5. Spending Analytics & Insights
- Dynamic period selection (Month, Quarter, Year, All-time).
- Automated plain-language insights (e.g. highest spending category, top spending days, percentage of budget utilized).
- Top 5 largest expenses list and category share distribution bars.

### 6. Interactive Expense Calendar
- Full calendar month grid with real leap year support.
- Daily expense totals, transaction counts, and one-click day drilldown dialog.

### 7. Activity Audit Trail (History)
- Timestamped activity log recording all creation, edit, deletion, and CSV import actions.

### 8. Reports & Data Export
- **CSV Data Export**: Standard CSV format for raw expense and invoice records.
- **Microsoft Excel (.xls)**: Genuine XML SpreadsheetML workbook with formatted currency and table metadata.
- **Full JSON Backup & Restore**: Snapshot export and import with duplicate detection (merge or replace modes).

### 9. Settings & Privacy
- General preferences (display name, theme, calendar first day).
- Business billing profile & invoice defaults (GSTIN, default terms, payment notes).
- Custom category creator with color and icon selection.
- Reset all local application data safely with confirmation.

---

## 🛠️ Hard Architecture & Technical Rules

1. **Pure Frontend**: HTML5, Vanilla CSS3 (Custom Properties / Design Tokens), ES6+ JavaScript.
2. **Offline-First & Local Storage**:
   - Structured records (`expenses`, `invoices`, `budgets`, `categories`, `attachments`, `history`) are stored locally in **IndexedDB** (`expensia_db`).
   - If IndexedDB is blocked or unavailable (e.g., restricted `file://` or private browsing), Expensia automatically falls back to **LocalStorage** with a user banner.
   - User preferences and invoice sequences are stored in `localStorage`.
3. **Integer Paise Financial Calculations**:
   - Every financial calculation is performed using integer paise (`Math.round(val * 100)`). No floating-point round-off errors.
   - Formatted using Indian numbering (`₹1,25,000.00`).
4. **No Build Step, No npm, No CDNs**:
   - Zero external scripts, CSS, or icon fonts.
   - All icons are clean, lightweight inline SVGs.
   - System typography stack for maximum performance and native OS feel.
5. **No ES Modules**:
   - Classic `<script>` tags loaded in strict architectural dependency order.
   - All modules attach cleanly to one namespace: `window.Expensia = window.Expensia || {};` (with full Node `module.exports` support for unit testing).
6. **No Inline Event Handlers**:
   - Zero `onclick="..."` attributes.
   - All events attached via centralized event delegation listening to `data-action` and `data-param`.
7. **PWA Ready**:
   - Includes `manifest.json` and `service-worker.js`.
   - Service worker registration is safely restricted to `http:` and `https:` protocols (preventing SecurityErrors on `file://`).

---

## 📂 File Structure

```
├── index.html                   # Single Page Application entry point
├── manifest.json                # Web App Manifest for PWA installation
├── service-worker.js            # Cache-first service worker for 100% offline access
├── vercel.json                  # Static routing configuration for Vercel deployment
├── README.md                    # Product documentation and user guide
├── assets/
│   ├── css/
│   │   ├── tokens.css           # Design tokens, palette (Indigo/Violet), light & dark themes
│   │   ├── base.css             # CSS reset, typography, tabular numbers, accessibility
│   │   ├── layout.css           # Fixed collapsible sidebar, sticky topbar, 1280px container
│   │   ├── components.css       # Cards, buttons, slide-over drawer, modals, badges, toasts
│   │   ├── dashboard.css        # Metric cards, chart wraps, budget meter, recent list
│   │   ├── expenses.css         # Filter toolbar, data table, bulk action bar, empty states
│   │   ├── invoices.css         # Subtabs, line items, two-pane editor & A4 @media print rules
│   │   ├── analytics.css        # Hero insights, top-5 list, category share bars
│   │   └── responsive.css       # Mobile drawer, tablet icon bar, responsive breakpoints
│   ├── js/
│   │   ├── utils.js             # Paise math, Indian numbering, Amount to Words, dates, toast, SVG library
│   │   ├── database.js          # IndexedDB manager with transparent LocalStorage fallback
│   │   ├── storage.js           # Lightweight preferences, theme, and sequence storage
│   │   ├── migration.js         # Safe migration from legacy exp_inv_v2 with backup
│   │   ├── validation.js        # Schema validation, file attachment size/MIME guards
│   │   ├── store.js             # Reactive in-memory store, Event Bus, memoized selectors, undo stack
│   │   ├── expenses.js          # Expense CRUD, search/filtering, bulk actions
│   │   ├── budgets.js           # Budget planner calculations, 80%/100% threshold detection
│   │   ├── invoices.js          # Customer invoice generator, payment ledger, monthly statements
│   │   ├── charts.js            # Dependency-free native Canvas charts (high-DPI retina ready)
│   │   ├── analytics.js         # Spending patterns, weekday/category breakdown, smart insights
│   │   ├── calendar.js          # Leap-year calendar grid calculation, daily drilldown
│   │   ├── reports.js           # CSV export and genuine Excel (.xls) SpreadsheetML export
│   │   ├── backup.js            # Full JSON backup export and restore with duplicate resolution
│   │   ├── settings.js          # Theme toggle, category editor, data reset controllers
│   │   └── app.js               # Central router, live two-pane invoice, CSV import, onboarding, drawer & modal controller
│   └── images/
│       ├── icon-192.png         # PWA icon 192x192
│       └── icon-512.png         # PWA icon 512x512
└── tests/
    ├── run-all.js               # Master test runner
    ├── calculations.test.js     # Integer paise math, formatINR, and Indian Amount to Words
    ├── date-utils.test.js       # Leap years, month days, date formatting, invoice numbering
    ├── backup.test.js           # JSON schema validation and malformed backup rejection
    ├── dom-verification.test.js # Asserts 100% matching of IDs, scripts, CSS, and zero inline handlers
    ├── store-events.test.js     # Store mutations, undo stack, pub/sub bus, and memoized selectors
    ├── csv-import.test.js       # CSV header mapping, paise parsing, and error reporting
    └── full-flow.test.js        # End-to-end integration and business logic verification
```

---

## 🧪 Running Automated Tests

Run all 7 unit, store, integration, and DOM verification suites with plain `node` (no dependencies required):

```bash
node tests/run-all.js
```

Or run individual suites:
```bash
node tests/calculations.test.js
node tests/date-utils.test.js
node tests/backup.test.js
node tests/dom-verification.test.js
node tests/store-events.test.js
node tests/csv-import.test.js
node tests/full-flow.test.js
```

---

## 🌐 Running the Application

### 1. Direct File (Zero Setup)
Double-click `index.html` or open `file:///path/to/index.html` directly in Chrome, Firefox, Safari, or Edge.

### 2. Static Local Web Server
```bash
python3 -m http.server 8000
# Open http://localhost:8000
```

### 3. Vercel Deployment
Deploy with zero configuration using the included `vercel.json`:
```bash
vercel deploy
```

---

## 🔒 Data Privacy & Security Notice

- **100% Client-Side**: All personal financial records stay inside your local browser.
- **No Remote Telemetry**: No third-party analytics, tracking pixels, or remote scripts.
- **Backup Caution**: Clearing browser cache or site data will wipe local storage. Regularly use **Settings &rarr; Full JSON Backup** to maintain offline backups.

---

## 📜 Footer Credit

&copy; 2026 **Expensia**. All Rights Reserved. Designed &amp; Developed by **Hemchandra**.
