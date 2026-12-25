import {sfx} from './audio/sfx.js';

// Films of the seven rare finds (1080 x 1920, 60 frames a second): the rock breaks open and the
// prize appears, with its own sound. The confirmed item, never the rarity alone, selects the film.
const ITEMS = ['kristal-legendary', 'buah-legendary', 'pet-legendary', 'buah-mythic', 'pet-mythic', 'buah-secret', 'pet-secret'];
// The films, like the cave picture, are nearly plain at the bottom, and tall phones show more than
// 9:16. So the scene goes on below them, in step with the film (seconds):
//   out   the prize is out: the real name, amount and mutation show from here
//   edge  colour of the film's lowest rows, measured from the film: the strip below it has the same,
//         so flashes and the dark moment of the eclipse reach the bottom of the screen too
//   near  how much of the cave floor in front shows; far: the same for the floor of the prize scene
const FILMS = {
  legendary: {out: 2.88, near: [[0, 1], [.9, 1], [1.5, .6], [1.8, .25], [1.92, 0]], far: [[1.95, 0], [2.5, .9], [3.2, 1]],
    edge: '0 030a20 1.467 010a0d 1.633 0b1614 1.75 29312a 1.817 545846 1.867 8b8b6f 1.917 e6daa9 1.933 cfca9b 1.967 94987a 2.017 596856 2.083 2d433a 2.2 0c2725 2.517 001c1e 4.983 001b1c'},
  mythic: {out: 3.68, near: [[0, 1], [1.3, .9], [1.9, .6], [2.2, .25], [2.3, 0]], far: [[2.33, 0], [2.9, .9], [3.6, 1]],
    edge: '0 10081f 1.317 1a0412 1.4 2c131b 1.433 3d2225 1.483 250c14 1.65 1b010c 2.017 250a11 2.133 3c1f1f 2.2 593d36 2.25 856956 2.283 b7987a 2.3 dbb791 2.333 987e65 2.383 59483a 2.433 332921 2.517 16100b 2.7 020100 5.983 010000'},
  secret: {out: 6.34, near: [[0, 1], [1.9, .9], [2.6, .5], [2.95, 0]], far: [[4.03, 0], [4.7, .9], [5.6, 1]],
    edge: '0 020821 1.083 040b20 1.167 131a2d 1.217 293344 1.267 13172a 1.4 03061a 2.933 00040d 3.117 000102 3.933 000206 3.983 000310 4 e4f6fe 4.05 8897a1 4.1 525e69 4.167 29313e 4.283 0a121f 4.533 000412 7.983 00030f'},
};
const VERSION = 'hd1';   // new films: a new version, so no phone plays an older copy
const READY_MS = 2500;   // iPhones may not read ahead: start anyway after this
const START_MS = 9000;   // no picture by then: the still effect instead
const STALL_MS = 4000;   // the film stopped in the middle

const calm = () => document.body.classList.contains('lowfx') ||
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const filmUrl = item => './v1/assets/cave-fx/' + item + '.mp4?v=' + VERSION;

// One <video> for every film: only one HD film is in memory. iPhones only allow sound in a video
// that was loaded during a tap, so primeFilm() is called by the tap that opens the cave.
let film;
export function primeFilm() {
  if (calm()) return;
  if (!film) {
    film = document.createElement('video');
    film.className = 'cvFilm';
    film.setAttribute('aria-hidden', 'true');
    film.playsInline = true;
    film.disablePictureInPicture = true;
    film.disableRemotePlayback = true;
    film.preload = 'auto';
  }
  if (!film.hasAttribute('src')) film.load();
}
/** Reads the most common film ahead of time, on Wi-Fi only (5.6 MB). */
export function warmFilm() {
  if (film && !film.hasAttribute('src') && !calm() && !navigator.connection?.saveData &&
    /wifi|ethernet/.test(navigator.connection?.type || '')) film.src = filmUrl('kristal-legendary');
}
/** The cave closes: the film leaves the phone's memory. */
export function dropFilm() {
  if (!film) return;
  film.pause(); film.remove();
  if (film.hasAttribute('src')) { film.removeAttribute('src'); film.load(); }
}

/**
 * Plays the reveal of a rare find. `prize()` puts the prize picture on the stage, `shown()` runs as
 * the prize comes out of the film, `plain()` instead of it when there is no film (its own sound).
 * `after`: the film starts no earlier than this time (the pickaxe sound is over). `over()` runs once,
 * when no film plays (any more): the moment for other news with a sound.
 * After its last frame the film stays, so the picture never jumps.
 * Returns stop(); stop.settle() ends a running film early and leaves the still effect.
 */
