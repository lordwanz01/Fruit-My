// FRUIT MY · Phase 3 social screens (online mode only): find players, see
// who is online, friends, read-only garden visits, Garden Likes and the global
// chat. Every action is decided by the server (play/v1/src/online/backend.js
// → supabase/migrations/20261226000000_phase3_social.sql); this file only
// shows the answers. Text written by players is marked "raw" so the
// translator never changes it.
import { decorStrip } from './gardenPlus.js';
import {PETS,MUTATIONS} from '../config/gameConfig.js';
import {fruitInfo, fruitArt} from '../fruitInfo.js';
import {RARITIES} from '../../../fruitmy/src/core/rarity.js';
import {mutColor} from '../roll/RollPanel.js';
import {icon} from './icons.js';
import {petArt} from './pets.js';
import {titleTag} from './achievements.js';
import {nameHtml, frameCls} from './cosmetics.js';
import {dressAttr} from '../outfit.js';
import {sfx} from '../audio/sfx.js';
import {t, lang} from '../i18n.js';
import * as finders from './finders.js';
import {names as JETTY_NAMES, artSrc as jettyArt, badges as JETTY_BADGES, medal as jettyMedal} from '../../jeti/catalog.js';
import {tank as jettyTank, tankList as jettyTankList} from '../../jeti/aquarium.js';
import {jetty} from '../online/backend.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const raw = s => `<span class="raw">${esc(s)}</span>`;
const art = './v1/assets/art/';
const fruitSrc = fruitArt;
const fruitName = id => fruitInfo(id)?.name || id;
const cap = s => s[0].toUpperCase() + s.slice(1);
const petOf = p => p && {...PETS.find(d => d.id === p.id), ...p};
const portrait = c => `<span class="soc-fr ${frameCls(c.frame)}"><img class="soc-face" ${dressAttr(art + 'hero' + (c.gender === 'female' ? 1 : 0) + '.webp', c.outfit)} alt=""></span>`;

// Global announcement (Epic+ roll or pet hatch, decided by the server):
// "<name> got Epic Gold Durian!" / "<name> hatched Epic pet Durian Dragon!".
// Rarity and mutation are shown, shiny never is. Already translated here,
// so the text is marked raw for the page translator.
const annWhat = m => m.kind === 'jetty'
  ? `<em>${esc(RARITIES[m.rarity].label)}</em> ${esc(JETTY_NAMES[m.item] || '')}`
  : m.kind === 'pet'
  ? `${t('pet')} <em>${esc(RARITIES[m.rarity].label)}</em> ${esc(PETS.find(p => p.id === m.pet)?.name || m.pet)}`
  : `<em>${esc(RARITIES[m.rarity].label)}</em> ${m.mutation && m.mutation !== 'normal' ? `<i style="color:${mutColor(m.mutation)}">${esc(cap(m.mutation))}</i> ` : ''}${esc(fruitName(m.fruit))}`;
const annText = m => `<span class="raw">${esc(t(m.kind === 'pet' && !['jetty', 'cave'].includes(PETS.find(p => p.id === m.pet)?.egg) ? 'hatched' : m.kind === 'jetty' ? 'caught' : 'got'))} ${annWhat(m)}!${annRank(m)}</span>`;
// Finder number (#1, #2 ...) for a player's first Mythic/Secret of that kind.
const annRank = m => !m.rank ? '' : m.rank === 1
  ? ` ${finders.badge(1)} <strong class="fdrFirst">${lang === 'en' ? 'FIRST IN THE SERVER!' : 'PERTAMA DI SERVER!'}</strong>`
  : ` ${finders.badge(m.rank)}`;
