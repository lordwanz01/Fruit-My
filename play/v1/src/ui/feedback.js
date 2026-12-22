// FRUIT MY · player feedback (owner request 2026-12-22).
// Players report a bug, lag, delay or an idea in a few taps. The server keeps it
// (public.feedback_send: signed-in players only, rate limited) and only the owner
// reads it, in the admin panel. Device details are attached automatically so a
// report like "lag" can be matched to a phone model, screen and frame rate.
import {sfx} from '../audio/sfx.js';
import {lang} from '../i18n.js';

const L = (ms, en) => (lang === 'en' ? en : ms);
export const KINDS = [
  ['bug', L('Pepijat', 'Bug'), L('Sesuatu rosak atau salah', 'Something is broken or wrong')],
  ['lag', L('Lag / panas', 'Lag / heat'), L('Game tersekat-sekat atau telefon panas', 'Choppy game or a hot phone')],
  ['delay', L('Lambat', 'Slow'), L('Butang atau server lambat bertindak balas', 'Buttons or the server respond slowly')],
  ['idea', L('Cadangan', 'Idea'), L('Idea untuk jadikan game lebih best', 'An idea to make the game better')],
  ['other', L('Lain-lain', 'Other'), L('Apa-apa lagi', 'Anything else')],
];

// Frames per second over about one second, measured while the form is open.
function measureFps() {
  return new Promise(resolve => {
    let n = 0; const start = performance.now();
    const step = now => { n++; if (now - start < 1000) requestAnimationFrame(step); else resolve(Math.round(n * 1000 / (now - start))); };
    requestAnimationFrame(step);
    setTimeout(() => resolve(null), 2500);
  });
}

function where(g) {
  if (document.querySelector('dialog.jetty[open]')) return 'jeti';
  return g.hud.lastSheet || 'kebun';
}

function device(g, fps, screen) {
  const n = navigator, c = n.connection || {};
  return {
    ua: String(n.userAgent || '').slice(0, 300),
    screen: `${screen.width}x${screen.height}`,
    view: `${innerWidth}x${innerHeight}`,
    dpr: Math.round((devicePixelRatio || 1) * 100) / 100,
    mem: n.deviceMemory ?? null,
    cpu: n.hardwareConcurrency ?? null,
    net: c.effectiveType || null,
    app: matchMedia('(display-mode: standalone)').matches || n.standalone === true,
    fps,
    lang,
    player: g.state.player?.publicId ?? null,
    calm: document.body.classList.contains('calm'),
  };
}

export function openFeedback(hud, kind = null) {
  const g = hud.game, from = where(g);
  if (!g.online || !g.social?.feedback) {
    hud.toast(L('Maklum balas memerlukan sambungan dalam talian.', 'Feedback needs the online game.'), 3000);
    return;
  }
  const fps = measureFps();
  let pick = kind;
  hud.openSheet(`
    <h2>${L('Maklum balas', 'Feedback')}</h2>
    <p class="lead">${L('Jumpa pepijat, lag atau ada idea? Beritahu kami. Pemilik game membaca setiap mesej.', 'Found a bug or lag, or have an idea? Tell us. The game owner reads every message.')}</p>
    <div class="fbKinds">${KINDS.map(([k, label, sub]) => `<button class="fbKind" data-k="${k}" aria-pressed="${pick === k}"><b>${label}</b><small>${sub}</small></button>`).join('')}</div>
    <textarea id="fbBody" maxlength="1000" rows="5" placeholder="${L('Ceritakan apa yang berlaku. Contoh: bila tekan Kutip Semua di Jeti, game tersekat 3 saat.', 'Tell us what happened. Example: when I tap Collect All, the game freezes for 3 seconds.')}"></textarea>
    <div class="fbMeta"><span id="fbCount">0 / 1000</span><span>${L('Maklumat telefon (model, skrin, kelajuan) dihantar bersama untuk membantu kami membaiki.', 'Phone details (model, screen, speed) are sent along to help us fix it.')}</span></div>
    <div class="btnrow"><button class="pbtn gold" id="fbSend" disabled>${L('Hantar', 'Send')}</button></div>`, el => {
    const body = el.querySelector('#fbBody'), send = el.querySelector('#fbSend'), count = el.querySelector('#fbCount');
    const ready = () => { send.disabled = !pick || body.value.trim().length < 5; count.textContent = body.value.length + ' / 1000'; };
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      pick = b.dataset.k; sfx.ui('tap');
      el.querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      ready();
    });
    body.oninput = ready;
    send.onclick = async () => {
      send.disabled = true; send.textContent = L('Menghantar…', 'Sending…');
      let r;
      try { r = await g.social.feedback(pick, body.value.trim(), from, device(g, await fps, screen)); } catch (e) { r = {error: e.message}; }
      if (r?.error) { hud.toast(r.error, 3500); send.textContent = L('Hantar', 'Send'); ready(); return; }
      sfx.ui('saved');
      hud.closeSheet();
      hud.toast(L('Terima kasih! Maklum balas anda sudah dihantar.', 'Thank you! Your feedback was sent.'), 3200);
    };
    ready();
  }, 'feedback');
}
