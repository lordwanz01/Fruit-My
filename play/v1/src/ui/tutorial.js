import {readPrefs,writePrefs} from '../preferences.js';
import {lang} from '../i18n.js';
import {install, installed} from './install.js';
import {sfx} from '../audio/sfx.js';
import {firstEggFree} from '../config/gameConfig.js';
import {firsts} from './firsts.js';
import {openHelp} from './help.js';

// FRUIT MY · first-time tutorial (owner requests 2026-12-22 and 2026-12-25).
//
// Six short steps: plant, collect, roll, plant all, hatch a pet, ready. A pointing hand shows
// exactly which button to tap. Everything else on the screen is dimmed and takes no taps until
// the tutorial is finished. A step finishes only when the player really did it; online, every
// step is checked again by the server, which pays the approved reward once. Safety: if no target
// can be found for 12 s (an unexpected screen), taps are let through so a player is never stuck.
// Fishing and Gua Kristal have their own short guide the first time each one is opened
// (firstGuides below). There the hand only points: the player stays free to do anything.
const L = (ms, en) => (lang === 'en' ? en : ms);
export const STEPS = [
  ['plant', L('Tanam benih Pisang percuma anda.', 'Plant your free Pisang seed.')],
  ['grow', L('Kutip coin pertama anda.', 'Collect your first coin.')],
  ['collect', L('Kutip coin pertama anda.', 'Collect your first coin.')],
  ['roll', L('Roll benih baharu.', 'Roll a new seed.')],
  ['eggs', L('Tetaskan pet pertama anda.', 'Hatch your first pet.')],
  ['hatch', L('Tetaskan pet pertama anda.', 'Hatch your first pet.')],
];
const TOTAL = 6;
const prefKey = g => (g.online ? 'tutorial.' + (g.state.player.publicId || 'online') : 'tutorial');
const $ = s => document.querySelector(s);
const seen = el => {
  if (!el || !el.isConnected || el.hidden || el.disabled) return false;
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden';
};
const HAND = '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="tutHandG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ffe6b0"/></linearGradient></defs>'
  + '<path d="M26 6c3 0 5 2 5 5v17l2-1c2-1 5 0 6 2l1 1c2-1 5 0 6 2l1 1c2-1 5 0 6 3v12c0 9-6 16-15 16h-4c-6 0-10-3-13-8L13 41c-1-2 0-5 2-6s5-1 6 1l1 2V11c0-3 2-5 4-5z" fill="url(#tutHandG)" stroke="#5a3200" stroke-width="3" stroke-linejoin="round"/>'
  + '<path d="M31 30v8m9-7v7m8-5v6" stroke="#c98a2a" stroke-width="2.4" stroke-linecap="round"/></svg>';
export const HAND_SVG = HAND;

