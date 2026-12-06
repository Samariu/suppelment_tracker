import { describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup } from '../src/data/backup';
import { supplement, took } from './fixtures';

/** Exactly what the previous app version exported. */
const v1 = {
  format: 'supplement-tracker-backup',
  version: 1,
  exportedAt: '2026-08-29T10:00:00.000Z',
  supplements: [
    { id: 'a', name: 'Vitamin D3 5000 IU', frequency: { kind: 'daily' }, color: 'magenta', startDate: '2026-08-01', archivedAt: null, sortIndex: 0 },
    { id: 'b', name: 'Iron 25mg', frequency: { kind: 'interval', everyNDays: 2, anchor: '2026-08-01' }, startDate: '2026-08-01', archivedAt: null, sortIndex: 1 },
  ],
  logs: [{ id: '2026-08-28|a', date: '2026-08-28', supplementId: 'a', takenAt: '2026-08-28T07:00:00.000Z' }],
};

const json = (value: unknown): string => JSON.stringify(value);

describe('parseBackup', () => {
  it('imports a v1 backup and fills in the new fields', () => {
    const r = parseBackup(json(v1));
    expect(r.skipped).toBe(0);
    expect(r.supplements[0]).toMatchObject({ name: 'Vitamin D3 5000 IU', dose: '', unitsPerDose: 1, unit: 'capsule', stock: null, lowStockDays: 7 });
    // Pre-colour records get one by position.
    expect(r.supplements[1]?.color).toBe('yellow');
    expect(r.logs[0]?.units).toBe(1);
  });

  it('round-trips the current format', () => {
    const s = supplement('m', { kind: 'weekdays', days: [1, 4] }, { dose: '200 mg', unitsPerDose: 2, unit: 'tablet', stock: { amount: 40, asOf: '2026-08-01T09:00:00.000Z' } });
    const logs = [took('2026-08-03', 'm', { units: 2 })];
    const r = parseBackup(serializeBackup([s], logs));
    expect(r.supplements).toEqual([s]);
    expect(r.logs).toEqual(logs);
  });

  it('drops malformed rows and logs for unknown supplements, counting them', () => {
    const r = parseBackup(
      json({ ...v1, supplements: [...v1.supplements, { id: 'x' }], logs: [...v1.logs, { date: '2026-08-28', supplementId: 'ghost' }, 'junk'] }),
    );
    expect(r.supplements).toHaveLength(2);
    expect(r.logs).toHaveLength(1);
    expect(r.skipped).toBe(3);
  });

  it('rejects things that are not backups', () => {
    expect(() => parseBackup('nope')).toThrow('not valid JSON');
    expect(() => parseBackup(json({ hello: 1 }))).toThrow('not a Supplement Tracker backup');
    expect(() => parseBackup(json({ format: 'supplement-tracker-backup' }))).toThrow('missing');
  });

  it('rejects an invalid stock but keeps the supplement', () => {
    const r = parseBackup(json({ ...v1, supplements: [{ ...v1.supplements[0], stock: { amount: 'lots' } }] }));
    expect(r.supplements[0]?.stock).toBeNull();
  });
});
