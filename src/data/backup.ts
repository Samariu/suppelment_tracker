import { normalizeLog, normalizeSupplement } from './normalize';
import type { LogEntry, Supplement } from '../types';

const FORMAT = 'supplement-tracker-backup';
/** v1 predates dose and stock; v2 files carry them. Both import. */
const FORMAT_VERSION = 2;

export function serializeBackup(supplements: Supplement[], logs: LogEntry[], now = new Date()): string {
  return JSON.stringify(
    { format: FORMAT, version: FORMAT_VERSION, exportedAt: now.toISOString(), supplements, logs },
    null,
    2,
  );
}

export type ParsedBackup = { supplements: Supplement[]; logs: LogEntry[]; skipped: number };

/**
 * Validates and normalises a backup file. Throws on anything that isn't a
 * recognisable backup; drops individual malformed rows, or logs pointing at a
 * supplement the file doesn't contain, and counts them in `skipped`.
 */
export function parseBackup(json: string): ParsedBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const record = parsed as Record<string, unknown> | null;
  if (typeof record !== 'object' || record === null || record.format !== FORMAT) {
    throw new Error('That file is not a Supplement Tracker backup.');
  }
  if (!Array.isArray(record.supplements) || !Array.isArray(record.logs)) {
    throw new Error('The backup is missing its supplements or logs.');
  }

  let skipped = 0;
  const supplements: Supplement[] = [];
  record.supplements.forEach((raw, index) => {
    const s = normalizeSupplement(raw, index);
    if (s) supplements.push(s);
    else skipped += 1;
  });

  const known = new Set(supplements.map((s) => s.id));
  const logs: LogEntry[] = [];
  for (const raw of record.logs) {
    const log = normalizeLog(raw);
    if (log && known.has(log.supplementId)) logs.push(log);
    else skipped += 1;
  }
  return { supplements, logs, skipped };
}

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
