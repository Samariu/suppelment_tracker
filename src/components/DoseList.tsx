import { colorVar } from '../lib/palette';
import { stockStatus, plural } from '../lib/stock';
import { dayStatus } from '../lib/stats';
import { logs, setAllTaken, setTaken, taken as takenIds } from '../store';
import type { DateKey, Supplement } from '../types';
import { Icon } from './Icon';

export function doseLine(s: Supplement): string {
  const amount = plural(s.unitsPerDose, s.unit);
  return s.dose ? `${amount} · ${s.dose}` : amount;
}

type Props = {
  date: DateKey;
  supplements: readonly Supplement[];
  /** Show live stock beside each row (only meaningful for today). */
  showStock?: boolean;
};

/** The editable checklist for one day — the same on Today and in History. */
export function DoseList({ date, supplements, showStock = false }: Props) {
  const status = dayStatus(supplements, takenIds.value, date);
  const remaining = status.due.length - status.taken.length;

  if (!status.due.length) return null;

  return (
    <div class="doses">
      <ul class="doses__list">
        {status.due.map((s) => {
          const isTaken = status.taken.includes(s);
          const stock = showStock ? stockStatus(s, logs.value) : null;
          return (
            <li key={s.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={isTaken}
                class={`dose ${isTaken ? 'dose--taken' : ''}`}
                style={{ '--c': colorVar(s.color) }}
                onClick={() => void setTaken(date, s, !isTaken)}
              >
                <span class="dose__swatch" aria-hidden="true" />
                <span class="dose__text">
                  <span class="dose__name">{s.name}</span>
                  <span class="dose__meta">
                    {doseLine(s)}
                    {stock && (
                      <span class={`dose__stock dose__stock--${stock.level}`}>
                        {' · '}
                        {stock.level === 'out' ? 'out of stock' : `${stock.units} left`}
                      </span>
                    )}
                  </span>
                </span>
                <span class="dose__check" aria-hidden="true">
                  <Icon name="check" size={18} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {remaining > 1 && (
        <button type="button" class="btn btn--ghost doses__all" onClick={() => void setAllTaken(date, status.due)}>
          <Icon name="check" size={18} /> Mark all {remaining} as taken
        </button>
      )}
    </div>
  );
}
