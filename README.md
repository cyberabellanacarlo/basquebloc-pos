# MISO POS — Coffee & Dessert

MISO is a separate offline-first web POS based on the original Basque Bloc web POS v5.5. The emerald, vanilla cream, espresso, butter yellow and blush palette follows the updated MISO Kit. The original saved wordmark is cropped to exclude the retired Korean subtitle; English descriptor is rendered separately.

## Setup

Serve over HTTPS or localhost, then add to your phone or tablet home screen. This version uses its own `miso-pos` IndexedDB database; Basque Bloc data remains in its original database. This is single-device storage, not cloud synchronization. Export your reports regularly. GCash and Maya are recorded manually, not gateway payment integrations.

Default settings PIN is 1234; change it before live use.

1. Open Settings → Menu & prices.
2. Products have a configurable revenue group / partner. Coffee, fruit soda and matcha initially belong to Beverages, and desserts to Desserts. Change the group to the actual partner name if needed.
3. Edit the Coffee & Cheesecake (₱249) or Fruit & Brownies (₱229) combo. Select each actual product, its quantity, and the total peso share for that component in one combo. Shares must exactly equal the price; no guessed shares are prefilled. Add products and combo variants as needed. Dessert standalone prices remain unset until provided.
4. Once valid, the combo becomes available at the counter. Checkout and the customer receipt show only the combined price. Order List shows the component quantities.
5. History supports a report date. End of day shows total collected, payment channels, each partner's allocated revenue, product quantities, separate standalone vs combo revenue, and reconciliation. Combo totals are informational only, already included in product / partner totals.
6. Export Orders CSV for payment reconciliation and Product CSV for allocation detail. Share snapshots are stored in each paid order, so menu edits do not change historical allocations.

Prices are the confirmed MISO menu from the December 20 brand standards. No standalone dessert prices or partner shares have been assumed. The existing end-of-day action closes open preparation orders only on explicit confirmation; reporting remains available afterward.

## QA

Run unit checks: `node --test tests/allocation.test.cjs`. To exercise the browser smoke test, install Playwright and its Chromium browser, serve this directory (`python3 -m http.server 8877`), and run `node tests/miso-smoke.cjs`. Set CHROMIUM_PATH for a custom executable. Existing original Basque test cases are legacy reference tests, not the MISO test suite.
