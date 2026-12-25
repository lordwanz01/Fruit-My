// Gua Kristal: hit a rock three times, each time while the marker is inside the bright zone.
// Three good hits double the crystals. 30 rocks a day.
// Online the server (public.cave) picks the zones, works out from the hit times which hits
// were good, draws the find and keeps crystals, seeds, pets and coins. This file shows it.
import {playReveal, primeFilm, warmFilm, dropFilm} from './caveReveal.js';
import {lang, t} from './i18n.js';
import {sfx} from './audio/sfx.js';
import {haptics} from './haptics.js';
import * as finders from './ui/finders.js';
import {helpButton} from './ui/help.js';

const L = (ms, en) => lang === 'en' ? en : ms;
const art = n => './v1/assets/' + n + '.webp';
const num = v => Number(v).toLocaleString('en-US');
// Item order of cfg_game 'cave' on the server. The first five are crystals (sold for coins);
// `fruit` / `pet` are the ids of the real seed or pet the player receives.
const ITEMS = [
  ['kristal-common', L('Kuarza', 'Quartz'), 'common'], ['kristal-uncommon', L('Jed', 'Jade'), 'uncommon'],
  ['kristal-rare', L('Nilam', 'Sapphire'), 'rare'], ['kristal-epic', L('Kecubung', 'Amethyst'), 'epic'],
  ['kristal-legendary', L('Mahkota Emas', 'Golden Crown'), 'legendary'],
  ['buah-legendary', 'Amber Cempedak', 'legendary', 'fruit:gua-amber-cempedak'], ['buah-mythic', 'Ruby Rambutan', 'mythic', 'fruit:gua-ruby-rambutan'],
  ['buah-secret', 'Onyx Manggis', 'secret', 'fruit:gua-onyx-manggis'], ['pet-legendary', 'Crystal Pangolin', 'legendary', 'pet:crystal-pangolin'],
  ['pet-mythic', 'Ruby Bat', 'mythic', 'pet:ruby-bat'], ['pet-secret', 'Eclipse Tapir', 'secret', 'pet:eclipse-tapir'],
].map(([img, name, rarity, key]) => ({img, name, rarity, key}));
const ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'secret'];
const HIT_MS = 420, SHOW_MS = 700;  // between hits; a find stays up at least this long
const uuid = () => crypto.randomUUID?.() || ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const wait = ms => new Promise(r => setTimeout(r, ms));
// Marker place (0-100) after ms: 0 -> 100 -> 0 once per period. Same rule as the server.
const place = (ms, period) => { const x = ms % period / period; return x < .5 ? 200 * x : 200 * (1 - x); };

// Guest playtest on this device: the same rules without a server; practice only, nothing is paid.
function practice() {
  const s = {left: 30, daily: 30, counts: Array(11).fill(0), stock: Array(5).fill(0), prices: [20, 40, 100, 300, 1500],
    odds: [43500, 27000, 16200, 8530, 4300, 200, 30, 5, 200, 30, 5]};
  const next = () => { s.rock = {id: uuid(), zones: [0, 0, 0].map(() => 20 + Math.floor(Math.random() * 61)), window: 10, periods: [1700, 1450, 1200]}; };
  return async (action, a) => {
    if (!s.rock) next();
    let extra = {};
    if (action === 'finish') {
      const good = a.hits.map((ms, i) => Math.abs(place(ms, s.rock.periods[i]) - s.rock.zones[i]) <= s.rock.window);
      let roll = Math.random() * 1e5, item = s.odds.findIndex(o => (roll -= o) < 0); if (item < 0) item = 0;
      const qty = item < 5 && good.every(Boolean) ? 2 : 1;
      s.counts[item] += qty; if (item < 5) s.stock[item] += qty;
      s.left = s.left > 1 ? s.left - 1 : 30; next(); extra = {find: {item, qty, good}};
    }
    return structuredClone({...s, ...extra});
  };
}