const annKey = m => finders.key(m.kind, m.kind === 'fruit' ? m.fruit : m.kind === 'pet' ? m.pet : m.item);
// Mythic and Secret finds: a short banner at the top of every player's screen.
const bannerQueue = [];
let bannerBusy = false;
function banner(m) {
  bannerQueue.push(m);
  if (bannerBusy) return;
  const next = () => {
    // Never over a cave film: its own sound, and it may be this very find.
    if (document.querySelector('.cvSoon,.cvCinema')) { bannerBusy = true; return void setTimeout(next, 700); }
    const x = bannerQueue.shift();
    if (!x) { bannerBusy = false; return; }
    bannerBusy = true;
    const el = document.createElement('div');
    el.className = 'fdrBanner ' + x.rarity + (x.rank === 1 ? ' first' : '');
    el.innerHTML = `${annThumb(x)}<span>${x.rank === 1 ? `<small>${lang === 'en' ? 'FIRST IN THE SERVER!' : 'PERTAMA DI SERVER!'}</small>` : ''}<b class="raw">${raw(x.username)}</b> ${annText({...x, rank: x.rank === 1 ? 0 : x.rank})}</span>`;
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add('on'));
    sfx.ui?.('on');
    setTimeout(() => { el.classList.remove('on'); setTimeout(() => { el.remove(); next(); }, 450); }, x.rank === 1 ? 5200 : 3800);
  };
  next();
}
const annThumb = m => m.kind === 'jetty'
  ? `<img class="ann-pic" src="${jettyArt(Number(m.item) | 0)}" alt="">`
  : m.kind === 'pet'
  ? `<span class="ann-pic">${petArt({...PETS.find(p => p.id === m.pet), shiny: false})}</span>`
  : `<img class="ann-pic" src="${fruitSrc(m.fruit)}" alt="">`;

// One player row (search, online list, friends).
function playerRow(c, extra = '') {
  const pet = petOf(c.pet);
  return `<button class="row soc-player" data-pid="${c.publicId}">
    ${portrait(c)}
    <span class="grow">${nameHtml(raw(c.username), c.nameColor)}${c.online ? ' <i class="soc-on" title="Online"></i>' : ''}${titleTag(c.title)}<br>
      <small>ID ${c.publicId} · Level ${c.level} · ♥ ${c.likes}</small></span>
    ${pet ? `<span class="soc-pet">${petArt(pet)}</span>` : ''}${extra}</button>`;
}