// ---------------------------------------------------------------- the pointing hand
// plan() says what to point at ({el, text, …}) or null (step aside); head(p) gives the small
// line, the title and the progress. soft: the hand points, but every tap still goes through.
function makeGuide({plan, head, soft = false, onTick}) {
  const root = document.createElement('div');
  root.className = 'tutGuide' + (soft ? ' soft' : '');
  root.innerHTML = '<i class="tutDim t"></i><i class="tutDim b"></i><i class="tutDim l"></i><i class="tutDim r"></i><i class="tutDim all"></i>'
    + '<i class="tutRing"></i><i class="tutHand">' + HAND + '</i>'
    + '<div class="tutCard" role="status"><i class="tutProg"></i><small></small><b></b><p></p><i class="tutBar" hidden><i></i></i><div class="tutBtns"></div></div>';
  document.body.append(root);
  const q = c => root.querySelector(c), card = q('.tutCard'), ring = q('.tutRing'), hand = q('.tutHand'), bar = q('.tutBar');
  const dims = {t: q('.t'), b: q('.b'), l: q('.l'), r: q('.r'), all: q('.all')};
  const show = (el, on) => el.classList.toggle('on', !!on);
  let last = '', lostSince = 0, cardText = '', stopped = false, halted = false;
  function paintCard(top, p) {
    const h = head(p), text = p.text || '';
    // The waiting bar moves by itself between two ticks.
    bar.hidden = !(p.left >= 0);
    if (!bar.hidden) bar.firstChild.style.transform = 'scaleX(' + Math.max(0, Math.min(1, 1 - p.left / p.of)).toFixed(3) + ')';
    const sig = [h.small, h.title, text, top, !!p.next].join('|');
    if (sig === cardText) return;
    cardText = sig;
    q('.tutCard small').textContent = h.small;
    q('.tutProg').style.transform = 'scaleX(' + Math.min(1, h.part) + ')';
    q('.tutCard b').textContent = h.title;
    q('.tutCard p').textContent = text;
    const btns = q('.tutBtns');
    btns.innerHTML = p.next ? '<button class="pbtn gold" data-next>' + L('Faham', 'Got it') + '</button>' : '';
    if (p.next) btns.firstChild.onclick = () => { sfx.ui?.('tab'); p.next(); };
    card.classList.toggle('low', !top);
  }
  /** A card in the middle of the screen, with its own buttons; the hand points at the first one. */
  function panel(small, title, text, buttons = []) {
    halted = true; root.hidden = false;
    if (root.parentNode !== document.body) document.body.append(root);
    Object.values(dims).forEach(d => show(d, false)); show(dims.all, buttons.length); show(ring, false); show(hand, false);
    card.classList.remove('low'); card.classList.add('mid'); bar.hidden = true;
    q('.tutCard small').textContent = small; q('.tutCard b').textContent = title; q('.tutCard p').textContent = text;
    q('.tutProg').style.transform = 'scaleX(1)';
    const btns = q('.tutBtns'); btns.innerHTML = '';
    buttons.forEach(([label, cls, attr, fn]) => { const b = document.createElement('button'); b.className = 'pbtn ' + cls; b.setAttribute(attr, ''); b.textContent = label; b.onclick = fn; btns.append(b); });
    if (buttons.length) requestAnimationFrame(() => place(btns.firstChild.getBoundingClientRect(), false));
  }
  function place(r, holdHint, under) {
    const o = root.getBoundingClientRect(), H = o.height;
    const x = r.left + r.width / 2 - o.left, y = r.top + r.height / 2 - o.top;
    const below = under || y < H * 0.55;                 // hand under the target, pointing up; else above, pointing down
    hand.style.left = x + 'px';
    hand.style.top = (below ? r.bottom - o.top - 6 : r.top - o.top + 6) + 'px';
    hand.classList.toggle('down', !below);
    hand.classList.toggle('hold', !!holdHint);
    show(hand, true);
  }
  function tick() {
    if (stopped || halted) return;
    const host = $('dialog.helpDlg[open]') || $('dialog.jetty[open]') || $('dialog.cave[open]') || $('dialog.jLoad[open]') || document.body;
    if (root.parentNode !== host && !host.matches('.helpDlg')) host.append(root);
    const p = host.matches('.helpDlg') ? null : plan();
    if (stopped || halted) return;
    root.hidden = !p;
    onTick?.();
    if (!p) return;
    // A soft guide blocks taps only while an early tap would spoil things (waiting for a bite).
    if (soft) root.classList.toggle('soft', !p.block);
    const el = p.el && seen(p.el) ? p.el : null;
    const o = root.getBoundingClientRect();
    if (!el) {
      lostSince ||= performance.now();
      const stuck = performance.now() - lostSince > 12000;
      const key = 'none|' + p.title + p.text + '|' + stuck;
      if (key === last) return;
      last = key;
      show(hand, false); show(ring, false);
      ['t', 'b', 'l', 'r'].forEach(k => show(dims[k], false));
      show(dims.all, true);
      dims.all.classList.toggle('pass', stuck);
      paintCard(true, p);
      return;
    }
    lostSince = 0;
    const r0 = el.getBoundingClientRect(), r1 = p.also && seen(p.also) ? p.also.getBoundingClientRect() : r0;
    const r = {left: Math.min(r0.left, r1.left), top: Math.min(r0.top, r1.top), right: Math.max(r0.right, r1.right), bottom: Math.max(r0.bottom, r1.bottom)};
    const pad = 6;
    const L1 = r.left - o.left - pad, T1 = r.top - o.top - pad, R1 = r.right - o.left + pad, B1 = r.bottom - o.top + pad;
    const key = [L1, T1, R1, B1, p.title, p.text, p.wait, p.left].map(v => typeof v === 'number' ? Math.round(v) : v).join();
    if (key === last) return;
    last = key;
    show(dims.all, false);
    Object.assign(dims.t.style, {left: 0, top: 0, width: '100%', height: Math.max(0, T1) + 'px'});
    Object.assign(dims.b.style, {left: 0, top: B1 + 'px', width: '100%', bottom: 0, height: 'auto'});
    Object.assign(dims.l.style, {left: 0, top: Math.max(0, T1) + 'px', width: Math.max(0, L1) + 'px', height: (B1 - Math.max(0, T1)) + 'px'});
    Object.assign(dims.r.style, {left: R1 + 'px', top: Math.max(0, T1) + 'px', right: 0, width: 'auto', height: (B1 - Math.max(0, T1)) + 'px'});
    ['t', 'b', 'l', 'r'].forEach(k => show(dims[k], true));
    Object.assign(ring.style, {left: L1 + 'px', top: T1 + 'px', width: (R1 - L1) + 'px', height: (B1 - T1) + 'px'});
    show(ring, true);
    ring.classList.toggle('wait', !!p.wait);
    if (p.wait) show(hand, false); else place(r0, p.hold, p.under);
    paintCard((r.top + r.bottom) / 2 - o.top > o.height * 0.42, p);
  }
  const timer = setInterval(tick, 250);
  const soon = () => { setTimeout(tick, 60); setTimeout(tick, 400); };
  addEventListener('resize', tick);
  addEventListener('pointerup', soon, true);
  return {tick, panel, stop() {
    stopped = true;
    clearInterval(timer); removeEventListener('resize', tick); removeEventListener('pointerup', soon, true);
    root.remove();
  }};
}

