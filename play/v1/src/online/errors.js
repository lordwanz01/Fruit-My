// Sends this browser's own errors to the server (public.report_error) so the
// owner sees them in the admin panel ("Ralat"). Online mode only. No personal
// data: the error text, the file and line, the page and the browser name.
// At most 15 different reports per visit; the server also limits and groups them.
const seen = new Set(), queue = [];
let send = null, sent = 0;

const IGNORE = /ResizeObserver loop|^Script error\.?$|Non-Error promise rejection|AbortError|Load failed$|Failed to fetch$|NetworkError when attempting|Failed to start the audio device/i;
const ours = src => !src || src.startsWith(location.origin) || src.startsWith('./');

export function reportError(kind, message, source = null, stack = null) {
  message = String(message || '').trim();
  if (!message || IGNORE.test(message) || !ours(source || '')) return;
  const key = kind + '|' + message + '|' + source;
  if (seen.has(key) || seen.size >= 15) return;
  seen.add(key);
  const r = {p_kind: kind, p_message: message, p_source: source && source.replace(location.origin, ''),
    p_stack: stack ? String(stack).replace(new RegExp(location.origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '') : null,
    p_page: location.pathname + location.search, p_ua: navigator.userAgent};
  if (send) flush1(r); else queue.push(r);
}
function flush1(r) { if (sent++ < 15) send(r).catch(() => {}); }

addEventListener('error', e => {
  if (e.target && e.target !== window) return; // a missing image: not a script error
  reportError('error', e.message, e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : null, e.error?.stack);
});
addEventListener('unhandledrejection', e => {
  const r = e.reason;
  reportError('promise', r?.message || String(r), null, r?.stack);
});

/** Called once signed in: sends what was collected and everything after. */
export function startErrorReports(rpc) {
  send = r => rpc('report_error', r);
  queue.splice(0).forEach(flush1);
}
