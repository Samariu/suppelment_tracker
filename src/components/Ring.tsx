import type { ComponentChildren } from 'preact';

type Props = {
  /** 0–1; null draws only the track. */
  value: number | null;
  size: number;
  stroke: number;
  class?: string;
  children?: ComponentChildren;
};

/** A progress ring that fills clockwise from twelve o'clock. */
export function Ring({ value, size, stroke, class: extra = '', children }: Props) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value === null ? 0 : Math.min(1, Math.max(0, value));
  return (
    <span class={`ring ${v >= 1 ? 'ring--full' : ''} ${extra}`} style={{ width: `${size}px`, height: `${size}px` }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle class="ring__track" cx={size / 2} cy={size / 2} r={r} stroke-width={stroke} fill="none" />
        {v > 0 && (
          <circle
            class="ring__value"
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke-width={stroke}
            fill="none"
            stroke-linecap="round"
            stroke-dasharray={`${c * v} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      {children !== undefined && <span class="ring__label">{children}</span>}
    </span>
  );
}
