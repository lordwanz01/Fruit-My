// Finder numbers (online): for every Mythic and Secret fruit, pet and Jeti catch the
// server numbers the players who find it: #1 is the first in the whole server, then
// #2, #3 ... One number per player per item, from their first find. The server sets
// them; this file only fetches, caches and shows them. Keys: 'fruit:<id>',
// 'pet:<id>', 'jetty:<item>'.
import {lang} from '../i18n.js';

const L = (ms, en) => lang === 'en' ? en : ms;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
let g = null, data = {mine: {}, items: {}}, at = 0, pending = null;
const others = new Map();  // publicId -> {mine, at}

export const RANKED = r => r === 'mythic' || r === 'secret';
export const key = (kind, item) => kind + ':' + item;
export const mine = k => data.mine[k] || 0;
export const info = k => data.items[k] || {n: 0, first: null};

/** Fetch (at most every 20 s unless forced). Resolves to the cached data. */
export function load(game, force = false) {
  if (game) g = game;
  if (!g?.social) return Promise.resolve(data);
  if (!force && Date.now() - at < 20000) return Promise.resolve(data);
  if (pending) return pending;
  pending = g.social.finders().then(r => { if (r && !r.error) { data = {mine: r.mine || {}, items: r.items || {}}; at = Date.now(); } return data; })
    .catch(() => data).finally(() => { pending = null; });
  return pending;
}
/** Another player's numbers (garden visits). */
export async function loadFor(game, publicId) {
  const hit = others.get(publicId);
  if (hit && Date.now() - hit.at < 60000) return hit.mine;
  const r = await game.social?.finders(publicId).catch(() => null);
  const m = r && !r.error ? r.mine || {} : {};
  others.set(publicId, {mine: m, at: Date.now()});
  return m;
}
/** Small badge: '#3', or a gold crown '#1'. Empty when there is no number. */
export const badge = (n, cls = '') => n ? `<i class="fdr${n === 1 ? ' first' : ''} ${cls}" title="${esc(n === 1 ? L('Penemu pertama di server', 'First finder in the server') : L('Penemu ke-' + n + ' di server', 'Finder #' + n + ' in the server'))}">${n === 1 ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 5 7l5 5 2-7 2 7 5-5 2 11z"/></svg>' : ''}#${n}</i>` : '';
export const badgeFor = k => badge(mine(k));
/** "You are #3 · Found by 7 players · #1: Ali" (or "Nobody has found it yet!"). */
export function line(k, known = true) {
  const i = info(k), m = mine(k);
  if (!i.n) return L('Belum ditemui sesiapa! Jadilah #1.', 'Nobody has found it yet! Be #1.');
  return [m && known ? L('Anda penemu #' + m, 'You are finder #' + m) : '',
          L('Ditemui oleh ' + i.n + ' pemain', 'Found by ' + i.n + ' player' + (i.n > 1 ? 's' : '')),
          i.first ? '#1: ' + esc(i.first) : ''].filter(Boolean).join(' · ');
}
/** After a Mythic/Secret roll, hatch or catch: refresh and return the new number (or 0). */
export async function fresh(k) {
  const before = mine(k);
  await load(null, true);
  const now = mine(k);
  return !before && now ? now : 0;
}
/** Gold label for a cinematic: "#1 PERTAMA DI SERVER!" / "Penemu #3 di server". */
export const cineLabel = n => `<div class="fdrCine${n === 1 ? ' first' : ''}">${n === 1
  ? '#1 · ' + L('PERTAMA DI SERVER!', 'FIRST IN THE SERVER!')
  : L('Penemu #' + n + ' di server', 'Finder #' + n + ' in the server')}</div>`;
/** Adds the label to an open cinematic (once). */
export function showOn(el, n) {
  if (!el || !n || el.querySelector('.fdrCine')) return;
  el.insertAdjacentHTML('beforeend', cineLabel(n));
}
