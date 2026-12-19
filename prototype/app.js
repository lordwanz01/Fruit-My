// =========================================================
// FRUIT MY — UI Prototype (logik utama)
// =========================================================
import { CONFIG } from './config.js';
import * as DATA from './game-data.js';
import { Petals, attachRipples } from './fx.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Pembina elemen DOM selamat (teks pemain sentiasa sebagai textContent — anti XSS)
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

// ---------------- Data indeks ----------------
const RARITY = Object.fromEntries(DATA.RARITIES.map(r => [r.id, r]));
const MUT = Object.fromEntries(DATA.MUTATIONS.map((m, i) => [m.id, { ...m, rank: i }]));
const FRUIT_BY_ID = new Map(DATA.FRUITS.map(f => [String(f.id), f]));
const FRUIT_BY_NAME = new Map(DATA.FRUITS.map(f => [f.name.toLowerCase(), f]));
const TOP_RARITY = DATA.RARITIES.reduce((a, b) => (b.rank > a.rank ? b : a));
const rarityColor = id => RARITY[id]?.color || '#b46bff';
const rarityRank = id => RARITY[id]?.rank || 0;
const mutColor = (mut, rarity) => MUT[mut]?.color || rarityColor(rarity);
const findFruit = (idOrName) => FRUIT_BY_ID.get(String(idOrName)) || FRUIT_BY_NAME.get(String(idOrName || '').toLowerCase()) || null;
const fmt = n => (n == null || n === '' ? '—' : Number(n).toLocaleString('en-US'));
const timeStr = d => new Date(d).toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' });

// ---------------- Tetapan ----------------
const SKEY = 'fruitmy_proto_settings_v1';
const lowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
const settings = Object.assign({
  aura: true,
  quality: CONFIG.DEFAULT_QUALITY === 'auto' ? (lowEnd ? 'LITE' : 'HD') : CONFIG.DEFAULT_QUALITY,
  petals: true,
  stopAutoOn: TOP_RARITY.id,
  vibrate: true,
}, JSON.parse(localStorage.getItem(SKEY) || '{}'));
const saveSettings = () => localStorage.setItem(SKEY, JSON.stringify(settings));

// ---------------- Keadaan ----------------
const state = {
  rolling: false, auto: false, mult: 1, multSteps: [1, 2, 3, 5, 10],
  session: [],          // hasil roll sesi ini
  current: null,
  unread: 0, chatMode: localStorage.getItem('fruitmy_chat_mode') || 'open', tab: 'global',
  lastSend: 0,
};
let sb = null, user = null, profile = null, stage = null, petals = null;

// =========================================================
// TOAST & BADGE
// =========================================================
function toast(msg, cls = '') {
  const t = h('div', { class: 'toast ' + cls }, msg);
  $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2600);
}
function setBadge(key, on) { $$(`[data-badge="${key}"]`).forEach(d => d.classList.toggle('on', !!on)); }

// =========================================================
// 3D STAGE
// =========================================================
async function initStage() {
  try {
    const { FruitStage } = await import('./fruit3d.js');
    stage = new FruitStage($('#fruitCanvas'), $('#stage3d'), { quality: settings.quality, aura: settings.aura });
    await stage.setFruit({ id: '__mystery', name: '???', color: '#6b4bff', color2: '#ff4fd8', shape: 'round' }, '#9b5cff');
  } catch (e) {
    console.error(e);
    $('#stage3d').append(h('div', { class: 'webgl-fail' }, '⚠️ Paparan 3D tidak dapat dimuatkan (WebGL / sambungan CDN). Game masih boleh dimainkan.'));
  }
}

// =========================================================
// SISTEM ROLL
// Keutamaan sumber keputusan RNG:
//  1) CONFIG.USE_SERVER_ROLL → fungsi server (disahkan, boleh umum SECRET)
//  2) window.FRUITMY_ROLL(n) → sistem RNG sedia ada game asal (jika disambung)
//  3) Mod DEMO tempatan guna game-data.js (tidak diumumkan global)
// =========================================================
function rand() { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }
function weightedPick(list) {
  const total = list.reduce((s, x) => s + Math.max(0, Number(x.weight) || 0), 0);
  let r = rand() * total;
  for (const x of list) { r -= Math.max(0, Number(x.weight) || 0); if (r < 0) return x; }
  return list[list.length - 1];
}
function rollMode() {
  if (CONFIG.USE_SERVER_ROLL && sb) return 'server';
  if (typeof window.FRUITMY_ROLL === 'function') return 'existing';
  return 'demo';
}

