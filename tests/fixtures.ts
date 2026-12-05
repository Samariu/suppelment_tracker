import { SUPPLEMENT_DEFAULTS, logId, type Frequency, type LogEntry, type Supplement } from '../src/types';

export const supplement = (id: string, frequency: Frequency, overrides: Partial<Supplement> = {}): Supplement => ({
  id,
  name: id,
  frequency,
  color: 'blue',
  startDate: '2026-01-01',
  archivedAt: null,
  sortIndex: 0,
  ...SUPPLEMENT_DEFAULTS,
  ...overrides,
});

export const took = (date: string, supplementId: string, overrides: Partial<LogEntry> = {}): LogEntry => ({
  id: logId(date, supplementId),
  date,
  supplementId,
  takenAt: `${date}T08:00:00.000Z`,
  units: 1,
  ...overrides,
});
