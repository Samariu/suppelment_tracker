import { describe, expect, it } from 'vitest';
import { adherence, adherenceBySupplement, buildMonth, dayStatus, streak, takenSet, trackingStart } from '../src/lib/stats';
import { supplement, took } from './fixtures';

const daily = supplement('daily', { kind: 'daily' });
const iron = supplement('iron', { kind: 'interval', everyNDays: 2, anchor: '2026-01-01' });

describe('dayStatus', () => {
  it('lists only what was due, and which of it was taken', () => {
    const s = dayStatus([daily, iron], takenSet([took('2026-01-02', 'daily')]), '2026-01-02');
    expect(s.due.map((x) => x.id)).toEqual(['daily']);
    expect(s.taken.map((x) => x.id)).toEqual(['daily']);
  });

  it('ignores a log on a day the supplement was not due', () => {
    const s = dayStatus([iron], takenSet([took('2026-01-02', 'iron')]), '2026-01-02');
    expect(s.due).toEqual([]);
    expect(s.taken).toEqual([]);
  });

  it('does not count days before the start date', () => {
    const late = supplement('late', { kind: 'daily' }, { startDate: '2026-01-03' });
    expect(dayStatus([late], takenSet([]), '2026-01-02').due).toEqual([]);
  });
});

describe('adherence', () => {
  it('scores the window ending on the given day, inclusive', () => {
    const logs = ['2026-01-05', '2026-01-06', '2026-01-07'].map((d) => took(d, 'daily'));
    expect(adherence([daily], takenSet(logs), '2026-01-07', 7)).toEqual({ taken: 3, due: 7, ratio: 3 / 7 });
  });

  it('gives a null ratio when nothing was due, rather than 0%', () => {
    expect(adherence([], takenSet([]), '2026-01-07', 7)).toEqual({ taken: 0, due: 0, ratio: null });
  });

  it('sorts per-supplement figures worst first', () => {
    const logs = [took('2026-01-01', 'iron'), took('2026-01-03', 'iron'), took('2026-01-03', 'daily')];
    const rows = adherenceBySupplement([daily, iron], takenSet(logs), '2026-01-03', 3);
    expect(rows.map((r) => [r.supplement.id, r.taken, r.due])).toEqual([
      ['daily', 1, 3],
      ['iron', 2, 2],
    ]);
  });
});

describe('streak', () => {
  const logs = (dates: string[]) => takenSet(dates.map((d) => took(d, 'daily')));

  it('counts consecutive complete days back from today', () => {
    expect(streak([daily], logs(['2026-01-03', '2026-01-04', '2026-01-05']), '2026-01-05')).toBe(3);
  });

  it('does not break on an unfinished today', () => {
    expect(streak([daily], logs(['2026-01-03', '2026-01-04']), '2026-01-05')).toBe(2);
  });

  it('breaks on a missed past day', () => {
    expect(streak([daily], logs(['2026-01-02', '2026-01-04', '2026-01-05']), '2026-01-05')).toBe(2);
  });

  it('passes over days with nothing due', () => {
    const t = takenSet(['2026-01-01', '2026-01-03', '2026-01-05'].map((d) => took(d, 'iron')));
    expect(streak([iron], t, '2026-01-05')).toBe(3);
  });

  it('is zero with nothing tracked', () => {
    expect(streak([], takenSet([]), '2026-01-05')).toBe(0);
  });
});

describe('buildMonth', () => {
  it('pads to whole Monday-first weeks', () => {
    // February 2026 starts on a Sunday and ends on a Saturday.
    const weeks = buildMonth([daily], takenSet([]), '2026-02-14', '2026-02-20');
    expect(weeks[0]?.[0]?.date).toBe('2026-01-26');
    expect(weeks.at(-1)?.at(-1)?.date).toBe('2026-03-01');
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('flags today, the future and padding days', () => {
    const cells = buildMonth([daily], takenSet([]), '2026-02-01', '2026-02-10').flat();
    expect(cells.find((c) => c.date === '2026-02-10')?.isToday).toBe(true);
    expect(cells.find((c) => c.date === '2026-02-11')?.isFuture).toBe(true);
    expect(cells.find((c) => c.date === '2026-01-26')?.inMonth).toBe(false);
  });
});

describe('trackingStart', () => {
  it('is the earliest start date', () => {
    const a = supplement('a', { kind: 'daily' }, { startDate: '2026-03-01' });
    const b = supplement('b', { kind: 'daily' }, { startDate: '2026-02-01' });
    expect(trackingStart([a, b])).toBe('2026-02-01');
    expect(trackingStart([])).toBeNull();
  });
});