// Normalkan satu keputusan kepada {fruit, rarity, mutation, verified}
function normalizeResult(r, verified) {
  const f = findFruit(r.fruit_id ?? r.fruitId ?? r.id) || findFruit(r.fruit_name ?? r.fruitName ?? r.name ?? r.fruit?.name) || r.fruit || null;
  const name = f?.name || r.fruit_name || r.fruitName || r.name || 'Unknown';
  const rarity = r.rarity || f?.rarity || 'Common';
  const fruit = f || { id: name, name, rarity, color: rarityColor(rarity), shape: 'round' };
  return { fruit, rarity, mutation: r.mutation || 'Normal', verified, at: Date.now(), id: r.roll_id || r.id || null };
}

async function getRolls(n) {
  const mode = rollMode();
  if (mode === 'server') {
    if (!user) throw new Error('Sila log masuk Google untuk roll (mod server).');
    const { data, error } = await sb.rpc(CONFIG.SERVER_ROLL_FN, { p_count: n });
    if (error) throw new Error(error.message);
    return (data || []).map(r => normalizeResult(r, true));
  }
  if (mode === 'existing') {
    const out = await window.FRUITMY_ROLL(n);
    return (Array.isArray(out) ? out : [out]).map(r => normalizeResult(r, false));
  }
  const res = [];
  for (let i = 0; i < n; i++) {
    const fruit = weightedPick(DATA.FRUITS);
    const mutation = weightedPick(DATA.MUTATIONS).id;
    res.push({ fruit, rarity: fruit.rarity, mutation, verified: false, at: Date.now() });
  }
  return res;
}

function bestOf(list) {
  return list.reduce((a, b) => {
    const d = rarityRank(b.rarity) - rarityRank(a.rarity);
    if (d) return d > 0 ? b : a;
    return (MUT[b.mutation]?.rank || 0) > (MUT[a.mutation]?.rank || 0) ? b : a;
  });
}

function showFruitInfo(r, shuffle = false) {
  const nameEl = $('#fruitNameTxt');
  nameEl.textContent = r.fruit.name;
  const rc = rarityColor(r.rarity);
  const rt = $('#rarityTag'); rt.replaceChildren('Rarity : ', h('b', { style: `color:${rc};text-shadow:0 0 6px ${rc}` }, r.rarity));
  rt.style.borderColor = rc;
  const mc = MUT[r.mutation]?.color || '#ffd34d';
  const mt = $('#mutTag'); mt.replaceChildren('Mutation : ', h('b', { style: `color:${mc};text-shadow:0 0 6px ${mc}` }, r.mutation));
  if (!shuffle) { const fn = $('#fruitName'); fn.classList.remove('pop'); void fn.offsetWidth; fn.classList.add('pop'); }
}

