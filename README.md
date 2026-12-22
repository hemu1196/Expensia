# EXPENSIA — Offline-First Expense Manager & Invoice Generator

A zero-dependency Progressive Web App (PWA) for personal expense tracking, budgeting, CSV imports, spending analytics, and live A4 GST invoice generation built with pure HTML, CSS, and Vanilla JavaScript.

**Links:** [Live Demo](https://expensia-gamma.vercel.app/) · [Source Code](https://github.com/hemu1196/Monthly-Expense-Invoice-Generator)

---

## Overview

EXPENSIA runs directly in the browser with no backend server, no npm build step, and no external CDN dependencies. Data is stored locally in IndexedDB (`expensia_db`) with a `localStorage` fallback, synchronized across open browser tabs via `BroadcastChannel`, and paired with a service worker for offline loading.

## Core Features

**Implemented**
- **Centralized reactive store (`Expensia.store`) & event bus (`Expensia.bus`):** Updates views incrementally on state events (`expenses:changed`, `budgets:changed`, `invoices:changed`, `settings:changed`, `theme:changed`, `day:changed`).
- **Cross-tab synchronization:** Uses `BroadcastChannel` with a `localStorage` storage-event fallback.
- **Two-pane invoice studio:** Live A4 invoice preview calculating subtotals, GST, discounts, shipping, balance due, and Indian currency words (`Lakh`, `Crore`, `Rupees and Paise Only`).
- **CSV import:** Drag-and-drop import with flexible header mapping and integer-paise parsing.
- **Budgets, calendar grid & analytics:** Monthly category tracking, calendar view, reports, and JSON backup/restore.
- **PWA support:** `manifest.json` and `service-worker.js`.

## Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Markup & Styles | HTML5, modular CSS (`assets/css/`) | Responsive layout, themes, print A4 styling |
| Application Logic | Vanilla JavaScript (`assets/js/`) | Store, event bus, calculations, CSV & invoice engine |
| Persistence & Sync | IndexedDB, `localStorage`, `BroadcastChannel` | Local-first data storage and cross-tab sync |
| Offline & Testing | Service Worker, Node.js test runner (`tests/run-all.js`) | Offline caching and automated tests |

## Screenshot

![EXPENSIA dashboard screenshot](docs/screenshots/expensia-live.png)
*Live app deployed at `expensia-gamma.vercel.app`. Additional recommended capture: two-pane live A4 invoice editor.*

## Getting Started

Option 1 — open `index.html` directly in a browser.  
Option 2 — run a local static server:
```bash
git clone https://github.com/hemu1196/Monthly-Expense-Invoice-Generator.git
cd Monthly-Expense-Invoice-Generator
python3 -m http.server 8000
```
Open `http://localhost:8000`.

## Testing

Requires Node.js:
```bash
node tests/run-all.js
```
**Verified audit result (Dec 22, 2026):** **8 passed, 0 failed** (`calculations`, `date-utils`, `backup`, `dom-verification`, `store-events`, `csv-import`, `calendar-grid`, `full-flow`).

## Known Limitations

- All data lives in the user's browser storage; clearing browser data deletes records unless exported via backup JSON.
- No multi-device cloud sync or user authentication.
- No `.gitignore` or GitHub Actions CI workflow is currently configured.

## Roadmap (Planned)

- Add a GitHub Actions workflow running `node tests/run-all.js` on pushes and pull requests.
- Add an optional encrypted backup export/import format.
- Add recurring expense templates.

## Author

**Hemachandra Pinjala** ([@hemu1196](https://github.com/hemu1196))

## License

No license file is currently included in this repository. All rights remain reserved by the author unless a license is explicitly added.
