// Owner admin panel (online mode). Shown only to the owner, and every action
// is checked again on the server (public.admin, public.admin_moderate), which
// refuses anyone not in private.admins. Nothing here can grant coins. The owner's
// test prizes (public.admin_grant) go to the owner's own account only, which then
// counts as a test account (no rankings, announcements or finder numbers).
import {icon} from './icons.js';
import {sfx} from '../audio/sfx.js';
import {openGarden, chatRefresh} from './social.js';
import {PETS, MUTATION_ORDER, eggName} from '../config/gameConfig.js';
import {ALL_FRUITS} from '../fruitInfo.js';
import {names as JETTY_NAMES, tier as jettyTier, tiers as JETTY_TIERS} from '../../jeti/catalog.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const num = v => Number(v || 0).toLocaleString('en-US');
const when = ms => ms ? new Date(ms).toLocaleString('ms-MY', {timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'}) : '-';
const ago = ms => {
  if (!ms) return 'tidak pernah';
  const s = (Date.now() - ms) / 1000;
  return s < 120 ? 'dalam talian' : s < 3600 ? Math.floor(s / 60) + ' minit lalu' : s < 86400 ? Math.floor(s / 3600) + ' jam lalu' : Math.floor(s / 86400) + ' hari lalu';
};
const REASON = {
  harvest: 'Kutip kebun', sell_seeds: 'Jual benih', hatch_egg: 'Tetas telur', unlock_plot: 'Buka petak', tutorial: 'Tutorial',
  daily_login: 'Ganjaran harian', admin_restore: 'Pulih dari sandaran', jetty_sale: 'Jual ikan', sea_chest: 'Peti dasar laut', sea_pearls: 'Mutiara', sea_night: 'Hadiah S Kelong', sea_boat: 'Naik taraf bot', cave_sale: 'Jual kristal', stall_order: 'Pesanan Gerai', shop_item: 'Barang harian Kedai', shop_upgrade: 'Naik taraf Kedai', jetty_combo: 'Bonus combo', jetty_mission: 'Misi Jeti', boss: 'Ganjaran Bos Ikan', admin_grant: 'Pemberian admin', visitor: 'Pelawat kebun', decor: 'Hiasan kebun', decor_refund: 'Pulangan hiasan', cosmetic: 'Gaya pemain', garden_mission: 'Misi kebun', pet_sale: 'Jual pet',
};
const reason = r => REASON[r] || r;
const ACTION = {
  mute: 'Mute', unmute: 'Unmute', ban: 'Ban', unban: 'Unban', hide: 'Sorok mesej', announce: 'Pengumuman', clear_notice: 'Padam pengumuman',
  maintenance_on: 'Penyelenggaraan HIDUP', maintenance_off: 'Penyelenggaraan MATI', test_on: 'Tanda akaun ujian', test_off: 'Buang tanda ujian',
  clear_errors: 'Padam senarai ralat', backup_now: 'Ambil sandaran', backup_download: 'Muat turun sandaran', restore: 'Pulihkan pemain', clear_chat: 'Kosongkan chat global', grant: 'Hadiah ujian (owner)',
};
const TABS = [['overview', 'Ringkasan'], ['economy', 'Ekonomi'], ['feedback', 'Maklum balas'], ['players', 'Pemain'], ['reports', 'Laporan'], ['coins', 'Transaksi'], ['log', 'Log'], ['errors', 'Ralat'], ['backup', 'Sandaran'], ['server', 'Server'], ['test', 'Ujian']];

export function openAdmin(hud, tab = 'overview', arg) {
  const S = hud.game.social;
  const ask = async (action, args) => {
    let r; try { r = await S.admin(action, args); } catch (e) { r = {error: e.message}; }
    if (r?.error) hud.toast(r.error, 3200);
    return r?.error ? null : r;
  };
  hud.openSheet(`
    <div class="raw ad">
      <h2>${icon('settings')} Panel Admin</h2>
      <div class="seg ad-tabs">${TABS.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="adBody"><p class="lead">Memuatkan…</p></div>
      <p class="note">Hanya pemilik boleh membuka panel ini. Setiap tindakan disahkan oleh server dan direkod dalam Log.</p>
    </div>`, el => {
    const body = el.querySelector('#adBody');
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { sfx.ui('tab'); openAdmin(hud, b.dataset.t); });
    const go = {overview, economy, feedback, players, reports, coins, log, errors, backup, server, test}[tab];
    go(body, arg);
  }, 'admin');

  // ------------------------------------------------------------ ekonomi (owner request 2026-12-23)
  async function economy(body) {
    const r = await ask('economy'); if (!r) return;
    const peak = Math.max(1, ...r.days.map(d => Math.max(d.in, d.out)));
    const bar = (v, cls) => `<i class="ad-bar ${cls}" style="width:${Math.max(v ? 3 : 0, Math.round(v / peak * 100))}%"></i>`;
    const short = d => new Date(d + 'T00:00:00').toLocaleDateString('ms-MY', {day: '2-digit', month: 'short'});
    body.innerHTML = `
      <p class="lead">Angka harian (waktu Malaysia) tanpa akaun ujian. Coin masuk tidak termasuk pemberian admin.</p>
      <h4>Masuk dan keluar, 14 hari</h4>
      <div class="list ad-table ad-econ">${r.days.map(d => `<div class="ad-row">
        <span>${short(d.day)}<small>${num(d.active)} aktif · ${num(d.newPlayers)} baharu</small></span>
        <span class="ad-bars">${bar(d.in, 'in')}${bar(d.out, 'out')}</span>
        <b><em class="pos">+${num(d.in)}</em><em class="neg">-${num(d.out)}</em></b></div>`).join('')}</div>
      <h4>Amaran: pendapatan kebun luar biasa (24 jam)</h4>
      <p class="lead">Pemain yang mengutip lebih 1.5 kali ganda daripada had kebun mereka sekarang. Boleh jadi mereka menukar tanaman, tetapi elok disemak.</p>
      <div class="list ad-table">${r.flags.length ? r.flags.map(x => `<button class="ad-row" data-p="${x.publicId}"><span>${esc(x.username)} <small>ID ${x.publicId}</small></span><small>had ${num(x.maxDay)}/hari</small><b class="neg">${num(x.got)} (${x.ratio}x)</b></button>`).join('') : '<p class="lead">Tiada amaran. Semua pendapatan kebun dalam had.</p>'}</div>
      <h4>Sumber dan perbelanjaan coin, 7 hari</h4>
      <div class="list ad-table">${r.reasons7d.length ? r.reasons7d.map(x => `<div class="ad-row"><span>${esc(reason(x.reason))}</span><small>${num(x.n)} kali</small><b class="${x.total < 0 ? 'neg' : 'pos'}">${x.total > 0 ? '+' : ''}${num(x.total)}</b></div>`).join('') : '<p class="lead">Tiada transaksi.</p>'}</div>
      <h4>Pemain paling kaya</h4>
      <p class="lead">Median coin semua pemain: <b>${num(r.median)}</b></p>
      <div class="list ad-table">${r.richest.map(x => `<button class="ad-row" data-p="${x.publicId}"><span>${esc(x.username)} <small>ID ${x.publicId} · akaun ${x.ageHours < 48 ? x.ageHours + ' jam' : Math.floor(x.ageHours / 24) + ' hari'}</small></span><small>${num(x.rolls)} roll</small><b>${num(x.coins)}</b></button>`).join('')}</div>`;
    body.querySelectorAll('[data-p]').forEach(b => b.onclick = () => openAdmin(hud, 'players', +b.dataset.p));
  }

  // ------------------------------------------------------------ ringkasan
  async function overview(body) {
    const r = await ask('overview'); if (!r) return;
    const st = r.status || {};
    const card = (label, v, sub = '') => `<div class="ad-stat"><small>${label}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
    body.innerHTML = `
      <button class="ad-row ad-fbNew" id="adFbNew" hidden></button>
      ${st.maintenance?.on ? '<p class="ad-warn">Mod penyelenggaraan sedang HIDUP. Pemain tidak boleh bermain.</p>' : ''}
      <div class="ad-stats">
        ${card('Pemain', num(r.players), `${num(r.google)} Google · ${num(r.players - r.google)} Guest`)}
        ${card('Dalam talian', num(r.online))}
        ${card('Baharu hari ini', num(r.newToday))}
        ${card('Aktif 7 hari', num(r.active7d))}
        ${card('Coin pemain', num(r.coinsTotal))}
        ${card('Jumlah roll', num(r.rollsTotal))}
        ${card('Coin masuk 24j', '+' + num(r.in24h))}
        ${card('Coin keluar 24j', '-' + num(r.out24h))}
        ${card('Diban / Mute', `${num(r.banned)} / ${num(r.muted)}`)}
        ${card('Laporan 7 hari', num(r.reports7d))}
        ${card('Ralat 24 jam', num(r.errors24h), 'dari browser pemain')}
      </div>
      <h4>Aliran coin 24 jam</h4>
      <div class="list ad-table">${r.reasons24h.length ? r.reasons24h.map(x => `<div class="ad-row"><span>${esc(reason(x.reason))}</span><small>${num(x.n)} kali</small><b class="${x.total < 0 ? 'neg' : 'pos'}">${x.total > 0 ? '+' : ''}${num(x.total)}</b></div>`).join('') : '<p class="lead">Tiada transaksi.</p>'}</div>
      <h4>Paling banyak dapat coin (24 jam)</h4>
      <p class="lead">Semak pemain dengan jumlah luar biasa untuk mengesan penipuan.</p>
      <div class="list ad-table">${r.topEarners24h.length ? r.topEarners24h.map(x => `<button class="ad-row" data-p="${x.publicId}"><span>${esc(x.username)} <small>ID ${x.publicId}</small></span><b class="pos">+${num(x.gained)}</b></button>`).join('') : '<p class="lead">Tiada.</p>'}</div>
      ${r.testAccounts ? `<p class="note">${num(r.testAccounts)} akaun ujian tidak dikira dalam angka di atas.</p>` : ''}`;
    body.querySelectorAll('[data-p]').forEach(b => b.onclick = () => openAdmin(hud, 'players', +b.dataset.p));
    // New player feedback, shown on top so it is never missed.
    S.adminFeedback?.('list', {status: 'new'}).then(f => {
      const b = body.querySelector('#adFbNew'), n = f?.counts?.new || 0;
      if (!b || !n) return;
      b.hidden = false; b.innerHTML = `<span><b>${num(n)} maklum balas baharu</b> <small>daripada pemain</small></span><b class="pos">Baca ›</b>`;
      b.onclick = () => openAdmin(hud, 'feedback', {status: 'new'});
    }, () => {});
  }

  // ------------------------------------------------------------ pemain
  async function players(body, publicId) {
    if (publicId) return player(body, publicId);
    body.innerHTML = `<form class="ad-search"><input id="adQ" placeholder="Nama atau ID pemain" autocomplete="off" maxlength="20"><button class="pbtn">Cari</button></form>
      <div class="list" id="adRes"><p class="lead">Memuatkan…</p></div>`;
    const res = body.querySelector('#adRes');
    const find = async q => {
      const r = await ask('search', {q}); if (!r) return;
      res.innerHTML = r.rows.length ? r.rows.map(p => `<button class="ad-row" data-p="${p.publicId}">
          <span>${esc(p.username)} <small>ID ${p.publicId} · ${p.guest ? 'Guest' : 'Google'}${p.test ? ' · ujian' : ''}</small></span>
          <small>${p.bannedUntil ? '<i class="ad-tag ban">BAN</i>' : ''}${p.mutedUntil ? '<i class="ad-tag">MUTE</i>' : ''} ${ago(p.lastOnline)}</small>
          <b>${num(p.coins)}</b></button>`).join('') : '<p class="lead">Tiada pemain dijumpai.</p>';
      res.querySelectorAll('[data-p]').forEach(b => b.onclick = () => openAdmin(hud, 'players', +b.dataset.p));
    };
    body.querySelector('form').onsubmit = e => { e.preventDefault(); find(body.querySelector('#adQ').value); };
    find('');
  }

  async function player(body, publicId) {
    const p = await ask('player', {publicId}); if (!p) return void (body.innerHTML = '<p class="lead">Pemain tidak dijumpai.</p>');
    const live = p.plots.filter(x => x.unlocked);
    body.innerHTML = `
      <button class="ad-back" id="adBack">‹ Senarai pemain</button>
      <div class="ad-head"><b>${esc(p.username)}</b><small>ID ${p.publicId} · ${p.guest ? 'Guest' : 'Google'} · Level ${p.level} · ${ago(p.lastOnline)}</small>
        <small>Daftar ${when(p.createdAt)}${p.test ? ' · <i class="ad-tag">AKAUN UJIAN</i>' : ''}</small>
        ${p.bannedUntil ? `<p class="ad-warn">Diban hingga ${when(p.bannedUntil)}${p.sanctionReason ? ' · ' + esc(p.sanctionReason) : ''}</p>` : ''}
        ${p.mutedUntil ? `<p class="ad-warn">Mute hingga ${when(p.mutedUntil)}</p>` : ''}</div>
      <div class="ad-stats">
        <div class="ad-stat"><small>Coin</small><b>${num(p.coins)}</b></div>
        <div class="ad-stat"><small>Roll</small><b>${num(p.rolls)}</b></div>
        <div class="ad-stat"><small>Pendapatan kebun</small><b>${num(p.incomeTotal)}</b></div>
        <div class="ad-stat"><small>Petak</small><b>${live.length}/9</b><em>${live.filter(x => x.fruit).length} ditanam</em></div>
        <div class="ad-stat"><small>Ikan ditangkap</small><b>${num(p.jetty?.caught)}</b></div>
        <div class="ad-stat"><small>Streak log masuk</small><b>${p.streak?.streak ?? 0}</b></div>
      </div>
      <div class="btnrow"><button class="pbtn alt" id="adVisit">Lawat kebun</button><button class="pbtn alt" id="adRestore">Pulihkan</button><button class="pbtn alt" id="adTest">${p.test ? 'Buang tanda ujian' : 'Tanda akaun ujian'}</button></div>
      <h4>Tindakan</h4>
      <input id="adWhy" class="ad-input" maxlength="120" placeholder="Sebab (pilihan, direkod dalam Log)">
      <div class="ad-acts">
        <button class="pbtn alt" data-a="mute" data-m="60">Mute 1 jam</button><button class="pbtn alt" data-a="mute" data-m="1440">Mute 1 hari</button>
        <button class="pbtn alt" data-a="unmute">Unmute</button>
        <button class="pbtn red" data-a="ban" data-m="1440">Ban 1 hari</button><button class="pbtn red" data-a="ban" data-m="10080">Ban 7 hari</button>
        <button class="pbtn red" data-a="ban" data-m="525600">Ban 1 tahun</button><button class="pbtn alt" data-a="unban">Unban</button>
      </div>
      <h4>Kebun</h4>
      <div class="list ad-table">${live.map(x => `<div class="ad-row"><span>Petak ${x.plot}</span><small>${x.fruit ? esc(x.fruit) + (x.mutation !== 'normal' ? ' · ' + esc(x.mutation) : '') : 'kosong'}</small><b>${x.fruit ? (x.mature ? num(x.rate / 2) + '/5s' : 'tumbuh') : ''}</b></div>`).join('')}</div>
      <h4>Benih (${p.seeds.length} jenis)</h4>
      <div class="list ad-table ad-scroll">${p.seeds.length ? p.seeds.map(x => `<div class="ad-row"><span>${esc(x.name)}${x.locked ? ' (kunci)' : ''}</span><small>${esc(x.rarity)} · ${esc(x.mutation)}</small><b>×${num(x.count)}</b></div>`).join('') : '<p class="lead">Tiada benih.</p>'}</div>
      <h4>Pet (${p.pets.length})</h4>
      <div class="list ad-table ad-scroll">${p.pets.length ? p.pets.map(x => `<div class="ad-row"><span>${esc(x.name)}${x.shiny ? ' ✦' : ''}${x.equipped ? ' <i class="ad-tag">DIPAKAI</i>' : ''}</span><small>${esc(x.rarity)}</small><small>${when(x.at)}</small></div>`).join('') : '<p class="lead">Tiada pet.</p>'}</div>
      <h4>Transaksi coin terkini</h4>
      <div class="list ad-table ad-scroll">${txRows(p.transactions, false)}</div>`;
    body.querySelector('#adBack').onclick = () => openAdmin(hud, 'players');
    body.querySelector('#adVisit').onclick = () => openGarden(hud, p.publicId, () => openAdmin(hud, 'players', p.publicId));
    body.querySelector('#adRestore').onclick = () => restoreFor(body, p);
    body.querySelector('#adTest').onclick = async () => {
      if (await ask('test_flag', {publicId: p.publicId, on: !p.test})) { hud.toast(p.test ? 'Tanda ujian dibuang.' : 'Ditanda sebagai akaun ujian. Tidak dikira dalam ranking.', 2600); player(body, publicId); }
    };
    body.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      const a = b.dataset.a, why = body.querySelector('#adWhy').value.trim() || null;
      if (a === 'ban' && !confirm(`Ban ${p.username} (ID ${p.publicId})? Pemain ini tidak boleh bermain sehingga tempoh tamat.`)) return;
      let r; try { r = await S.moderate(a, p.publicId, b.dataset.m ? +b.dataset.m : null, why); } catch (e) { r = {error: e.message}; }
      if (r?.error) return hud.toast(r.error, 3000);
      sfx.ui('on'); hud.toast(b.textContent + ': ' + p.username, 2400); player(body, publicId);
    });
  }

  function txRows(rows, who = true) {
    return rows.length ? rows.map(x => `<div class="ad-row"><span>${esc(reason(x.reason))}${x.admin ? ' <i class="ad-tag">ADMIN</i>' : ''}${who ? ` <small>${esc(x.username)} · ID ${x.publicId}</small>` : ''}</span>
      <small>${when(x.at)} · baki ${num(x.balance)}</small><b class="${x.delta < 0 ? 'neg' : 'pos'}">${x.delta > 0 ? '+' : ''}${num(x.delta)}</b></div>`).join('')
      : '<p class="lead">Tiada transaksi.</p>';
  }

  // ------------------------------------------------------------ laporan
  async function reports(body) {
    const r = await ask('reports'); if (!r) return;
    body.innerHTML = r.rows.length ? `<div class="list">${r.rows.map(x => `<div class="ad-rep${x.hidden ? ' done' : ''}">
        <p>"${esc(x.body)}"</p>
        <small>Oleh <b>${esc(x.author)}</b> (ID ${x.authorId}) · dilaporkan oleh ${esc(x.reporter)} · ${when(x.at)}${x.reason && x.reason !== 'chat' ? ' · ' + esc(x.reason) : ''}</small>
        <div class="btnrow">${x.hidden ? '<i class="ad-tag">DISOROK</i>' : `<button class="pbtn alt" data-hide="${x.messageId}">Sorok mesej</button>`}
          <button class="pbtn alt" data-mute="${x.authorId}">Mute 1 jam</button><button class="pbtn alt" data-p="${x.authorId}">Lihat pemain</button></div>
      </div>`).join('')}</div>` : '<p class="lead">Tiada laporan.</p>';
    body.querySelectorAll('[data-hide]').forEach(b => b.onclick = async () => {
      const x = await S.moderate('hide', null, null, null, +b.dataset.hide).catch(e => ({error: e.message}));
      if (x?.error) return hud.toast(x.error); hud.toast('Mesej disorok.'); openAdmin(hud, 'reports');
    });
    body.querySelectorAll('[data-mute]').forEach(b => b.onclick = async () => {
      const x = await S.moderate('mute', +b.dataset.mute, 60, 'Laporan chat').catch(e => ({error: e.message}));
      hud.toast(x?.error || 'Pemain di-mute 1 jam.');
    });
    body.querySelectorAll('[data-p]').forEach(b => b.onclick = () => openAdmin(hud, 'players', +b.dataset.p));
  }

  // ------------------------------------------------------------ transaksi
  async function coins(body, filter = '') {
    body.innerHTML = `<div class="chips ad-chips">${['', 'harvest', 'sell_seeds', 'hatch_egg', 'unlock_plot', 'tutorial', 'daily_login', 'jetty_sale', 'jetty_mission', 'jetty_combo']
      .map(k => `<button class="chip" data-r="${k}" aria-pressed="${k === filter}">${k ? reason(k) : 'Semua'}</button>`).join('')}</div>
      <div class="list ad-table" id="adTx"><p class="lead">Memuatkan…</p></div>`;
    body.querySelectorAll('[data-r]').forEach(b => b.onclick = () => coins(body, b.dataset.r));
    const r = await ask('transactions', {reason: filter, limit: 150}); if (!r) return;
    body.querySelector('#adTx').innerHTML = txRows(r.rows);
  }

  // ------------------------------------------------------------ log
  async function log(body) {
    const r = await ask('log'); if (!r) return;
    body.innerHTML = `<div class="list ad-table">${r.rows.length ? r.rows.map(x => `<div class="ad-row"><span>${esc(ACTION[x.action] || x.action)}${x.target ? ` <small>${esc(x.target)} · ID ${x.targetId}</small>` : ''}</span>
      <small>${when(x.at)}${x.minutes ? ' · ' + num(x.minutes) + ' min' : ''}</small><small>${esc(x.reason || '')}</small></div>`).join('') : '<p class="lead">Log kosong.</p>'}</div>`;
  }

  // ------------------------------------------------------------ ralat
  async function errors(body) {
    const r = await ask('errors'); if (!r) return;
    const KIND = {error: 'Ralat skrip', promise: 'Ralat skrip', server: 'Server gagal', network: 'Tiada sambungan', load: 'Gagal dimuat'};
    body.innerHTML = `<p class="lead">Ralat yang berlaku dalam browser pemain, 7 hari terakhir. Ralat sama dikumpulkan.</p>
      ${r.rows.length ? `<div class="list">${r.rows.map((x, i) => `<div class="ad-rep">
          <p><i class="ad-tag${x.kind === 'server' || x.kind === 'error' || x.kind === 'promise' ? ' ban' : ''}">${KIND[x.kind] || esc(x.kind)}</i> ${esc(x.message)}</p>
          <small>${num(x.hits)} kali · ${num(x.players)} pemain · terakhir ${when(x.last)}${x.source ? ' · ' + esc(x.source) : ''}</small>
          ${x.stack || x.ua ? `<details><summary>Butiran</summary><pre class="ad-pre">${esc(x.stack || '')}
${esc(x.page || '')}
${esc(x.ua || '')}</pre></details>` : ''}
        </div>`).join('')}</div>
        <div class="btnrow"><button class="pbtn alt" id="adClrErr">Padam senarai ralat</button></div>` : '<p class="lead">Tiada ralat. Bagus!</p>'}`;
    const c = body.querySelector('#adClrErr');
    if (c) c.onclick = async () => { if (confirm('Padam semua ralat dalam senarai?') && await ask('clear_errors')) { hud.toast('Senarai ralat dipadam.'); openAdmin(hud, 'errors'); } };
  }

  // ------------------------------------------------------------ maklum balas pemain
  async function feedback(body, arg) {
    const f = arg || {status: 'open'};
    let r; try { r = await S.adminFeedback('list', f); } catch (e) { r = {error: e.message}; }
    if (!r || r.error) { body.innerHTML = `<p class="lead">${esc(r?.error || 'Gagal dimuat.')}</p>`; return; }
    const K = {bug: 'Pepijat', lag: 'Lag / panas', delay: 'Lambat', idea: 'Cadangan', other: 'Lain-lain'};
    const ST = {new: 'Baharu', read: 'Dibaca', done: 'Selesai'};
    const c = r.counts || {};
    const chip = (label, args, on) => `<button class="chip" data-f='${esc(JSON.stringify(args))}' aria-pressed="${on}">${label}</button>`;
    const same = a => (a.status || 'open') === (f.status || 'open') && (a.kind || null) === (f.kind || null);
    const dev = d => {
      if (!d || typeof d !== 'object') return '';
      const ua = String(d.ua || '');
      const model = (ua.match(/\(([^)]+)\)/) || [])[1] || ua;
      return [model, d.screen && 'skrin ' + d.screen, d.dpr && 'dpr ' + d.dpr, d.mem && d.mem + ' GB RAM', d.cpu && d.cpu + ' teras',
        d.fps && d.fps + ' fps', d.net && 'rangkaian ' + d.net, d.app ? 'aplikasi (PWA)' : 'browser'].filter(Boolean).map(esc).join(' · ');
    };
    body.innerHTML = `
      <p class="lead">Mesej daripada pemain: pepijat, lag, kelambatan dan cadangan. Maklumat telefon dilampirkan secara automatik.</p>
      <div class="chips">
        ${chip(`Terbuka ${num(c.open)}`, {status: 'open'}, same({status: 'open'}))}
        ${chip(`Baharu ${num(c.new)}`, {status: 'new'}, same({status: 'new'}))}
        ${chip(`Semua ${num(c.all)}`, {status: 'all'}, same({status: 'all'}))}
      </div>
      <div class="chips">
        ${['bug', 'lag', 'delay', 'idea'].map(k => chip(`${K[k]} ${num(c[k])}`, {status: 'open', kind: k}, same({status: 'open', kind: k}))).join('')}
      </div>
      ${r.items.length ? `<div class="list">${r.items.map(x => `<div class="ad-rep ad-fb ${x.status}">
          <p><i class="ad-tag k-${esc(x.kind)}">${K[x.kind] || esc(x.kind)}</i> <i class="ad-tag">${ST[x.status] || esc(x.status)}</i>
            <button class="ad-link" data-p="${x.publicId || ''}">${esc(x.username || 'Pemain dipadam')}${x.publicId ? ' #' + x.publicId : ''}</button>
            <small>· ${when(x.at)}${x.screen ? ' · skrin terakhir: ' + esc(({kebun: 'Kebun', jeti: 'Jeti', seeds: 'Benih', pets: 'Pet', 'pet-preview': 'Pet', plot: 'Petak', index: 'Indeks', chat: 'Chat'})[x.screen] || x.screen) : ''}${x.fromUser > 1 ? ' · ' + num(x.fromUser) + ' mesej' : ''}</small></p>
          <p class="body">${esc(x.body)}</p>
          <details><summary>Telefon</summary><small>${dev(x.device)}</small><pre class="ad-pre">${esc(x.device?.ua || '')}</pre></details>
          <div class="btnrow">
            ${x.status !== 'read' ? `<button class="pbtn alt" data-set="read" data-id="${x.id}">Tanda dibaca</button>` : ''}
            ${x.status !== 'done' ? `<button class="pbtn" data-set="done" data-id="${x.id}">Selesai</button>` : `<button class="pbtn alt" data-set="new" data-id="${x.id}">Buka semula</button>`}
          </div>
        </div>`).join('')}</div>` : '<p class="lead">Tiada maklum balas dalam senarai ini.</p>'}`;
    body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { sfx.ui('tab'); feedback(body, JSON.parse(b.dataset.f)); });
    body.querySelectorAll('[data-p]').forEach(b => { if (b.dataset.p) b.onclick = () => openAdmin(hud, 'players', +b.dataset.p); });
    body.querySelectorAll('[data-set]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      let res; try { res = await S.adminFeedback('set', {id: +b.dataset.id, status: b.dataset.set}); } catch (e) { res = {error: e.message}; }
      if (res?.error) { hud.toast(res.error); b.disabled = false; return; }
      sfx.ui('tap'); feedback(body, f);
    });
  }

  // ------------------------------------------------------------ sandaran
  const size = b => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
  async function backup(body) {
    const r = await ask('backups'); if (!r) return;
    body.innerHTML = `
      <p class="lead">Server mengambil salinan data semua pemain setiap hari pada 4:17 pagi. ${r.keepDays} salinan terakhir disimpan.
        Pelan percuma Supabase tiada sandaran sendiri, jadi inilah sandaran game anda.</p>
      ${r.scheduled ? '' : '<p class="ad-warn">Jadual harian belum aktif di server ini.</p>'}
      <div class="ad-stats"><div class="ad-stat"><small>Saiz pangkalan data</small><b>${size(r.dbBytes)}</b><em>had pelan percuma 500 MB</em></div>
        <div class="ad-stat"><small>Sandaran disimpan</small><b>${r.rows.length}</b></div></div>
      <div class="btnrow"><button class="pbtn gold" id="adBkNow">Ambil sandaran sekarang</button></div>
      <div class="list ad-table">${r.rows.map(x => `<div class="ad-row"><span>#${x.id} · ${when(x.at)} <small>${x.kind === 'auto' ? 'harian' : 'manual'}</small></span>
        <small>${num(x.players)} pemain · ${size(x.bytes)}</small><button class="pbtn alt ad-mini" data-dl="${x.id}">Muat turun</button></div>`).join('') || '<p class="lead">Belum ada sandaran.</p>'}</div>
      <p class="note">Muat turun menyimpan fail salinan di telefon atau komputer anda, sebagai sandaran di luar server. Simpan fail ini dengan selamat: ia mengandungi data permainan semua pemain (tiada email atau kata laluan).
        Untuk memulihkan seorang pemain, buka pemain itu di tab Pemain dan tekan Pulihkan.</p>`;
    body.querySelector('#adBkNow').onclick = async e => {
      e.currentTarget.disabled = true;
      if (await ask('backup_now')) { sfx.ui('saved'); hud.toast('Sandaran diambil.'); }
      openAdmin(hud, 'backup');
    };
    body.querySelectorAll('[data-dl]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      const d = await ask('backup_download', {backup: +b.dataset.dl}); b.disabled = false; if (!d) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(d)], {type: 'application/json'}));
      const a = Object.assign(document.createElement('a'), {href: url, download: `fruitmy-sandaran-${d.backup}-${String(d.takenAt).slice(0, 10)}.json`});
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      hud.toast('Fail sandaran dimuat turun.');
    });
  }

  async function restoreFor(body, p) {
    const r = await ask('backup_player', {publicId: p.publicId}); if (!r) return;
    body.innerHTML = `<button class="ad-back" id="adBack">‹ ${esc(p.username)}</button>
      <h4>Pulihkan ${esc(p.username)} dari sandaran</h4>
      <p class="lead">Kebun, benih, pet, coin dan beg Jeti pemain ini akan diganti dengan salinan yang dipilih. Sekarang: ${num(p.coins)} coin, ${num(p.rolls)} roll.
        Perubahan coin direkod dalam transaksi sebagai "Pulih dari sandaran".</p>
      <div class="list ad-table">${r.rows.map(x => `<button class="ad-row" data-b="${x.id}"><span>#${x.id} · ${when(x.at)}</span>
        <small>${num(x.rolls)} roll · ${x.seeds} jenis benih · ${x.pets} pet</small><b>${num(x.coins)}</b></button>`).join('') || '<p class="lead">Pemain ini tiada dalam mana-mana sandaran.</p>'}</div>`;
    body.querySelector('#adBack').onclick = () => openAdmin(hud, 'players', p.publicId);
    body.querySelectorAll('[data-b]').forEach(b => b.onclick = async () => {
      if (!confirm(`Pulihkan ${p.username} (ID ${p.publicId}) dari sandaran #${b.dataset.b}? Data sekarang pemain ini akan diganti.`)) return;
      const x = await ask('restore', {publicId: p.publicId, backup: +b.dataset.b}); if (!x) return;
      sfx.ui('saved'); hud.toast(`${p.username} dipulihkan · ${num(x.coins)} coin`, 3000); openAdmin(hud, 'players', p.publicId);
    });
  }

  // ------------------------------------------------------------ server
  // ------------------------------------------------------------ ujian (owner only, tiada ganjaran)
  // Plays the real animations without any server call: no seed, pet, coin or roll is given.
  function test(body) {
    const g = hud.game, R = [['common', 'Common'], ['uncommon', 'Uncommon'], ['rare', 'Rare'], ['epic', 'Epic'],
      ['legendary', 'Legendary'], ['mythic', 'Mythic'], ['secret', 'Secret']];
    const C = {common: '#c9d4cf', uncommon: '#6fe38a', rare: '#5cb8ff', epic: '#c084fc', legendary: '#ffc94a', mythic: '#ff5b5b', secret: '#f4f4f4'};
    const pets = PETS.filter(p => ['legendary', 'mythic', 'secret'].includes(p.rarity));
    body.innerHTML = `
      <h4>Gacha buah (masuk ke Benih anda)</h4>
      <p class="lead">Tekan satu rarity: anda dapat satu buah rawak dari rarity itu dengan mutasi rawak, dan animasinya dimainkan. Benih betul-betul masuk ke akaun anda.</p>
      <div class="pv">${R.map(([k, l]) => `<button data-fr="${k}" style="--rc:${C[k]}">${l}</button>`).join('')}</div>
      <h4>Gacha pet (masuk ke Pet saya)</h4>
      <p class="lead">Pet Legendary, Mythic dan Secret, termasuk pet Jeti. Pet betul-betul masuk ke akaun anda.</p>
      <div class="pv">${pets.map(p => `<button data-pet="${esc(p.id)}" style="--rc:${C[p.rarity]}">${esc(p.name)}</button>`).join('') || '<p class="lead">-</p>'}</div>
      <label class="ad-row"><input type="checkbox" id="adShiny"> Shiny</label>
      <h4>Hadiah ujian sebenar (masuk ke akaun anda)</h4>
      <p class="ad-warn">Item ini betul-betul masuk ke Benih, Pet saya atau Beg Ikan anda, supaya anda boleh uji tanam, pakai dan jual.
        Akaun anda akan ditanda sebagai <b>akaun ujian</b>: tidak masuk ranking, pengumuman global dan nombor penemu #.</p>
      <div class="ad-acts"><select id="gFruit" class="ad-input">${R.map(([k, l]) => `<optgroup label="${l}">${ALL_FRUITS.filter(f => f.rarity === k).map(f => `<option value="${esc(f.id)}">${esc(f.name)}${f.jetty !== undefined ? ' (Jeti)' : f.cave ? ' (Gua)' : ''}</option>`).join('')}</optgroup>`).join('')}</select>
        <select id="gMut" class="ad-input">${MUTATION_ORDER.map(m => `<option value="${m}">${m[0].toUpperCase() + m.slice(1)}</option>`).join('')}</select>
        <button class="pbtn gold" id="gFruitGo">Dapatkan benih</button></div>
      <div class="ad-acts"><select id="gPet" class="ad-input">${R.map(([k, l]) => `<optgroup label="${l}">${PETS.filter(p => p.rarity === k).map(p => `<option value="${esc(p.id)}">${esc(p.name)}${p.egg === 'jetty' ? ' (Jeti)' : p.egg === 'cave' ? ' (Gua)' : ''}</option>`).join('')}</optgroup>`).join('')}</select>
        <label class="ad-row"><input type="checkbox" id="gShiny"> Shiny</label>
        <button class="pbtn gold" id="gPetGo">Dapatkan pet</button></div>
      <div class="ad-acts"><select id="gFish" class="ad-input">${JETTY_NAMES.map((n, i) => `<option value="${i}">${esc(JETTY_TIERS[jettyTier(i)])} · ${esc(n)}</option>`).join('')}</select>
        <button class="pbtn gold" id="gFishGo">Dapatkan tangkapan</button></div>
      <h4>Latihan memancing</h4>
      <p class="lead">Di Jeti Rimba, butang <b>Latihan</b> hanya muncul untuk akaun anda: cuba pergaduhan Legendary, Mythic atau Secret tanpa ganjaran.</p>
      <h4>Pratonton Gua Kristal</h4>
      <p class="lead">Di Gua Kristal, buka <b>Koleksi</b> dan tekan mana-mana gambar: kesan hadiah itu dimainkan tanpa ganjaran dan tanpa menggunakan batu.</p>`;
    // Random mutation with the real odds (fruit picked at random from the roll fruits of that rarity).
    const MUT_ODDS = [['normal', 70], ['gold', 15], ['rainbow', 7], ['diamond', 4], ['toxic', 2], ['galaxy', 1.5], ['void', 0.5]];
    const randomMut = () => { let x = Math.random() * 100; for (const [m, o] of MUT_ODDS) { if ((x -= o) < 0) return m; } return 'normal'; };
    body.querySelectorAll('[data-fr]').forEach(b => b.onclick = () => {
      const list = ALL_FRUITS.filter(f => f.rarity === b.dataset.fr && f.jetty === undefined && !f.cave);
      grant('fruit', list[Math.floor(Math.random() * list.length)].id, randomMut());
    });
    // Real test prizes: the server gives the item, then the game reloads and plays the real animation.
    const grant = async (kind, item, mutation, shiny) => {
      let r; try { r = await S.adminGrant(kind, item, mutation, shiny); } catch (e) { r = {error: e.message}; }
      if (!r || r.error) { hud.toast(r?.error || 'Gagal.', 3200); return; }
      sfx.ui('saved');
      await new Promise(ok => { g.reloadJettyBalance?.(); setTimeout(ok, 900); });
      const seed = r.seed || r.catch?.seed, pet = r.pet || r.catch?.pet;
      const fruit = seed && ALL_FRUITS.find(f => f.id === seed.fruit), def = pet && PETS.find(p => p.id === pet.id);
      hud.closeSheet();
      if (fruit && ['legendary', 'mythic', 'secret'].includes(fruit.rarity))
        g.roll.present({fruit: fruit.id, rarity: fruit.rarity, mutation: seed.mutation, count: seed.count}, 'Seed obtained');
      else if (def && ['legendary', 'mythic', 'secret'].includes(def.rarity))
        g.roll.present({pet: def.id, name: def.name, rarity: def.rarity, shiny: !!pet.shiny, egg: eggName(def.egg)}, 'New companion');
      hud.toast(seed ? `Benih ${fruit?.name || seed.fruit} (${seed.mutation}) masuk ke Benih` : pet ? `${def?.name || pet.id}${pet.shiny ? ' ✦ Shiny' : ''} masuk ke Pet saya`
        : `${JETTY_NAMES[r.catch?.id] || 'Tangkapan'} masuk ke Beg Ikan`, 3200);
    };
    body.querySelector('#gFruitGo').onclick = () => grant('fruit', body.querySelector('#gFruit').value, body.querySelector('#gMut').value);
    body.querySelector('#gPetGo').onclick = () => grant('pet', body.querySelector('#gPet').value, 'normal', body.querySelector('#gShiny').checked);
    body.querySelector('#gFishGo').onclick = () => grant('jetty', body.querySelector('#gFish').value);
    body.querySelectorAll('[data-pet]').forEach(b => b.onclick = () => grant('pet', b.dataset.pet, 'normal', body.querySelector('#adShiny').checked));
  }

  async function server(body) {
    const st = await S.status().catch(() => null) || {};
    const ci = await ask('chat_info') || {};
    const m = st.maintenance || {}, n = st.notice;
    body.innerHTML = `
      <h4>Pengumuman server</h4>
      <p class="lead">Dipaparkan di bahagian atas skrin semua pemain sehingga tamat tempoh.</p>
      ${n ? `<div class="ad-rep"><p>"${esc(n.text)}"</p><small>Tamat ${when(n.until)}</small><div class="btnrow"><button class="pbtn alt" id="adClear">Padam pengumuman</button></div></div>` : ''}
      <textarea id="adText" class="ad-input" maxlength="200" rows="2" placeholder="Contoh: Event durian bermula malam ini jam 9!"></textarea>
      <div class="ad-acts"><select id="adMins" class="ad-input"><option value="30">30 minit</option><option value="60" selected>1 jam</option><option value="360">6 jam</option><option value="1440">1 hari</option><option value="10080">7 hari</option></select>
        <button class="pbtn gold" id="adSend">Hantar pengumuman</button></div>
      <h4>Chat global</h4>
      <p class="lead">Sekarang dipaparkan: <b>${num(ci.messages || 0)}</b> mesej · <b>${num(ci.announcements || 0)}</b> pengumuman${ci.clearedAt ? ` · Kali terakhir dikosongkan ${when(ci.clearedAt)}` : ''}</p>
      <p class="lead">Kosongkan semua mesej dan pengumuman dari chat semua pemain. Mesej yang dilaporkan tetap disimpan dalam tab Laporan sebagai bukti.</p>
      <div class="btnrow"><button class="pbtn red" id="adChat">Kosongkan chat global</button></div>
      <h4>Mod penyelenggaraan</h4>
      <p class="lead">Bila HIDUP, semua pemain kecuali anda melihat skrin penyelenggaraan dan tidak boleh bermain. Kebun tetap tumbuh. Game dibuka semula sendiri bila anda MATIKAN.</p>
      <p class="${m.on ? 'ad-warn' : 'lead'}">Status: <b>${m.on ? 'HIDUP' : 'MATI'}</b>${m.on && m.message ? ' · ' + esc(m.message) : ''}</p>
      ${m.on ? '' : '<input id="adMsg" class="ad-input" maxlength="200" placeholder="Mesej untuk pemain (pilihan), contoh: Kemas kini 15 minit">'}
      <div class="btnrow"><button class="pbtn ${m.on ? 'gold' : 'red'}" id="adMaint">${m.on ? 'Matikan penyelenggaraan' : 'Hidupkan penyelenggaraan'}</button></div>`;
    body.querySelector('#adChat').onclick = async () => {
      if (!confirm('Kosongkan chat global untuk semua pemain? Mesej yang dipadam tidak boleh dipulihkan.')) return;
      const r = await ask('clear_chat'); if (!r) return;
      sfx.ui('saved'); hud.toast(`Chat dikosongkan · ${num(r.deleted)} mesej dipadam${r.kept ? `, ${num(r.kept)} dilaporkan disimpan` : ''}`, 3200);
      chatRefresh(true); openAdmin(hud, 'server');
    };
    const clear = body.querySelector('#adClear');
    if (clear) clear.onclick = async () => { if (await ask('clear_notice')) { hud.toast('Pengumuman dipadam.'); openAdmin(hud, 'server'); } };
    body.querySelector('#adSend').onclick = async () => {
      const text = body.querySelector('#adText').value.trim();
      if (!text) return hud.toast('Tulis pengumuman dahulu.');
      if (await ask('announce', {text, minutes: +body.querySelector('#adMins').value})) { sfx.ui('on'); hud.toast('Pengumuman dihantar.'); openAdmin(hud, 'server'); }
    };
    body.querySelector('#adMaint').onclick = async () => {
      const on = !m.on;
      if (on && !confirm('Hidupkan mod penyelenggaraan? Semua pemain lain akan dikeluarkan dari game sehingga anda matikannya.')) return;
      if (await ask('maintenance', {on, message: body.querySelector('#adMsg')?.value.trim() || ''})) {
        hud.toast(on ? 'Penyelenggaraan HIDUP.' : 'Penyelenggaraan MATI. Pemain boleh bermain semula.', 3000); openAdmin(hud, 'server');
      }
    };
  }
}