async function doRoll() {
  if (state.rolling) return null;
  state.rolling = true;
  const btn = $('#rollBtn'); btn.classList.add('busy');
  stage?.startRoll();
  // animasi nama berselang-seli semasa roll
  const pool = DATA.FRUITS;
  const shuf = setInterval(() => {
    const f = pool[Math.floor(Math.random() * pool.length)];
    showFruitInfo({ fruit: f, rarity: f.rarity, mutation: '…' }, true);
  }, 70);
  const minAnim = sleep(settings.quality === 'LITE' ? 650 : 1100);
  let results;
  try {
    [results] = await Promise.all([getRolls(state.mult), minAnim]);
  } catch (e) {
    clearInterval(shuf); stage?.stopRoll(); btn.classList.remove('busy'); state.rolling = false;
    toast('❌ ' + e.message); stopAuto();
    if (state.current) showFruitInfo(state.current); else $('#fruitNameTxt').textContent = 'Tekan ROLL';
    return null;
  }
  clearInterval(shuf);
  const best = bestOf(results);
  stage?.stopRoll();
  if (stage) await stage.setFruit(best.fruit, mutColor(best.mutation, best.rarity));
  state.current = best;
  showFruitInfo(best);
  results.forEach(r => state.session.unshift(r));
  if (state.session.length > 500) state.session.length = 500;
  setBadge('inventory', true); setBadge('history', true);
  if (results.some(r => !seenNames.has(r.fruit.name))) { results.forEach(r => seenNames.add(r.fruit.name)); setBadge('index', true); }

  const rank = rarityRank(best.rarity);
  if (rank >= TOP_RARITY.rank - 1) {
    const fl = $('#flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    const st = $('#stage'); st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake');
    if (settings.vibrate && navigator.vibrate) try { navigator.vibrate([60, 40, 120]); } catch {}
    toast(`✨ ${best.rarity}! ${best.fruit.name} [${best.mutation}]`, 'rare');
  }
  if (best.rarity === TOP_RARITY.id && !best.verified) {
    toast('ℹ️ Roll mod demo/tempatan tidak diumumkan ke Global Chat (bukan disahkan server).');
  }
  if (state.mult > 1) toast(`x${state.mult}: terbaik ${best.fruit.name} (${best.rarity})`);
  btn.classList.remove('busy');
  state.rolling = false;
  return best;
}
const seenNames = new Set();

async function autoLoop() {
  while (state.auto) {
    const best = await doRoll();
    if (!best) break;
    if (settings.stopAutoOn && rarityRank(best.rarity) >= rarityRank(settings.stopAutoOn)) {
      toast(`⏸️ Auto Roll berhenti: dapat ${best.rarity}`, 'rare'); stopAuto(); break;
    }
    await sleep(380);
  }
}
function stopAuto() { state.auto = false; $('#autoBtn').classList.remove('on'); }

function initRollControls() {
  $('#rollBtn').addEventListener('click', () => { if (!state.auto) doRoll(); });
  $('#autoBtn').addEventListener('click', () => {
    state.auto = !state.auto;
    $('#autoBtn').classList.toggle('on', state.auto);
    toast(state.auto ? '🔄 Auto Roll ON' : '⏹️ Auto Roll OFF');
    if (state.auto) autoLoop();
  });
  const setMult = d => {
    const i = Math.max(0, Math.min(state.multSteps.length - 1, state.multSteps.indexOf(state.mult) + d));
    state.mult = state.multSteps[i]; $('#multVal').textContent = 'x' + state.mult;
  };
  $('#multMinus').addEventListener('click', () => setMult(-1));
  $('#multPlus').addEventListener('click', () => setMult(1));
}

// =========================================================
// AURA & KUALITI
// =========================================================
function applyAura() {
  $('#btnAura').classList.toggle('off', !settings.aura);
  $('#auraState').textContent = settings.aura ? 'ON' : 'OFF';
  stage?.setAura(settings.aura);
}
function applyQuality() {
  const hd = settings.quality === 'HD';
  $('#btnQuality').classList.toggle('lite', !hd);
  $('#qualIco').textContent = hd ? 'HD' : 'LITE';
  $('#qualLbl').textContent = hd ? 'HD' : 'Lite';
  document.body.classList.toggle('lite', !hd);
  stage?.setQuality(settings.quality);
  petals?.setCount(hd ? 26 : 8);
}
function applyPetals() { petals?.setEnabled(settings.petals); }

// =========================================================
// SUPABASE: AUTH + PROFIL
// =========================================================
async function initSupabase() {
  if (!CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_ANON_KEY) { updatePlayerCard(); return; }
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    const { data: { session } } = await sb.auth.getSession();
    await setUser(session?.user || null);
    sb.auth.onAuthStateChange((_ev, s) => { if ((s?.user?.id || null) !== (user?.id || null)) setUser(s?.user || null); });
  } catch (e) {
    console.error(e); sb = null; toast('⚠️ Gagal sambung Supabase: ' + e.message);
  }
  updateModeBadge();
}

async function setUser(u) {
  user = u; profile = null;
  const P = CONFIG.PROFILE;
  if (u && sb && P.table) {
    const { data, error } = await sb.from(P.table).select('*').eq(P.idCol, u.id).maybeSingle();
    if (error) console.warn('[profile]', error.message); else profile = data;
  }
  updatePlayerCard();
  updateChatInputState();
}

function displayName() {
  if (!user) return 'TETAMU';
  return (profile && profile[CONFIG.PROFILE.nameCol]) || user.user_metadata?.full_name || user.user_metadata?.name || (user.email || 'Player').split('@')[0];
}
function avatarUrl() {
  if (!user) return null;
  return (profile && CONFIG.PROFILE.avatarCol && profile[CONFIG.PROFILE.avatarCol]) || user.user_metadata?.avatar_url || user.user_metadata?.picture || null;
}
function updatePlayerCard() {
  const P = CONFIG.PROFILE;
  $('#pName').textContent = displayName();
  $('#pLevel').textContent = profile && P.levelCol && profile[P.levelCol] != null ? profile[P.levelCol] : '—';
  $('#pXp').style.width = (profile && P.xpCol && profile[P.xpCol] != null ? Math.max(0, Math.min(100, profile[P.xpCol])) : 0) + '%';
  $('#gems').textContent = profile && P.gemsCol ? fmt(profile[P.gemsCol]) : '—';
  $('#coins').textContent = profile && P.coinsCol ? fmt(profile[P.coinsCol]) : '—';
  const img = $('#avatarImg'), url = avatarUrl();
  if (url) { img.src = url; img.referrerPolicy = 'no-referrer'; img.hidden = false; $('#avatarFallback').hidden = true; img.onerror = () => { img.hidden = true; $('#avatarFallback').hidden = false; }; }
  else { img.hidden = true; $('#avatarFallback').hidden = false; }
}

async function login() {
  if (!sb) return toast('⚠️ Supabase belum dikonfigurasi (config.js).');
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) toast('❌ ' + error.message);
}
async function logout() { if (sb) await sb.auth.signOut(); closePanel(); toast('Log keluar.'); }

