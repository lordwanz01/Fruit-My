// Gua Kristal: tap a rock three times to find a crystal, fruit or pet (collection only).
// Online the server counts the taps, draws the find and keeps the collection
// (public.cave_step); this file only shows it. A tap shows its crack at once and is
// confirmed behind it, so a slow connection does not make the pickaxe feel slow.
import {lang} from './i18n.js';
import {sfx} from './audio/sfx.js';
import {haptics} from './haptics.js';

const L = (ms, en) => lang === 'en' ? en : ms;
const art = n => './v1/assets/' + n + '.webp';
// Same order and chances as cave_step on the server (percent per rock).
const ITEMS = [
  ['kristal-common', L('Kuarza', 'Quartz'), 'common', 40], ['kristal-uncommon', L('Jed', 'Jade'), 'uncommon', 25],
  ['kristal-rare', L('Nilam', 'Sapphire'), 'rare', 15], ['kristal-epic', L('Kecubung', 'Amethyst'), 'epic', 8],
  ['kristal-legendary', L('Mahkota Emas', 'Golden Crown'), 'legendary', 4], ['buah-legendary', 'Amber Cempedak', 'legendary', 2.5],
  ['buah-mythic', 'Ruby Rambutan', 'mythic', 1.2], ['buah-secret', 'Onyx Manggis', 'secret', .3],
  ['pet-legendary', 'Crystal Pangolin', 'legendary', 2.5], ['pet-mythic', 'Ruby Bat', 'mythic', 1.2], ['pet-secret', 'Eclipse Tapir', 'secret', .3],
].map(([img, name, rarity, pct]) => ({img, name, rarity, pct}));
const ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'secret'];
const TAP_MS = 220, SHOW_MS = 700;  // between taps; a find stays up at least this long
const wait = ms => new Promise(r => setTimeout(r, ms));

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

  let counts = ITEMS.map(() => 0), taps = null, shown = 0, ready = false, settled = true, lastTap = 0, visit = 0, chain = Promise.resolve();
  const key = 'fm.cave.1.' + (g.state?.playerId || 'guest');

  // One step: `at` is the tap count this tap builds on; null only reads.
  async function step(at) {
    if (g.online) return (await import('./online/backend.js')).caveStep(at);
    // Guest playtest on this device
    if (at === null) {
      try { const old = JSON.parse(localStorage.getItem(key)); counts = counts.map((_, i) => Number.isSafeInteger(old?.[i]) ? old[i] : 0); } catch { /* start empty */ }
      return {taps: taps || 0, counts, item: null};
    }
    let item = null;
    if ((at + 1) % 3 === 0) {
      let roll = Math.random() * 100; item = ITEMS.findIndex(x => (roll -= x.pct) < 0); if (item < 0) item = 0;
      counts = counts.map((n, i) => n + (i === item));
      try { localStorage.setItem(key, JSON.stringify(counts)); } catch { /* private mode: this visit only */ }
    }
    return {taps: at + 1, counts, item};
  }

  function build() {
    if (d.firstChild) return;
    d.innerHTML = `<div class="cvStage"><header><button type="button" id="cvBack" aria-label="${L('Kembali ke kebun', 'Back to the garden')}">←</button><h2>Gua Kristal</h2><button type="button" id="cvBag">${L('Koleksi', 'Collection')}</button></header>
      <button type="button" id="cvRock" aria-label="${L('Ketuk batu', 'Hit the rock')}"><i class="cvGlow"></i><img class="cvStone" alt=""><img class="cvPick" alt="" src="${art('cangkul')}"></button>
      <footer><output aria-live="polite"></output><button type="button" id="cvHit"></button><small></small></footer>
      <section hidden><h3></h3><div class="cvGrid"></div></section></div>`;
    $('#cvBack').onclick = () => d.close();
    $('#cvRock').onclick = $('#cvHit').onclick = tap;
    $('#cvBag').onclick = () => { sfx.ui('open'); $('section').hidden ? bag() : ($('section').hidden = true, $('#cvBag').textContent = L('Koleksi', 'Collection')); };
  }
  const status = (text, warn) => { const s = $('small'); s.textContent = text; s.classList.toggle('warn', !!warn); };
  const saved = () => status(g.online ? L('Disimpan dalam akaun', 'Saved to your account') : L('Disimpan pada peranti ini', 'Saved on this device'));

  function rock() {
    const st = $('.cvStage'); delete st.dataset.rarity; st.classList.remove('found');
    $('.cvStone').src = art('batu-' + (shown + 1));
    $('output').textContent = [L('Ketuk batu 3 kali', 'Hit the rock 3 times'), L('Batu retak!', 'It cracked!'), L('Sekali lagi!', 'Once more!')][shown];
    $('#cvHit').textContent = `${L('Lombong', 'Mine')} · ${shown}/3`;
  }
  function find(i, isNew) {
    const it = ITEMS[i], st = $('.cvStage'), rank = ORDER.indexOf(it.rarity);
    st.dataset.rarity = it.rarity; st.classList.add('found');
    $('.cvStone').src = art(it.img);
    $('output').innerHTML = `<b class="cvTier">${it.rarity}</b>${isNew ? `<b class="cvNew">${L('BAHARU', 'NEW')}</b>` : ''}<span>+1 ${it.name}</span>`;
    $('#cvHit').textContent = L('Batu baharu', 'New rock');
    sfx.fishing('catch', rank); haptics.buzz(rank >= 4 ? [40, 40, 60, 40, 120] : [25, 30, 40]);
  }
  function bag() {
    $('section h3').textContent = `${L('Koleksi Gua', 'Cave collection')} · ${counts.filter(n => n > 0).length}/${ITEMS.length}`;
    $('.cvGrid').innerHTML = ITEMS.map((it, i) => `<figure data-rarity="${it.rarity}"${counts[i] ? '' : ' class="cvLocked"'}><img alt="" src="${art(it.img)}"><b>${counts[i] ? it.name : '???'}</b><small>${counts[i] ? '×' + Number(counts[i]).toLocaleString('en-US') + ' · ' : ''}${it.pct}%</small></figure>`).join('');
    $('section').hidden = false; $('#cvBag').textContent = L('Tutup', 'Close');
  }

  async function read() {
    const id = visit;
    status(L('Menyambung…', 'Connecting…'));
    const r = await step(null).catch(() => null);
    if (id !== visit) return;
    if (!Array.isArray(r?.counts)) { ready = false; $('#cvHit').textContent = L('Cuba lagi', 'Try again'); return status(r?.error || L('Sambungan terganggu.', 'Connection lost.'), true); }
    ({taps, counts} = r); shown = taps % 3; ready = settled = true; chain = Promise.resolve(); rock(); saved();
  }

  function tap() {
    const now = performance.now();
    if (!$('section').hidden) return;
    if (!ready) { if (now - lastTap > 800) { lastTap = now; read(); } return; }
    if (now - lastTap < (shown === 3 ? SHOW_MS : TAP_MS) || !settled) return;
    lastTap = now;
    if (shown === 3) { shown = 0; sfx.ui('tap'); return rock(); }
    shown++;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $('.cvPick').animate([{transform: 'rotate(30deg)'}, {transform: 'rotate(-55deg)', easing: 'ease-out'}, {transform: 'none'}], 230);
      $('.cvStone').animate([{transform: 'none'}, {transform: 'translate(-3%,1%) scale(.97)'}, {transform: 'translate(2%,0)'}, {transform: 'none'}], {duration: 200, delay: 80});
    }
    sfx.mine(shown); haptics.buzz(12 + shown * 8);
    const last = shown === 3, id = visit, before = counts;
    if (last) { settled = false; $('output').textContent = L('Batu pecah…', 'Breaking…'); } else rock();
    chain = chain.then(async () => {
      if (id !== visit || !ready) return;
      const slow = setTimeout(() => { if (id === visit) status(L('Menyambung…', 'Connecting…')); }, 900);
      const r = await step(taps).catch(() => null);
      clearTimeout(slow);
      if (id !== visit) return;
      // Refused, or the count moved elsewhere: show what the server has.
      if (!Array.isArray(r?.counts) || r.taps !== taps + 1) {
        ready = false; const why = r?.error;
        await read(); if (why && id === visit) status(why, true);
        return;
      }
      ({taps, counts} = r); saved();
      if (!last) return;
      await wait(Math.max(0, lastTap + 260 - performance.now()));
      if (id !== visit) return;
      find(r.item, !before[r.item]); lastTap = performance.now(); settled = true;
    });
  }

  tile.onclick = () => {
    if (d.open) return;
    // Like the jetty: a rare-roll cinematic must not start behind this screen.
    if (g.roll?.auto) g.roll.setAuto(false);
    g.roll?.setState('closed');
    build(); sfx.ui('open');
    visit++; ready = false; shown = 0; rock(); $('section').hidden = true; $('#cvBag').textContent = L('Koleksi', 'Collection');
    d.showModal(); document.body.classList.add('jettyOpen');  // the garden rests behind it
    ['batu-2', 'batu-3'].forEach(n => { new Image().src = art(n); });
    read();
  };
  d.addEventListener('close', () => { visit++; document.body.classList.remove('jettyOpen'); });
}
