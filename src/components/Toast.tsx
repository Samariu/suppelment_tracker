import { signal } from '@preact/signals';

type ToastState = { id: number; message: string; action?: { label: string; run: () => void } } | null;

const current = signal<ToastState>(null);
let timer: number | undefined;

/** Brief message at the bottom of the screen, optionally with an Undo-style action. */
export function toast(message: string, action?: { label: string; run: () => void }): void {
  current.value = action ? { id: Date.now(), message, action } : { id: Date.now(), message };
  window.clearTimeout(timer);
  timer = window.setTimeout(() => (current.value = null), action ? 5000 : 2600);
}

export function ToastHost() {
  const t = current.value;
  return (
    <div class="toast-host" role="status" aria-live="polite">
      {t && (
        <div class="toast" key={t.id}>
          <span>{t.message}</span>
          {t.action && (
            <button
              type="button"
              class="toast__action"
              onClick={() => {
                t.action?.run();
                current.value = null;
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