export function playReveal(stage, rarity, item, {prize, shown, plain, over = () => {}, after = 0}) {
  const scene = stage.querySelector('.cvScene'), plan = FILMS[rarity];
  // 'soon' (the film is read), 'film', 'held' (its last frame stays), 'still' (no film), 'off'
  let state = 'soon', stopAura, timer, going = false, tracks = [];
  const running = () => state === 'soon' || state === 'film';
  const watchdog = ms => { clearTimeout(timer); timer = setTimeout(() => still(true), ms); };
  function quiet() {  // the film makes no sound and asks for nothing any more
    clearTimeout(timer);
    if (film) { film.onended = film.onerror = film.ontimeupdate = film.onplaying = film.onpause = film.onwaiting = film.oncanplaythrough = null; film.pause(); }
    sfx.film(false);
  }
  function clean(fade) {
    document.removeEventListener('visibilitychange', onVisibility);
    for (const x of tracks) x.cancel();
    tracks = [];
    stage.classList.remove('cvSoon', 'cvCinema', 'cvCaption', 'cvHeld');
    const old = film;
    if (!old?.isConnected) return;
    if (!fade) return old.remove();
    old.classList.add('cvBye');
    setTimeout(() => { if (old.classList.contains('cvBye')) old.remove(); }, 260);
  }
  // No film, or it was cut short: the still effect. `loud`: the prize was never heard.
  function still(loud) {
    if (state === 'still' || state === 'off') return;
    const was = running(), out = stage.classList.contains('cvCaption');
    state = 'still';
    if (was) quiet();
    clean(true);
    if (out) stage.classList.add('cvSeen');
    prize(); stopAura?.(); stopAura = showAura(stage, rarity);
    if (loud && !out) plain();
    if (was) over();
  }
  function caption() {
    if (stage.classList.contains('cvCaption')) return;
    stage.classList.add('cvCaption');
    prize(); shown();  // not sooner: the rock is still melting into the film
  }
  function hold() {
    if (state !== 'film') return;
    caption(); quiet(); state = 'held';
    for (const x of tracks) x.finish();
    stage.classList.add('cvHeld');
    stopAura = showAura(stage, rarity, true);
    over();
  }
  // Another app may take the film's memory: the still effect needs none.
  function onVisibility() { if (document.hidden) still(false); }
  const stop = () => {
    const was = running();
    if (was) quiet();
    if (state !== 'still' && state !== 'off') clean(true);
    state = 'off';
    stage.classList.remove('cvSeen', 'cvFar');
    stopAura?.(); stopAura = undefined;
    if (was) over();
  };
  stop.settle = () => { if (running()) still(false); };

  if (!plan || !ITEMS.includes(item) || !item.endsWith('-' + rarity) || calm() || !film) { still(true); return stop; }
  stage.classList.add('cvSoon');  // the cracked rock trembles until the film is ready
  document.addEventListener('visibilitychange', onVisibility);

  const follow = () => {  // the scene below the film keeps the film's time
    const ms = film.currentTime * 1000;
    for (const x of tracks) { if (Math.abs((x.currentTime || 0) - ms) > 25) x.currentTime = ms; if (x.playState !== 'running' && !film.paused) x.play(); }
  };
  const rest = () => { for (const x of tracks) x.pause(); };
  const each = () => { if (state === 'film') { follow(); film.requestVideoFrameCallback(each); } };
  const show = () => {
    if (state !== 'soon') return;
    state = 'film';
    const long = film.duration * 1000, at = (list, make) => {
      const all = list[0][0] > 0 ? [[0, list[0][1]], ...list] : list, end = all[all.length - 1];
      return [...all, [long / 1000, end[1]]].map(([sec, v]) => ({offset: Math.min(1, sec * 1000 / long), ...make(v)}));
    };
    const run = (node, frames) => tracks.push(node.animate(frames, {duration: long, fill: 'both'}));
    run(scene, at(plan.edge.split(' ').reduce((a, x, i) => (i % 2 ? a[a.length - 1].push('#' + x) : a.push([+x]), a), []), v => ({backgroundColor: v})));
    run(scene.querySelector('.cvNear'), at(plan.near, v => ({opacity: v})));
    run(scene.querySelector('.cvBeyond'), at(plan.far, v => ({opacity: v})));
    if (film.requestVideoFrameCallback) each(); else follow();
    stage.classList.replace('cvSoon', 'cvCinema');
  };
  const go = () => {
    if (going || state !== 'soon') return;
    going = true;
    setTimeout(() => {
      if (state !== 'soon') return;
      sfx.film(true);
      film.play().catch(error => {
        if (state !== 'soon' || error.name === 'AbortError') return;
        if (film.muted || error.name !== 'NotAllowedError') return still(true);
        film.muted = true;  // this phone refuses sound: the picture alone
        film.play().catch(() => still(true));
      });
    }, Math.max(0, after - performance.now()));
  };
  film.classList.remove('cvBye');
  film.onended = hold;
  film.onerror = () => still(true);
  film.onpause = rest;
  film.onwaiting = () => { rest(); if (state === 'film') watchdog(STALL_MS); };
  film.onplaying = () => {
    watchdog((film.duration - film.currentTime || 8) * 1000 + 2500);
    if (state === 'film') follow();
    else if (film.requestVideoFrameCallback) film.requestVideoFrameCallback(show); else show();  // a picture is there, never a blank
  };
  film.ontimeupdate = () => {
    if (state !== 'film') return;
    follow();
    if (film.currentTime >= plan.out) caption();
  };
  film.oncanplaythrough = go;
  film.muted = !sfx.enabled;
  film.volume = .85;
  const url = filmUrl(item);
  if (film.getAttribute('src') !== url || film.error) film.src = url; else film.currentTime = 0;
  scene.querySelector('.cvBack').after(film);
  if (film.readyState === 4) go(); else setTimeout(go, READY_MS);
  watchdog(START_MS);
  return stop;
}

