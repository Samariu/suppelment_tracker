import { toKey } from './schedule';
import type { Frequency, LogEntry, Supplement } from '../types';

/**
 * Does this log draw on a stock counted at `asOf`?
 *
 * Doses for later days always do. Doses for earlier days never do — they came
 * out of the old supply, even when they're back-filled afterwards. On the day
 * of the count itself, the tick time decides.
 */
export function drawsOnStock(log: LogEntry, asOf: string): boolean {
  const countDay = toKey(new Date(asOf));
  if (log.date > countDay) return true;
  if (log.date < countDay) return false;
  return log.takenAt >= asOf;
}

/** Units on hand now, or null when the supply isn't counted. Can go negative. */
export function currentStock(supplement: Supplement, logs: readonly LogEntry[]): number | null {
  const { stock } = supplement;
  if (!stock) return null;
  let used = 0;
  for (const log of logs) {
    if (log.supplementId === supplement.id && drawsOnStock(log, stock.asOf)) used += log.units;
  }
  return stock.amount - used;
}

/** Average doses per day the schedule asks for. */
export function dosesPerDay(frequency: Frequency): number {
  switch (frequency.kind) {
    case 'daily':
      return 1;
    case 'interval':
      return 1 / Math.max(1, frequency.everyNDays);
    case 'weekdays':
      return frequency.days.length / 7;
  }
}

export type StockStatus = {
  units: number;
  /** Whole days the supply lasts at the scheduled rate; null if nothing is ever due. */
  daysLeft: number | null;
  level: 'ok' | 'low' | 'out';
};

export function stockStatus(supplement: Supplement, logs: readonly LogEntry[]): StockStatus | null {
  const units = currentStock(supplement, logs);
  if (units === null) return null;
  const perDay = dosesPerDay(supplement.frequency) * supplement.unitsPerDose;
  const daysLeft = perDay > 0 ? Math.floor(Math.max(0, units) / perDay) : null;
  const level =
    units < supplement.unitsPerDose ? 'out' : daysLeft !== null && daysLeft < supplement.lowStockDays ? 'low' : 'ok';
  return { units, daysLeft, level };
}

export const plural = (n: number, word: string): string =>
  `${n} ${word}${Math.abs(n) === 1 || word === 'ml' ? '' : 's'}`;
