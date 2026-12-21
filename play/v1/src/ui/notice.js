// Server announcement banner (online mode). The owner writes it in the admin
// panel; every player sees it at the top of the garden until it expires or
// they close it. Also notices maintenance mode while the game is open.
import {readPrefs, writePrefs} from '../preferences.js';
import {sfx} from '../audio/sfx.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export function showNotice(n) {
  document.querySelector('.svn')?.remove();
  if (!n || readPrefs('notice_seen').id === n.id) return;
  const b = document.createElement('div');
  b.className = 'svn raw'; b.setAttribute('role', 'status');
  b.innerHTML = `<b>FRUIT MY</b><span>${esc(n.text)}</span><button type="button" aria-label="Tutup">✕</button>`;
  b.querySelector('button').onclick = () => { writePrefs('notice_seen', {id: n.id}); b.classList.add('out'); setTimeout(() => b.remove(), 300); };
  document.body.append(b);
  sfx.ui('open');
}

export function startNotices(g) {
  const S = g.social;
  let last = null;
  const check = async () => {
    if (document.hidden) return;
    const s = await S.status().catch(() => null);
    if (!s) return;
    const id = s.notice?.id ?? null;
    if (id !== last) { last = id; showNotice(s.notice); }
    // Maintenance switched on while playing: the next call is refused and
    // shows the maintenance screen; a heartbeat makes that happen now.
    if (s.maintenance?.on) S.admin('whoami').catch(() => {});
  };
  setTimeout(check, 2500); setInterval(check, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
