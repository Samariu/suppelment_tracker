import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { Icon, type IconName } from './components/Icon';
import { SupplementForm } from './components/SupplementForm';
import { ToastHost } from './components/Toast';
import { History } from './screens/History';
import { Supplements } from './screens/Supplements';
import { Today } from './screens/Today';
import { blankSupplement, loaded, lowStock } from './store';
import type { Supplement } from './types';

type Route = 'today' | 'history' | 'supplements';

const TABS: { route: Route; label: string; icon: IconName }[] = [
  { route: 'today', label: 'Today', icon: 'today' },
  { route: 'history', label: 'History', icon: 'history' },
  { route: 'supplements', label: 'Supplements', icon: 'pill' },
];

const parseRoute = (): Route => {
  const path = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (path === 'stats') return 'history'; // links from the previous version
  return TABS.find((t) => t.route === path)?.route ?? 'today';
};

const route = signal<Route>(parseRoute());
window.addEventListener('hashchange', () => (route.value = parseRoute()));

export function App() {
  const [editing, setEditing] = useState<{ supplement: Supplement; isNew: boolean } | null>(null);

  useEffect(() => {
    document.querySelector('.content')?.scrollTo({ top: 0 });
  }, [route.value]);

  if (!loaded.value) return null;

  const add = () => setEditing({ supplement: blankSupplement(), isNew: true });
  const edit = (s: Supplement) => setEditing({ supplement: s, isNew: false });

  return (
    <div class="shell">
      <main class="content">
        {route.value === 'today' && <Today onAdd={add} />}
        {route.value === 'history' && <History />}
        {route.value === 'supplements' && <Supplements onAdd={add} onEdit={edit} />}
      </main>
      <nav class="tabs" aria-label="Sections">
        {TABS.map((t) => (
          <a key={t.route} href={`#/${t.route}`} class={`tab ${route.value === t.route ? 'is-on' : ''}`} aria-current={route.value === t.route ? 'page' : undefined}>
            <span class="tab__icon">
              <Icon name={t.icon} />
              {t.route === 'supplements' && lowStock.value.length > 0 && <span class="tab__badge" aria-label="supply running low" />}
            </span>
            <span class="tab__label">{t.label}</span>
          </a>
        ))}
      </nav>
      <ToastHost />
      {editing && (
        <SupplementForm
          key={editing.supplement.id}
          initial={editing.supplement}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