export function tutorial(g) {
  const s = g.state, KEY = prefKey(g), saved = readPrefs(KEY);
  const fresh = s.rolls === 0 && s.coins === 0 && !s.pals.length;
  const done = new Set(g.online ? s.tutorial || [] : saved.done || []);
  if (!g.online && !saved.done && !fresh) return;           // existing local garden: no tutorial
  if (!g.online && done.has('eggs')) { done.add('hatch'); } // finished the old local tutorial
  if (saved.hidden || readPrefs('tutorial_off').on) return; // skipped under the old tutorial; browser tests of other features
  if (!g.online && saved.end) return;
  if (STEPS.every(([k]) => done.has(k)) && (!saved.started || saved.end)) return;
  writePrefs(KEY, {...readPrefs(KEY), started: true});
  g.view?.reset();  // the pointing hand expects the garden in its normal place

  // A marker in the HUD keeps the daily reward and install offers quiet meanwhile.
  const marker = document.createElement('i');
  marker.className = 'tutorial'; marker.hidden = true;
  document.getElementById('hud').append(marker);

  let phase = 'steps';                 // steps → close (back to the garden) → ready → end
  let moreDone = !!saved.more;         // planting the rolled seed; kept on this device only
  const current = () => STEPS.find(([k]) => !done.has(k))?.[0];
  let busy = Promise.resolve(), sending = 0, hatchedAt = -9999;
  function finish(k) {
    if (current() !== k) return;
    done.add(k); sfx.ui?.('sell');
    if (!g.online) {
      writePrefs(KEY, {...readPrefs(KEY), done: [...done]});
      if (k === 'eggs') g.act('tutorialReward').then(d => reward(d?.gain));
    } else {
      // The server re-checks the step; if it disagrees, the step is shown again.
      busy = busy.then(() => record(k)).catch(() => {});
    }
    setTimeout(() => guide.tick());
  }
  function reward(coins) {
    if (coins > 0) g.hud.toast(L('Ganjaran tutorial +', 'Tutorial reward +') + coins + L(' coin', ' coins'), 1800);
  }
  async function send(k) {
    const d = await g.account.tutorial(k);
    if (d?.code === 'not_done') done.delete(k);
    else if (d?.reward > 0) { reward(d.reward); await g.act('load'); }
    return d;
  }
  // 'order' = the server never got an earlier step (weak signal). Send those again first,
  // otherwise the player would be asked for the same step for ever.
  async function record(k) {
    if ((await send(k))?.code !== 'order') return;
    for (const [x] of STEPS) {
      if (x === k) break;
      const d = await send(x);
      if (d?.error) { done.delete(x); done.delete(k); return; }
    }
    if ((await send(k))?.error) done.delete(k);
  }

  // Successful actions move the tutorial forward.
  // While one is on its way (weak signal) the card says so, instead of asking for the same tap again.
  const act = g.act;
  g.act = async (type, args) => {
    if (phase === 'end') return act(type, args);
    const slow = /^(plant|plantAll|collect)$/.test(type);
    if (slow) sending = performance.now();
    let d;
    try { d = await act(type, args); } finally { if (slow) sending = 0; }
    if (d && !d.error) {
      if (type === 'plant') finish('plant');
      if (type === 'plantAll' || (type === 'plant' && current() === 'eggs')) gardenFull();
      if (type === 'collect') { finish('grow'); finish('collect'); }
      if (type === 'roll' && d.roll) finish('roll');
      if (type === 'hatch' && d.hatched) { hatchedAt = performance.now(); finish('hatch'); }
    }
    return d;
  };
  function gardenFull() { moreDone = true; writePrefs(KEY, {...readPrefs(KEY), more: true}); setTimeout(() => guide.tick()); }
  const kennel = g.hud.kennel.bind(g.hud);
  g.hud.kennel = (...a) => { const r = kennel(...a); finish('eggs'); return r; };

  // ------------------------------------------------------------------ what to point at
  const sheetOpen = () => g.hud.sheetOpen;
  const closeSheet = text => ({el: $('#sheetClose'), text: text || L('Tutup panel ini untuk teruskan.', 'Close this panel to continue.')});
  const plotBtn = i => document.querySelectorAll('.terrace .plotBtn')[i];
  const plotIndex = pred => g.state.plots.findIndex(p => p.unlocked && pred(g.statusOf(p), p));
  function plan() {
    if ($('.fruitCinema') || g.roll?.stage?.cinematicPlaying || $('#loading:not(.done)')) return null;   // let cinematics play
    if (sending && performance.now() - sending > 200) return {title: L('Sekejap…', 'One moment…'), text: L('Sedang menyimpan.', 'Saving.')};
    const k = current();
    if (!k) {
      phase = 'close';
      if (performance.now() - hatchedAt < 2600) return null;   // enjoy the new pet first
      if (sheetOpen()) return closeSheet(L('Pet anda kini ikut anda di kebun dan bonusnya sudah aktif. Tutup panel ini.', 'Your pet now follows you in the garden and its bonus is on. Close this panel.'));
      return ready();
    }
    if (g.roll?.state === 'expanded' && k !== 'roll') return {el: $('#rpClose'), title: L('Benih baharu!', 'A new seed!'), text: L('Benih ini milik anda! Tutup panel ini, kemudian kita tanam.', 'This seed is yours! Close this panel, then we plant it.')};
    if (k === 'plant') {
      if (sheetOpen() && g.hud.sheetKey === 'plot') {
        const seed = $('#plotCard .seed:not(:disabled)');
        if (seed) return {el: seed, text: L('Ini benih Pisang anda. Tekan untuk menanamnya.', 'This is your Pisang seed. Tap to plant it.')};
      }
      if (sheetOpen()) return closeSheet();
      return {el: plotBtn(plotIndex(st => st.state === 'empty')), text: L('Selamat datang! Anda ada 1 benih percuma. Tekan petak kosong ini.', 'Welcome! You have 1 free seed. Tap this empty plot.')};
    }
    if (k === 'grow' || k === 'collect') {
      if (sheetOpen()) return closeSheet();
      const i = plotIndex(st => st.state === 'growing' || st.state === 'mature');
      const st = i >= 0 && g.statusOf(g.state.plots[i]);
      if (st && st.state === 'growing') {
        const n = Math.ceil(st.remainingSec);
        return {el: plotBtn(i), wait: true, left: st.remainingSec, of: st.duration / 1000, title: L('Buah masak dalam ' + n + ' saat', 'Ripe in ' + n + ' s'),
          text: L('Tunggu sekejap, benih sedang tumbuh.', 'One moment, your seed is growing.')};
      }
      if (st && st.state === 'mature') {
        if (k === 'grow') finish('grow');
        if (st.pending < 1) {
          const left = g.nextCoin(g.state.plots[i]), n = Math.ceil(left);
          return {el: plotBtn(i), wait: true, left, of: 10, title: L('Coin masuk dalam ' + n + ' saat', 'Coin in ' + n + ' s'), text: L('Buah sudah masak dan sedang beri coin.', 'Your fruit is ripe and is making coins.')};
        }
        return {el: $('#btnCollect'), text: L('Buah masak dan coin sudah masuk! Buah terus beri coin, walaupun game ditutup. Tekan Kutip Semua.', 'Your fruit is ripe and a coin is here! It keeps making coins, even while the game is closed. Tap Collect All.')};
      }
      return {text: '', pass: true};
    }
    if (k === 'roll') {
      if (sheetOpen()) return closeSheet();
      const rp = $('#rpRoll');
      return {el: seen(rp) ? rp : $('#btnRoll'), text: L('Tekan ROLL untuk dapat benih baharu. Sentiasa PERCUMA, seberapa banyak yang anda mahu!', 'Tap ROLL for a new seed. Always FREE, as many as you like!')};
    }
    if (k === 'eggs' && !moreDone) {   // the rolled seed goes straight into an empty plot: the heart of the game
      const empty = g.state.plots.some(p => p.unlocked && !p.fruit), have = [...g.state.seeds.values()].some(x => x.count > 0 && !x.locked);
      if (!empty || !have) { moreDone = true; return plan(); }
      if (sheetOpen()) return closeSheet();
      return {el: $('.gPlantAll'), more: true, title: L('Tanam semua benih anda.', 'Plant all your seeds.'),
        text: L('Lebih banyak buah = lebih banyak coin. Tekan Tanam semua untuk isi petak kosong.', 'More fruit = more coins. Tap Plant all to fill the empty plots.')};
    }
    // eggs, hatch
    if (sheetOpen() && g.hud.sheetKey === 'pets') {
      const h = $('#sheetBody [data-hatch]'), free = firstEggFree(g.state);
      if (h && (free || g.state.coins >= 5000)) return {el: h, text: free ? L('Telur pertama anda PERCUMA! Tekan untuk menetas.', 'Your first egg is FREE! Tap to hatch it.') : L('Tekan untuk tetaskan pet pertama anda (5,000 coin).', 'Tap to hatch your first pet (5,000 coins).')};
      if (h) return {text: L('Anda perlukan 5,000 coin untuk menetas telur. Kutip coin dari kebun dahulu.', 'You need 5,000 coins to hatch an egg. Collect coins from your garden first.'), pass: true};
      const tab = $('#sheetBody [data-egg="nature"]');
      if (tab) return {el: tab, text: L('Pilih telur Nature.', 'Choose the Nature egg.')};
    }
    if (sheetOpen()) return closeSheet();
    return {el: $('.medal[data-panel="pets"]'), text: L('Pet membantu kebun anda, contohnya beri lebih banyak coin. Tekan Pet.', 'Pets help your garden, for example with extra coins. Tap Pets.')};
  }
  function head(p) {
    const k = current(), n = p.more || (k === 'eggs' && !moreDone) ? 4 : {plant: 1, grow: 2, collect: 2, roll: 3}[k] || 5;
    return {small: 'Tutorial ' + n + '/' + TOTAL, part: n / TOTAL, title: p.title || (k ? STEPS.find(x => x[0] === k)[1] : L('Tahniah! Pet pertama anda!', 'Your first pet!'))};
  }

  // The last card: the game is ready. Installing the app may be skipped.
  function ready() {
    phase = 'ready';
    if (installed()) { end(); return null; }
    guide.panel('Tutorial 6/6 · ' + L('boleh dilangkau', 'optional'), L('Kebun anda sudah sedia!', 'Your garden is ready!'),
      L('Ikut kad Matlamat di kebun untuk tahu apa perlu dibuat seterusnya. Pasang FRUIT MY di telefon supaya senang dibuka.', 'Follow the Goal card in your garden to see what to do next. Install FRUIT MY on your phone to open it easily.'),
      [[L('Pasang aplikasi', 'Install app'), 'gold', 'data-i', async () => { await install(g.hud); end(); }], [L('Langkau', 'Skip'), 'alt', 'data-s', end]]);
    return null;
  }
  function end() {
    phase = 'end';
    writePrefs(KEY, {...readPrefs(KEY), end: true});
    guide.panel(L('Tutorial selesai', 'Tutorial complete'), L('Selamat bermain!', 'Have fun!'), L('Ikut kad Matlamat di kebun.', 'Follow the Goal card in your garden.'));
    sfx.ui?.('sell');
    setTimeout(() => { guide.stop(); marker.remove(); delete document.body.dataset.tut; }, 2500);
  }
  const guide = makeGuide({plan, head, onTick: () => { document.body.dataset.tut = phase === 'steps' && current() === 'eggs' && !moreDone ? 'more' : phase; }});
  guide.tick();
}