export function start(g) {
  const bar = document.querySelector('#hud .bottom');
  if (!bar || bar.querySelector('.caveEnter')) return;
  // A floating tile opposite Mancing: the six dock tiles keep their places.
  const tile = document.createElement('button');
  tile.id = 'fmCave'; tile.className = 'caveEnter raw'; tile.type = 'button';
  tile.innerHTML = `<img alt="" src="${art('gua-pintu')}"><span>${L('Gua', 'Cave')}</span>`;
  tile.setAttribute('aria-label', 'Gua Kristal');
  bar.append(tile);
  const d = document.createElement('dialog'); d.className = 'cave raw'; document.body.append(d);
  const $ = s => d.querySelector(s);

  // phase: 'load' (reading), 'down' (no answer), 'hit', 'wait' (server draws), 'found', 'done' (none left today)
  let admin = false, s = null, phase = 'load', shown = 0, times = [], good = [], from = 0, last = 0, visit = 0, frame = 0, pending = null, local = null;
  // Owner trial: a pretend rock that ends in the chosen find. Never sent to the server.
  let trial = null, direct = false;
  const stone = () => trial?.rock || s.rock;
  const api = async (action, args = {}) => g.online ? (await import('./online/backend.js')).cave(action, args) : (local ||= practice())(action, args);

  function build() {
    if (d.firstChild) return;
    d.innerHTML = `<div class="cvStage"><div class="cvScene" aria-hidden="true"><i class="cvBack"></i><i class="cvNear"></i><i class="cvBeyond"></i></div><header><button type="button" id="cvBack" aria-label="${L('Kembali ke kebun', 'Back to the garden')}">←</button><h2>Gua Kristal ${helpButton('cave')}</h2><button type="button" id="cvBag">${L('Koleksi', 'Collection')}</button></header>
      <div class="cvLeft"></div>
      <button type="button" id="cvRock" aria-label="${L('Ketuk batu', 'Hit the rock')}"><i class="cvGlow"></i><img class="cvStone" alt=""><img class="cvPick" alt="" src="${art('cangkul')}"></button>
      <footer><output aria-live="polite"></output><div class="cvBar"><i class="cvZone"></i><i class="cvMark"></i></div><div class="cvDots"><i></i><i></i><i></i></div>
      <button type="button" id="cvHit"></button><small></small></footer>
      <section hidden></section></div>`;
    $('#cvBack').onclick = () => d.close();
    // pointerdown, not click: the hit counts when the finger lands.
    for (const b of [$('#cvRock'), $('#cvHit')]) {
      b.onpointerdown = e => { if (e.button) return; e.preventDefault(); tap(e.timeStamp); };
      b.onclick = e => { if (!e.detail) tap(); };  // keyboard and screen readers
    }
    $('#cvBag').onclick = () => { sfx.ui('open'); if ($('section').hidden) bag(); else shut(); };
  }
  const say = (text, warn) => { const x = $('small'); x.textContent = text; x.classList.toggle('warn', !!warn); };
  const out = html => { $('output').innerHTML = html; };
  function left() {
    $('.cvLeft').textContent = !s ? '' : L(`Batu hari ini: ${s.left} / ${s.daily}`, `Rocks today: ${s.left} / ${s.daily}`);
  }
  function dots() { d.querySelectorAll('.cvDots i').forEach((x, i) => { x.className = i < good.length ? (good[i] ? 'ok' : 'no') : ''; }); }

  // The marker sweeps while a hit is awaited; it starts again at the left for every hit.
  function sweep() {
    cancelAnimationFrame(frame);
    const r = stone(), mark = $('.cvMark'), zone = $('.cvZone');
    zone.style.left = r.zones[shown] - r.window + '%'; zone.style.width = r.window * 2 + '%';
    const step = () => {
      if (phase !== 'hit' || !d.open) return;
      mark.style.left = (from ? place(Math.max(0, performance.now() - from), r.periods[shown]) : 0) + '%';
      frame = requestAnimationFrame(step);
    };
    from = performance.now(); step();
  }
  let stopReveal;
  function clearReveal() {
    stopReveal?.();
    stopReveal = undefined;
  }
  function rock(pretend) {
    clearReveal(); trial = pretend || null;
    const st = $('.cvStage'); delete st.dataset.rarity; st.classList.remove('found'); $('.fdrCine')?.remove();
    shown = 0; times = []; good = []; pending = null; left(); dots();
    $('.cvStone').src = art('batu-1');
    if (!stone()) {
      phase = 'done'; st.classList.add('idle');
      out(L('Batu hari ini sudah habis!', 'No rocks left today!')); $('#cvHit').textContent = L('Kembali ke kebun', 'Back to the garden');
      return say(L(`${s.daily} batu baharu setiap hari, 12 tengah malam.`, `${s.daily} new rocks every day at midnight, Malaysia time.`));
    }
    phase = 'hit'; st.classList.remove('idle');
    out(L('Ketuk semasa penanda di zon emas', 'Hit while the marker is in the gold zone')); $('#cvHit').textContent = L('KETUK!', 'HIT!');
    say(trial ? L('Cubaan pemilik · tiada ganjaran', 'Owner trial · no reward') : L('3 ketukan tepat = kristal 2x ganda', '3 good hits = double crystals'));
    sweep();
  }
  function find(f, isNew) {
    clearReveal();
    const it = ITEMS[f.item], st = $('.cvStage'), rank = ORDER.indexOf(it.rarity), got = !f.preview && (f.seed || f.pet);
    const hitAt = last; phase = 'found'; last = performance.now();
    st.dataset.rarity = it.rarity; st.classList.add('found'); left();
    const buzz = () => haptics.buzz(rank >= 4 ? [40, 40, 60, 40, 120] : [25, 30, 40]);
    const news = () => { if (got && g.online) g.checkAchievements?.(); };  // has a sound: after the film
    const prize = () => { $('.cvStone').src = art(it.img); }, plain = () => { sfx.fishing('catch', rank); buzz(); };
    if (rank >= 4) {
      $('.cvStone').src = art('batu-3');
      stopReveal = playReveal(st, it.rarity, it.img, {prize, plain, shown: buzz, over: news, after: hitAt + 600});
    } else { prize(); plain(); news(); }
    const mut = f.seed?.mutation && f.seed.mutation !== 'normal' ? f.seed.mutation[0].toUpperCase() + f.seed.mutation.slice(1) + ' ' : '';
    out(`<b class="cvTier">${it.rarity}</b>${isNew ? `<b class="cvNew">${L('BAHARU', 'NEW')}</b>` : ''}<span>+${f.qty} ${mut}${it.name}</span>`);
    $('#cvHit').textContent = L('Batu seterusnya', 'Next rock');
    say(f.preview ? L('Pratonton pemilik · tiada ganjaran', 'Owner preview · no reward') : got?.full ? (f.seed ? L('Stok benih penuh (999)', 'Seed stack full (999)') : L('Senarai pet penuh', 'Pet list full'))
      : f.seed ? L('Masuk ke Benih. Boleh ditanam!', 'Added to Seeds. Plant it!') : f.pet ? L('Masuk ke Pet saya. Boleh dipakai!', 'Added to My pets. Equip it!') + (f.pet.shiny ? ' ✦ Shiny' : '')
      : f.qty > 1 ? L('3 ketukan tepat! Kristal berganda!', '3 good hits! Double crystals!') : L('Jual kristal dalam Koleksi', 'Sell crystals in Collection'));
    if (got && g.online) {
      g.reloadJettyBalance?.();
      const id = visit;
      if (finders.RANKED(it.rarity)) finders.fresh(it.key).then(n => { if (n && id === visit && phase === 'found') finders.showOn(st, n); }).catch(() => {});
    }
  }
  function shut() { $('section').hidden = true; $('#cvBag').textContent = L('Koleksi', 'Collection'); if (phase === 'hit') sweep(); }
  function bag() {
    if (!s) return;
    const pct = i => s.odds[i] / 1000 + '%', worth = s.stock.reduce((a, n, i) => a + n * s.prices[i], 0);
    const card = (it, i) => {
      const own = s.counts[i] > 0, n = s.stock[i];
      return `<figure data-rarity="${it.rarity}"${own ? '' : ' class="cvLocked"'}><img alt="" src="${art(it.img)}"><b>${own ? it.name : '???'}</b>
        <small>${i < 5 ? `${num(s.prices[i])} coin · ` : own ? `×${num(s.counts[i])} · ` : ''}${pct(i)}</small>
        ${i < 5 ? `<button type="button" data-sell="${i}"${n ? '' : ' disabled'}>${n ? `${L('Jual', 'Sell')} ×${num(n)}` : L('Tiada stok', 'None')}</button>` : `<em>${it.key.startsWith('fruit') ? L('Boleh ditanam', 'Plantable') : L('Boleh dipakai', 'Equippable')}</em>`}</figure>`;
    };
    const sec = $('section');
    sec.innerHTML = `<h3>${L('Kristal', 'Crystals')}</h3><button type="button" id="cvAll"${worth ? '' : ' disabled'}>${L('Jual semua', 'Sell all')} · ${num(worth)} coin</button>
      <div class="cvGrid">${ITEMS.slice(0, 5).map(card).join('')}</div>
      <h3>${L('Eksklusif Gua', 'Cave exclusives')} · ${s.counts.slice(5).filter(n => n > 0).length}/6</h3><div class="cvGrid">${ITEMS.slice(5).map((x, i) => card(x, i + 5)).join('')}</div>`;
    // Owner only: tap any card to see its find screen (nothing is given, no rock is used).
    if (admin) sec.insertAdjacentHTML('afterbegin', `<p class="cvOwner">${L('Pemilik: pilih cara, kemudian tekan mana-mana gambar (tiada ganjaran).', 'Owner: choose how, then tap any picture (no reward).')}<span>${[L('Dari pecah batu', 'Break the rock'), L('Terus ke kesan', 'Effect only')].map((x, i) => `<button type="button" data-how="${i}" aria-pressed="${!!i === direct}">${x}</button>`).join('')}</span></p>`);
    sec.querySelectorAll('[data-how]').forEach(b => { b.onclick = () => { sfx.ui('tap'); direct = b.dataset.how === '1'; sec.querySelectorAll('[data-how]').forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
    stopReveal?.settle?.();  // a film must not go on (or be heard) behind the list
    sec.hidden = false; $('#cvBag').textContent = L('Tutup', 'Close');
    if (admin) sec.querySelectorAll('figure').forEach((x, i) => { x.querySelector('img').onclick = () => preview(i); });
    sec.querySelectorAll('[data-sell]').forEach(b => { b.onclick = () => sell([+b.dataset.sell]); });
    $('#cvAll').onclick = () => sell(s.stock.flatMap((n, i) => n ? [i] : []));
  }
  function preview(i) {
    if (phase === 'wait' || phase === 'load') return;
    if (pending) return note(L('Batu tadi belum selesai. Tekan Cuba lagi dahulu.', 'The last rock is not finished. Tap Try again first.'));
    $('section').hidden = true; $('#cvBag').textContent = L('Koleksi', 'Collection'); cancelAnimationFrame(frame);
    if (direct) return show(i);
    rock({item: i, rock: {zones: [0, 0, 0].map(() => 20 + Math.floor(Math.random() * 61)), window: 10, periods: [1700, 1450, 1200]}});
  }
  function show(i, twice = true) {
    const it = ITEMS[i]; $('.fdrCine')?.remove();
    find({item: i, qty: i < 5 && twice ? 2 : 1, preview: true, seed: it.key?.startsWith('fruit') ? {mutation: 'normal'} : null, pet: it.key?.startsWith('pet') ? {} : null}, false);
    if (finders.RANKED(it.rarity)) finders.showOn($('.cvStage'), it.rarity === 'secret' ? 1 : 2);
  }
  let selling = false;
  async function sell(items) {
    if (selling || !items.length || phase === 'wait') return;
    if (!g.online) return g.hud.toast(L('Mod latihan: kristal tidak boleh dijual.', 'Practice: crystals cannot be sold.'));
    selling = true; const id = visit; $('section').inert = true;
    const r = await api('sell', {items, request: uuid()}).catch(e => ({error: t(e.message)}));
    selling = false;
    if (r?.gain > 0) { sfx.ui('sell'); g.reloadJettyBalance?.(); }
    if (id !== visit) return;
    $('section').inert = false;
    if (!r || r.error) return note(r?.error || L('Sambungan terganggu. Cuba lagi.', 'Connection lost. Try again.'));
    s = {...s, counts: r.counts, stock: r.stock}; const y = $('section').scrollTop; bag(); $('section').scrollTop = y;
    note('+' + num(r.gain) + ' coin');
  }
  // The garden's toast is under this dialog, so the cave has its own.
  function note(text) {
    $('.cvNote')?.remove();
    const n = document.createElement('div'); n.className = 'cvNote'; n.setAttribute('role', 'status'); n.textContent = text;
    $('.cvStage').append(n); setTimeout(() => n.remove(), 2200);
  }

  function down(why) { phase = 'down'; $('#cvHit').textContent = L('Cuba lagi', 'Try again'); say(why || L('Sambungan terganggu.', 'Connection lost.'), true); }
  async function read() {
    const id = visit; phase = 'load'; say(L('Menyambung…', 'Connecting…'));
    const r = await api('load').catch(e => ({error: t(e.message)}));
    if (id !== visit) return;
    if (!r?.odds) return down(r?.error);
    s = r; rock();
  }
  async function finish() {
    const id = visit, before = s.counts;
    phase = 'wait'; const slow = setTimeout(() => { if (id === visit) say(L('Menyambung…', 'Connecting…')); }, 900);
    const [r] = await Promise.all([api('finish', pending).catch(e => ({error: t(e.message), net: true})), wait(320)]);
    clearTimeout(slow);
    if (r?.find && id !== visit) { if (r.find.seed || r.find.pet) g.reloadJettyBalance?.(); return; }
    if (id !== visit) return;
    if (r?.net || !r) return down(r?.error);  // the same request is sent again, never a second draw
    if (!r.find) { pending = null; await read(); if (r.error && id === visit) say(r.error, true); return; }
    pending = null; s = r; good = r.find.good; dots(); find(r.find, !before[r.find.item]);
  }

  function tap(at) {
    const now = performance.now(), when = at > 0 && at <= now && now - at < 1000 ? at : now;
    if (!$('section').hidden || phase === 'load' || phase === 'wait') return;
    if (phase === 'done') return d.close();
    if (phase === 'down') { if (now - last > 800) { last = now; if (pending) finish(); else read(); } return; }
    if (phase === 'found') { if (now - last > SHOW_MS) { last = now; sfx.ui('tap'); rock(); } return; }
    if (now - last < HIT_MS && shown) return;
    last = now;
    const r = stone(), ms = Math.max(0, Math.round(when - from)), ok = Math.abs(place(ms, r.periods[shown]) - r.zones[shown]) <= r.window;
    cancelAnimationFrame(frame); $('.cvMark').style.left = place(ms, r.periods[shown]) + '%';
    times.push(ms); good.push(ok); shown++; dots();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $('.cvPick').animate([{transform: 'rotate(30deg)'}, {transform: 'rotate(-55deg)', easing: 'ease-out'}, {transform: 'none'}], 230);
      $('.cvStone').animate([{transform: 'none'}, {transform: 'translate(-3%,1%) scale(.97)'}, {transform: 'translate(2%,0)'}, {transform: 'none'}], {duration: 200, delay: 80});
    }
    sfx.mine(shown, ok); haptics.buzz(ok ? [18, 30, 30] : 14);
    out(`<span class="${ok ? 'cvOk' : 'cvNo'}">${ok ? L('TEPAT!', 'PERFECT!') : L('Hampir!', 'Close!')}</span>`);
    if (shown === 3 && trial) {
      const id = visit, {item} = trial; phase = 'wait';
      return void setTimeout(() => { if (id === visit) show(item, good.every(Boolean)); }, 320);  // same pause as a real rock
    }
    if (shown === 3) { pending = {rock: s.rock.id, hits: times, request: uuid()}; return finish(); }
    $('.cvStone').src = art('batu-' + (shown + 1));
    // Short stop to show where it landed, then the next sweep.
    const id = visit, n = shown; from = 0; phase = 'load';
    setTimeout(() => { if (id === visit && shown === n && phase === 'load') { phase = 'hit'; $('section').hidden && sweep(); } }, HIT_MS - 60);
  }

  tile.onclick = () => {
    if (d.open) return;
    // Like the jetty: a rare-roll cinematic must not start behind this screen.
    if (g.roll?.auto) g.roll.setAuto(false);
    g.roll?.setState('closed');
    build(); sfx.ui('open'); primeFilm();
    visit++; s = null; good = []; pending = null; dots(); left(); out(''); $('section').hidden = true; $('section').inert = false;
    $('#cvBag').textContent = L('Koleksi', 'Collection'); $('.cvStone').src = art('batu-1'); $('.cvStage').classList.remove('found'); $('.cvStage').classList.add('idle');
    d.showModal(); document.body.classList.add('jettyOpen');  // the garden rests behind it
    if (g.online && g.social) Promise.resolve(g.isAdmin ??= g.social.admin('whoami').then(r => !!r?.admin, () => false)).then(ok => { admin = !!ok; });
    // Also the reveal backgrounds (small), so a rare find on a slow connection never opens on an empty one.
    ['batu-2', 'batu-3', 'cave-fx/legendary', 'cave-fx/mythic', 'cave-fx/secret'].forEach(n => { new Image().src = art(n); });
    const id = visit; setTimeout(() => { if (id === visit && d.open) warmFilm(); }, 2500);
    read();
  };
  d.addEventListener('close', () => { clearReveal(); dropFilm(); visit++; cancelAnimationFrame(frame); document.body.classList.remove('jettyOpen'); });
}
