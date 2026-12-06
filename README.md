# Supplement Tracker

A small offline-first PWA for keeping track of which supplements you actually take.
Open it, tick off today's list, and see over time how consistent you've been.

Everything is stored in your browser (IndexedDB). There is no account, no server,
and nothing leaves your device.

## What it does

- **Today** — a compact checklist of everything due, with a progress ring. A week strip
  above it shows each day's completion; page back through the weeks to open any past day.
- **Editable history** — every past day can be corrected, from the week strip on Today
  or by tapping a day in the History calendar. Days before a supplement's *Tracking since*
  date aren't counted; move that date back to fill in older days.
- **Dose and supply** — each supplement has an optional strength ("200 mg"), a number of
  units per dose ("2 capsules"), and an optional counted supply. The count goes down as
  you log doses, the app estimates how many days are left from the schedule, and warns on
  Today (and with a dot on the Supplements tab) once you're below your warning threshold.
  **Refill** adds a new pack to what's left.
- **Flexible schedules** — every day, every N days, or certain weekdays.
- **History** — 7- and 30-day adherence, a streak of complete days, a month calendar of
  rings with a coloured dot per supplement taken, and a per-supplement breakdown sorted
  worst-first.
- **Archive instead of delete** — archived supplements drop off the checklist but keep
  their history. Permanent deletion is a separate, confirmed action.
- **Backup** — export everything as JSON and import it back on another device. Backups
  from the previous version still import.

Days before you added a supplement never count against it, and days when nothing was
due are not counted as misses.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Unit tests for the scheduling and stats maths |

Tests run under `TZ=Europe/Berlin` so the daylight-saving cases are meaningful; the
date logic is written to hold in any timezone.

## Installing it on your phone

The GitHub Actions workflow in `.github/workflows/deploy.yml` builds and publishes to
GitHub Pages on every push to `main`. To turn it on:

1. In the repository, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
   (Pages needs the repository to be public, or a paid plan.)
2. Push to `main` and wait for the workflow to finish.
3. Open `https://<your-user>.github.io/<repo-name>/` on your phone.
4. **iOS Safari:** Share → *Add to Home Screen*. **Android Chrome:** menu → *Install app*.

Installing it matters: iOS gives home-screen web apps their own, more durable storage,
and the app then opens full-screen without browser chrome. Once installed it works with
no connection at all.

Because data lives only in the browser that stored it, use **Export** on the
Supplements tab before switching phones or clearing site data.

## How it's put together

Preact with signals for state, a small IndexedDB layer, and plain CSS. The build is Vite
plus `vite-plugin-pwa` for the manifest and service worker. The display face is Fraunces,
bundled so it works offline.

| Path | Contents |
| --- | --- |
| `src/types.ts` | The data model |
| `src/lib/schedule.ts` | Date maths and the `isDue` rules |
| `src/lib/stats.ts` | Adherence, streak and the calendar month grid |
| `src/lib/stock.ts` | Supply count, days left, low-stock levels |
| `src/lib/palette.ts` | The eight supplement colours and how they are handed out |
| `src/data/` | IndexedDB access and migration, backup, and the shared record normaliser |
| `src/store.ts` | App state (signals) and every action that changes it |
| `src/components/`, `src/screens/` | The UI |
| `tests/` | Unit tests for the pure logic |
| `e2e/` | Browser scripts used to verify the app end to end |
| `scripts/generate-icons.py` | Regenerates the app icons from `public/icon.svg` |

Dates are handled as local-time `YYYY-MM-DD` strings throughout, with day differences
computed in UTC so a daylight-saving change can never shift a day.

**The supply count is derived, never stored.** A supplement keeps the amount counted at a
moment (`stock.amount` at `stock.asOf`); the live figure is that minus the units of every
dose logged for a later day (or the same day, ticked after the count). So ticking,
unticking or back-filling any day keeps the count right with no bookkeeping, and a dose
back-filled for a day *before* the count never draws on the new supply. Each log stores
the units it used, so changing "units per dose" later doesn't rewrite the past.

**Migration.** The database is at schema v3. Opening an older one runs every record
through the same normaliser that backup import uses, so v1 and v2 data (and v1 backups)
land with colours, dose and stock defaults filled in.

A supplement stores its colour as a slot name, never a hex, so the light and dark steps
resolve from CSS at render time. The eight slots were validated for separability against
white and a dark slate card; the new warm surfaces sit within a hair of those luminances.
Past four colours, colour is a hint rather than the whole story, which is why every list
also names each supplement.

### Browser checks

The `e2e/` scripts are not part of `npm test` — they need a browser, which CI does not
install. To run them locally:

```bash
npm install --no-save playwright && npx playwright install chromium

npm run dev                       # in one terminal
npm run e2e                       # drives the whole app, writes e2e/screenshots/

npm run e2e:migration             # upgrading v1 and v2 databases to v3

BASE_PATH=/suppelment_tracker/ npm run build
BASE_PATH=/suppelment_tracker/ npm run preview -- --port 5190
npm run e2e:offline               # service worker, manifest, and a network cut
```

Both scripts read `APP_URL`, and `CHROMIUM_PATH` if you want to point them at a browser
you already have.