/** Visit Gardens: Online · Friends · Search, then a read-only garden view. */
export function openVisit(hud, tab = 'online') {
  const g = hud.game, S = g.social;
  const tabs = [['online', 'Online'], ['friends', 'Friends'], ['search', 'Search']];
  hud.openSheet(`
    <h2>${icon('visit')} Visit Gardens</h2>
    <div class="seg" id="socTabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div id="socBody"><p class="lead">Loading…</p></div>
    <p class="note">Visitors can look around and leave a Garden Like. Nobody can collect, plant, remove or take anything from another garden.</p>`,
  el => {
    const body = el.querySelector('#socBody');
    const show = async k => {
      el.querySelectorAll('#socTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === k));
      if (k === 'search') {
        body.innerHTML = `<form class="chatin soc-search" id="socForm"><input id="socQ" maxlength="16" placeholder="Name or player ID" autocomplete="off" enterkeyhint="search"><button class="send" aria-label="Search">${icon('visit')}</button></form><div class="list" id="socList"></div>`;
        const run = async () => {
          const q = body.querySelector('#socQ').value.trim();
          if (!q) return;
          list(body.querySelector('#socList'), await safe(() => S.search(q)), 'No players found.');
        };
        body.querySelector('#socForm').onsubmit = e => { e.preventDefault(); run(); };
        body.querySelector('#socQ').focus();
        return;
      }
      body.innerHTML = '<p class="lead">Loading…</p>';
      if (k === 'online') return list(body, await safe(() => S.online()), 'Nobody else is online right now.', true);
      const d = await safe(() => S.friends());
      if (d.error) return (body.innerHTML = `<p class="lead">${esc(t(d.error))}</p>`);
      const part = (title, arr, extra) => arr.length ? `<h4>${title}</h4><div class="list">${arr.map(c => playerRow(c, extra(c))).join('')}</div>` : '';
      body.innerHTML =
        part('Friend requests', d.incoming, c => `<span class="chip on soc-act" data-act="accept" data-pid="${c.publicId}">Accept</span>`) +
        part('Friends', d.friends, () => '') +
        part('Waiting for reply', d.outgoing, () => '') +
        part('Blocked', d.blocked, c => `<span class="chip soc-act" data-act="unblock" data-pid="${c.publicId}">Unblock</span>`) ||
        `<p class="lead">${g.state.player.guest ? 'Link a Google account in your Profile to add friends.' : 'No friends yet. Visit a garden and tap Add friend.'}</p>`;
      bindRows(body);
    };
    const list = (box, d, empty, wrap) => {
      if (d.error) { box.innerHTML = `<p class="lead">${esc(t(d.error))}</p>`; return; }
      box.innerHTML = d.players.length ? (wrap ? '<div class="list">' : '') + d.players.map(c => playerRow(c)).join('') + (wrap ? '</div>' : '') : `<p class="lead">${empty}</p>`;
      bindRows(box);
    };
    const bindRows = box => {
      box.querySelectorAll('.soc-act').forEach(b => b.onclick = async e => {
        e.stopPropagation();
        const d = await safe(() => S.friend(b.dataset.act, +b.dataset.pid));
        hud.toast(d.error || (b.dataset.act === 'accept' ? 'Friend added' : 'Unblocked'));
        show('friends');
      });
      box.querySelectorAll('.soc-player').forEach(b => b.onclick = () => { sfx.ui('open'); openGarden(hud, +b.dataset.pid, k => openVisit(hud, k || tab)); });
    };
    el.querySelectorAll('#socTabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; show(tab); });
    show(tab);
  }, 'visit');
}

async function safe(fn) { try { return await fn(); } catch (e) { return {error: e.message || 'Server unavailable. Try again.'}; } }

/** A read-only view of one garden. */
export async function openGarden(hud, publicId, back) {
  const g = hud.game, S = g.social;
  const [d, fm] = await Promise.all([safe(() => S.visit(publicId)), finders.loadFor(g, publicId).catch(() => ({}))]);
  if (d.error) { hud.toast(d.error); return; }
  const fb = k => finders.badge(fm[k] || 0);  // this farmer's finder numbers
  const c = d.player, pet = petOf(c.pet);
  const plots = d.plots.map(p => {
    const label = p.state === 'locked' ? '🔒' : p.state === 'empty' ? 'Empty' : p.state === 'growing' ? 'Growing' : 'Ready';
    const fruit = p.fruit ? `<img src="${fruitSrc(p.fruit)}" alt="">` : '';
    const tone = p.fruit ? RARITIES[fruitInfo(p.fruit)?.rarity || 'common'].led : 'transparent';
    return `<div class="soc-plot" data-state="${p.state}" data-rarity="${p.fruit ? fruitInfo(p.fruit)?.rarity || '' : ''}" style="--tone:${tone}">${p.fruit ? fb('fruit:' + p.fruit) : ''}${fruit}<small>${p.fruit ? esc(fruitName(p.fruit)) : 'Plot ' + p.plot}</small>
      ${p.mutation && p.mutation !== 'normal' ? `<span class="chip r" style="--rc:${mutColor(p.mutation)}">${cap(p.mutation)} ×${MUTATIONS[p.mutation].income}</span>` : ''}<em>${label}</em></div>`;
  }).join('');
  const friendBtn = c.self ? '' : c.friend === 'accepted' ? `<button class="pbtn alt" data-f="remove">Remove friend</button>`
    : c.friend === 'pending' ? (c.requestedByMe ? `<button class="pbtn alt" disabled>Request sent</button>` : `<button class="pbtn" data-f="accept">Accept friend</button>`)
    : `<button class="pbtn alt" data-f="request">Add friend</button>`;
  hud.openSheet(`
    <h2>${icon('visit')} ${nameHtml(raw(c.username), c.nameColor, 'span')}${c.self ? ' <span class="soon">YOU</span>' : ''}</h2>
    <div class="soc-head">${portrait(c)}<div class="grow">
      ${titleTag(c.title)}<div class="chips"><span class="chip">ID ${c.publicId}</span><span class="chip">Level ${c.level}</span>${c.badges ? `<span class="chip">★ ${c.badges}</span>` : ''}${c.online ? '<span class="chip on">Online</span>' : ''}${c.guest ? '<span class="chip">Guest</span>' : ''}</div>
      <p class="lead">${pet ? `${pet.nick ? `${esc(pet.nick)} (${esc(pet.name)})` : esc(pet.name)}${pet.shiny ? ' ✦' : ''} is following this farmer.` : 'No pet equipped.'}</p></div>
      ${pet ? `<span class="soc-pet big">${petArt(pet)}${fb('pet:' + pet.id)}</span>` : ''}</div>
    <div class="soc-badges" id="socBadges"></div>
    <div class="soc-aqua" id="socAqua"></div>
    <div class="soc-decor">${decorStrip(d.decor)}</div>
    <div class="soc-plots">${plots}</div>
    <div class="btnrow">
      <button class="pbtn gold" id="socLike" ${c.self || d.likedToday ? 'disabled' : ''}>♥ ${d.likedToday ? 'Liked today' : 'Like garden'} · <span id="socLikes">${c.likes}</span></button>
      ${friendBtn}
    </div>
    <div class="btnrow">
      ${back ? '<button class="pbtn alt" id="socBack">Back</button>' : ''}
      ${c.self ? '' : `<button class="pbtn alt" id="socBlock">${c.blocked ? 'Unblock' : 'Block'}</button>`}
    </div>`, el => {
    // Jeti Rimba collection badges (cosmetic). Quietly skipped if fishing is not installed.
    jetty('badges', {publicId: String(publicId)}).then(r => {
      const box = el.querySelector('#socBadges');
      if (!box || !Array.isArray(r?.badges) || !r.badges.length) return;
      box.innerHTML = `<b class="raw">Lencana Jeti</b><div>${r.badges.map(i => `<span class="soc-badge raw">${jettyMedal(i)}<small>${esc(JETTY_BADGES[i]?.name || '')}</small></span>`).join('')}</div>`;
    }).catch(() => {});
    // The garden aquarium: up to 3 Jeti catches this player chose to show.
    jetty('tank', {publicId: String(publicId)}).then(r => {
      const box = el.querySelector('#socAqua');
      if (!box || !Array.isArray(r?.aquarium)) return;
      box.innerHTML = `<b class="raw">Akuarium</b>${jettyTank(r.aquarium, 'big')}` +
        (r.aquarium.length ? jettyTankList(r.aquarium) : '<p class="lead raw">Belum ada ikan. Petani ini belum memancing di Jeti Rimba.</p>');
    }).catch(() => {});
    const like = el.querySelector('#socLike');
    like.onclick = async () => {
      like.disabled = true;
      const r = await safe(() => S.like(publicId));
      if (r.error) { hud.toast(r.error); if (!/already/.test(r.error)) like.disabled = false; return; }
      sfx.ui('saved'); el.querySelector('#socLikes').textContent = r.likes; hud.toast('Garden liked');
    };
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = async () => {
      if (b.dataset.f === 'remove' && !confirm('Remove this friend?')) return;
      const r = await safe(() => S.friend(b.dataset.f, publicId));
      hud.toast(r.error || {request: 'Friend request sent', accept: 'Friend added', remove: 'Friend removed'}[b.dataset.f]);
      if (!r.error) openGarden(hud, publicId, back);
    });
    const block = el.querySelector('#socBlock');
    if (block) block.onclick = async () => {
      if (!c.blocked && !confirm('Block this player? You will not see their chat messages and they cannot add you.')) return;
      const r = await safe(() => S.friend(c.blocked ? 'unblock' : 'block', publicId));
      hud.toast(r.error || (c.blocked ? 'Unblocked' : 'Player blocked'));
      if (!r.error) { chat?.refresh(true); openGarden(hud, publicId, back); }
    };
    el.querySelector('#socBack')?.addEventListener('click', () => back());
  }, 'garden');
}

// ------------------------------------------------------------ global chat
let chat = null;
/** Reloads the chat box (after an owner action such as clearing the chat). */
export const chatRefresh = (reset = false) => chat?.refresh(reset);
/** Connects the existing chat box to the server. Polls only while the page is
 * visible: every 3 s with the chat open, every 20 s closed (ticker line). */
export function startChat(g) {
  const S = g.social, box = $('chatMsgs'), input = $('chatInput'), send = document.querySelector('#chatForm .send');
  finders.load(g);  // finder numbers (#1, #2 ...) for the Index, pets and Jeti
  let after = 0, afterRare = 0, info = {canSend: false, admin: false}, timer = 0, busy = false, cleared = null, primed = false;
  const items = [];
  const open = () => $('chat').classList.contains('open');
  const render = () => {
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.innerHTML = items.slice(-80).map(m => m.rare
      ? `<div class="msg announce" data-pid="${m.publicId}" style="--rc:${RARITIES[m.rarity].ui}">${annThumb(m)}<span><b>${raw(m.username)}</b> ${annText(m)}</span></div>`
      : `<div class="msg" data-id="${m.id}" data-pid="${m.publicId}">${titleTag(m.title)}${nameHtml(raw(m.username), m.nameColor)}${raw(m.text)}</div>`).join('');
    if (atBottom || !open()) box.scrollTop = 1e6;
    const last = items[items.length - 1];
    if (!last) $('chatLast').textContent = '';
    else $('chatLast').innerHTML = last.rare ? `✦ <b>${raw(last.username)}</b> ${annText(last)}` : `<b>${raw(last.username)}:</b> ${raw(last.text)}`;
  };
  const refresh = async (reset = false) => {
    if (busy || document.hidden) return;
    busy = true;
    if (reset) { after = 0; afterRare = 0; items.length = 0; }
    const d = await safe(() => S.chatRecent(after, afterRare));
    busy = false;
    if (d.error) return;
    // the owner cleared the chat: start again from the server's list
    if (cleared !== null && d.clearedAt !== cleared) { cleared = d.clearedAt; return refresh(true); }
    cleared = d.clearedAt ?? 0;
    info = d;
    for (const m of d.messages) { items.push(m); after = Math.max(after, m.id); }
    for (const r of d.rare) {
      items.push({...r, rare: true}); afterRare = Math.max(afterRare, r.id);
      // new Mythic/Secret finds since the game opened: banner + fresher finder numbers
      if (primed && finders.RANKED(r.rarity)) { banner(r); finders.load(g, true); }
    }
    primed = true;
    items.sort((a, b) => a.at - b.at);
    const can = d.canSend && !d.mutedUntil;
    input.disabled = send.disabled = !can;
    input.placeholder = t(d.canSend ? (d.mutedUntil ? 'You are muted for now' : 'Say something nice…') : 'Link Google to chat (guests can read)');
    if (d.messages.length || d.rare.length || reset) render();
  };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(async () => { await refresh(); schedule(); }, open() ? 3000 : 20000); };
  $('chatForm').onsubmit = async e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || input.disabled) return;
    input.disabled = true;
    const r = await safe(() => S.chatSend(text));
    input.disabled = false;
    if (r.error) { g.hud.toast(r.error); return; }
    input.value = ''; sfx.ui('saved'); refresh();
  };
  $('chatToggle').addEventListener('click', () => { refresh(); schedule(); });
  input.addEventListener('focus', () => document.body.classList.add('chat-typing'));
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) document.body.classList.remove('chat-typing'); }, 150));
  box.addEventListener('click', e => {
    const m = e.target.closest('.msg[data-pid]');
    if (m) messageMenu(g, +m.dataset.pid, m.dataset.id ? +m.dataset.id : null, m.querySelector('b')?.textContent || '', info);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); schedule(); } });
  chat = {refresh};
  refresh(true).then(schedule);
}

