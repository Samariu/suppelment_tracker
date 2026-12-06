import { useState } from 'preact/hooks';
import { PALETTE, colorVar } from '../lib/palette';
import { describeFrequency, todayKey } from '../lib/schedule';
import { currentStock, plural } from '../lib/stock';
import { deleteSupplement, logs, saveSupplement, setArchived } from '../store';
import { UNITS, type Frequency, type Supplement } from '../types';
import { Icon } from './Icon';
import { Segmented, Stepper } from './Segmented';
import { Sheet } from './Sheet';
import { toast } from './Toast';

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Props = { initial: Supplement; isNew: boolean; onClose: () => void };

export function SupplementForm({ initial, isNew, onClose }: Props) {
  const [draft, setDraft] = useState<Supplement>(initial);
  const liveStock = currentStock(initial, logs.value);
  const [tracking, setTracking] = useState(initial.stock !== null);
  const [count, setCount] = useState<string>(liveStock === null ? '' : String(Math.max(0, liveStock)));
  const [confirmDelete, setConfirmDelete] = useState(false);

  const patch = (p: Partial<Supplement>) => setDraft((d) => ({ ...d, ...p }));
  const kind = draft.frequency.kind;

  const setKind = (k: Frequency['kind']) => {
    if (k === kind) return;
    if (k === 'daily') patch({ frequency: { kind: 'daily' } });
    if (k === 'interval') patch({ frequency: { kind: 'interval', everyNDays: 2, anchor: draft.startDate } });
    if (k === 'weekdays') patch({ frequency: { kind: 'weekdays', days: [1, 3, 5] } });
  };

  const countNumber = Math.floor(Number(count));
  const countValid = !tracking || (count.trim() !== '' && Number.isFinite(countNumber) && countNumber >= 0);
  const weekdaysValid = draft.frequency.kind !== 'weekdays' || draft.frequency.days.length > 0;
  const valid = draft.name.trim() !== '' && countValid && weekdaysValid;

  const save = async () => {
    if (!valid) return;
    let stock = draft.stock;
    if (!tracking) stock = null;
    // Only a changed count starts a new one; otherwise logged doses keep counting down.
    else if (liveStock === null || countNumber !== Math.max(0, liveStock)) {
      stock = { amount: countNumber, asOf: new Date().toISOString() };
    }
    await saveSupplement({ ...draft, name: draft.name.trim(), dose: draft.dose.trim(), stock });
    toast(isNew ? `Added ${draft.name.trim()}` : 'Saved');
    onClose();
  };

  return (
    <Sheet
      title={isNew ? 'New supplement' : 'Edit supplement'}
      onClose={onClose}
      footer={
        <button type="submit" form="supp-form" class="btn btn--primary btn--block" disabled={!valid}>
          {isNew ? 'Add supplement' : 'Save changes'}
        </button>
      }
    >
      <form
        id="supp-form"
        class="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label class="field">
          <span class="field__label">Name</span>
          <input
            id="supp-name"
            class="input"
            value={draft.name}
            placeholder="e.g. Magnesium glycinate"
            autoComplete="off"
            onInput={(e) => patch({ name: e.currentTarget.value })}
          />
        </label>

        <div class="field-row">
          <label class="field field--grow">
            <span class="field__label">Strength <span class="field__opt">optional</span></span>
            <input
              id="supp-dose"
              class="input"
              value={draft.dose}
              placeholder="e.g. 200 mg"
              autoComplete="off"
              onInput={(e) => patch({ dose: e.currentTarget.value })}
            />
          </label>
        </div>

        <div class="field">
          <span class="field__label">Each dose</span>
          <div class="field-row">
            <Stepper label="units per dose" value={draft.unitsPerDose} onChange={(n) => patch({ unitsPerDose: n })} max={50} />
            <select
              class="input select"
              aria-label="Unit"
              value={draft.unit}
              onChange={(e) => patch({ unit: e.currentTarget.value })}
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {draft.unitsPerDose === 1 || u === 'ml' ? u : `${u}s`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div class="field">
          <span class="field__label">Schedule</span>
          <Segmented
            label="Schedule"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'daily', label: 'Daily' },
              { value: 'interval', label: 'Every N days' },
              { value: 'weekdays', label: 'Weekdays' },
            ]}
          />
          {draft.frequency.kind === 'interval' && (
            <div class="field-row field-row--center">
              <span>Every</span>
              <Stepper
                label="days between doses"
                min={2}
                max={60}
                value={draft.frequency.everyNDays}
                onChange={(n) => patch({ frequency: { ...(draft.frequency as Extract<Frequency, { kind: 'interval' }>), everyNDays: n } })}
              />
              <span>days</span>
            </div>
          )}
          {draft.frequency.kind === 'weekdays' && (
            <div class="chips" role="group" aria-label="Days of the week">
              {WEEK.map((d) => {
                const f = draft.frequency as Extract<Frequency, { kind: 'weekdays' }>;
                const on = f.days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    class={`chip ${on ? 'is-on' : ''}`}
                    aria-pressed={on}
                    onClick={() =>
                      patch({ frequency: { kind: 'weekdays', days: on ? f.days.filter((x) => x !== d) : [...f.days, d] } })
                    }
                  >
                    {DAY_SHORT[d]}
                  </button>
                );
              })}
            </div>
          )}
          <p class="field__hint" data-testid="schedule-preview">{describeFrequency(draft.frequency)}</p>
        </div>

        <div class="field">
          <span class="field__label">Colour</span>
          <div class="swatches" role="radiogroup" aria-label="Colour">
            {PALETTE.map((p) => (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={draft.color === p.key}
                aria-label={p.label}
                class={`swatch ${draft.color === p.key ? 'is-on' : ''}`}
                style={{ '--c': colorVar(p.key) }}
                onClick={() => patch({ color: p.key })}
              />
            ))}
          </div>
        </div>

        <label class="field">
          <span class="field__label">Tracking since</span>
          <input
            class="input"
            type="date"
            value={draft.startDate}
            max={todayKey()}
            onChange={(e) => {
              const v = e.currentTarget.value;
              if (/^\d{4}-\d{2}-\d{2}$/.test(v)) patch({ startDate: v });
            }}
          />
          <span class="field__hint">Days before this never count as missed. Move it back to fill in older days.</span>
        </label>

        <fieldset class="panel">
          <label class="toggle">
            <span>
              <span class="toggle__title">Count my supply</span>
              <span class="toggle__hint">Counts down as you log doses and warns before you run out.</span>
            </span>
            <input type="checkbox" class="switch" checked={tracking} onChange={(e) => setTracking(e.currentTarget.checked)} />
          </label>
          {tracking && (
            <div class="field-row">
              <label class="field field--grow">
                <span class="field__label">On hand now</span>
                <input
                  id="supp-count"
                  class="input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={count}
                  placeholder="e.g. 60"
                  onInput={(e) => setCount(e.currentTarget.value)}
                />
                <span class="field__hint">{plural(Number.isFinite(countNumber) ? countNumber : 0, draft.unit)}</span>
              </label>
              <div class="field">
                <span class="field__label">Warn with</span>
                <Stepper label="days of warning" value={draft.lowStockDays} max={60} suffix="days" onChange={(n) => patch({ lowStockDays: n })} />
              </div>
            </div>
          )}
        </fieldset>

        {!isNew && (
          <div class="danger-zone">
            <button
              type="button"
              class="btn btn--ghost"
              onClick={async () => {
                await setArchived(initial, !initial.archivedAt);
                toast(initial.archivedAt ? `${initial.name} is back` : `Archived ${initial.name}`);
                onClose();
              }}
            >
              <Icon name="archive" size={18} /> {initial.archivedAt ? 'Restore' : 'Archive'}
            </button>
            {confirmDelete ? (
              <button
                type="button"
                class="btn btn--danger"
                onClick={async () => {
                  await deleteSupplement(initial.id);
                  toast(`Deleted ${initial.name}`);
                  onClose();
                }}
              >
                Delete with all history?
              </button>
            ) : (
              <button type="button" class="btn btn--ghost btn--danger-text" onClick={() => setConfirmDelete(true)}>
                <Icon name="trash" size={18} /> Delete
              </button>
            )}
          </div>
        )}
      </form>
    </Sheet>
  );
}