function updateModeBadge() {
  const b = $('#modeBadge');
  const mode = rollMode();
  if (DATA.IS_PLACEHOLDER && mode === 'demo') { b.hidden = false; b.textContent = 'DEMO DATA'; }
  else if (mode === 'demo') { b.hidden = false; b.textContent = 'ROLL TEMPATAN'; }
  else b.hidden = true;
}

// =========================================================
// GLOBAL CHAT (Supabase Realtime)
// =========================================================
const EMOJIS = ['😀','😂','🤣','😍','😎','🤩','😱','😭','😡','🥳','👍','👏','🙏','🔥','💯','✨','🎉','👑','💎','🍎','🍇','🍓','🥭','🍍','🎲','⚔️','🌸','🌙','❤️','💜'];

function sysMsg(text) { $('#chatList').append(h('div', { class: 'msg sys' }, text)); }

function renderMsg(m, fresh = false) {
  const list = $('#chatList');
  const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  let el;
  if (m.kind === 'announcement') {
    const meta = m.meta || {};
    el = h('div', { class: 'msg ann' }, h('span', { class: 'crown' }, '👑'), h('span', {}, annNodes(meta)));
    setBanner(meta);
    if (fresh) showAnnToast(meta);
  } else {
    const mine = user && m.user_id === user.id;
    el = h('div', { class: 'msg' },
      h('span', { class: 'mi' }, '💬'),
      h('span', {}, h('span', { class: 'mw' }, '[World] '), h('span', { class: 'mn' + (mine ? ' me' : '') }, m.username || 'Player'), h('span', { class: 'mw' }, ' : '), h('span', { class: 'mt' }, m.content)));
  }
  list.append(el);
  while (list.children.length > 120) list.firstChild.remove();
  if (nearBottom || !fresh || (user && m.user_id === user.id)) list.scrollTop = list.scrollHeight;
  if (fresh && (state.chatMode !== 'open' || state.tab !== 'global' || document.hidden || !nearBottom)) {
    state.unread++; setBadge('chat', true); $('#chatCount').textContent = state.unread > 99 ? '99+' : state.unread;
  }
}

function annNodes(meta) {
  const rc = rarityColor(meta.rarity);
  return [
    h('span', { class: 'g-glob' }, '[GLOBAL] '),
    h('span', { class: 'g-white' }, 'Congratulations! '),
    h('span', { class: 'g-gold' }, meta.player || 'Player'),
    h('span', { class: 'g-white' }, ' obtained '),
    h('span', { class: 'g-red', style: `color:${rc}` }, meta.rarity || 'SECRET'),
    h('span', { class: 'g-white' }, ' — '),
    h('span', { class: 'g-gold' }, meta.fruit || '?'),
    h('span', { class: 'g-red', style: `color:${MUT[meta.mutation]?.color || '#ff5a6e'};text-shadow:0 0 6px #fff8,0 0 10px ${MUT[meta.mutation]?.color || '#ff5a6e'}` }, ` [${meta.mutation || 'Normal'}]`),
    h('span', { class: 'g-white' }, '!'),
  ];
}
function setBanner(meta) {
  const b = $('#annBanner'); b.hidden = false;
  $('#annBannerText').replaceChildren(...annNodes(meta));
  const f = findFruit(meta.fruit_id) || findFruit(meta.fruit);
  const col = f?.color || rarityColor(meta.rarity);
  const ab = $('#annBannerFruit');
  ab.style.cssText = `color:${col};background:radial-gradient(circle at 35% 30%,#fff8,${col} 45%,#0008)`;
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
}
let annTimer;
function showAnnToast(meta) {
  const t = $('#annToast');
  $('#annToastText').replaceChildren(...annNodes(meta));
  t.hidden = false; t.classList.remove('out'); t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(annTimer);
  annTimer = setTimeout(() => { t.classList.add('out'); setTimeout(() => { t.hidden = true; t.classList.remove('out'); }, 400); }, 3800);
  if (settings.vibrate && navigator.vibrate) try { navigator.vibrate([80, 50, 80, 50, 160]); } catch {}
}

async function initChat() {
  applyChatMode();
  const list = $('#chatList');
  if (!sb) {
    sysMsg('🔌 Global Chat belum disambung. Isi SUPABASE_URL & SUPABASE_ANON_KEY dalam config.js dan jalankan setup.sql.');
    updateChatInputState(); return;
  }
  sysMsg('Menyambung ke Global Chat…');
  const { data, error } = await sb.from(CONFIG.CHAT_TABLE).select('*').eq('channel', 'global')
    .order('id', { ascending: false }).limit(CONFIG.CHAT_HISTORY_LIMIT);
  list.replaceChildren();
  if (error) { sysMsg('❌ Chat: ' + error.message + ' — sudah jalankan setup.sql?'); updateChatInputState(); return; }
  if (!data.length) sysMsg('Belum ada mesej. Jadilah yang pertama! 👋');
  data.reverse().forEach(m => renderMsg(m, false));
  sb.channel('fruitmy-global-chat')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: CONFIG.CHAT_TABLE, filter: 'channel=eq.global' }, p => {
      const sys = list.querySelector('.msg.sys'); if (sys && list.children.length === 1) sys.remove();
      renderMsg(p.new, true);
    })
    .subscribe(status => { if (status === 'CHANNEL_ERROR') sysMsg('⚠️ Realtime terputus. Cuba muat semula.'); });
  updateChatInputState();
}

