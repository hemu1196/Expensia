# EXPENSIA

**Track Smarter. Spend Wiser. Stay Organized.**

Designed & Developed by **Hemchandra**.

---

Expensia is a privacy-first, local-only financial management dashboard and professional invoice generator built exclusively with web standards (HTML5, CSS3, ES6+ JavaScript, IndexedDB, and LocalStorage).

---

## Key Modules & Features

### 1. Financial Dashboard
- **Real-time Overview Cards**: Current month total, yearly total, transaction count, daily average spending, remaining budget, and peak expense category.
- **Spending Visualizations**: Monthly spending trend charts and category breakdown charts.
- **Period Switcher**: Interactive selector across months and years.
- **Month-over-Month Comparison**: Calculates percentage differences compared to the previous period.
- **Recent Transactions & Live Budget Meter**: Direct shortcuts to recent activity and utilization indicators.

### 2. Complete Expense Management
- **Calendar Dates**: Real calendar dates (YYYY-MM-DD), with leap year handling and zero renumbering anomalies upon deletion.
- **Comprehensive Fields**: Title, detailed description, category, amount, payment method (Cash, UPI, Credit/Debit Card, Net Banking, Transfer, Other), notes, reference numbers, receipt attachment, and reimbursable tag.
- **Search & Multi-Filter**: Filter by date range, category, payment method, minimum/maximum amount, and search queries.
- **Bulk Operations**: Multi-select support with bulk deletion confirmations.
- **Receipts**: Client-side attachment handling in IndexedDB with preview and file validation (max 5 MB).
- **Undo Support**: Restores recently deleted items.

### 3. Professional Invoices & Expense Statements
- **Monthly Expense Statement**:
  - Compiles transactions for any selected month.
  - Generates official statements with statement numbering, category summary, subtotals, grand totals, and Indian currency amount in words.
  - Formatted for clean A4 printing and PDF generation.
- **Customer Tax Invoice**:
  - Full business details: name, address, email, phone, and GSTIN/Tax ID.
  - Client billing address, sequential invoice numbering with configurable prefix, issue date, and due date.
  - Dynamic line items with quantity, unit price, and subtotal.
  - Tax (GST %), discount, and shipping fee adjustments.
  - Status tracking: Draft, Unpaid, Partially Paid, Paid, and Overdue.
  - Manual payment recording ledger.

### 4. Monthly Budget Planner
- Overall monthly spending limit with real-time utilization progress bars.
- Category-level budgets.
- Visual alerts at 80% usage and 100% exceeded thresholds.

### 5. Analytics & Insights
- Multi-range filters: This Month, Last Month, Last 3 Months, This Year, All Time, Custom.
- Native dependency-free high-DPI canvas charts.
- Category distribution ranking and payment method breakdown.

### 6. Expense Calendar
- Full month interactive calendar grid.
- Highlights current day and displays daily ₹ totals with transaction count dots.
- Date drilldown modal with direct entry creation.

### 7. Reports, Exports & Data Portability
- **CSV Export**: Clean comma-separated exports for expenses and invoices.
- **Microsoft Excel Export**: Genuine SpreadsheetML XML (`.xls`) format with typed cells.
- **JSON Backup & Restore**: Full client-side export and import with duplicate detection and preview.

### 8. PWA & Offline Support
- Installable on desktop and mobile as a standalone Progressive Web App.
- Service worker caching for 100% offline access.

---

## Architecture & Technology Stack

- **Frontend**: HTML5, Vanilla CSS3 (Custom Properties & Design Tokens), Modern Vanilla JavaScript (ES6+).
- **Database**: IndexedDB (`expensia_db`) for structured records and attachments.
- **Preferences**: LocalStorage for lightweight settings (theme, user identity, numbering sequence).
- **Charts**: Lightweight native HTML5 Canvas engine.
- **Hosting**: Static web host (e.g., Vercel, GitHub Pages) without any server or backend requirement.

---

## Data Privacy & Storage Notice

1. **Local-Only Architecture**: All data resides strictly inside your browser's IndexedDB and LocalStorage. No data is ever sent to external cloud servers.
2. **Browser Site Data**: Clearing your browser cache or site storage will remove locally stored records. Use the built-in **Download JSON Backup** option in Settings to keep copies of your data.
3. **Cross-Device Sync**: Because Expensia does not use central databases or authentication, records do not synchronize between different browsers or devices automatically.

---

## Local Setup

Expensia runs without complex build tools or runtime installations.

1. Clone or download the repository:
   ```bash
   git clone https://github.com/hemu1196/Monthly-Expense-Invoice-Generator.git
   cd Monthly-Expense-Invoice-Generator
   ```
2. Open `index.html` in any modern web browser, or serve locally using any static web server:
   ```bash
   python3 -m http.server 8000
   ```
3. Navigate to `http://localhost:8000`.

---

## Running Automated Tests

Run the test suite using Node.js:
```bash
node tests/full-flow.test.js
node tests/calculations.test.js
node tests/date-utils.test.js
node tests/backup.test.js
```

---

## Deployment to Vercel

Expensia is configured for zero-configuration static deployment via `vercel.json`:
1. Push your changes to GitHub.
2. Import the repository into your Vercel dashboard.
3. Deploy as a static site. No build command is required.
