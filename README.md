# Multi Manager

A local-first organizer for medicines, subscriptions, shared expenses, travel, insurance, bills, vehicles, pets and custom trackers. It runs as a static site with native JavaScript modules. No account, server database or cloud sync is involved.

## Run locally

Use Node.js 22.13+ (22.x) or 24+. From the repository root:

```sh
npm ci
npm run dev
```

Open `http://localhost:8080/` in a modern browser with IndexedDB enabled. Don't open `index.html` directly: JavaScript modules, offline installation and the PIN verifier need a web origin. The development server listens on all interfaces and serves only application assets.

## Protect your records

Records live in **this browser profile on this origin** (scheme, hostname and port). Changing devices or origins will not transfer them. Clearing site data, private browsing, storage eviction or losing the device can remove them. Keep a separate, protected JSON backup. Avoid editing the same record in multiple tabs.

1. Choose **Back up all (JSON)** on the dashboard. Keep the downloaded file outside browser storage. It contains all ten record stores, including both custom stores and nested histories, but not the PIN or theme.
2. To restore, choose **Import Data → Restore JSON** on the dashboard. Close other tabs first. Review the counts: this **replaces** the selected stores, including any empty ones. It does not merge. You can download a safety copy before replacement.
3. The importer validates the file before writing, retains IDs and category links, and commits all selected stores together. Invalid rows, duplicate IDs, incomplete full backups, orphaned custom items and entirely empty imports are rejected. If rejected, keep the original file, correct the indicated row in a copy and retry. To test a backup without replacing your data, restore it in a separate browser profile.

| File | Intended use | Import location |
| --- | --- | --- |
| Full JSON | Backup and restore all records | Dashboard or Settings |
| Module JSON | Replace one module; a single group's JSON also replaces the **whole expense module** | Corresponding module |
| Custom JSON | Categories and items together | Custom Tracker |
| CSV / XLSX | Reports, not full backups | Matching standard module only |

Reports require the app's column names, ISO calendar dates (`YYYY-MM-DD`) and JSON-encoded nested arrays. Keep IDs intact. Only the first module sheet is read; detail and balance sheets are for viewing. Spreadsheet programs may alter values, impose cell length limits or block multiple CSV downloads. Formula-like CSV text is prefixed for safety. Old expense summaries with only an expense count cannot restore the underlying transactions. Use JSON for lossless backup.

**PIN:** Settings offers a four-digit convenience screen lock, not encryption or account authentication. It locks on hide or after five idle minutes. The verifier is salted and derived with PBKDF2; an old plaintext PIN is migrated after successful unlock. The PIN does not secure IndexedDB or exported files against someone with device access. There is no server-side PIN recovery. Keep device access restricted and protect downloaded files. Never clear site data to reset a PIN unless you have a separate verified backup.

## Financial rules

- Dates use local calendar days. A payment covers one due date, not a whole month. Recurrence clamps to short months and retains the original day. Scheduled totals are grouped by currency; historical payments without a due date use their payment date for reporting.
- Expense groups require distinct names. Each expense retains its payer and participant shares in integer minor units. Equal-split remainders go to the earliest listed members. Custom shares must match the total exactly. New members do not change previous expenses. Renaming/removing existing members or changing currency is blocked while expenses exist. Old groups without snapshots use their current participant list; membership already lost from older files cannot be reconstructed.

## Offline use and deployment

Serve `index.html`, `css/`, `js/`, `icons/`, `vendor/`, `manifest.json`, `precache.js` and `sw.js` together over HTTPS with correct JavaScript MIME types. No bundling step is needed. Open once online, wait for the service worker to activate, then use the browser's install option if supported. The worker caches the application, not user records. Close all open app tabs after deploying an update so the new worker can activate. For local development, bypass the service worker in browser developer tools if changes appear stale; do not clear IndexedDB.

Run `npm run precache` after changing application assets and include `precache.js` with the change. `tools/generate-icons.html` regenerates the two PNG icons. `vendor/` contains the offline distributions and licenses for Papa Parse and SheetJS (via `@e965/xlsx`). After updating dependencies run `npm run vendor` to refresh those files and the cache hash.

## Development and testing

```sh
npx playwright install --with-deps chromium   # once for browser tests
npm run lint          # ESLint, including duplicate declarations and missing names
npm test              # Node test runner and fake-indexeddb
npm run test:e2e      # Playwright starts an isolated server on port 8090
npm run check         # lint, verify vendor files, manifest/icons/cache, unit and browser tests
npm run format        # Prettier and regenerate precache
```

Set `CHROMIUM_PATH` to use an existing Chromium executable instead. CI runs `npm run check` on pushes and pull requests.

- `js/stores.js`, `js/db.js`: store registry, migrations and transaction boundaries. Bump the database version for schema changes and preserve existing stores.
- `js/validation.js`, `js/backup.js`: record validation, restore and reports. Add round-trip and failure tests for new fields.
- `js/calendar.js`, `js/settlement.js`: calendar and financial logic independent of the UI.
- `js/app.js`: startup, navigation and registered event actions. Feature files contain forms and rendering. Use `textContent` for plain text or `escapeHTML` for values in text and quoted HTML attributes. Do not add inline JavaScript handlers.
- `tests/`: use synthetic records only. Run the complete checks before submitting changes.
