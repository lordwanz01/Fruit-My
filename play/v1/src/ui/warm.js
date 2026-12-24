// Panels are loaded on demand. Once the garden is quiet, fetch them ahead of time (one
// by one) so the first tap opens at once and does not need the network. If one still
// cannot load, tell the player instead of doing nothing.
import {lang} from '../i18n.js';

const PANELS = [() => import('./social.js'), () => import('./ranking.js'), () => import('./daily.js'), () => import('./coinHistory.js'),
  () => import('./achievements.js'), () => import('./cosmetics.js'), () => import('./stats.js'), () => import('./feedback.js'),
  () => import('./whatsNew.js'), () => import('./finders.js'), () => import('./install.js'), () => import('./push.js')];

export function startWarm(g) {
  addEventListener('unhandledrejection', e => {
    if (/importing a module script failed|dynamically imported module/i.test(e.reason?.message || ''))
      g.hud.toast(lang === 'en' ? 'Weak connection. Try again or reopen the game.' : 'Sambungan lemah. Cuba lagi atau buka semula game.', 4000);
  });
  if (!g.online || navigator.connection?.saveData) return;
  const idle = window.requestIdleCallback || (f => setTimeout(f, 300));
  const next = () => { const p = PANELS.shift(); if (p) idle(() => p().catch(() => {}).then(next)); };
  setTimeout(next, 6000);
}
