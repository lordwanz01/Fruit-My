import {readPrefs,writePrefs} from '../preferences.js';
import {lang} from '../i18n.js';
import {install, installed} from './install.js';
import {sfx} from '../audio/sfx.js';
import {firstEggFree, GARDEN} from '../config/gameConfig.js';

// FRUIT MY · full first-time tutorial (owner request 2026-12-22).
//
// A pointing hand shows exactly which button to tap. Everything else on the
// screen is dimmed and takes no taps until the tutorial is finished, including
// while waiting (growing fruit, a bite). A step finishes only when the player
// really did it; online, every step is checked again by the server, which pays
// the approved reward once. Safety: if no target can be found for 12 s (an
// unexpected screen), taps are let through so a player is never stuck.
// Kept on this device only: planting the rolled seeds (before the eggs), one rock in Gua
// Kristal, a short tour (stall, daily gifts, new plots) and the last card (install the app),
// which can be skipped. Every wait shows the seconds left and a bar.
const L = (ms, en) => (lang === 'en' ? en : ms);
export const STEPS = [
  ['plant', L('Tanam benih Pisang percuma anda.', 'Plant your free Pisang seed.')],
  ['grow', L('Tunggu buah masak.', 'Wait for the fruit to ripen.')],
  ['collect', L('Kutip coin.', 'Collect coins.')],
  ['roll', L('Roll benih baharu.', 'Roll a new seed.')],
  ['auto', L('Cuba Auto Roll.', 'Try Auto Roll.')],
  ['inventory', L('Buka beg benih.', 'Open your seeds.')],
  ['eggs', L('Kenali telur pet.', 'Meet the pet eggs.')],
  ['hatch', L('Tetaskan pet pertama.', 'Hatch your first pet.')],
  ['equip', L('Pakai (equip) pet anda.', 'Equip your pet.')],
  ['rename', L('Pilih nama petani anda.', 'Choose your farmer name.')],
  ['fish', L('Tangkap ikan pertama.', 'Catch your first fish.')],
];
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

// A ready-made name (the box can still be edited), so naming the farmer takes one tap.
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const niceName = () => pickOf(['Mangga', 'Durian', 'Rambutan', 'Manggis', 'Ciku', 'Langsat', 'Nangka', 'Cempedak'])
  + pickOf(['Ceria', 'Hebat', 'Manis', 'Comel']) + (100 + Math.floor(Math.random() * 900));
const coins = n => String(Math.round(n * 100) / 100);

