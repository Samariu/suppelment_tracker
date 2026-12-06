import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { DoseList } from '../components/DoseList';
import { Icon } from '../components/Icon';
import { RefillSheet } from '../components/RefillSheet';
import { Ring } from '../components/Ring';
import { addDays, dayDiff, keyToDate, parseKey, weekdayOf } from '../lib/schedule';
import { dayStatus, trackingStart } from '../lib/stats';
import { plural } from '../lib/stock';
import { active, lowStock, taken, today } from '../store';
import type { DateKey, Supplement } from '../types';

/** The day being looked at; survives switching tabs, snaps back on a new day. */
const selected = signal<DateKey>(today.value);
let seenToday = today.value;

const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const mondayOf = (d: DateKey): DateKey => addDays(d, -((weekdayOf(d) + 6) % 7));

export function Today({ onAdd }: { onAdd: () => void }) {
  if (seenToday !== today.value) {
    seenToday = today.value;
    selected.value = today.value;
  }
  const [refilling, setRefilling] = useState<Supplement | null>(null);
  const day = selected.value;
  const isToday = day === today.value;
  const list = active.value;
  const status = dayStatus(list, taken.value, day);
  const progress = status.due.length ? status.taken.length / status.due.length : null;
  const allDone = status.due.length > 0 && status.taken.length === status.due.length;

  const date = keyToDate(day);
  const weekday = date.toLocaleDateString(undefined, { weekday: 'long' });
  const rest = date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const relative = isToday ? 'Today' : dayDiff(day, today.value) === 1 ? 'Yesterday' : null;

  const monday = mondayOf(day);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const canGoForward = dayDiff(addDays(monday, 7), today.value) >= 0;
  const started = trackingStart(list);

  return (
    <div class="screen">
      <header class="today-head">
        <div>
          <p class="eyebrow">{relative ?? weekday}</p>
          <h1 class="display">{relative ? weekday : date.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}</h1>
          <p class="today-head__sub">{rest}</p>
        </div>
        <Ring value={progress} size={76} stroke={8} class="today-head__ring">
          {status.due.length ? (
            <>
              <strong>{status.taken.length}</strong>
              <small>/{status.due.length}</small>
            </>
          ) : (
            <small>–</small>
          )}
        </Ring>
      </header>

      <nav class="week" aria-label="Choose a day">
        <button type="button" class="icon-btn" aria-label="Previous week" onClick={() => (selected.value = addDays(day, -7))}>
          <Icon name="left" />
        </button>
        <div class="week__days">
          {week.map((d) => {
            const future = dayDiff(d, today.value) < 0;
            const s = dayStatus(list, taken.value, d);
            const ratio = s.due.length ? s.taken.length / s.due.length : null;
            const beforeStart = started === null || dayDiff(started, d) < 0;
            return (
              <button
                key={d}
                type="button"
                class={`wday ${d === day ? 'is-sel' : ''} ${d === today.value ? 'is-today' : ''} ${beforeStart ? 'is-pre' : ''} ${ratio === null ? 'is-none' : ''}`}
                disabled={future}
                aria-pressed={d === day}
                aria-label={keyToDate(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
                onClick={() => (selected.value = d)}
              >
                <span class="wday__letter">{WEEKDAY[weekdayOf(d)]}</span>
                <Ring value={future ? null : ratio} size={34} stroke={3}>
                  {parseKey(d).day}
                </Ring>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          class="icon-btn"
          aria-label="Next week"
          disabled={!canGoForward}
          onClick={() => {
            const next = addDays(day, 7);
            selected.value = dayDiff(next, today.value) < 0 ? today.value : next;
          }}
        >
          <Icon name="right" />
        </button>
      </nav>

      {!isToday && (
        <div class="past-note">
          <span>Editing a past day</span>
          <button type="button" class="link" onClick={() => (selected.value = today.value)}>
            Back to today
          </button>
        </div>
      )}

      {isToday && lowStock.value.length > 0 && (
        <section class="alerts" aria-label="Running low">
          {lowStock.value.map(({ supplement, status: st }) => (
            <div key={supplement.id} class={`alert alert--${st.level}`}>
              <Icon name="alert" size={18} />
              <span class="alert__text">
                <strong>{supplement.name}</strong>{' '}
                {st.level === 'out'
                  ? 'is out of stock'
                  : `· ${plural(st.units, supplement.unit)} left${st.daysLeft !== null ? `, about ${plural(st.daysLeft, 'day')}` : ''}`}
              </span>
              <button type="button" class="btn btn--small" onClick={() => setRefilling(supplement)}>
                Refill
              </button>
            </div>
          ))}
        </section>
      )}

      {allDone && (
        <div class="done-card">
          <span class="done-card__mark"><Icon name="check" size={20} /></span>
          <span>{isToday ? 'All done for today. Nice.' : 'Everything logged for this day.'}</span>
        </div>
      )}

      {status.due.length > 0 ? (
        <DoseList date={day} supplements={list} showStock={isToday} />
      ) : (
        <div class="empty">
          {!list.length ? (
            <>
              <div class="empty__art"><Icon name="pill" size={36} /></div>
              <p class="empty__title">Nothing to track yet</p>
              <p class="empty__hint">Add the first supplement you take and tick it off each day.</p>
              <button type="button" class="btn btn--primary" onClick={onAdd}>
                <Icon name="plus" size={18} /> Add a supplement
              </button>
            </>
          ) : started && dayDiff(started, day) < 0 ? (
            <>
              <p class="empty__title">Before you started tracking</p>
              <p class="empty__hint">
                To fill in this day, move a supplement's “Tracking since” date back.
              </p>
            </>
          ) : (
            <>
              <p class="empty__title">Nothing scheduled</p>
              <p class="empty__hint">Everything you take is due on another day.</p>
            </>
          )}
        </div>
      )}

      {refilling && <RefillSheet supplement={refilling} onClose={() => setRefilling(null)} />}
    </div>
  );
}
