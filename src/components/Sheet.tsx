import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon';

type Props = {
  title: string;
  onClose: () => void;
  children: ComponentChildren;
  footer?: ComponentChildren;
};

/**
 * Bottom sheet built on <dialog>: focus is trapped, Escape and the backdrop
 * close it, and the page behind is inert. Mount it to open it.
 */
export function Sheet({ title, onClose, children, footer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      class="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click whose target is the dialog itself landed on the backdrop.
        if (e.target === ref.current) onClose();
      }}
    >
      <div class="sheet__panel">
        <header class="sheet__head">
          <h2 class="sheet__title">{title}</h2>
          <button class="icon-btn" type="button" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <div class="sheet__body">{children}</div>
        {footer && <footer class="sheet__foot">{footer}</footer>}
      </div>
    </dialog>
  );
}
