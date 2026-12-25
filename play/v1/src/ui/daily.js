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
// Daily garden missions (owner request 2026-12-23): counted and paid by the server.
const MISSION = EN
  ? {collect: 'Collect garden coins', roll: 'Roll seeds', plant: 'Plant seeds', water: 'Water plants', visitor: 'Check the garden', hatch: 'Hatch an egg', rare: 'Roll a Rare seed or better'}
  : {collect: 'Kutip coin kebun', roll: 'Roll benih', plant: 'Tanam benih', water: 'Siram pokok', visitor: 'Semak kebun', hatch: 'Tetas telur', rare: 'Roll benih Rare atau lebih tinggi'};
const missionsOf = g => g.state?.garden?.missions;
const missionReady = m => !!m && (m.list.some(x => !x.claimed && x.progress >= x.goal) || (!m.bonusClaimed && m.list.every(x => x.claimed)));
let lastDaily = null, gameRef = null;
function paint(r) {
  r ||= lastDaily;
  if (!tile || !r || r.error) return;
  lastDaily = r;
  tile.hidden = false;
  tile.classList.toggle('ready', !r.claimed || missionReady(missionsOf(gameRef)));
  tile.classList.toggle('done', !!r.claimed);
  tile.setAttribute('aria-label', `${T.title} · ${T.day} ${r.day}`);
  tile.querySelector('em').textContent = `${T.day} ${r.day}`;
}
function makeTile(g) {
  gameRef = g;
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
    ${missionsHtml(missionsOf(g))}
    </div>`, el => {
    el.querySelectorAll('[data-gm]').forEach(btn => btn.onclick = async () => {
      btn.disabled = true;
      const d = await g.act('missionClaim', {slot: +btn.dataset.gm});
      if (d?.missionPaid) { sfx.ui('sell'); hud.toast(`${EN ? 'Mission reward' : 'Ganjaran misi'} · +${d.missionPaid.toLocaleString('en-US')} coin`, 2600); }
      openDaily(hud, lastDaily || r);
    });
    // "Check the garden" replaces the visiting animals (owner request 2026-12-25): the same
    // server action, ready again every 4 to 8 minutes.
    const look = el.querySelector('[data-check]');
    if (look) {
      const paintLook = () => {
        const gd = g.state.garden, sec = Math.ceil((gd.visitorAt - Date.now() - (g.clock || 0)) / 1000);
        look.disabled = sec > 0 || !gd.visitorLeft;
        look.textContent = sec > 0 && gd.visitorLeft ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : EN ? 'Check' : 'Semak';
      };
      paintLook();
      const timer = setInterval(() => look.isConnected ? paintLook() : clearInterval(timer), 1000);
      look.onclick = async () => {
        clearInterval(timer); look.disabled = true;
        const v = (await g.act('visitor'))?.visitor;
        if (v?.coins) { sfx.ui('sell'); hud.toast(`${EN ? 'Garden checked' : 'Kebun disemak'} · +${v.coins.toLocaleString('en-US')} coin`, 2600); }
        else if (v?.seed) { sfx.ui('saved'); hud.toast(EN ? 'Garden checked · you found 1 seed' : 'Kebun disemak · anda jumpa 1 benih', 2600); }
        openDaily(hud, lastDaily || r);
      };
    }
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

function missionsHtml(m) {
  if (!m) return '';
  const all = m.list.every(x => x.claimed);
  return `<h3 class="gm-h">${EN ? 'Daily garden missions' : 'Misi Harian Kebun'}</h3>
    <p class="lead">${EN ? 'New missions every day at midnight (Malaysia time).' : 'Misi baharu setiap hari pada tengah malam (waktu Malaysia).'}</p>
    <div class="gm-list">${m.list.map((x, i) => {
      const done = x.progress >= x.goal;
      return `<div class="gm-row${x.claimed ? ' taken' : done ? ' ready' : ''}">
        <div><b>${MISSION[x.id] || x.id}</b><small>${x.progress} / ${x.goal} · ${x.reward.toLocaleString('en-US')} coin</small>
        <i><em style="width:${Math.round(x.progress / x.goal * 100)}%"></em></i></div>
        ${x.claimed ? `<span>${T.got}</span>` : x.id === 'visitor' && !done ? '<button class="pbtn gold" data-check></button>' : `<button class="pbtn gold" data-gm="${i}" ${done ? '' : 'disabled'}>${T.claim}</button>`}</div>`;
    }).join('')}
    <div class="gm-row bonus${m.bonusClaimed ? ' taken' : all ? ' ready' : ''}"><div><b>${EN ? 'Bonus: finish all three' : 'Bonus: siapkan ketiga-tiga misi'}</b><small>${m.bonus.toLocaleString('en-US')} coin</small></div>
      ${m.bonusClaimed ? `<span>${T.got}</span>` : `<button class="pbtn gold" data-gm="3" ${all ? '' : 'disabled'}>${T.claim}</button>`}</div></div>`;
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
  setInterval(() => paint(), 2000);  // the red dot also follows the garden missions
}
