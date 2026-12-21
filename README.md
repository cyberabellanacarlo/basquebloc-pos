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

## MISO POS v1.3: three-station service
- Install the same APK on the three Android units. Back up and test separately before replacing an existing installation; sideload build signing can differ.
- Connect units to the same private Wi-Fi/router (client-to-client traffic must be enabled). Keep cashier app open, screen on and connected; no internet or cloud service required.
- Cashier: Settings > Device mode > Cashier POS > Enable local station server > Save. Note cashier IPv4 and both separate pairing codes. Change the default manager PIN on every device.
- Production: Settings > Device mode > Production, enter cashier IP and production code. Paid orders arrive oldest first; mark ready, then picked up. Combo component quantities are shown. Kitchen does not create sale records.
- Customer: Settings > Device mode > Customer display, enter customer code. It mirrors the active cashier cart, quantities, unit prices, total, and paid cash change for up to 15 seconds after payment. Promos saved on this customer unit rotate whenever the cashier has no current transaction, regardless of production queue. No pickup numbers or announcements appear on this display. To import promos, Manager > PIN > Customer display, then Counter (returns to station).
- Manager button + PIN opens settings on dedicated stations. The Counter button returns to dedicated mode. Device mode persists after restart. End-of-day reports remain on cashier and closing day requires no pending pickups.
- This is a single cash-register topology. LAN messages use role-specific random tokens over a private, unencrypted TCP link; do not use public Wi-Fi, port forwarding, or expose port 8789. Production receives ticket contents/status only; customer display receives active checkout amounts and items only, never customer names, payment identifiers or ledger history. On loss of connection the screens hide outdated queue and show a warning; cashier can use its own Order List. Re-check IP if Wi-Fi changes.
- Three-browser workflow test uses a mocked Android bridge; physical Android device/network verification is still required.
