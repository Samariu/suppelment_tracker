import { addDays, dateRange, dayDiff, isDue, startOfMonth, weekdayOf } from './schedule';
import { logId, type DateKey, type LogEntry, type Supplement } from '../types';

export type Adherence = {
  taken: number;
  due: number;
  /** 0–1, or null when nothing was due (no score to give). */
  ratio: number | null;
};

export type DayStatus = {
  date: DateKey;
  /** Everything scheduled that day, in list order. */
  due: Supplement[];
  /** The subset actually logged. */
  taken: Supplement[];
};

/** Fast "was this ticked?" lookups, keyed by log id. */
export type TakenSet = ReadonlySet<string>;

export const takenSet = (logs: readonly LogEntry[]): TakenSet => new Set(logs.map((l) => l.id));

const ratioOf = (taken: number, due: number): number | null => (due === 0 ? null : taken / due);

export function dayStatus(supplements: readonly Supplement[], taken: TakenSet, date: DateKey): DayStatus {
  const due = supplements.filter((s) => isDue(s, date));
  return { date, due, taken: due.filter((s) => taken.has(logId(date, s.id))) };
}

/** Overall adherence across the `days` days ending on `end` (inclusive). */
export function adherence(
  supplements: readonly Supplement[],
  taken: TakenSet,
  end: DateKey,
  days: number,
): Adherence {
  let due = 0;
  let done = 0;
  for (const date of dateRange(addDays(end, -(days - 1)), end)) {
    const status = dayStatus(supplements, taken, date);
    due += status.due.length;
    done += status.taken.length;
  }
  return { taken: done, due, ratio: ratioOf(done, due) };
}

export type SupplementAdherence = Adherence & { supplement: Supplement };

/** Adherence per supplement, worst first so gaps stand out. */
export function adherenceBySupplement(
  supplements: readonly Supplement[],
  taken: TakenSet,
  end: DateKey,
  days: number,
): SupplementAdherence[] {
  const dates = dateRange(addDays(end, -(days - 1)), end);
  return supplements
    .map((supplement) => {
      let due = 0;
      let done = 0;
      for (const date of dates) {
        if (!isDue(supplement, date)) continue;
        due += 1;
        if (taken.has(logId(date, supplement.id))) done += 1;
      }
      return { supplement, due, taken: done, ratio: ratioOf(done, due) };
    })
    .sort((a, b) => (a.ratio ?? 2) - (b.ratio ?? 2));
}

/**
 * Consecutive complete days ending today. Today only counts once it is
 * complete, but an unfinished today doesn't break a streak that ran up to
 * yesterday. Days with nothing due are passed over rather than ending it.
 */
export function streak(supplements: readonly Supplement[], taken: TakenSet, today: DateKey): number {
  const start = trackingStart(supplements);
  if (!start) return 0;
  let count = 0;
  for (let date = today; dayDiff(start, date) >= 0; date = addDays(date, -1)) {
    const status = dayStatus(supplements, taken, date);
    if (status.due.length === 0) continue;
    if (status.taken.length === status.due.length) count += 1;
    else if (date !== today) break;
  }
  return count;
}

/** The earliest day anything was being tracked, or null when nothing is. */
export function trackingStart(supplements: readonly Supplement[]): DateKey | null {
  return supplements.reduce<DateKey | null>(
    (earliest, s) => (earliest === null || dayDiff(s.startDate, earliest) > 0 ? s.startDate : earliest),
    null,
  );
}

export type DayCell = DayStatus & {
  /** False for the padding days that complete the first and last weeks. */
  inMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
};

/** One calendar month as Monday-first weeks, padded at both ends. */
export function buildMonth(
  supplements: readonly Supplement[],
  taken: TakenSet,
  monthAnchor: DateKey,
  today: DateKey,
): DayCell[][] {
  const month = startOfMonth(monthAnchor);
  const lastOfMonth = addDays(startOfMonth(addDays(month, 32)), -1);
  const gridStart = addDays(month, -((weekdayOf(month) + 6) % 7));
  const gridEnd = addDays(lastOfMonth, 6 - ((weekdayOf(lastOfMonth) + 6) % 7));

  const cells = dateRange(gridStart, gridEnd).map((date) => ({
    ...dayStatus(supplements, taken, date),
    inMonth: startOfMonth(date) === month,
    isToday: date === today,
    isFuture: dayDiff(date, today) < 0,
  }));

  const weeks: DayCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
