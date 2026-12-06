import { fail, launch } from './browser.mjs';

/**
 * Upgrading real databases from earlier versions. For each of v1 (no colours)
 * and v2 (colours, no dose/stock), builds a genuine store by hand with the
 * app's script blocked, then boots the app and checks the v3 migration: list
 * order and history survive, colours are assigned in order, new fields get
 * defaults, and everything is written back to disk rather than derived.
 */
const BASE = process.env.APP_URL ?? 'http://localhost:5173/';
const APP_ENTRY = /\/(src\/main\.tsx|assets\/index-[^/]*\.js)/;

const browser = await launch();

async function check(oldVersion) {
  const context = await browser.newContext({ viewport: { width: 400, height: 860 } });
  const page = await context.newPage();
  await page.route(APP_ENTRY, (route) => route.abort());
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });

  const today = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  await page.evaluate(
    ({ version, today }) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('supptracker', version);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore('supplements', { keyPath: 'id' });
          const logs = db.createObjectStore('logs', { keyPath: 'id' });
          logs.createIndex('by_date', 'date');
          logs.createIndex('by_supplement', 'supplementId');
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['supplements', 'logs'], 'readwrite');
          const s = tx.objectStore('supplements');
          const base = { frequency: { kind: 'daily' }, startDate: '2026-08-01', archivedAt: null };
          const colour = (c) => (version >= 2 ? { color: c } : {});
          // Inserted out of order, to prove sortIndex drives colour assignment.
          s.put({ ...base, ...colour('green'), id: 'b', name: 'Second', sortIndex: 1 });
          s.put({ ...base, ...colour('violet'), id: 'a', name: 'First', sortIndex: 0 });
          s.put({ ...base, ...colour('red'), id: 'c', name: 'Third', sortIndex: 2 });
          tx.objectStore('logs').put({ id: `${today}|a`, date: today, supplementId: 'a', takenAt: new Date().toISOString() });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('open was blocked'));
      }),
    { version: oldVersion, today },
  );

  await page.unroute(APP_ENTRY);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.dose').first().waitFor();

  const names = await page.locator('.dose__name').allTextContents();
  if (names.join() !== 'First,Second,Third') fail(`v${oldVersion}: unexpected order: ${names}`);
  const ticked = await page.locator('.dose--taken .dose__name').allTextContents();
  if (ticked.join() !== 'First') fail(`v${oldVersion}: history lost, ticked = ${ticked}`);

  const stored = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('supptracker');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['supplements', 'logs'], 'readonly');
          const supps = tx.objectStore('supplements').getAll();
          const logs = tx.objectStore('logs').getAll();
          tx.oncomplete = () =>
            resolve({ version: db.version, supps: supps.result.sort((x, y) => x.sortIndex - y.sortIndex), logs: logs.result });
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );

  if (stored.version !== 3) fail(`v${oldVersion}: expected schema 3, got ${stored.version}`);
  const colors = stored.supps.map((s) => s.color).join();
  const expected = oldVersion === 1 ? 'blue,yellow,magenta' : 'violet,green,red';
  if (colors !== expected) fail(`v${oldVersion}: colours ${colors}, expected ${expected}`);
  for (const s of stored.supps) {
    if (s.dose !== '' || s.unitsPerDose !== 1 || s.unit !== 'capsule' || s.stock !== null || s.lowStockDays !== 7) {
      fail(`v${oldVersion}: defaults not written: ${JSON.stringify(s)}`);
    }
  }
  if (stored.logs.length !== 1 || stored.logs[0].units !== 1) fail(`v${oldVersion}: log not upgraded: ${JSON.stringify(stored.logs)}`);

  console.log(`migration v${oldVersion} → v3: ok (colours ${colors})`);
  await context.close();
}

await check(1);
await check(2);
await browser.close();
