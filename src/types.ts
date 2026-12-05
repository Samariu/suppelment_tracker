import type { ColorKey } from './lib/palette';

/** A calendar day in local time, formatted `YYYY-MM-DD`. */
export type DateKey = string;

export type Frequency =
  | { kind: 'daily' }
  /** Due every `everyNDays` days counting from `anchor`. `everyNDays: 2` = every second day. */
  | { kind: 'interval'; everyNDays: number; anchor: DateKey }
  /** Due on the listed weekdays, 0 = Sunday … 6 = Saturday. */
  | { kind: 'weekdays'; days: number[] };

/**
 * A counted supply. The live count is derived, never stored: `amount` was on
 * hand at `asOf`, minus every dose logged after that moment (see stock.ts).
 * Editing history therefore keeps the count right without any bookkeeping.
 */
export type Stock = {
  amount: number;
  /** ISO timestamp of the count or refill. */
  asOf: string;
};

export type Supplement = {
  id: string;
  name: string;
  /** Free text strength, e.g. "25 mg" or "5000 IU". Empty when not given. */
  dose: string;
  /** How many units one dose uses, e.g. 2 capsules. */
  unitsPerDose: number;
  /** What a unit is called, singular: "capsule", "scoop", … */
  unit: string;
  frequency: Frequency;
  /** Which palette slot it wears. */
  color: ColorKey;
  /** Nothing counts as due before this day. */
  startDate: DateKey;
  /** ISO timestamp once archived; archived supplements stop being due but keep their history. */
  archivedAt: string | null;
  sortIndex: number;
  /** Null when the supply isn't being counted. */
  stock: Stock | null;
  /** Warn when fewer than this many days of supply are left. */
  lowStockDays: number;
};

export type LogEntry = {
  /** `${date}|${supplementId}` — makes ticking the same dose twice a no-op. */
  id: string;
  date: DateKey;
  supplementId: string;
  /** ISO timestamp of when it was ticked off (not necessarily on `date`). */
  takenAt: string;
  /** Units used, copied from the supplement at the time so later edits don't rewrite the past. */
  units: number;
};

export const logId = (date: DateKey, supplementId: string): string => `${date}|${supplementId}`;

export const UNITS = ['capsule', 'tablet', 'softgel', 'gummy', 'scoop', 'drop', 'ml', 'serving'] as const;

/** Defaults for the fields added in v3, applied to older records and backups. */
export const SUPPLEMENT_DEFAULTS = {
  dose: '',
  unitsPerDose: 1,
  unit: 'capsule',
  stock: null,
  lowStockDays: 7,
} satisfies Partial<Supplement>;