// Decorative layers only. The actual find and controls stay in the original DOM.
// A short burst, then a slow calm motion that goes on until stop() (next rock, or the cave closes).
// Only transform and opacity move, so the phone's graphics chip does the work.
// `held`: the film's last frame is the picture; only the slow lights go round it.
function showAura(stage, rarity, held) {
  if (!['legendary', 'mythic', 'secret'].includes(rarity)) return () => {};
  const layer = document.createElement('div');
  layer.className = 'cvReveal';
  layer.setAttribute('aria-hidden', 'true');
  const animations = [];
  function stop() {
    for (const motion of animations) motion.cancel();
    animations.length = 0;
    layer.remove();
    stage.classList.remove('cvRevealing', 'cvQuiet', 'cvFar');
  }
  function part(parent, name) {
    const node = document.createElement('div');
    node.className = name;
    parent.append(node);
    return node;
  }
  function animate(node, frames, ms, delay = 0) {
    animations.push(node.animate(frames, {duration: ms, delay, easing: 'ease-out', fill: 'backwards'}));
  }
  // Endless part: starts and ends each round in the same place, so there is no jump.
  function idle(node, frames, ms, delay = 0, easing = 'ease-in-out') {
    animations.push(node.animate(frames, {duration: ms, delay, easing, iterations: Infinity}));
  }

  if (!held) stage.classList.add('cvFar');
  const quiet = document.body.classList.contains('lowfx') ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !layer.animate;
  stage.classList.add('cvRevealing');
  stage.querySelector('.cvScene').after(layer);
  const field = part(layer, 'cvField');
  const halo = held ? null : part(field, 'cvHalo');
  if (quiet) {
    stage.classList.add('cvQuiet');
    return stop;
  }

  animate(layer, [{opacity: 0}, {opacity: 1}], 300);
  if (halo) {
    animate(halo, [
      {transform: 'scale(.46) rotate(-24deg)', opacity: 0},
      {transform: 'scale(1.09) rotate(-5deg)', opacity: 1, offset: .58},
      {transform: 'scale(1) rotate(0)', opacity: 1}
    ], 900);
    idle(halo, [{transform: 'scale(1)'}, {transform: 'scale(1.035)'}, {transform: 'scale(1)'}], 3800, 900);
  }

  if (rarity === 'mythic' && !held) {
    for (let i = 0; i < 4; i++) {
      const arc = part(layer, 'cvArc');
      animate(arc, [{opacity: 0}, {opacity: .95}, {opacity: .2}, {opacity: .7}, {opacity: 0}],
        480, [130, 370, 1430, 2980][i]);
      // then a faint flash now and again, one side at a time
      idle(arc, [{opacity: 0}, {opacity: 0, offset: .9}, {opacity: .7, offset: .92}, {opacity: .15, offset: .94},
        {opacity: .45, offset: .96}, {opacity: 0}], 9000, 1500 + i * 2300, 'linear');
    }
  }
  if (rarity === 'secret' && !held) {
    const moon = part(halo, 'cvMoon');
    animate(moon, [{transform: 'translateX(-55%)'}, {transform: 'translateX(0)'}], 1500);
    idle(moon, [{transform: 'translateX(0)'}, {transform: 'translateX(-3.5%)'}, {transform: 'translateX(0)'}], 7000, 1500);
  }

  const orbit = part(field, 'cvOrbit');
  const count = rarity === 'legendary' ? 12 : 8;
  for (let i = 0; i < count; i++) {
    const ray = part(orbit, 'cvRay');
    ray.style.transform = 'rotate(' + (360 * i / count) + 'deg)';
    const gem = part(ray, 'cvGem');
    animate(gem, [{opacity: 0, transform: 'scale(.25)'}, {opacity: 1, transform: 'scale(1)'}], 700, i * 55);
    idle(gem, [{opacity: 1}, {opacity: .4}, {opacity: 1}], 2600 + i % 4 * 350, 700 + i * 55);
  }
  idle(orbit, [{transform: 'rotate(0)'}, {transform: 'rotate(360deg)'}], 22000, 0, 'linear');
  return stop;
}
