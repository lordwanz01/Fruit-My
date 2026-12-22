// FRUIT MY · phone notifications (owner request 2026-12-23).
// The player chooses: Settings > Notifikasi telefon, or the one-time question. The
// browser's push subscription is sent to the server (public.push_subscribe); the
// server decides what to send (ripe fruit, daily reward) and never while playing.
import {readPrefs, writePrefs} from '../preferences.js';

export const VAPID_PUBLIC = 'BMurHtVeFr9gThNZnQD-kTP5ZJXrHdZG2tUblSViJKUk6KGrTQfhLpaVAhH4S6BsFIWqAj9FgFVaef4pNxgKgYY';
export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const iosBrowser = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches;
const key = s => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const sub = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();

/** 'on', 'off', 'blocked' or 'unsupported' (with 'ios' when an iPhone must install the app first). */
export async function state() {
  if (!supported()) return iosBrowser() ? 'ios' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && await sub().catch(() => null) ? 'on' : 'off';
}

export async function enable(g) {
  if (!supported()) return {error: iosBrowser() ? 'Di iPhone, pasang FRUIT MY ke Skrin Utama dahulu, kemudian buka dari ikon itu.' : 'Browser ini tidak menyokong notifikasi.'};
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return {error: 'Notifikasi tidak dibenarkan. Anda boleh membenarkannya dalam tetapan browser.'};
  const reg = await navigator.serviceWorker.ready;
  const s = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: key(VAPID_PUBLIC)});
  const r = await g.social.pushSubscribe(s.toJSON());
  return r?.error ? r : {ok: true};
}

export async function disable(g) {
  const s = await sub().catch(() => null);
  if (s) { await g.social.pushUnsubscribe(s.endpoint).catch(() => {}); await s.unsubscribe().catch(() => {}); }
  return {ok: true};
}

/** Once per session: keep the server's copy of this device's subscription current. */
export async function refresh(g) {
  if (!supported() || Notification.permission !== 'granted') return;
  const s = await sub().catch(() => null);
  if (s) g.social.pushSubscribe(s.toJSON()).catch(() => {});
}

/** The one-time question, from the second day of play, when nothing else is on screen. */
export function startPushAsk(g) {
  if (!supported() || Notification.permission !== 'default') return;
  const day = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Kuala_Lumpur'});
  const p = readPrefs('push_ask');
  if (p.asked) return;
  if (!p.first) { writePrefs('push_ask', {first: day}); return; }
  if (p.first === day) return;
  setTimeout(() => {
    if (g.hud.sheetOpen || document.querySelector('#hud .tutorial, dialog[open], .afkAsk, .sessionMoved')) return;
    writePrefs('push_ask', {...p, asked: 1});
    const el = document.createElement('div');
    el.className = 'pushAsk';
    el.innerHTML = `<div class="pushCard"><b>Mahu diberitahu bila buah masak?</b>
      <small>Kami hanya hantar bila buah Rare ke atas siap tumbuh, dan ganjaran harian. Tiada iklan.</small>
      <div class="btnrow"><button class="pbtn gold" data-pa="yes">Ya, beritahu saya</button><button class="pbtn alt" data-pa="no">Tidak</button></div></div>`;
    document.body.append(el);
    el.onclick = async e => {
      const b = e.target.closest('[data-pa]'); if (!b) return;
      el.remove();
      if (b.dataset.pa !== 'yes') return;
      const r = await enable(g);
      g.hud.toast(r.error || 'Notifikasi dihidupkan. Anda boleh matikannya dalam Tetapan.', 3200);
    };
  }, 90_000);
}
