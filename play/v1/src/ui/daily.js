// 7-day login reward (online mode). The server decides the day and pays once
// per Malaysian calendar day (public.daily_reward); this only shows it.
import {sideTiles} from './sideTiles.js';
import {icon} from './icons.js';
import {sfx} from '../audio/sfx.js';
import {lang} from '../i18n.js';
import {readPrefs, writePrefs} from '../preferences.js';

const EN = lang === 'en';
const T = EN ? {title: 'Daily Reward', lead: 'Log in every day. Missing a day starts again from Day 1.', day: 'Day', today: 'Today', got: 'Claimed',
  claim: 'Claim', back: 'Come back tomorrow for Day', ok: 'Reward claimed', later: 'Later'}
  : {title: 'Ganjaran Harian', lead: 'Log masuk setiap hari. Terlepas sehari, mula semula dari Hari 1.', day: 'Hari', today: 'Hari ini', got: 'Diambil',
  claim: 'Tuntut', back: 'Kembali esok untuk Hari', ok: 'Ganjaran dituntut', later: 'Nanti'};
const mytDay = () => new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Kuala_Lumpur'});

// Side tile (left, above the aquarium): a calendar that glows with a red dot while
// today's reward is waiting, and shows a tick once it has been claimed.
let tile = null;
const CAL = '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="dlG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d6"/><stop offset="1" stop-color="#f1d58e"/></linearGradient></defs>'
  + '<rect x="6" y="10" width="36" height="32" rx="6" fill="url(#dlG)" stroke="#8a5a12" stroke-width="2.2"/>'
  + '<path d="M6 19h36v-3a6 6 0 0 0-6-6H12a6 6 0 0 0-6 6z" fill="#e8434b" stroke="#8a5a12" stroke-width="2.2"/>'
  + '<rect x="14" y="5" width="4.5" height="10" rx="2.2" fill="#3a2a10"/><rect x="29.5" y="5" width="4.5" height="10" rx="2.2" fill="#3a2a10"/>'
  + '<path class="dlTick" d="M15 30l6 6 12-12" fill="none" stroke="#14a37a" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function paint(r) {
  if (!tile || !r || r.error) return;
  tile.hidden = false;
  tile.classList.toggle('ready', !r.claimed);
  tile.classList.toggle('done', !!r.claimed);
  tile.setAttribute('aria-label', `${T.title} · ${T.day} ${r.day}`);
  tile.querySelector('em').textContent = `${T.day} ${r.day}`;
}
function makeTile(g) {
  const bar = document.querySelector('#hud .bottom');
  if (!bar || tile) return;
  tile = document.createElement('button');
  tile.type = 'button'; tile.className = 'dlTile'; tile.hidden = true;
  tile.innerHTML = `<i class="dlGlow"></i>${CAL}<span>${EN ? 'Daily' : 'Harian'}</span><em></em><b class="dlDot">!</b>`;
  tile.onclick = async () => {
    sfx.ui('open');
    let r; try { r = await g.social.daily(false); } catch (e) { r = {error: e.message}; }
    if (!r || r.error) return g.hud.toast(r?.error || 'Server unavailable.', 3000);
    g.daily = r; paint(r); openDaily(g.hud, r);
  };
  sideTiles().append(tile);
}

export function openDaily(hud, r) {
  const g = hud.game, S = g.social;
  paint(r);
  const n = r.rewards.length, next = r.claimed ? (r.day % n) + 1 : r.day;
  hud.openSheet(`
    <div class="raw dl">
    <h2>${icon('coin')} ${T.title}</h2>
    <p class="lead">${T.lead}</p>
    <div class="dl-days">${r.rewards.map((c, i) => {
      const d = i + 1, done = d < r.day || (r.claimed && d === r.day), now = !r.claimed && d === r.day;
      return `<div class="dl-day${done ? ' done' : ''}${now ? ' now' : ''}${d === n ? ' big' : ''}">
        <small>${T.day} ${d}</small>${icon('coin')}<b>${c.toLocaleString('en-US')}</b><em>${done ? T.got : now ? T.today : ''}</em></div>`;
    }).join('')}</div>
    <div class="btnrow">${r.claimed ? `<p class="lead">${T.back} ${next}.</p>`
      : `<button class="pbtn gold" id="dlClaim">${T.claim} ${r.rewards[r.day - 1].toLocaleString('en-US')} coin</button><button class="pbtn alt" id="dlLater">${T.later}</button>`}</div>
    </div>`, el => {
    const later = el.querySelector('#dlLater'); if (later) later.onclick = () => hud.closeSheet();
    const b = el.querySelector('#dlClaim'); if (!b) return;
    b.onclick = async () => {
      b.disabled = true;
      let x; try { x = await S.daily(true); } catch (e) { x = {error: e.message}; }
      if (!x || x.error) { b.disabled = false; return hud.toast(x?.error || 'Server unavailable.', 3000); }
      g.daily = x;
      if (x.gained > 0) { sfx.ui('sell'); hud.toast(`${T.ok} · +${x.gained} coin`, 2600); }
      g.reloadJettyBalance?.();
      openDaily(hud, x);
    };
  }, 'daily');
}

/** Shows the reward once a day when it is claimable and nothing else is on screen. */
export function startDaily(g) {
  const S = g.social;
  const quiet = () => !g.hud.sheetOpen && !document.querySelector('#hud .tutorial, dialog[open], #loading:not(.done)');
  const check = async () => {
    if (document.hidden) return;
    let r; try { r = await S.daily(false); } catch { return; }
    if (!r || r.error) return;
    g.daily = r; paint(r);
    if (r.claimed || readPrefs('daily_shown').day === mytDay() || !quiet()) return;
    writePrefs('daily_shown', {day: mytDay()});
    sfx.ui('open'); openDaily(g.hud, r);
  };
  makeTile(g);
  setTimeout(check, 1500); setInterval(check, 60000);
}
