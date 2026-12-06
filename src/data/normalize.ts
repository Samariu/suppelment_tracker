import { colorByIndex, isColorKey } from '../lib/palette';
import { SUPPLEMENT_DEFAULTS, logId, type Frequency, type LogEntry, type Stock, type Supplement } from '../types';

/**
 * Turns anything that might be a stored or backed-up record — from any
 * earlier version of the app — into a current one, or null if it can't be.
 * The database migration and backup import share this, so both accept
 * exactly the same history.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const isDateKey = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

const positiveInt = (value: unknown, fallback: number): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 1 ? n : fallback;
};

export function parseFrequency(value: unknown): Frequency | null {
  if (!isRecord(value)) return null;
  if (value.kind === 'daily') return { kind: 'daily' };
  if (value.kind === 'interval') {
    const n = Number(value.everyNDays);
    if (!Number.isFinite(n) || n < 1 || !isDateKey(value.anchor)) return null;
    return { kind: 'interval', everyNDays: Math.floor(n), anchor: value.anchor };
  }
  if (value.kind === 'weekdays') {
    if (!Array.isArray(value.days)) return null;
    const days = [...new Set(value.days.map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    return { kind: 'weekdays', days };
  }
  return null;
}

function parseStock(value: unknown): Stock | null {
  if (!isRecord(value)) return null;
  const amount = Number(value.amount);
  if (!Number.isFinite(amount) || typeof value.asOf !== 'string' || Number.isNaN(Date.parse(value.asOf))) return null;
  return { amount, asOf: value.asOf };
}

export function normalizeSupplement(value: unknown, index: number): Supplement | null {
  if (!isRecord(value)) return null;
  const frequency = parseFrequency(value.frequency);
  if (typeof value.id !== 'string' || typeof value.name !== 'string' || !frequency) return null;
  if (!isDateKey(value.startDate)) return null;
  return {
    id: value.id,
    name: value.name,
    dose: typeof value.dose === 'string' ? value.dose : SUPPLEMENT_DEFAULTS.dose,
    unitsPerDose: positiveInt(value.unitsPerDose, SUPPLEMENT_DEFAULTS.unitsPerDose),
    unit: typeof value.unit === 'string' && value.unit ? value.unit : SUPPLEMENT_DEFAULTS.unit,
    frequency,
    // Records from before colours existed get one by position.
    color: isColorKey(value.color) ? value.color : colorByIndex(index),
    startDate: value.startDate,
    archivedAt: typeof value.archivedAt === 'string' ? value.archivedAt : null,
    sortIndex: Number.isFinite(Number(value.sortIndex)) ? Number(value.sortIndex) : index,
    stock: parseStock(value.stock),
    lowStockDays: positiveInt(value.lowStockDays, SUPPLEMENT_DEFAULTS.lowStockDays),
  };
}

export function normalizeLog(value: unknown): LogEntry | null {
  if (!isRecord(value)) return null;
  if (!isDateKey(value.date) || typeof value.supplementId !== 'string') return null;
  return {
    id: logId(value.date, value.supplementId),
    date: value.date,
    supplementId: value.supplementId,
    takenAt: typeof value.takenAt === 'string' ? value.takenAt : `${value.date}T12:00:00.000Z`,
    units: positiveInt(value.units, 1),
  };
}
