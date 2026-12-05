import { useState } from 'preact/hooks';
import { DoseList } from '../components/DoseList';
import { Icon } from '../components/Icon';
import { Ring } from '../components/Ring';
import { Sheet } from '../components/Sheet';
import { colorVar } from '../lib/palette';
import { addMonths, formatMonthLabel, keyToDate, parseKey, sameMonth, startOfMonth } from '../lib/schedule';
import { adherence, adherenceBySupplement, buildMonth, dayStatus, streak, type DayCell } from '../lib/stats';
import { active, ordered, taken, today } from '../store';
import type { DateKey } from '../types';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const pct = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`);

export function History() {
  const [month, setMonth] = useState(startOfMonth(today.value));
  const [open, setOpen] = useState<DateKey | null>(null);
  const all = ordered.value;
  const t = taken.value;

  const week = adherence(all, t, today.value, 7);
  const month30 = adherence(all, t, today.value, 30);
  const run = streak(all, t, today.value);
  const weeks = buildMonth(all, t, month, today.value);
  const per = adherenceBySupplement(active.value, t, today.value, 30);
  const atCurrent = sameMonth(month, today.value);

  const cellLabel = (c: DayCell) => {
    const d = keyToDate(c.date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    if (c.isFuture || !c.due.length) return d;
    return `${d}: ${c.taken.length} of ${c.due.length} taken`;
  };

  return (
    <div class="screen">
      <header class="screen-head">
        <h1 class="display">History</h1>
      </header>

      <section class="tiles">
        <div class="tile">
          <span class="tile__value">{pct(week.ratio)}</span>
          <span class="tile__label">7 days</span>
          <span class="tile__sub">{week.taken}/{week.due} doses</span>
        </div>
        <div class="tile">
          <span class="tile__value">{pct(month30.ratio)}</span>
          <span class="tile__label">30 days</span>
          <span class="tile__sub">{month30.taken}/{month30.due} doses</span>
        </div>
        <div class="tile tile--accent">
          <span class="tile__value"><Icon name="flame" size={22} /> {run}</span>
          <span class="tile__label">Day streak</span>
          <span class="tile__sub">complete days</span>
        </div>
      </section>

      <section class="card cal">
        <header class="cal__head">
          <button type="button" class="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
            <Icon name="left" />
          </button>
          <h2 class="cal__title">{formatMonthLabel(month)}</h2>
          <button type="button" class="icon-btn" aria-label="Next month" disabled={atCurrent} onClick={() => setMonth(addMonths(month, 1))}>
            <Icon name="right" />
          </button>
        </header>
        <div class="cal__grid" role="grid">
          {DAY_LABELS.map((l, i) => (
            <span key={`h${i}`} class="cal__dow" aria-hidden="true">{l}</span>
          ))}
          {weeks.flat().map((c) => {
            const ratio = c.due.length ? c.taken.length / c.due.length : null;
            return (
              <button
                key={c.date}
                type="button"
                class={`cal__day ${c.inMonth ? '' : 'is-out'} ${c.isToday ? 'is-today' : ''} ${ratio === 1 ? 'is-full' : ''} ${ratio === null ? 'is-none' : ''}`}
                disabled={c.isFuture}
                aria-label={cellLabel(c)}
                onClick={() => setOpen(c.date)}
              >
                <Ring value={c.isFuture ? null : ratio} size={38} stroke={3.5}>
                  {parseKey(c.date).day}
                </Ring>
                <span class="cal__dots" aria-hidden="true">
                  {c.taken.slice(0, 5).map((s) => (
                    <i key={s.id} style={{ '--c': colorVar(s.color) }} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <p class="cal__hint">Tap any day to see or change what you took.</p>
      </section>

      {per.length > 0 && (
        <section class="card">
          <h2 class="card__title">By supplement · 30 days</h2>
          <ul class="bars">
            {per.map(({ supplement: s, ratio, taken: n, due }) => (
              <li key={s.id} class="bars__row" style={{ '--c': colorVar(s.color) }}>
                <span class="bars__name">{s.name}</span>
                <span class="bars__pct">{pct(ratio)}</span>
                <span class="bars__track" aria-hidden="true">
                  <span class="bars__fill" style={{ width: `${Math.round((ratio ?? 0) * 100)}%` }} />
                </span>
                <span class="bars__sub">{due ? `${n} of ${due}` : 'nothing due yet'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {open && (
        <Sheet
          title={keyToDate(open).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          onClose={() => setOpen(null)}
        >
          <DoseList date={open} supplements={all} />
          {dayStatus(all, t, open).due.length === 0 && (
            <p class="empty__hint">Nothing was scheduled on this day.</p>
          )}
        </Sheet>
      )}
    </div>
  );
}