function updateChatInputState() {
  const inp = $('#chatInput');
  if (!sb) { inp.placeholder = 'Chat belum disambung'; inp.disabled = true; $('#sendBtn').disabled = true; return; }
  inp.disabled = false; $('#sendBtn').disabled = false;
  inp.placeholder = user ? 'Type a message...' : 'Log masuk Google untuk chat';
}

async function sendMsg() {
  const inp = $('#chatInput');
  const text = inp.value.replace(/\s+/g, ' ').trim();
  if (!text) return;
  if (!sb) return toast('⚠️ Chat belum disambung.');
  if (!user) { toast('🔐 Sila log masuk Google dahulu.'); openPanel('profile'); return; }
  const now = Date.now();
  if (now - state.lastSend < CONFIG.CHAT_COOLDOWN_MS) return toast('⏳ Perlahan sikit…');
  state.lastSend = now;
  $('#sendBtn').disabled = true;
  const { error } = await sb.from(CONFIG.CHAT_TABLE).insert({ content: text.slice(0, 200), channel: 'global' });
  $('#sendBtn').disabled = false;
  if (error) toast('❌ ' + error.message); else { inp.value = ''; $('#emojiPop').hidden = true; }
}

function applyChatMode() {
  const c = $('#chat'); c.dataset.mode = state.chatMode;
  $('#chatFab').hidden = state.chatMode !== 'closed';
  localStorage.setItem('fruitmy_chat_mode', state.chatMode);
  if (state.chatMode === 'open' && state.tab === 'global') clearUnread();
  stage?.resize();
}
function clearUnread() { state.unread = 0; setBadge('chat', false); $('#chatCount').textContent = ''; }

function initChatUI() {
  const pop = $('#emojiPop');
  EMOJIS.forEach(e => pop.append(h('button', { type: 'button', onclick: () => { const i = $('#chatInput'); i.value += e; i.focus(); } }, e)));
  $('#emojiBtn').addEventListener('click', () => { pop.hidden = !pop.hidden; });
  $('#sendBtn').addEventListener('click', sendMsg);
  $('#chatInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendMsg(); } });
  $('#chatInput').addEventListener('focus', () => { pop.hidden = true; });
  $('#chatMin').addEventListener('click', () => { state.chatMode = state.chatMode === 'min' ? 'open' : 'min'; applyChatMode(); });
  $('#chatClose').addEventListener('click', () => { state.chatMode = 'closed'; applyChatMode(); });
  $('#chatFab').addEventListener('click', () => { state.chatMode = 'open'; applyChatMode(); });
  $('#chatMore').addEventListener('click', () => openPanel('chatinfo'));
  $('#chatList').addEventListener('scroll', () => {
    const l = $('#chatList'); if (l.scrollHeight - l.scrollTop - l.clientHeight < 30 && state.chatMode === 'open') clearUnread();
  });
  $$('.ctab').forEach(t => t.addEventListener('click', () => {
    if (t.dataset.tab !== 'global') { toast(`${t.textContent.trim()} chat — akan datang`); return; }
    state.tab = 'global'; $$('.ctab').forEach(x => x.classList.toggle('active', x === t));
    if (state.chatMode === 'min') { state.chatMode = 'open'; applyChatMode(); }
    clearUnread();
  }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.chatMode === 'open') { /* biar badge kekal sehingga skrol */ } });
}

// =========================================================
// PANEL (Inventory, Index, Leaderboard, History, Profile, dll)
// =========================================================
const TITLES = {
  inventory: '🎒 Inventory', index: '📖 Fruit Index', leaderboard: '🏆 Leaderboard', history: '📜 Roll History',
  profile: '👤 Profile', shop: '🏪 Shop', quest: '📋 Quest', settings: '⚙️ Settings', codes: '🎟️ Codes',
  battle: '⚔️ Battle', event: '🎁 Event', season: '👑 Season Pass', gifts: '🎁 Hadiah', calendar: '📅 Log Masuk Harian',
  friends: '👥 Rakan', menu: '☰ Menu', chatinfo: '💬 Global Chat',
};

function closePanel() { $('#modal').hidden = true; }
async function openPanel(id) {
  $('#sheetTitle').textContent = TITLES[id] || id;
  const body = $('#sheetBody'); body.replaceChildren(h('div', { class: 'empty' }, 'Memuatkan…'));
  $('#modal').hidden = false;
  if (['inventory', 'history', 'index'].includes(id)) setBadge(id, false);
  const builder = PANELS[id] || comingSoon;
  try { const node = await builder(id); body.replaceChildren(...[].concat(node)); }
  catch (e) { body.replaceChildren(h('div', { class: 'empty' }, '❌ ' + e.message)); }
  body.scrollTop = 0;
}

