import { computed, signal } from '@preact/signals';
import { loadAll, write } from './data/db';
import { parseBackup, serializeBackup } from './data/backup';
import { nextColor } from './lib/palette';
import { todayKey } from './lib/schedule';
import { takenSet } from './lib/stats';
import { stockStatus } from './lib/stock';
import { logId, type DateKey, type LogEntry, type Supplement } from './types';

/**
 * The whole app state. Everything lives in memory and every change is written
 * through to IndexedDB; a few years of logs is a few thousand small rows.
 */
export const supplements = signal<Supplement[]>([]);
export const logs = signal<LogEntry[]>([]);
export const loaded = signal(false);
/** Bumped when the day may have rolled over (app brought back to the front). */
export const today = signal<DateKey>(todayKey());

export const ordered = computed(() =>
  [...supplements.value].sort((a, b) => a.sortIndex - b.sortIndex || a.name.localeCompare(b.name)),
);
export const active = computed(() => ordered.value.filter((s) => !s.archivedAt));
export const archived = computed(() => ordered.value.filter((s) => s.archivedAt));
export const taken = computed(() => takenSet(logs.value));

/** Active supplements whose supply is low or out, most urgent first. */
export const lowStock = computed(() =>
  active.value
    .map((supplement) => ({ supplement, status: stockStatus(supplement, logs.value) }))
    .filter((x): x is { supplement: Supplement; status: NonNullable<typeof x.status> } =>
      Boolean(x.status && x.status.level !== 'ok'),
    )
    .sort((a, b) => a.status.units - b.status.units),
);

export async function init(): Promise<void> {
  const data = await loadAll();
  supplements.value = data.supplements;
  logs.value = data.logs;
  loaded.value = true;
}

export function refreshToday(): void {
  const now = todayKey();
  if (now !== today.value) today.value = now;
}

/* ---------- logging ---------- */

export async function setTaken(date: DateKey, supplement: Supplement, isTaken: boolean): Promise<void> {
  const id = logId(date, supplement.id);
  const without = logs.value.filter((l) => l.id !== id);
  if (isTaken) {
    const entry: LogEntry = {
      id,
      date,
      supplementId: supplement.id,
      takenAt: new Date().toISOString(),
      units: supplement.unitsPerDose,
    };
    logs.value = [...without, entry];
    await write({ putLogs: [entry] });
  } else {
    logs.value = without;
    await write({ deleteLogs: [id] });
  }
}

export async function setAllTaken(date: DateKey, list: Supplement[]): Promise<void> {
  const now = new Date().toISOString();
  const fresh = list
    .filter((s) => !taken.value.has(logId(date, s.id)))
    .map((s): LogEntry => ({ id: logId(date, s.id), date, supplementId: s.id, takenAt: now, units: s.unitsPerDose }));
  if (!fresh.length) return;
  logs.value = [...logs.value, ...fresh];
  await write({ putLogs: fresh });
}

/* ---------- supplements ---------- */

export function blankSupplement(): Supplement {
  const date = today.value;
  return {
    id: crypto.randomUUID(),
    name: '',
    dose: '',
    unitsPerDose: 1,
    unit: 'capsule',
    frequency: { kind: 'daily' },
    color: nextColor(active.value.map((s) => s.color)),
    startDate: date,
    archivedAt: null,
    sortIndex: Math.max(-1, ...supplements.value.map((s) => s.sortIndex)) + 1,
    stock: null,
    lowStockDays: 7,
  };
}

export async function saveSupplement(supplement: Supplement): Promise<void> {
  const exists = supplements.value.some((s) => s.id === supplement.id);
  supplements.value = exists
    ? supplements.value.map((s) => (s.id === supplement.id ? supplement : s))
    : [...supplements.value, supplement];
  await write({ putSupplements: [supplement] });
}

export async function setArchived(supplement: Supplement, isArchived: boolean): Promise<void> {
  await saveSupplement({ ...supplement, archivedAt: isArchived ? new Date().toISOString() : null });
}

/** Gone for good, history included. */
export async function deleteSupplement(id: string): Promise<void> {
  const doomed = logs.value.filter((l) => l.supplementId === id).map((l) => l.id);
  supplements.value = supplements.value.filter((s) => s.id !== id);
  logs.value = logs.value.filter((l) => l.supplementId !== id);
  await write({ deleteSupplements: [id], deleteLogs: doomed });
}

/** Swap list positions with the neighbour above (-1) or below (+1) among active supplements. */
export async function move(supplement: Supplement, direction: -1 | 1): Promise<void> {
  const list = active.value;
  const index = list.findIndex((s) => s.id === supplement.id);
  const other = list[index + direction];
  if (!other) return;
  // Renumber everything so ties from older data can't make a swap a no-op.
  const order = [...list];
  order[index] = other;
  order[index + direction] = supplement;
  const renumbered = [...order, ...archived.value].map((s, i) => ({ ...s, sortIndex: i }));
  supplements.value = renumbered;
  await write({ putSupplements: renumbered });
}

/** Sets what's on hand right now: a fresh count. */
export async function setStock(supplement: Supplement, amount: number): Promise<void> {
  await saveSupplement({ ...supplement, stock: { amount, asOf: new Date().toISOString() } });
}

/* ---------- backup ---------- */

export const exportJson = (): string => serializeBackup(ordered.value, logs.value);

export async function importJson(json: string): Promise<{ supplements: number; logs: number; skipped: number }> {
  const parsed = parseBackup(json);
  await write({ clear: true, putSupplements: parsed.supplements, putLogs: parsed.logs });
  supplements.value = parsed.supplements;
  logs.value = parsed.logs;
  return { supplements: parsed.supplements.length, logs: parsed.logs.length, skipped: parsed.skipped };
}

export async function eraseAll(): Promise<void> {
  await write({ clear: true });
  supplements.value = [];
  logs.value = [];
}