// ---------------------------------------------------------------- the first visit to a place
// Mancing and Gua get a short pointing guide, Gerai its help card, the first time they are opened
// by a player who has not done them yet. Nothing is blocked and nothing is given.
export function firstGuides(g) {
  if (readPrefs('tutorial_off').on) return;
  let running = false;
  document.addEventListener('click', e => {
    const k = e.target.closest?.('.jEnter') ? 'fish' : e.target.closest?.('#fmCave') ? 'cave' : e.target.closest?.('#fmStall') ? 'stall' : '';
    if (!k || running || $('#hud .tutorial')) return;
    running = true;
    open(k).catch(() => {}).finally(() => { running = false; });
  }, true);
  const PLACE = {fish: 'dialog.jetty[open] .jWorld', cave: 'dialog.cave[open] .cvStage', stall: 'dialog.stall[open] .stStage'};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function open(k) {
    const f = await firsts(g);
    if (f[k]) return;
    for (let i = 0; !$(PLACE[k]); i++) { if (i > 60) return; await wait(250); }
    if (k === 'stall') { if (!readPrefs('help_seen').stall) { writePrefs('help_seen', {...readPrefs('help_seen'), stall: true}); await wait(700); if ($(PLACE.stall)) openHelp('stall'); } return; }
    await new Promise(stop => run(k, stop));
  }
  function run(k, stop) {
    let got = false, heldAt = 0;
    const finished = () => { guide.stop(); document.removeEventListener('fm:catch', caught); stop(); };
    const mark = () => { if (got) return; got = true; sfx.ui?.('sell'); firsts.done(g, k); };
    const caught = () => mark();
    if (k === 'fish') document.addEventListener('fm:catch', caught);
    const plan = () => {
      const d = $(k === 'fish' ? 'dialog.jetty[open]' : 'dialog.cave[open]');
      if (!d) { if (!$('dialog.jLoad[open]')) finished(); return null; }
      return k === 'fish' ? fishing(d) : cave(d);
    };
    function fishing(d) {
      if (d.querySelector('.jReveal, .seaWorld')) return null;
      if (got) return {el: d.querySelector('#jSell'), title: L('Ikan pertama anda!', 'Your first fish!'), text: L('Ikan masuk ke Beg Ikan. Tekan Jual untuk tukar ikan jadi coin.', 'Fish go into your Fish Bag. Tap Sell to turn them into coins.'), next: finished};
      const pull = d.querySelector('#jPull'), strike = d.querySelector('#jStrike'), cast = d.querySelector('#jCast');
      if (pull) return {el: pull, hold: true, n: 3, title: L('Tarik ikan!', 'Pull it in!'), text: L('Tahan TARIK = ke kanan. Lepas = ke kiri. Kekalkan pelampung dalam zon ikan sampai meter penuh!', 'Hold PULL = right. Let go = left. Keep the float in the fish zone until the meter is full!')};
      if (strike?.classList.contains('jNow')) return {el: strike, n: 2, title: L('Ikan makan!', 'A bite!'), text: L('Tekan SENTAP sekarang!', 'Tap STRIKE now!')};
      if (strike) return {wait: true, block: true, n: 2, title: L('Tunggu ikan makan umpan.', 'Wait for a bite.'), text: L('Jangan tekan dahulu!', 'Do not tap yet!')};
      if (cast) return {el: cast, hold: true, n: 1, title: L('Baling umpan.', 'Cast your line.'), text: L('Tekan dan TAHAN butang BALING, kemudian lepas.', 'Press and HOLD CAST, then let go.')};
      return null;
    }
    function cave(d) {
      const at = c => d.querySelector(c), st = at('.cvStage')?.classList;
      if (!st || !at('section').hidden) return null;
      // Let a rare find play. Its last frame stays on the screen: go on a moment after that.
      if (!st.contains('cvHeld')) heldAt = 0; else heldAt ||= performance.now();
      if (st.contains('cvSoon') || (st.contains('cvCinema') && !(heldAt && performance.now() - heldAt > 2500))) return null;
      if (st.contains('found')) mark();
      if (got) return {el: at('#cvBag'), title: L('Hadiah pertama anda!', 'Your first find!'), text: L('Jual kristal dalam Koleksi untuk dapat coin. 30 batu baharu setiap hari.', 'Sell crystals in Collection for coins. 30 new rocks every day.'), next: finished};
      const hit = at('#cvHit'), bar = at('.cvBar'), n = d.querySelectorAll('.cvDots .ok, .cvDots .no').length;
      if (at('small.warn') || st.contains('idle') || !hit.textContent) return null;
      return {el: hit, also: seen(bar) ? bar : null, under: true, n: Math.min(3, n + 1), title: L('Pecahkan batu.', 'Break the rock.'), text: L('Tekan KETUK! apabila garisan putih masuk ke zon emas. Tepat 3 kali = kristal berganda!', 'Tap HIT! when the white line is inside the gold zone. 3 good hits = double crystals!')};
    }
    const head = p => ({small: L('Panduan', 'Guide') + ' ' + (k === 'fish' ? L('Mancing', 'Fishing') : 'Gua') + (p.n ? ' ' + p.n + '/3' : ''), part: (p.n || 3) / 3, title: p.title});
    const guide = makeGuide({plan, head, soft: true});
    guide.tick();
  }
}