function swatch(color) { return h('div', { class: 'sw', style: `color:${color};background:radial-gradient(circle at 35% 30%,#fffa,${color} 45%,#0006)` }); }
function empty(icon, text) { return h('div', { class: 'empty' }, h('span', { class: 'big' }, icon), text); }
function notConnected(what, key) {
  return empty('🔌', `${what} sebenar belum disambung. Isi CONFIG.${key} dalam config.js (nama jadual & kolum database anda).`);
}

async function fetchRemote(C) {
  if (!sb || !C.table || !user) return null;
  let q = sb.from(C.table).select('*').eq(C.userCol, user.id);
  if (C.timeCol) q = q.order(C.timeCol, { ascending: false });
  const { data, error } = await q.limit(C.limit || 100);
  if (error) throw new Error(`${C.table}: ${error.message}`);
  return data.map(r => normalizeResult({ fruit_name: r[C.fruitCol], rarity: r[C.rarityCol], mutation: r[C.mutationCol] }, true))
    .map((x, i) => ({ ...x, at: data[i][C.timeCol] || null }));
}

function fruitCard(r, count) {
  const col = r.fruit.color || rarityColor(r.rarity);
  return h('div', { class: 'card', style: `--rc:${rarityColor(r.rarity)}` },
    count > 1 ? h('span', { class: 'cq' }, 'x' + count) : null,
    swatch(col), h('div', { class: 'cn' }, r.fruit.name), h('div', { class: 'cr' }, r.rarity),
    r.mutation && r.mutation !== 'Normal' ? h('div', { class: 'cm' }, r.mutation) : null);
}
function groupCards(list) {
  const m = new Map();
  list.forEach(r => { const k = r.fruit.name + '|' + r.mutation; const e = m.get(k); e ? e.n++ : m.set(k, { r, n: 1 }); });
  return [...m.values()].sort((a, b) => rarityRank(b.r.rarity) - rarityRank(a.r.rarity)).map(e => fruitCard(e.r, e.n));
}