export function tutorial(g) {
  const s = g.state, KEY = prefKey(g), saved = readPrefs(KEY);
  const fresh = s.rolls === 0 && s.coins === 0 && !s.pals.length;
  const steps = STEPS.filter(([k]) => g.online || k !== 'fish');   // the jetty is online only
  const done = new Set(g.online ? s.tutorial || [] : saved.done || []);
  if (!g.online && !saved.done && !fresh) return;           // existing local garden: no tutorial
  if (!g.online && done.has('eggs')) { done.add('hatch'); } // finished the old local tutorial
  if (saved.hidden || readPrefs('tutorial_off').on) return; // skipped under the old tutorial; browser tests of other features
  if (!g.online && saved.end) return;                        // finished before the Auto Roll / equip / name steps were added
  const serverDone = () => steps.every(([k]) => done.has(k));
  if (serverDone() && (!saved.started || saved.end)) return;
  writePrefs(KEY, {...readPrefs(KEY), started: true});
  g.view?.reset();  // the pointing hand expects the garden in its normal place

  // A marker in the HUD keeps the daily reward and install offers quiet meanwhile.
  const marker = document.createElement('i');
  marker.className = 'tutorial'; marker.hidden = true;
  document.getElementById('hud').append(marker);
  const root = document.createElement('div');
  root.className = 'tutGuide';
  root.innerHTML = '<i class="tutDim t"></i><i class="tutDim b"></i><i class="tutDim l"></i><i class="tutDim r"></i><i class="tutDim all"></i>'
    + '<i class="tutRing"></i><i class="tutHand">' + HAND + '</i>'
    + '<div class="tutCard" role="status"><i class="tutProg"></i><small></small><b></b><p></p><i class="tutBar" hidden><i></i></i><div class="tutBtns"></div></div>';
  document.body.append(root);
  const q = c => root.querySelector(c), card = q('.tutCard'), ring = q('.tutRing'), hand = q('.tutHand'), bar = q('.tutBar');
  const dims = {t: q('.t'), b: q('.b'), l: q('.l'), r: q('.r'), all: q('.all')};

  let phase = 'steps';          // steps → home (back from the jetty) → cave → install → end
  let caveDone = !!saved.cave, badName = null, named = null, heldAt = 0;
  let moreDone = !!saved.more, tour = saved.tour || 0;   // parts kept on this device only
  const current = () => steps.find(([k]) => !done.has(k))?.[0];
  let busy = Promise.resolve();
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
    if (k === 'fish') phase = 'home';
    setTimeout(tick);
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
    for (const [x] of steps) {
      if (x === k) break;
      const d = await send(x);
      if (d?.error) { done.delete(x); done.delete(k); return; }
    }
    if ((await send(k))?.error) done.delete(k);
  }

  // Successful actions move the tutorial forward.
  // While one is on its way (weak signal) the card says so, instead of asking for the same tap again.
  const act = g.act;
  let sending = 0;
  g.act = async (type, args) => {
    const slow = /^(plant|plantAll|collect|name)$/.test(type);
    if (slow) sending = performance.now();
    let d;
    try { d = await act(type, args); } finally { if (slow) sending = 0; }
    if (d && !d.error) {
      if (type === 'plant') finish('plant');
      if (type === 'plantAll' || (type === 'plant' && current() === 'eggs')) gardenFull();
      if (type === 'collect') { finish('grow'); finish('collect'); }
      if (type === 'roll' && d.roll) {
        if (current() === 'auto' && g.roll?.auto && g.state.rolls > 1) {
          finish('auto');
          // One Auto Roll is enough to learn it; switch it off so the next steps stay calm.
          setTimeout(() => { if (g.roll?.auto) g.roll.setAuto(false); g.hud.toast(L('Auto Roll dimatikan', 'Auto Roll is off'), 1500); }, 600);
        }
        finish('roll');
      }
      if (type === 'name') finish('rename');
      if (type === 'hatch' && d.hatched) finish('hatch');
      if (type === 'equip') finish('equip');   // after the server has it, however slow the network
    }
    // A name the game refuses (taken, not allowed): ask for another one.
    if (type === 'name') badName = d && !d.error ? null : String(args?.name || '').trim();
    return d;
  };
  function gardenFull() { moreDone = true; writePrefs(KEY, {...readPrefs(KEY), more: true}); setTimeout(tick); }
  const wrap = (name, step) => { const f = g.hud[name].bind(g.hud); g.hud[name] = (...a) => { const r = f(...a); finish(step); return r; }; };
  wrap('openSeeds', 'inventory');
  wrap('kennel', 'eggs');
  // "Call pet" (the pet is already worn, so nothing is sent) also finishes the equip step.
  const onEquip = e => { if (e.target.closest?.('[data-equip]') && g.state.pet) setTimeout(() => finish('equip'), 300); };
  document.addEventListener('click', onEquip, true);
  const onCatch = () => finish('fish');
  document.addEventListener('fm:catch', onCatch);
  // Steps the player may already have done before this version (a pet, a fish).
  if (current() === 'hatch' && s.pals.length) finish('hatch');
  const defaultName = v => /^(Farmer\d+|Fruit Farmer)$/i.test(v || '');
  if (current() === 'rename' && !defaultName(s.player.username)) finish('rename');
  if (current() === 'fish') g.account?.tutorial('fish').then(d => { if (d && !d.error) { done.add('fish'); phase = 'home'; tick(); } }, () => {});

  // ------------------------------------------------------------------ what to point at
  const sheetOpen = () => g.hud.sheetOpen;
  const closeSheet = text => ({el: $('#sheetClose'), text: text || L('Tutup panel ini untuk teruskan.', 'Close this panel to continue.')});
  const plotBtn = i => document.querySelectorAll('.terrace .plotBtn')[i];
  const plotIndex = pred => g.state.plots.findIndex(p => p.unlocked && pred(g.statusOf(p), p));
  function plan() {
    if ($('.fruitCinema') || g.roll?.stage?.cinematicPlaying || $('#loading:not(.done)')) return null;   // let cinematics play
    const jet = $('dialog.jetty[open]');
    if ($('dialog.jLoad[open]')) return {text: L('Memuatkan Jeti Rimba…', 'Loading Jeti Rimba…'), pass: true};
    if (phase === 'home') {
      if (!jet) { phase = caveDone ? 'tour' : 'cave'; return plan(); }
      const go = jet.querySelector('.jGo');
      if (jet.querySelector('.jReveal')) return go && !go.disabled ? {el: go, text: L('Ikan ini sudah masuk ke Beg Ikan. Tekan untuk teruskan.', 'This fish is in your Fish Bag. Tap to continue.')} : {text: '', wait: true};
      return {el: jet.querySelector('#jBack'), text: L('Jual ikan di sini untuk dapat coin. Bos Ikan pula datang setiap Jumaat malam hingga Ahad. Tekan untuk kembali ke kebun.', 'Sell fish here for coins. The Boss Fish comes every Friday night to Sunday. Tap to go back to your garden.')};
    }
    if (phase === 'cave') return cavePlan();
    if (phase === 'tour') return tourPlan();
    if (phase === 'install') return {install: true};
    const k = current();
    if (!k) { phase = 'home'; return plan(); }
    if (g.roll?.state === 'expanded' && k !== 'roll' && k !== 'auto') return {el: $('#rpClose'), text: L('Tutup panel roll untuk teruskan.', 'Close the roll panel to continue.')};
    if (k === 'plant') {
      if (sheetOpen() && g.hud.sheetKey === 'plot') {
        const seed = $('#plotCard .seed:not(:disabled)');
        if (seed) return {el: seed, text: L('Ini benih Pisang anda. Tekan untuk menanamnya.', 'This is your Pisang seed. Tap to plant it.')};
      }
      if (sheetOpen()) return closeSheet();
      const i = plotIndex(st => st.state === 'empty');
      return {el: plotBtn(i), text: L('Selamat datang! Anda ada 1 benih percuma. Tekan petak kosong ini.', 'Welcome! You have 1 free seed. Tap this empty plot.')};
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
          const left = g.nextCoin(g.state.plots[i]), n = Math.ceil(left), per = coins(st.rate);
          return {el: plotBtn(i), wait: true, left, of: 10, title: L('Coin pertama masuk dalam ' + n + ' saat', 'First coin in ' + n + ' s'),
            text: L('Buah sudah masak! Ia beri anda ' + per + ' coin setiap 10 saat, walaupun game ditutup (hingga 8 jam).', 'Your fruit is ripe! It makes ' + per + ' coin every 10 seconds, even while the game is closed (up to 8 hours).')};
        }
        return {el: $('#btnCollect'), text: L('Coin pertama anda sudah masuk! Tekan Kutip Semua untuk ambil.', 'Your first coin is here! Tap Collect All to take it.')};
      }
      return {text: STEPS.find(x => x[0] === k)[1], pass: true};
    }
    if (k === 'roll') {
      if (sheetOpen()) return closeSheet();
      const rp = $('#rpRoll');
      return {el: seen(rp) ? rp : $('#btnRoll'), text: L('Tekan ROLL untuk dapat benih baharu. Sentiasa PERCUMA, seberapa banyak yang anda mahu!', 'Tap ROLL for a new seed. Always FREE, as many as you like!')};
    }
    if (k === 'auto') {
      if (sheetOpen()) return closeSheet();
      if (g.roll?.auto) return {el: seen($('#rpAuto')) ? $('#rpAuto') : $('#btnAuto'), wait: true, text: L('Lihat, game roll sendiri! Tunggu benih seterusnya…', 'Look, the game rolls by itself! Waiting for the next seed…')};
      const ra = $('#rpAuto');
      return {el: seen(ra) ? ra : $('#btnAuto'), text: L('Tak perlu tekan banyak kali. Tekan AUTO, game akan roll untuk anda.', 'No need to keep tapping. Tap AUTO and the game rolls for you.')};
    }
    if (k === 'inventory') {
      if (sheetOpen()) return closeSheet();
      return {el: $('.medal[data-panel="seeds"]'), text: L('Benih yang anda dapat disimpan di sini. Tekan Benih.', 'The seeds you get are kept here. Tap Seeds.')};
    }
    if (k === 'eggs') {
      if (!moreDone) return morePlan();
      if (sheetOpen()) return closeSheet();
      return {el: $('.medal[data-panel="pets"]'), text: L('Pet membantu kebun anda, contohnya beri lebih banyak coin. Tekan Pet.', 'Pets help your garden, for example with extra coins. Tap Pets.')};
    }
    if (k === 'hatch') {
      if (sheetOpen() && g.hud.sheetKey === 'pets') {
        const h = $('#sheetBody [data-hatch]');
        if (h && !firstEggFree(g.state) && g.state.coins >= 5000) return {el: h, text: L('Ada 2 telur: Nature dan Celestial. Tekan untuk tetaskan pet pertama anda (5,000 coin).', 'There are 2 eggs: Nature and Celestial. Tap to hatch your first pet (5,000 coins).')};
        if (h) return firstEggFree(g.state)
          ? {el: h, text: L('Telur pertama anda PERCUMA! Tekan untuk menetas.', 'Your first egg is FREE! Tap to hatch it.')}
          : {text: L('Anda perlukan 5,000 coin untuk menetas telur. Kutip coin dari kebun dahulu.', 'You need 5,000 coins to hatch an egg. Collect coins from your garden first.'), pass: true};
        const tab = $('#sheetBody [data-egg="nature"]');
        if (tab) return {el: tab, text: L('Pilih telur Nature.', 'Choose the Nature egg.')};
      }
      if (sheetOpen()) return closeSheet();
      return {el: $('.medal[data-panel="pets"]'), text: L('Tekan Pet untuk tetaskan pet pertama anda.', 'Tap Pets to hatch your first pet.')};
    }
    if (k === 'equip') {
      if (sheetOpen() && g.hud.sheetKey === 'pet-preview') {
        const eq = $('#sheetBody [data-equip]');
        if (eq && /Panggil|Call/.test(eq.textContent)) return {el: eq, text: L('Pet pertama anda sudah dipakai dan bonusnya aktif. Hanya satu pet boleh dipakai pada satu masa. Tekan Panggil pet.', 'Your first pet is equipped and its bonus is active. Only one pet can be worn at a time. Tap Call pet.')};
        if (eq) return {el: eq, text: L('Tekan untuk pakai pet ini supaya bonusnya aktif. Hanya satu pet boleh dipakai pada satu masa.', 'Tap to equip this pet so its bonus is active. Only one pet can be worn at a time.')};
        return closeSheet();
      }
      if (sheetOpen() && g.hud.sheetKey === 'pets') {
        const pet = $('#sheetBody .petStack[data-index]');
        if (pet) return {el: pet, text: L('Ini pet anda. Tekan pet untuk melihat kebolehannya.', 'This is your pet. Tap it to see its ability.')};
        const mine = $('#sheetBody [data-egg="mine"]');
        if (mine) return {el: mine, text: L('Tekan "Pet saya" untuk melihat semua pet anda.', 'Tap "My pets" to see all your pets.')};
      }
      if (sheetOpen()) return closeSheet();
      return {el: $('.medal[data-panel="pets"]'), text: L('Tekan Pet untuk memakai pet anda.', 'Tap Pets to equip your pet.')};
    }
    if (k === 'rename') {
      if (sheetOpen() && g.hud.sheetKey === 'profile') {
        const input = $('#farmerName');
        if (input && named !== input) {          // the profile was just opened
          named = input;
          if (defaultName(input.value.trim())) input.value = niceName();
          input.addEventListener('focus', () => input.select());
        }
        const v = (input?.value || '').trim();
        // The ring covers the name box and the Save button together, so the name stays editable.
        if (input && (v.length < 3 || defaultName(v) || v === badName)) return {el: input, also: $('#rename'), text: v && v === badName ? L('Nama itu tidak boleh digunakan atau sudah diambil. Tulis nama lain di kotak ini.', 'That name is taken or not allowed. Type another name in this box.') : L('Tulis nama petani anda di kotak ini (3-16 huruf atau nombor).', 'Type your farmer name in this box (3-16 letters or numbers).')};
        if (input) return {el: $('#rename'), also: input, text: L('Suka nama ini? Tekan Simpan nama. Nak nama sendiri? Tekan kotak dan tulis.', 'Like this name? Tap Save name. Want your own? Tap the box and type it.')};
      }
      if (sheetOpen()) return closeSheet();
      return {el: $('#btnProfile'), text: L('Pemain lain akan nampak nama anda. Tekan gambar profil ini.', 'Other players will see your name. Tap this profile picture.')};
    }
    if (k === 'fish') {
      if (jet) {
        if (jet.querySelector('.jReveal')) return {text: '', pass: true};
        const pull = jet.querySelector('#jPull');
        if (pull) return {el: pull, hold: true, text: L('Tahan TARIK = ke kanan. Lepas = ke kiri. Kekalkan pelampung dalam zon ikan sampai meter Tangkap penuh!', 'Hold PULL = right. Let go = left. Keep the float in the fish zone until the Catch meter is full!')};
        const strike = jet.querySelector('#jStrike');
        if (strike && strike.classList.contains('jNow')) return {el: strike, text: L('Ikan makan umpan! Tekan SENTAP sekarang!', 'A bite! Tap STRIKE now!')};
        if (strike) return {wait: true, block: true, text: L('Tunggu ikan makan umpan. Jangan tekan dahulu!', 'Wait for the fish to bite. Do not tap yet!')};
        const cast = jet.querySelector('#jCast');
        if (cast) return {el: cast, hold: true, text: L('Tekan dan TAHAN butang BALING, kemudian lepas.', 'Press and HOLD CAST, then let go.')};
        return {text: L('Kembali ke skrin memancing untuk teruskan.', 'Go back to the fishing screen to continue.'), pass: true};
      }
      if (sheetOpen()) return closeSheet(g.hud.sheetKey === 'pets' ? L('Pet anda kini ikut anda di kebun. Tutup panel ini.', 'Your pet now follows you in the garden. Close this panel.') : null);
      const tile = $('.jEnter');
      return {el: seen(tile) ? tile : null, text: L('Sementara buah tumbuh, jom memancing! Tekan Mancing.', 'While your fruit grows, let us go fishing! Tap Fishing.'), pass: !seen(tile)};
    }
    return null;
  }

  // The seeds from the rolls go straight into the empty plots: this is the heart of the game.
  function morePlan() {
    const title = L('Tanam semua benih anda.', 'Plant all your seeds.');
    const empty = g.state.plots.some(p => p.unlocked && !p.fruit), have = [...g.state.seeds.values()].some(x => x.count > 0 && !x.locked);
    if (!empty || !have) { moreDone = true; return plan(); }
    if (sheetOpen()) return {...closeSheet(L('Ini semua benih anda. Tutup panel ini, kemudian kita tanam.', 'These are all your seeds. Close this panel, then we plant them.')), title};
    return {el: $('.gPlantAll'), title, text: L('Lebih banyak buah = lebih banyak coin. Tekan Tanam semua untuk isi petak kosong.', 'More fruit = more coins. Tap Plant all to fill the empty plots.')};
  }

  // Three places worth knowing, shown one by one. Nothing to do here except read and tap Next.
  const TOUR = [
    ['#fmStall', 'Gerai Buah', 'Fruit Stall', 'Masak buah anda jadi hidangan dan jual kepada pelanggan untuk coin.', 'Cook your fruit into dishes and sell them to customers for coins.'],
    ['.dlTile', 'Hadiah dan misi harian', 'Daily gifts and missions', 'Buka setiap hari untuk hadiah percuma dan misi kebun.', 'Open it every day for a free gift and garden missions.'],
    ['plot', 'Buka petak baharu', 'Unlock new plots', '', '']];
  function tourPlan() {
    if ($('dialog[open]:not(.jLoad)')) return null;
    if (sheetOpen()) return closeSheet();
    for (; tour < TOUR.length; tour++) {
      const [at, ms, en, tms, ten] = TOUR[tour];
      const i = at === 'plot' ? g.state.plots.findIndex(p => !p.unlocked) : -1, el = at === 'plot' ? plotBtn(i) : $(at);
      if (!seen(el)) continue;                                   // e.g. the stall is closed, or the local playtest
      const price = i >= 0 ? GARDEN.unlockPrice[i + 1].toLocaleString('en-US') : '';
      return {el, wait: true, next: true, title: L(ms, en),
        text: at === 'plot' ? L('Kumpul ' + price + ' coin untuk buka petak ini. Lebih banyak petak, lebih banyak coin!', 'Save ' + price + ' coins to unlock this plot. More plots, more coins!') : L(tms, ten)};
    }
    phase = 'install'; return plan();
  }

  // One rock in Gua Kristal: enter, three hits, the find, back to the garden.
  function cavePlan() {
    const cave = $('dialog.cave[open]');
    if (!cave) {
      if (caveDone) { phase = 'tour'; return plan(); }
      if (sheetOpen()) return closeSheet();
      return {el: $('#fmCave'), text: L('Setiap hari anda boleh pecahkan 30 batu untuk cari kristal. Tekan Gua.', 'Every day you can break 30 rocks to look for crystals. Tap Cave.')};
    }
    const at = s => cave.querySelector(s), st = at('.cvStage').classList, back = at('#cvBack');
    // Let a rare find play. Its last frame stays on the screen: go on a moment after that.
    if (!st.contains('cvHeld')) heldAt = 0; else heldAt ||= performance.now();
    if (st.contains('cvSoon') || (st.contains('cvCinema') && !(heldAt && performance.now() - heldAt > 2500))) return null;
    if (st.contains('found')) {
      if (!caveDone) { caveDone = true; writePrefs(KEY, {...readPrefs(KEY), cave: true}); sfx.ui?.('sell'); }
      return {el: back, text: L('Hadiah pertama anda! Jual kristal dalam Koleksi untuk dapat coin. Tekan ini untuk kembali ke kebun.', 'Your first find! Sell crystals in Collection for coins. Tap here to go back to your garden.')};
    }
    const hit = at('#cvHit'), bar = at('.cvBar'), n = cave.querySelectorAll('.cvDots .ok, .cvDots .no').length;
    if (at('small.warn')) return {el: hit, text: L('Sambungan terganggu. Tekan Cuba lagi.', 'Connection lost. Tap Try again.')};
    if (st.contains('idle')) {
      if (!hit.textContent || !at('output').textContent) return {text: L('Membuka Gua Kristal…', 'Opening the Crystal Cave…')};
      caveDone = true;                                                       // no rocks left today
      return {el: back, text: L('Batu hari ini sudah habis. Datang semula esok! Tekan ini untuk kembali ke kebun.', 'No rocks left today. Come back tomorrow! Tap here to go back to your garden.')};
    }
    return {el: hit, also: seen(bar) ? bar : null, under: true, text: L('Tekan KETUK! apabila garisan putih masuk ke zon emas. Tepat 3 kali = kristal berganda! (', 'Tap HIT! when the white line is inside the gold zone. 3 good hits = double crystals! (') + Math.min(3, n + 1) + '/3)'};
  }

  // ------------------------------------------------------------------ drawing
  const show = (el, on) => el.classList.toggle('on', !!on);
  let installShown = false;
  function paintCard(top, p, total) {
    const k = current(), text = p.text || '', local = steps.findIndex(([x]) => x === 'eggs');
    let i = k ? steps.findIndex(([x]) => x === k) : phase === 'home' ? steps.length - 1 : phase === 'cave' ? steps.length : steps.length + 1;
    if (!k || i > local || (i === local && moreDone)) i++;       // "Plant all" sits between the seed bag and the eggs
    const title = p.title || (k ? steps[i > local ? i - 1 : i][1] : phase === 'home' ? L('Tahniah! Ikan pertama anda!', 'Your first fish!') : phase === 'cave' ? L('Cuba Gua Kristal.', 'Try the Crystal Cave.') : L('Hampir siap!', 'Almost done!'));
    // The waiting bar moves by itself between two ticks.
    bar.hidden = !(p.left >= 0);
    if (!bar.hidden) bar.firstChild.style.transform = 'scaleX(' + Math.max(0, Math.min(1, 1 - p.left / p.of)).toFixed(3) + ')';
    const sig = [i, title, text, top, phase, !!p.next].join('|');
    if (sig === cardText) return;
    cardText = sig;
    q('.tutCard small').textContent = 'Tutorial ' + Math.min(i + 1, total) + '/' + total;
    q('.tutProg').style.transform = 'scaleX(' + Math.min(1, (i + 1) / total) + ')';
    q('.tutCard b').textContent = title;
    q('.tutCard p').textContent = text;
    const btns = q('.tutBtns');
    if (!p.next) btns.innerHTML = '';
    else if (!btns.firstChild) {
      btns.innerHTML = '<button class="pbtn gold" data-next>' + L('Faham', 'Got it') + '</button>';
      btns.firstChild.onclick = () => { tour++; writePrefs(KEY, {...readPrefs(KEY), tour}); sfx.ui?.('tab'); tick(); };
    }
    card.classList.toggle('low', !top);
  }
  function installCard() {
    if (installShown) return;
    installShown = true;
    Object.values(dims).forEach(d => show(d, false)); show(dims.all, true);
    show(ring, false);
    card.classList.add('mid'); bar.hidden = true;
    q('.tutCard small').textContent = L('Langkah terakhir · boleh dilangkau', 'Last step · optional');
    q('.tutCard b').textContent = L('Pasang FRUIT MY di telefon anda', 'Install FRUIT MY on your phone');
    q('.tutCard p').textContent = L('Main terus dari skrin utama, skrin penuh seperti aplikasi. Kebun anda terus tumbuh walaupun anda tutup game.', 'Play straight from your Home Screen, full screen like an app. Your garden keeps growing while the game is closed.');
    const btns = q('.tutBtns');
    btns.innerHTML = '<button class="pbtn gold" data-i>' + L('Pasang aplikasi', 'Install app') + '</button><button class="pbtn alt" data-s>' + L('Langkau', 'Skip') + '</button>';
    btns.querySelector('[data-i]').onclick = async () => { await install(g.hud); end(); };
    btns.querySelector('[data-s]').onclick = () => end();
    requestAnimationFrame(() => place(btns.querySelector('[data-i]').getBoundingClientRect(), false));
  }
  function end() {
    phase = 'end';
    writePrefs(KEY, {...readPrefs(KEY), end: true});
    q('.tutBtns').innerHTML = '';
    card.classList.add('mid');
    Object.values(dims).forEach(d => show(d, false)); show(ring, false); show(hand, false);
    q('.tutCard small').textContent = L('Tutorial selesai', 'Tutorial complete');
    q('.tutCard b').textContent = L('Kebun anda sudah sedia. Selamat bermain!', 'Your garden is ready. Have fun!');
    q('.tutCard p').textContent = '';
    sfx.ui?.('sell');
    setTimeout(stop, 3500);
  }
  function place(r, holdHint, under) {
    const o = root.getBoundingClientRect(), W = o.width, H = o.height;
    const x = r.left + r.width / 2 - o.left, y = r.top + r.height / 2 - o.top;
    const below = under || y < H * 0.55;                 // hand under the target, pointing up; else above, pointing down
    hand.style.left = x + 'px';
    hand.style.top = (below ? r.bottom - o.top - 6 : r.top - o.top + 6) + 'px';
    hand.classList.toggle('down', !below);
    hand.classList.toggle('hold', !!holdHint);
    show(hand, true);
    return {x, y, W, H};
  }
  let last = '', lostSince = 0, cardText = '';
  function tick() {
    if (phase === 'end') return;
    const host = $('dialog.jetty[open]') || $('dialog.cave[open]') || $('dialog.jLoad[open]') || document.body;
    if (root.parentNode !== host) host.append(root);
    const p = sending && phase === 'steps' && performance.now() - sending > 200 ? {title: L('Sekejap…', 'One moment…'), text: L('Sedang menyimpan.', 'Saving.')} : plan();
    root.hidden = !p;
    document.body.dataset.tut = phase === 'steps' && current() === 'eggs' && !moreDone ? 'more' : phase;
    if (!p) return;
    if (p.install) {
      if (installed()) return end();
      return installCard();
    }
    const total = steps.length + 3;   // and: plant all, the cave, the tour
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
      paintCard(true, p, total);
      return;
    }
    lostSince = 0;
    const r0 = el.getBoundingClientRect(), r1 = p.also && seen(p.also) ? p.also.getBoundingClientRect() : r0;
    const r = {left: Math.min(r0.left, r1.left), top: Math.min(r0.top, r1.top), right: Math.max(r0.right, r1.right), bottom: Math.max(r0.bottom, r1.bottom)};
    r.width = r.right - r.left; r.height = r.bottom - r.top;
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
    paintCard((r.top + r.height / 2 - o.top) > o.height * 0.42, p, total);
  }
  const timer = setInterval(tick, 250);
  const soon = () => { setTimeout(tick, 60); setTimeout(tick, 400); };
  addEventListener('resize', tick);
  addEventListener('pointerup', soon, true);
  function stop() {
    clearInterval(timer); removeEventListener('resize', tick); removeEventListener('pointerup', soon, true);
    document.removeEventListener('fm:catch', onCatch);
    document.removeEventListener('click', onEquip, true);
    root.remove(); marker.remove(); delete document.body.dataset.tut;
  }
  tick();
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