// Tap a chat line: visit, report, block (and, for the owner only, moderation;
// the server checks admin rights again on every call).
function messageMenu(g, publicId, messageId, name, info) {
  const hud = g.hud, S = g.social, mine = publicId === g.state.player.publicId;
  hud.openSheet(`
    <h2>${icon('chat')} ${raw(name)}</h2>
    <div class="btnrow"><button class="pbtn" id="mVisit">${icon('visit')} Visit garden</button></div>
    ${mine ? '' : `<div class="btnrow">
      ${messageId ? '<button class="pbtn alt" id="mReport">Report message</button>' : ''}
      <button class="pbtn alt" id="mBlock">Block player</button></div>`}
    ${info.admin && !mine ? `<h4>Owner tools</h4><div class="btnrow">
      ${messageId ? '<button class="pbtn alt" data-m="hide">Hide message</button>' : ''}
      <button class="pbtn alt" data-m="mute" data-min="60">Mute 1 hour</button>
      <button class="pbtn alt" data-m="mute" data-min="1440">Mute 1 day</button>
      <button class="pbtn alt" data-m="unmute">Unmute</button>
      <button class="pbtn alt" data-m="ban" data-min="10080">Ban 7 days</button>
      <button class="pbtn alt" data-m="unban">Unban</button></div>` : ''}`, el => {
    el.querySelector('#mVisit').onclick = () => openGarden(hud, publicId);
    el.querySelector('#mReport')?.addEventListener('click', async () => {
      const r = await safe(() => S.report(messageId, 'chat'));
      hud.toast(r.error || 'Thanks. The message was reported.'); if (!r.error) hud.closeSheet();
    });
    el.querySelector('#mBlock')?.addEventListener('click', async () => {
      if (!confirm('Block this player? You will not see their chat messages and they cannot add you.')) return;
      const r = await safe(() => S.friend('block', publicId));
      hud.toast(r.error || 'Player blocked'); if (!r.error) { hud.closeSheet(); chat?.refresh(true); }
    });
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
      if (/ban|hide/.test(b.dataset.m) && !confirm(b.textContent.trim() + '?')) return;
      const r = await safe(() => S.moderate(b.dataset.m, publicId, b.dataset.min ? +b.dataset.min : null, 'chat', messageId));
      hud.toast(r.error || 'Done'); if (!r.error) chat?.refresh(true);
    });
  }, 'chatmsg');
}
