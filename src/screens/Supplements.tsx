import { useRef, useState } from 'preact/hooks';
import { doseLine } from '../components/DoseList';
import { Icon } from '../components/Icon';
import { RefillSheet } from '../components/RefillSheet';
import { toast } from '../components/Toast';
import { downloadText } from '../data/backup';
import { colorVar } from '../lib/palette';
import { describeFrequency } from '../lib/schedule';
import { plural, stockStatus } from '../lib/stock';
import { active, archived, eraseAll, exportJson, importJson, logs, move, today } from '../store';
import type { Supplement } from '../types';

export function Supplements({ onEdit, onAdd }: { onEdit: (s: Supplement) => void; onAdd: () => void }) {
  const [refilling, setRefilling] = useState<Supplement | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const list = active.value;

  const card = (s: Supplement, index: number, inArchive: boolean) => {
    const st = stockStatus(s, logs.value);
    const perDose = s.unitsPerDose;
    return (
      <li key={s.id} class={`supp ${inArchive ? 'supp--archived' : ''}`} style={{ '--c': colorVar(s.color) }}>
        <button type="button" class="supp__main" onClick={() => onEdit(s)} aria-label={`Edit ${s.name}`}>
          <span class="supp__swatch" aria-hidden="true" />
          <span class="supp__text">
            <span class="supp__name">{s.name}</span>
            <span class="supp__meta">
              {doseLine(s)} · {describeFrequency(s.frequency)}
            </span>
          </span>
        </button>
        {!inArchive && (
          <span class="supp__order">
            <button type="button" class="icon-btn icon-btn--sm" aria-label={`Move ${s.name} up`} disabled={index === 0} onClick={() => void move(s, -1)}>
              <Icon name="up" size={18} />
            </button>
            <button
              type="button"
              class="icon-btn icon-btn--sm"
              aria-label={`Move ${s.name} down`}
              disabled={index === list.length - 1}
              onClick={() => void move(s, 1)}
            >
              <Icon name="down" size={18} />
            </button>
          </span>
        )}
        {st && !inArchive && (
          <div class={`supp__stock supp__stock--${st.level}`}>
            <span class="supp__stockbar" aria-hidden="true">
              <span style={{ width: `${Math.min(100, ((st.daysLeft ?? 0) / Math.max(30, s.lowStockDays * 2)) * 100)}%` }} />
            </span>
            <span class="supp__stocktext">
              {st.level === 'out'
                ? perDose > 1 && st.units > 0
                  ? `${plural(st.units, s.unit)} left, not enough for a dose`
                  : 'Out of stock'
                : `${plural(st.units, s.unit)}${st.daysLeft !== null ? ` · ~${plural(st.daysLeft, 'day')}` : ''}`}
            </span>
            <button type="button" class="btn btn--small" onClick={() => setRefilling(s)}>
              <Icon name="box" size={16} /> Refill
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div class="screen">
      <header class="screen-head">
        <h1 class="display">Supplements</h1>
        <button type="button" class="btn btn--primary btn--small" onClick={onAdd}>
          <Icon name="plus" size={18} /> Add
        </button>
      </header>

      {list.length ? (
        <ul class="supps">{list.map((s, i) => card(s, i, false))}</ul>
      ) : (
        <div class="empty">
          <p class="empty__title">No supplements yet</p>
          <p class="empty__hint">Add what you take, how often, and optionally how much you have left.</p>
        </div>
      )}

      {archived.value.length > 0 && (
        <section class="section">
          <button type="button" class="disclosure" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
            <Icon name={showArchived ? 'down' : 'right'} size={18} /> Archived ({archived.value.length})
          </button>
          {showArchived && <ul class="supps">{archived.value.map((s, i) => card(s, i, true))}</ul>}
        </section>
      )}

      <section class="card data">
        <h2 class="card__title">Your data</h2>
        <p class="card__text">Everything stays on this device. Export a backup before switching phones or clearing browser data.</p>
        <div class="data__actions">
          <button
            type="button"
            class="btn"
            onClick={() => {
              downloadText(`supplements-${today.value}.json`, exportJson());
              toast('Backup exported');
            }}
          >
            <Icon name="download" size={18} /> Export
          </button>
          <button type="button" class="btn" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={18} /> Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (!file) return;
              if (!confirm('Replace everything in the app with this backup?')) return;
              try {
                const r = await importJson(await file.text());
                toast(`Restored ${r.supplements} supplements, ${r.logs} doses${r.skipped ? ` (${r.skipped} skipped)` : ''}`);
              } catch (err) {
                toast(err instanceof Error ? err.message : 'Import failed');
              }
            }}
          />
        </div>
        {confirmErase ? (
          <div class="data__erase">
            <span>Erase all supplements and history?</span>
            <button type="button" class="btn btn--ghost" onClick={() => setConfirmErase(false)}>Cancel</button>
            <button
              type="button"
              class="btn btn--danger"
              onClick={async () => {
                await eraseAll();
                setConfirmErase(false);
                toast('Everything erased');
              }}
            >
              Erase
            </button>
          </div>
        ) : (
          <button type="button" class="link link--danger" onClick={() => setConfirmErase(true)}>
            Erase all data…
          </button>
        )}
      </section>

      {refilling && <RefillSheet supplement={refilling} onClose={() => setRefilling(null)} />}
    </div>
  );
}
