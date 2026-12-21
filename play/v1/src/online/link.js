// Connection state for online mode. When the phone loses its connection, a
// server call waits here (showing "Menyambung semula…") and is then sent again
// with the SAME request id, which the server recognises, so nothing is applied
// twice. Nothing is lost while waiting: every change is decided by the server.
import {lang} from '../i18n.js';

const EN = lang === 'en';
const T = EN ? {offline: 'No internet connection', retry: 'Reconnecting…', back: 'Connected again'}
  : {offline: 'Tiada sambungan internet', retry: 'Menyambung semula…', back: 'Bersambung semula'};

let waiting = 0, pill = null, showTimer = 0, wasShown = false;

function el() {
  if (pill) return pill;
  pill = document.createElement('div');
  pill.className = 'nl raw'; pill.setAttribute('role', 'status'); pill.setAttribute('aria-live', 'polite');
  pill.innerHTML = '<i></i><span></span>';
  document.body.append(pill);
  return pill;
}
function render() {
  const off = !navigator.onLine, busy = waiting > 0;
  clearTimeout(showTimer);
  if (off || busy) {
    // A short blip is not worth a flash on screen.
    showTimer = setTimeout(() => {
      const p = el(); p.classList.remove('ok'); p.classList.add('on');
      p.querySelector('span').textContent = !navigator.onLine ? T.offline : T.retry;
      wasShown = true;
    }, off ? 300 : 900);
  } else if (pill?.classList.contains('on')) {
    pill.classList.add('ok'); pill.querySelector('span').textContent = T.back;
    showTimer = setTimeout(() => pill.classList.remove('on', 'ok'), 1400);
    if (wasShown) dispatchEvent(new Event('fm-reconnected'));
    wasShown = false;
  }
}
addEventListener('online', render);
addEventListener('offline', render);

export const link = {
  start() { waiting++; render(); },
  end() { waiting = Math.max(0, waiting - 1); render(); },
  /** Waits `ms`, or less if the connection comes back. */
  wait(ms) {
    return new Promise(ok => {
      const done = () => { clearTimeout(t); removeEventListener('online', done); ok(); };
      const t = setTimeout(done, ms);
      addEventListener('online', done);
    });
  },
};
