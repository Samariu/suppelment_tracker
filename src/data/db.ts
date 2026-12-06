import { normalizeLog, normalizeSupplement } from './normalize';
import type { LogEntry, Supplement } from '../types';

const DB_NAME = 'supptracker';
/**
 * v1 original · v2 gave supplements a colour · v3 added dose, units and stock
 * to supplements and units to logs. Every upgrade runs records through the
 * same normaliser as backup import, so any older shape lands as current.
 */
const DB_VERSION = 3;
const SUPPLEMENTS = 'supplements';
const LOGS = 'logs';

let dbPromise: Promise<IDBDatabase> | null = null;

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const done = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SUPPLEMENTS)) db.createObjectStore(SUPPLEMENTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(LOGS)) {
        const logs = db.createObjectStore(LOGS, { keyPath: 'id' });
        logs.createIndex('by_date', 'date');
        logs.createIndex('by_supplement', 'supplementId');
      }
      if (event.oldVersion > 0 && event.oldVersion < DB_VERSION && req.transaction) migrate(req.transaction);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab upgrading must not be blocked by this one.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function migrate(tx: IDBTransaction): void {
  const supplements = tx.objectStore(SUPPLEMENTS);
  const getSupps = supplements.getAll() as IDBRequest<unknown[]>;
  getSupps.onsuccess = () => {
    // Colour backfill follows list order, as v2 did.
    const ordered = [...getSupps.result].sort(
      (a, b) => Number((a as Supplement).sortIndex) - Number((b as Supplement).sortIndex),
    );
    ordered.forEach((raw, index) => {
      const supplement = normalizeSupplement(raw, index);
      if (supplement) supplements.put(supplement);
    });
  };
  const logs = tx.objectStore(LOGS);
  const getLogs = logs.getAll() as IDBRequest<unknown[]>;
  getLogs.onsuccess = () => {
    for (const raw of getLogs.result) {
      const log = normalizeLog(raw);
      if (log) logs.put(log);
    }
  };
}

export async function loadAll(): Promise<{ supplements: Supplement[]; logs: LogEntry[] }> {
  const db = await openDb();
  const tx = db.transaction([SUPPLEMENTS, LOGS], 'readonly');
  const [supplements, logs] = await Promise.all([
    request(tx.objectStore(SUPPLEMENTS).getAll() as IDBRequest<Supplement[]>),
    request(tx.objectStore(LOGS).getAll() as IDBRequest<LogEntry[]>),
  ]);
  return { supplements, logs };
}

type Change = {
  putSupplements?: Supplement[];
  deleteSupplements?: string[];
  putLogs?: LogEntry[];
  deleteLogs?: string[];
  clear?: boolean;
};

/** Applies a batch of changes in one transaction: all of it lands, or none. */
export async function write(change: Change): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([SUPPLEMENTS, LOGS], 'readwrite');
  const supps = tx.objectStore(SUPPLEMENTS);
  const logs = tx.objectStore(LOGS);
  if (change.clear) {
    supps.clear();
    logs.clear();
  }
  change.putSupplements?.forEach((s) => supps.put(s));
  change.deleteSupplements?.forEach((id) => supps.delete(id));
  change.putLogs?.forEach((l) => logs.put(l));
  change.deleteLogs?.forEach((id) => logs.delete(id));
  await done(tx);
}
