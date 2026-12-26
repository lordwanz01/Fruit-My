// FRUIT MY · weekly boss fish at the jetty (owner request 2026-12-24).
// Friday 22:00 to Sunday 22:00, one health bar for the whole server, 5 tries each.
// The server (public.boss) replays every fight and decides damage, ranking and rewards;
// this file only shows them.
import { boss as api } from '../src/online/backend.js';
import { damageOf, names } from './catalog.js';
import { nameHtml } from '../src/ui/cosmetics.js';
import { readPrefs, writePrefs } from '../src/preferences.js';
import { sfx } from '../src/audio/sfx.js';
import { haptics } from '../src/haptics.js';

const DAYS = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const num = n => Number(n || 0).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
/** "Jumaat 10 malam", Malaysia time. */
export function whenText(ms) {
  const t = new Date(ms + 8 * 3600e3), h = t.getUTCHours(), part = h < 12 ? 'pagi' : h < 14 ? 'tengah hari' : h < 19 ? 'petang' : 'malam';
  return DAYS[t.getUTCDay()] + ' ' + (h % 12 || 12) + ' ' + part;
}
export function leftText(ms) {
  const m = Math.max(0, Math.ceil(ms / 60e3)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
  return d ? `${d} hari ${h} jam` : h ? `${h} jam ${m % 60} min` : `${m} min`;
}
const pic = item => `<img alt="" src="./v1/jeti/art/${item}.webp">`;

export function bossUi(ui) {
  const { g, d, $ } = ui;
  let b = null, clock = 0, busy = false, owner = false;
  const now = () => Date.now() + clock;
  const online = () => !!(g.online && g.social);
  const live = () => !!b?.open && b.endsAt > now();
  const take = r => { if (r && !r.error && 'maxTries' in r) { b = r; clock = r.now - Date.now(); if (r.coins != null) ui.setCoins(r.coins); } return r; };

  async function load() {
    if (!online()) return;
    take(await api('status')); tile();
    // Told once per boss, when the garden is quiet.
    if (live() && readPrefs('boss_seen').id !== b.endsAt && !document.querySelector('#hud .tutorial, dialog[open]')) {
      writePrefs('boss_seen', { id: b.endsAt });
      g.hud.toast('Bos Ikan sudah muncul di Jeti! Jom lawan bersama-sama.', 5000);
    }
  }
  // "BOS" ribbon on the garden's Mancing tile while tries are left or a reward waits.
  const tag = document.createElement('em'); tag.className = 'jBossTag'; tag.hidden = true; ui.trigger.append(tag);
  function tile() {
    const gift = b?.claim > 0, on = live() && b.tries < b.maxTries;
    tag.hidden = !(gift || on); tag.textContent = gift ? 'HADIAH' : 'BOS';
  }

  /** Strip on the jetty screen. Hidden until the server has the boss. */
  function banner() {
    if (!b || !b.enabled || !$('.jWorld')) return;
    const el = document.createElement('button'); el.type = 'button'; el.className = 'jBossBar' + (live() ? ' on' : '');
    const pct = b.hp ? Math.ceil(b.left * 100 / b.hp) : 100;
    el.innerHTML = `<span class="jBossPic">${pic(b.item)}</span><span class="jBossTxt"><b>${b.claim > 0 ? 'Tuntut hadiah bos!' : 'Bos Ikan'}</b>`
      + (live() ? `<i class="jHp"><u style="width:${pct}%"></u></i><small>${b.beaten ? 'Tewas! Masih boleh lawan' : pct + '% nyawa'} · ${b.maxTries - b.tries} cubaan</small>`
        : `<small>Muncul ${whenText(b.nextAt)}</small>`) + '</span>';
    el.onclick = () => open();
    ($('.jSide') || $('.jWorld')).append(el);
  }

  let timer = 0;
  async function open(note = '') {
    if (busy) return;
    sfx.ui?.('open');
    const id = draw(note);
    try { const r = take(await api('status')); if (r?.error) ui.note(r.error); else if (ui.session() === id) draw(note, true); } catch { ui.note('Bos Ikan tidak dapat dihubungi. Cuba lagi.'); }
  }
  function draw(note = '', keep = false) {
    const y = keep ? $('section')?.scrollTop || 0 : 0, on = live(), left = b.maxTries - (b.tries || 0), R = b.rewards;
    const shown = on || b.hp;  // the last boss stays on screen until the next one
    const pct = shown ? Math.ceil(b.left * 100 / b.hp) : 100;
    const html = `<h2>Bos Ikan Mingguan</h2>
      <div class="jBossHead${b.beaten ? ' beaten' : ''}${on ? ' on' : ''}">${pic(b.item)}<strong>${names[b.item]}</strong></div>`
      + (shown ? `<div class="jHp big"><u style="width:${pct}%"></u><span>${b.beaten ? 'TEWAS!' : num(b.left) + ' / ' + num(b.hp)}</span></div>` : '')
      + `<p class="jInfo jBossWhen"></p>${note ? `<p class="jBossNote">${note}</p>` : ''}`
      + (b.claim > 0 ? '<button id="jBossClaim" class="jBossGo gold">TUNTUT GANJARAN</button>' : '')
      + (on ? `<button id="jBossGo" class="jBossGo"${left > 0 ? '' : ' disabled'}>${left > 0 ? `LAWAN BOS · ${left} cubaan` : 'Cubaan sudah habis'}</button><p class="jInfo">Cubaan dikira sebaik bermula, jadi jangan keluar semasa melawan. Jika seri, tarikan terpantas menang.</p>` : '')
      + '<button id="jBossTry" class="jBossGo thin" hidden>Latihan owner (tidak disimpan)</button>'
      + (shown ? `<div class="jBossMe"><span><small>Kerosakan anda</small><b>${num(b.total)}</b></span><span><small>Terbaik</small><b>${b.best || 0}</b></span><span><small>Tempat</small><b>${b.rank ? '#' + b.rank : '-'}</b></span><span><small>Pemain</small><b>${num(b.players)}</b></span></div>`
        + (b.total > 0 && !b.rank ? '<p class="jInfo">Akaun ujian: tidak mengurangkan nyawa bos dan tiada dalam ranking.</p>' : '')
        + `<h3>${on ? '10 teratas' : 'Keputusan bos lepas'}</h3>` + (b.top?.length ? b.top.map(r => `<div class="jRank${r.me ? ' me' : ''}"><span>${r.pos}. ${nameHtml(esc(r.name), r.nameColor, 'span')}</span><b>${num(r.total)}</b></div>`).join('') : '<p class="jInfo">Belum ada serangan. Jadilah yang pertama!</p>') : '')
      + `<h3>Ganjaran</h3><div class="jBossPrize"><p><span>Menyertai</span><b>${num(R.join)}</b></p><p><span>Bos tewas (semua peserta)</span><b>+${num(R.win)}</b></p>
        <p><span>Tempat 1 dan gelaran Penakluk Bos</span><b>+${num(R.top[0])}</b></p><p><span>Tempat 2 dan 3</span><b>+${num(R.top[1])}</b></p><p><span>Tempat 4 hingga 10</span><b>+${num(R.top[3])}</b></p></div>
        <p class="jInfo">Ganjaran dituntut di sini selepas bos tamat.</p>`;
    const id = ui.panel(html); $('section').scrollTop = y;
    const tick = () => {
      const w = $('.jBossWhen'); if (!w) return;
      w.textContent = on ? `Tamat dalam ${leftText(b.endsAt - now())}` : `Muncul ${whenText(b.nextAt)} · lagi ${leftText(b.nextAt - now())}`;
    };
    tick(); clearInterval(timer);
    let n = 0;
    timer = setInterval(async () => {
      if (ui.session() !== id) return clearInterval(timer);
      tick();
      // Watch the health bar fall while the panel is open.
      if (++n % 3 || busy || document.hidden || !on) return;
      const was = JSON.stringify([b.left, b.top, b.open]), r = await api('status').catch(() => null);
      if (ui.session() === id && !busy && take(r) && !r.error && JSON.stringify([b.left, b.top, b.open]) !== was) draw(note, true);
    }, 5000);
    if ($('#jBossGo')) $('#jBossGo').onclick = () => attack(false);
    if ($('#jBossClaim')) $('#jBossClaim').onclick = claim;
    const practise = () => { const t = $('#jBossTry'); if (t) { t.hidden = false; t.onclick = () => attack(true); } };
    if (owner) practise();
    else (g.isAdmin ??= g.social.admin('whoami').then(r => !!r?.admin, () => false)).then(ok => { owner = ok; if (ok) practise(); });
    return id;
  }

  async function attack(practice) {
    if (busy) return; busy = true; clearInterval(timer);
    let r;
    try {
      r = practice ? { token: Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join(''), level: b.level, wait: 2500, item: b.item, gear: ui.gear() } : await api('start', { v: 2 });
    } catch { r = { error: 'Bos Ikan tidak dapat dihubungi. Cuba lagi.' }; }
    busy = false;
    if (r.error) { ui.note(r.error); return open(); }
    if (!practice) b.tries = r.tries;
    if (!d.open) return;
    const at = performance.now() + r.wait, id = ui.begin();
    $('.jWorld').classList.add('jBossOn');
    $('.jWorld').insertAdjacentHTML('afterbegin', `<div class="jBossBig">${pic(r.item)}</div>`);
    $('footer').innerHTML = '<output class="jReady"></output>';
    haptics.buzz([60, 60, 60, 60, 160]);
    const count = () => {
      if (ui.session() !== id) return;
      const ms = at - performance.now();
      if (ms <= 0) return ui.fight({ ...r, onEnd: (trace, f) => hit(r, trace, f, practice, id) });
      const txt = 'Bos menghampiri… ' + Math.ceil(ms / 1000), o = $('.jReady'); if (o && o.textContent !== txt) o.textContent = txt;
      setTimeout(count, 60);
    };
    count();
  }

  async function hit(r, trace, f, practice, id) {
    busy = true;
    $('footer').innerHTML = '<output>Mengira kerosakan…</output>';
    let res = { damage: damageOf(f) }, was = b.beaten;
    if (!practice) {
      // A dropped connection must not cost the try: the same fight is sent again.
      for (let i = 0; i < 3; i++) {
        try { res = await api('finish', { token: r.token, trace }); break; } catch { res = { error: 'Bos Ikan tidak dapat dihubungi.' }; await new Promise(ok => setTimeout(ok, 1500)); }
      }
      take(res); tile();
    }
    busy = false;
    if (ui.session() !== id) return;
    if (res.error) { ui.note(res.error); return open(); }
    const big = res.damage >= 100, fell = !practice && b.beaten && !was;
    $('.jWorld').classList.add('jBossHit');
    $('.jWorld').insertAdjacentHTML('beforeend', `<div class="jHit${big ? ' big' : ''}"><b>-${res.damage}</b><small>${fell ? 'BOS TEWAS!' : big ? 'SERANGAN SEMPURNA!' : f.end === 'snap' ? 'Tali putus' : 'Kerosakan'}</small></div>`);
    sfx.fishing(res.damage >= 50 ? 'catch' : 'surge', fell ? 6 : 4); haptics.buzz(fell ? [120, 60, 120, 60, 300] : [90, 40, 140]); ui.tierUp();
    setTimeout(() => { if (ui.session() === id) open(practice ? `Latihan: ${res.damage} kerosakan (tidak disimpan).` : fell ? `Bos tewas! Serangan anda: ${res.damage}.` : `Serangan anda: ${res.damage} kerosakan.`); }, 2200);
  }

  async function claim() {
    if (busy) return; busy = true; $('#jBossClaim').disabled = true;
    let r; try { r = await api('claim'); } catch { r = { error: 'Bos Ikan tidak dapat dihubungi. Cuba lagi.' }; }
    busy = false; take(r); tile();
    if (r.error) { ui.note(r.error); return open(); }
    sfx.ui('sell'); haptics.buzz([30, 30, 60]); g.reloadJettyBalance?.(); g.checkAchievements?.();
    const best = Math.min(...r.paid.map(x => x.rank || 999));
    draw(`Anda menerima ${num(r.gain)} coin${best < 999 ? ` · tempat #${best}` : ''}!`);
  }
  return { load, banner, open };
}
