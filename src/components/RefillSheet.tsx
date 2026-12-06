import { useState } from 'preact/hooks';
import { currentStock, plural } from '../lib/stock';
import { logs, setStock } from '../store';
import type { Supplement } from '../types';
import { Sheet } from './Sheet';
import { toast } from './Toast';

/** Add a new bottle to what's left, or correct the count outright. */
export function RefillSheet({ supplement, onClose }: { supplement: Supplement; onClose: () => void }) {
  const now = Math.max(0, currentStock(supplement, logs.value) ?? 0);
  const [add, setAdd] = useState('');
  const n = Math.floor(Number(add));
  const valid = add.trim() !== '' && Number.isFinite(n) && n > 0;

  const apply = async (total: number) => {
    await setStock(supplement, total);
    toast(`${supplement.name}: ${plural(total, supplement.unit)} on hand`);
    onClose();
  };

  return (
    <Sheet title={`Refill ${supplement.name}`} onClose={onClose}>
      <p class="refill__now">
        <strong>{plural(now, supplement.unit)}</strong> left now
      </p>
      <p class="field__label">Add a new pack</p>
      <div class="chips">
        {[30, 60, 90, 120].map((q) => (
          <button key={q} type="button" class="chip" onClick={() => void apply(now + q)}>
            +{q}
          </button>
        ))}
      </div>
      <form
        class="field-row refill__custom"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) void apply(now + n);
        }}
      >
        <input
          class="input"
          type="number"
          inputMode="numeric"
          min={1}
          placeholder="Other amount"
          aria-label="Units to add"
          value={add}
          onInput={(e) => setAdd(e.currentTarget.value)}
        />
        <button type="submit" class="btn btn--primary" disabled={!valid}>
          Add
        </button>
      </form>
      <p class="field__hint">To correct the count instead, edit the supplement.</p>
    </Sheet>
  );
}
