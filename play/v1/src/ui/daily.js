// 7-day login reward (online mode). The server decides the day and pays once
// per Malaysian calendar day (public.daily_reward); this only shows it.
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

export function openDaily(hud, r) {
  const g = hud.game, S = g.social;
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
    g.daily = r;
    if (r.claimed || readPrefs('daily_shown').day === mytDay() || !quiet()) return;
    writePrefs('daily_shown', {day: mytDay()});
    sfx.ui('open'); openDaily(g.hud, r);
  };
  setTimeout(check, 3500); setInterval(check, 60000);
}
