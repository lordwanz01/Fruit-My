// FRUIT MY · Supabase connection for the online (cloud save) mode.
//
// The browser never writes game tables. It only calls the server functions
// game_load / game_action / complete_tutorial_step, which check the signed-in
// player, validate the request and change the database in one transaction.
import {ONLINE} from './config.js';
import {link} from './link.js';
import {reportError, startErrorReports} from './errors.js';

const LIB = './v1/vendor/supabase-js-2.120.1.umd.js';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let sb = null;

function loadLibrary() {
  if (window.supabase?.createClient) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = LIB; s.async = true;
    s.onload = ok; s.onerror = () => fail(new Error('Could not load the online module. Check your connection.'));
    document.head.append(s);
  });
}
const uuid = () => crypto.randomUUID?.() ||
  ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));

// Where Google sends the player back: this same page, still in online mode.
function returnUrl() {
  const u = new URL(location.href);
  u.search = '?online=1'; u.hash = '';
  return u.toString();
}
// Supabase reports OAuth problems in the URL (query or hash). Read, then tidy the URL.
function takeAuthError() {
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
  const code = q.get('error_code') || h.get('error_code') || q.get('error') || h.get('error');
  const text = q.get('error_description') || h.get('error_description');
  return code ? {code, text} : null;
}
function tidyUrl() {
  if (location.search !== '?online=1' || location.hash) history.replaceState(null, '', returnUrl());
}
function explain(err) {
  if (!err) return null;
  if (err.code === 'identity_already_exists')
    return 'That Google account already has a FRUIT MY garden. Use "Sign in with Google" to open it. This guest garden stays on this device until you log out.';
  if (err.code === 'access_denied') return 'Google sign-in was cancelled.';
  return 'Sign-in problem: ' + (err.text || err.code).replace(/\+/g, ' ');
}

/**
 * Starts online mode. `choose()` is asked only when there is no session yet and
 * resolves to 'guest' or 'google'. Resolves to {api, account, notice}.
 */
export async function startOnline(choose, progress = () => {}) {
  progress('Connecting…');
  await loadLibrary();
  const authError = takeAuthError();
  sb = window.supabase.createClient(ONLINE.supabaseUrl, ONLINE.supabaseKey, {
    auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce',
           storageKey: 'fruitmy.online.auth'},
  });
  const first = status();  // asked in parallel with the session check
  let {data: {session}} = await sb.auth.getSession();
  tidyUrl();
  // Maintenance: only the owner gets in (the server checks this again on every call).
  if ((await first)?.maintenance?.on) {
    const me = session ? await sb.rpc('admin', {p_action: 'whoami', p_args: {}}) : {};
    if (!me.data?.admin) { await maintenance(session ? null : () => google('signIn')); return new Promise(() => {}); }
  }
  if (!session) {
    const choice = await choose(explain(authError));
    if (choice === 'google') { await google('signIn'); return new Promise(() => {}); } // page redirects
    progress('Creating your guest garden…');
    const {data, error} = await sb.auth.signInAnonymously();
    if (error) throw new Error(error.status === 429 ? 'Too many new guests from this network. Try again later.' : 'Could not start a guest session.');
    session = data.session;
  }
  sb.auth.onAuthStateChange((event, s) => {
    // Another tab logged out or switched account: reload into the right garden.
    if (event === 'SIGNED_OUT' || (s && s.user.id !== session.user.id)) location.replace(returnUrl());
  });
  startErrorReports((fn, args) => Promise.resolve(sb.rpc(fn, args)));
  startHeartbeat();
  // One active game per account: this page takes the account over as it opens. It runs
  // alongside the garden load; game and Jeti actions wait for it (see claimed).
  claimed = call('session_claim', {p_session: SESSION}).catch(() => {});
  return {api, account, social, notice: explain(authError)};
}

async function google(mode) {
  const options = {redirectTo: returnUrl()};
  const {error} = mode === 'link'
    ? await sb.auth.linkIdentity({provider: 'google', options})
    : await sb.auth.signInWithOAuth({provider: 'google', options});
  if (error) throw new Error(mode === 'link' ? 'Could not start Google linking. Is manual linking enabled?' : 'Could not start Google sign-in.');
}

