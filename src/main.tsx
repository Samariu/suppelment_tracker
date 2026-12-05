import '@fontsource-variable/fraunces';
import './styles.css';
import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { trackViewportHeight } from './lib/viewport';
import { init, refreshToday } from './store';

trackViewportHeight();

const root = document.getElementById('app');
if (!root) throw new Error('#app is missing from index.html');

void init().then(() => render(<App />, root));

// The day can roll over while the app sits open on a phone.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshToday();
});
setInterval(refreshToday, 60_000);

registerSW({ immediate: true });