const PANELS = {
  async inventory() {
    const out = [];
    out.push(h('div', { class: 'sec-title' }, '📦 Inventory akaun (database)'));
    if (!sb || !CONFIG.INVENTORY.table) out.push(notConnected('Inventory', 'INVENTORY'));
    else if (!user) out.push(empty('🔐', 'Log masuk Google untuk lihat inventory anda.'));
    else { const rem = await fetchRemote(CONFIG.INVENTORY); out.push(rem.length ? h('div', { class: 'grid' }, groupCards(rem)) : empty('🎒', 'Inventory kosong.')); }
    out.push(h('div', { class: 'sec-title' }, `🧪 Roll sesi ini (prototype) — ${state.session.length}`));
    out.push(state.session.length ? h('div', { class: 'grid' }, groupCards(state.session)) : empty('🎲', 'Belum roll lagi dalam sesi ini.'));
    return out;
  },

  async index() {
    const owned = new Set(state.session.map(r => r.fruit.name));
    if (sb && CONFIG.INVENTORY.table && user) { try { (await fetchRemote(CONFIG.INVENTORY)).forEach(r => owned.add(r.fruit.name)); } catch {} }
    const total = DATA.FRUITS.reduce((s, f) => s + (Number(f.weight) || 0), 0);
    const sorted = [...DATA.FRUITS].sort((a, b) => rarityRank(a.rarity) - rarityRank(b.rarity));
    const out = [h('div', { class: 'sec-title' }, `Ditemui ${[...owned].filter(n => FRUIT_BY_NAME.has(n.toLowerCase())).length} / ${DATA.FRUITS.length}` + (DATA.IS_PLACEHOLDER ? ' (DATA CONTOH)' : ''))];
    out.push(h('div', { class: 'grid' }, sorted.map(f => {
      const c = fruitCard({ fruit: f, rarity: f.rarity, mutation: 'Normal' });
      if (!owned.has(f.name)) c.classList.add('locked');
      const oneIn = f.weight > 0 ? Math.round(total / f.weight) : null;
      c.append(h('div', { class: 'cm', style: 'color:#a9a6d6' }, oneIn ? `1 in ${fmt(oneIn)}` : ''));
      return c;
    })));
    return out;
  },

  async history() {
    const out = [];
    out.push(h('div', { class: 'sec-title' }, '🗂️ Roll History akaun (database)'));
    if (!sb || !CONFIG.HISTORY.table) out.push(notConnected('Roll History', 'HISTORY'));
    else if (!user) out.push(empty('🔐', 'Log masuk untuk lihat sejarah roll.'));
    else {
      const rem = await fetchRemote(CONFIG.HISTORY);
      out.push(rem.length ? h('div', { class: 'list' }, rem.map(histRow)) : empty('📜', 'Tiada sejarah.'));
    }
    out.push(h('div', { class: 'sec-title' }, '🧪 Sesi ini (prototype)'));
    out.push(state.session.length ? h('div', { class: 'list' }, state.session.slice(0, 100).map(histRow)) : empty('🎲', 'Belum roll.'));
    return out;
  },

  async leaderboard() {
    const L = CONFIG.LEADERBOARD;
    if (!sb || !L.table) return notConnected('Leaderboard', 'LEADERBOARD');
    const { data, error } = await sb.from(L.table).select(`${L.nameCol},${L.scoreCol}`).order(L.scoreCol, { ascending: false }).limit(L.limit);
    if (error) throw new Error(error.message);
    if (!data.length) return empty('🏆', 'Belum ada data.');
    return h('div', { class: 'list' }, data.map((r, i) => h('div', { class: 'row' },
      h('span', { class: 'rank-n' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : '#' + (i + 1)),
      h('div', { class: 'grow' }, h('b', {}, r[L.nameCol] ?? '—')),
      h('b', { style: 'color:var(--gold)' }, `${fmt(r[L.scoreCol])} ${L.scoreLabel}`))));
  },

  async profile() {
    const out = [];
    const av = h('span', { class: 'avatar' }); const url = avatarUrl();
    if (url) av.append(h('img', { src: url, alt: '', referrerpolicy: 'no-referrer' })); else av.append('🧑');
    out.push(h('div', { class: 'prof-head' }, av, h('div', {},
      h('div', { style: 'font-family:var(--font-h);font-size:20px;font-weight:800' }, displayName()),
      h('div', { style: 'color:var(--muted);font-size:12px' }, user ? (user.email || '') : 'Belum log masuk'))));
    if (!sb) out.push(h('p', { class: 'empty' }, '🔌 Supabase belum dikonfigurasi — Google Login tidak aktif dalam prototype.'));
    else if (!user) out.push(h('button', { class: 'btn google full fx-btn', onclick: login }, h('b', {}, 'G'), ' Log masuk dengan Google'));
    else out.push(h('button', { class: 'btn ghost full fx-btn', onclick: logout }, 'Log keluar'));

    const best = state.session.length ? bestOf(state.session) : null;
    const dl = h('dl', { class: 'kv' });
    const add = (k, v) => dl.append(h('dt', {}, k), h('dd', {}, v));
    add('Supabase', h('span', { class: 'pill ' + (sb ? 'ok' : 'no') }, sb ? 'Disambung' : 'Belum'));
    add('Profil DB', h('span', { class: 'pill ' + (profile ? 'ok' : 'no') }, profile ? 'Dimuat' : (CONFIG.PROFILE.table ? 'Tiada rekod' : 'Belum dikonfigurasi')));
    add('Sumber RNG', { server: 'Server (disahkan)', existing: 'Sistem asal (FRUITMY_ROLL)', demo: 'DEMO tempatan' }[rollMode()]);
    add('Data buah', DATA.IS_PLACEHOLDER ? 'CONTOH (bukan sebenar)' : `${DATA.FRUITS.length} buah`);
    add('Roll sesi ini', fmt(state.session.length));
    add('Terbaik sesi', best ? `${best.fruit.name} (${best.rarity}, ${best.mutation})` : '—');
    out.push(dl);
    return out;
  },

  async settings() {
    const row = (title, sub, on, fn) => {
      const sw = h('button', { class: 'switch' + (on ? ' on' : ''), 'aria-pressed': String(on) });
      sw.addEventListener('click', () => { const v = fn(); sw.classList.toggle('on', v); });
      return h('div', { class: 'setting' }, h('div', {}, title, h('small', {}, sub)), sw);
    };
    const sel = h('select', { class: 'code-in', style: 'text-transform:none;height:40px;margin:0;width:auto' },
      h('option', { value: '' }, 'Jangan berhenti'),
      DATA.RARITIES.slice().sort((a, b) => b.rank - a.rank).map(r => h('option', { value: r.id }, `${r.id} ke atas`)));
    sel.value = settings.stopAutoOn || '';
    sel.addEventListener('change', () => { settings.stopAutoOn = sel.value; saveSettings(); });
    return [
      row('Aura & Partikel', 'Efek aura mengikut mutation', settings.aura, () => { settings.aura = !settings.aura; saveSettings(); applyAura(); return settings.aura; }),
      row('Kualiti HD', 'Matikan untuk LITE (kurang lag)', settings.quality === 'HD', () => { settings.quality = settings.quality === 'HD' ? 'LITE' : 'HD'; saveSettings(); applyQuality(); return settings.quality === 'HD'; }),
      row('Kelopak Sakura', 'Animasi kelopak jatuh', settings.petals, () => { settings.petals = !settings.petals; saveSettings(); applyPetals(); return settings.petals; }),
      row('Getaran', 'Getar telefon untuk buah jarang', settings.vibrate, () => { settings.vibrate = !settings.vibrate; saveSettings(); return settings.vibrate; }),
      h('div', { class: 'setting' }, h('div', {}, 'Auto Roll berhenti pada', h('small', {}, 'Berhenti bila dapat rarity ini')), sel),
    ];
  },

  async codes() {
    const inp = h('input', { class: 'code-in', placeholder: 'MASUKKAN KOD', maxlength: 32 });
    return [inp, h('button', { class: 'btn full fx-btn', onclick: () => toast('🔌 Sistem kod belum disambung dalam prototype.') }, 'Tebus Kod'),
      h('p', { class: 'empty' }, 'Fungsi tebus kod perlu disambung ke sistem/jadual kod game asal.')];
  },

  async chatinfo() {
    return [
      h('dl', { class: 'kv' }, h('dt', {}, 'Status'), h('dd', {}, sb ? 'Realtime aktif' : 'Belum disambung'),
        h('dt', {}, 'Had mesej'), h('dd', {}, '200 aksara, 1 mesej / 2 saat'),
        h('dt', {}, 'Pengumuman'), h('dd', {}, `Automatik bila pemain dapat ${TOP_RARITY.id} (disahkan server)`)),
      h('button', { class: 'btn full fx-btn', onclick: () => { state.chatMode = 'open'; applyChatMode(); closePanel(); } }, 'Buka chat penuh'),
      h('div', { style: 'height:8px' }),
      h('button', { class: 'btn ghost full fx-btn', onclick: () => { state.chatMode = 'closed'; applyChatMode(); closePanel(); } }, 'Sembunyikan chat'),
    ];
  },

  async menu() {
    const items = ['inventory', 'index', 'leaderboard', 'history', 'profile', 'shop', 'quest', 'settings', 'codes', 'battle', 'event', 'season'];
    return h('div', { class: 'list' }, items.map(k => h('button', { class: 'row fx-btn', onclick: () => openPanel(k) }, h('div', { class: 'grow', style: 'text-align:left' }, TITLES[k]), '›')));
  },
};

function histRow(r) {
  const col = r.fruit.color || rarityColor(r.rarity);
  return h('div', { class: 'row' }, swatch(col),
    h('div', { class: 'grow' }, h('b', {}, r.fruit.name), h('div', { class: 'sub' },
      h('span', { style: `color:${rarityColor(r.rarity)};font-weight:900` }, r.rarity), ' · ', r.mutation || 'Normal', r.verified ? ' · ✔️' : '')),
    h('span', { class: 'sub' }, r.at ? timeStr(r.at) : ''));
}

function comingSoon(id) {
  const icons = { shop: '🏪', quest: '📋', battle: '⚔️', event: '🎁', season: '👑', gifts: '🎁', calendar: '📅', friends: '👥' };
  return empty(icons[id] || '✨', `${(TITLES[id] || id).replace(/^\S+\s/, '')} — akan datang. Panel ini belum disambung kepada sistem game asal.`);
}

function initPanels() {
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-panel]'); if (p) { e.preventDefault(); openPanel(p.dataset.panel); return; }
    if (e.target.closest('[data-close]')) closePanel();
    if (!e.target.closest('#emojiPop, #emojiBtn')) $('#emojiPop').hidden = true;
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });
  // butang Back Android tutup panel
  addEventListener('popstate', () => { if (!$('#modal').hidden) closePanel(); });
  $('#btnAura').addEventListener('click', () => { settings.aura = !settings.aura; saveSettings(); applyAura(); toast(settings.aura ? '🔥 Aura ON' : 'Aura OFF'); });
  $('#btnQuality').addEventListener('click', () => { settings.quality = settings.quality === 'HD' ? 'LITE' : 'HD'; saveSettings(); applyQuality(); toast(settings.quality === 'HD' ? '🖥️ Mod HD' : '⚡ Mod LITE'); });
}

// =========================================================
// BOOT
// =========================================================
async function boot() {
  if (CONFIG.BG_IMAGE) $('#bgImage').style.backgroundImage = `url("${CONFIG.BG_IMAGE}")`;
  attachRipples();
  petals = new Petals($('#petals'));
  initPanels(); initRollControls(); initChatUI();
  applyQuality(); applyAura(); applyPetals();
  updateModeBadge();
  initStage().then(() => { applyQuality(); applyAura(); });
  await initSupabase();
  updateModeBadge();
  initChat();
  if (DATA.IS_PLACEHOLDER) setTimeout(() => toast('🧪 Prototype guna DATA CONTOH — gantikan game-data.js dengan data sebenar.'), 900);
}
boot();