// One RPC call. Retries always send the SAME request id, which the server
// recognises, so a retry can never apply an action twice.
// - No answer at all (offline, weak signal): wait for the connection, showing
//   "Menyambung semula…", and send again, for up to 3 minutes.
// - Server busy (5xx, 408): 3 tries, then an error.
const NET_WAIT_MS = 180_000;
async function call(fn, params) {
  let lost = 0, waiting = false;
  try {
    for (let attempt = 0; ; attempt++) {
      const {data, error, status} = await Promise.resolve(sb.rpc(fn, params))
        .catch(e => ({error: {message: String(e?.message || e)}, status: 0}));
      if (!error) return data;
      if (!status) {
        lost ||= Date.now();
        if (Date.now() - lost < NET_WAIT_MS) {
          if (!waiting) { waiting = true; link.start(); }
          await link.wait(Math.min(15_000, 1000 * 2 ** Math.min(attempt, 4)));
          continue;
        }
      }
      const retry = status >= 500 || status === 408;
      if (attempt >= 2 || !retry) {
        const msg = error.message || '';
        if (/maintenance/.test(msg)) maintenance();
        if (!status || status >= 500) reportError(status ? 'server' : 'network', `${fn}: HTTP ${status || 0} ${msg.slice(0, 120)}`);
        const e = new Error(/account_banned/.test(msg) ? 'This account has been suspended.'
          : /maintenance/.test(msg) ? 'The server is under maintenance.'
          : !status ? 'No internet connection. Check your connection and try again.'
          : status === 401 ? 'Session expired. Reload to sign in again.' : 'Server unavailable. Try again.');
        e.status = status; throw e;
      }
      await sleep(500 * (attempt + 1));
    }
  } finally {
    if (waiting) link.end();
  }
}

// One active game per account (owner request 2026-12-23). Game and Jeti actions carry
// this page's id; once another page opens the account, the server refuses them with
// code 'session_moved' and this page stops and offers "Main di sini".
const SESSION = uuid();
let moved = null, claimed = Promise.resolve();
function sessionMoved() {
  moved ||= import('./session.js').then(m => m.showMoved(() => call('session_claim', {p_session: SESSION})));
  return new Promise(() => {});  // stop here: no toast, no retry, Auto Roll waits
}

/** Same contract as guestAction() in guest.js: {now, revision, state, ...} or {error}. */
export async function api(a) {
  if (a.type === 'load') {
    const d = await call('game_load');
    if (!d?.state) throw new Error(d?.error || 'Could not load your garden.');
    return d;
  }
  const {type, revision, ...args} = a;  // args.compact: a roll reply carries only the changed seed
  await claimed;
  const d = await call('game_action', {p_type: type, p_revision: revision, p_args: {...args, session: SESSION}, p_request: uuid()});
  return d?.code === 'session_moved' ? sessionMoved() : d;
}

let beat;
function startHeartbeat() {
  clearInterval(beat);
  beat = setInterval(() => { if (!document.hidden) sb.rpc('heartbeat').then(() => {}, () => {}); }, 60_000);
}

/** Maintenance state and the current server announcement (no sign-in needed). */
export async function status() {
  const {data} = await sb.rpc('server_status').then(x => x, () => ({}));
  return data || null;
}
let maintShown = false;
// The owner sign-in button is offered only when nobody is signed in on this
// device, so a guest garden is never replaced by another account.
async function maintenance(signIn = null) {
  if (maintShown) return; maintShown = true;
  const m = await import('./maintenance.js');
  m.showMaintenance(status, signIn);
}

export const account = {
  async user() { return (await sb.auth.getUser()).data.user; },
  async info() {
    const u = await this.user();
    const google = u?.identities?.find(i => i.provider === 'google');
    return {guest: !!u?.is_anonymous, email: google?.identity_data?.email || u?.email || '', id: u?.id};
  },
  linkGoogle: () => google('link'),
  signInGoogle: () => google('signIn'),
  async logout() {
    await sb.auth.signOut({scope: 'local'});
    location.replace(returnUrl());
  },
  /** Records a finished tutorial step; the server checks it really happened. */
  async tutorial(step) { return call('complete_tutorial_step', {p_step: step}); },
};

