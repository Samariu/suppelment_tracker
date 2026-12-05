import { describe, expect, it } from 'vitest';
import { currentStock, dosesPerDay, drawsOnStock, plural, stockStatus } from '../src/lib/stock';
import { supplement, took } from './fixtures';

// Counted at 10:00 local on 10 March (TZ=Europe/Berlin in the test script).
const asOf = new Date(2026, 2, 10, 10, 0).toISOString();
const counted = (extra = {}) =>
  supplement('mag', { kind: 'daily' }, { stock: { amount: 30, asOf }, unitsPerDose: 2, ...extra });

describe('drawsOnStock', () => {
  it('counts doses for later days, even back-filled ones', () => {
    expect(drawsOnStock(took('2026-03-11', 'mag'), asOf)).toBe(true);
  });

  it('never counts doses for days before the count', () => {
    // Ticked long after the count, but for a day that drew on the old supply.
    expect(drawsOnStock(took('2026-03-09', 'mag', { takenAt: '2026-03-20T09:00:00.000Z' }), asOf)).toBe(false);
  });

  it('uses the tick time on the day of the count', () => {
    const before = took('2026-03-10', 'mag', { takenAt: new Date(2026, 2, 10, 8, 0).toISOString() });
    const after = took('2026-03-10', 'mag', { takenAt: new Date(2026, 2, 10, 12, 0).toISOString() });
    expect(drawsOnStock(before, asOf)).toBe(false);
    expect(drawsOnStock(after, asOf)).toBe(true);
  });
});

describe('currentStock', () => {
  it('subtracts the units each counted log used', () => {
    const logs = [took('2026-03-11', 'mag', { units: 2 }), took('2026-03-12', 'mag', { units: 2 }), took('2026-03-12', 'other')];
    expect(currentStock(counted(), logs)).toBe(26);
  });

  it('is null when the supply is not counted', () => {
    expect(currentStock(supplement('x', { kind: 'daily' }), [])).toBeNull();
  });

  it('goes back up when a dose is unticked (the log simply disappears)', () => {
    const logs = [took('2026-03-11', 'mag', { units: 2 })];
    expect(currentStock(counted(), logs)).toBe(28);
    expect(currentStock(counted(), [])).toBe(30);
  });
});

describe('stockStatus', () => {
  it('estimates days left from the schedule and units per dose', () => {
    const s = supplement('x', { kind: 'weekdays', days: [1, 3, 5] }, { stock: { amount: 12, asOf }, unitsPerDose: 2 });
    // 3 doses × 2 units a week = 6/7 a day → 12 units last 14 days.
    expect(stockStatus(s, [])).toEqual({ units: 12, daysLeft: 14, level: 'ok' });
  });

  it('flags low below the warning threshold, and out below one dose', () => {
    expect(stockStatus(counted({ stock: { amount: 10, asOf } }), [])?.level).toBe('low');
    expect(stockStatus(counted({ stock: { amount: 1, asOf } }), [])?.level).toBe('out');
  });

  it('has no days estimate when nothing is ever due', () => {
    const s = supplement('x', { kind: 'weekdays', days: [] }, { stock: { amount: 5, asOf } });
    expect(stockStatus(s, [])?.daysLeft).toBeNull();
  });
});

describe('helpers', () => {
  it('averages doses per day', () => {
    expect(dosesPerDay({ kind: 'daily' })).toBe(1);
    expect(dosesPerDay({ kind: 'interval', everyNDays: 4, anchor: '2026-01-01' })).toBe(0.25);
  });

  it('pluralises units', () => {
    expect(plural(1, 'capsule')).toBe('1 capsule');
    expect(plural(2, 'capsule')).toBe('2 capsules');
    expect(plural(5, 'ml')).toBe('5 ml');
  });
});