// New gardens choose a male or female farmer once, before the tutorial.
// Only the gender is chosen here (the approved artwork has two farmers);
// it can be changed later by tapping the farmer in the garden.
export function chooseFarmer(g) {
  const s = g.state, KEY = prefKey(g), saved = readPrefs(KEY);
  const fresh = s.rolls === 0 && s.coins === 0 && !s.pals.length && !(s.tutorial || []).length
    && (!g.online || /^Farmer\d+$/.test(s.player.username));
  if (!fresh || saved.farmer || saved.hidden || saved.done) return Promise.resolve();
  return new Promise(resolve => {
    const h = g.hud, close = h.closeSheet.bind(h);
    let pick = s.character.gender || 'male';
    const finish = () => { h.closeSheet = close; writePrefs(KEY, {...readPrefs(KEY), farmer: true}); resolve(); };
    h.closeSheet = () => { close(); finish(); };
    const card = (k, i) => `<button class="farmerPick" data-g="${k}" aria-pressed="${pick === k}"><img alt="" src="./v1/assets/art/hero${i}.webp"><b>${k === 'male' ? 'Male farmer' : 'Female farmer'}</b></button>`;
    h.openSheet(`<h2>Choose your farmer</h2>
      <div class="farmerPicks">${card('male', 0)}${card('female', 1)}</div>
      <p class="note">You can change this later by tapping your farmer in the garden.</p>
      <div class="btnrow"><button class="pbtn gold" id="farmerGo">Start farming</button></div>`, el => {
      const btns = el.querySelectorAll('[data-g]');
      btns.forEach(b => b.onclick = () => { pick = b.dataset.g; btns.forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
      el.querySelector('#farmerGo').onclick = async e => {
        e.currentTarget.disabled = true;
        if (pick !== s.character.gender && await g.act('gender', {value: pick})) { g.drawFarmer(); g.hud.setAvatar(g.icons.portrait()); }
        h.closeSheet();
      };
    }, 'farmer');
  });
}