/** Phase 3: players, garden visits, likes, friends, chat. Every call is checked
 * on the server; answers are {error} for anything not allowed. */
export const social = {
  search: q => call('social_search', {p_query: q}),
  online: () => call('social_online'),
  visit: publicId => call('garden_visit', {p_public_id: publicId}),
  like: publicId => call('garden_like', {p_public_id: publicId}),
  friend: (action, publicId) => call('friend_action', {p_action: action, p_public_id: publicId}),
  friends: () => call('friend_list'),
  chatSend: text => call('chat_send', {p_body: text}),
  achievements: () => call('achievements'),
  finders: publicId => call('finders', {p_public_id: publicId ?? null}),
  setTitle: id => call('set_title', {p_id: id}),
  petRename: (index, petId, name) => call('pet_rename', {p_index: index, p_pet_id: petId, p_name: name}),
  chatRecent: (after = 0, afterRare = 0) => call('chat_recent', {p_after: after, p_after_rare: afterRare}),
  report: (messageId, reason) => call('chat_report', {p_message_id: messageId, p_reason: reason}),
  ranking: board => call('leaderboard', {p_board: board}),
  daily: claim => call('daily_reward', {p_claim: !!claim, p_request: uuid()}),
  status,
  stallVisible: () => call('stall_visible'),
  stats: () => call('player_stats'),
  firsts: () => call('my_firsts'),
  coinHistory: before => call('coin_history', {p_before: before ?? null}),
  pushSubscribe: sub => call('push_subscribe', {p_sub: sub}),
  pushUnsubscribe: endpoint => call('push_unsubscribe', {p_endpoint: endpoint}),
  feedback: (kind, body, screen, device) => call('feedback_send', {p_kind: kind, p_body: body, p_screen: screen, p_device: device}),
  adminFeedback: (action, args = {}) => call('admin_feedback', {p_action: action, p_args: args}),
  admin: (action, args = {}) => call('admin', {p_action: action, p_args: args}),
  adminGrant: (kind, item, mutation = 'normal', shiny = false) => call('admin_grant', {p_kind: kind, p_item: String(item), p_mutation: mutation, p_shiny: !!shiny}),
  moderate: (action, publicId, minutes, reason, messageId) =>
    call('admin_moderate', {p_action: action, p_public_id: publicId ?? null, p_minutes: minutes ?? null,
      p_reason: reason ?? null, p_message_id: messageId ?? null}),
};

// Weekly boss fish (public.boss): 'status', 'start', 'finish', 'claim'.
export async function boss(action, args={}) {
  await claimed;
  const d = await call('boss', {p_action:action, p_args:action==='status'?{}:{...args,request:uuid(),session:SESSION}});
  return d?.code === 'session_moved' ? sessionMoved() : d;
}
export async function jetty(action, args={}) {
  await claimed;
  const d = await call('jetty', {p_action:action, p_args:{...args,request:uuid(),session:SESSION}});
  return d?.code === 'session_moved' ? sessionMoved() : d;
}

// Pengembaraan Laut (public.sea): 'load', 'dive', 'finish', 'set', 'lift', 'cancel', 'boat', 'ready' (owner).
// The caller keeps the request id, so a resend after a lost answer returns the same result.
export async function sea(action, args={}) {
  await claimed;
  const d = await call('sea', {p_action: action, p_args: {...args, session: SESSION}});
  return d?.code === 'session_moved' ? sessionMoved() : d;
}

// Gua Kristal (public.cave): 'load', 'finish', 'sell'. The caller keeps the request id, so a
// resend after a lost answer returns the same result.
export async function cave(action, args={}) {
  await claimed;
  const d = await call('cave', {p_action: action, p_args: {...args, session: SESSION}});
  return d?.code === 'session_moved' ? sessionMoved() : d;
}

// Gerai (public.stall): 'load', 'cook', 'swap', 'renew' (owner). Same request-id rule as the cave.
export async function stall(action, args={}) {
  await claimed;
  const d = await call('stall', {p_action: action, p_args: {...args, session: SESSION}});
  return d?.code === 'session_moved' ? sessionMoved() : d;
}
