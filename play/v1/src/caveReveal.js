import {sfx} from './audio/sfx.js';

// Films of the seven rare finds: the rock breaks open and the prize appears, with its own sound.
// The number is the second the prize is out: the real name, amount and mutation show from there.
// The confirmed item, never the rarity alone, selects the film.
const clips = {
  'kristal-legendary': 2.88, 'buah-legendary': 2.88, 'pet-legendary': 2.88,
  'buah-mythic': 3.68, 'pet-mythic': 3.68,
  'buah-secret': 6.34, 'pet-secret': 6.34
};
const LOAD_MS = 6000;    // a slower download than this: the still effect instead (the file is kept for next time)
const START_MS = 3000;   // the phone did not start the film
const STALL_MS = 2800;   // it stopped in the middle

const calm = () => document.body.classList.contains('lowfx') ||
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// The whole file (1.2 MB) is read first, so a film never stops half way on a weak signal.
const files = new Map();
function load(item) {
  if (!files.has(item)) {
    const file = fetch('./v1/assets/cave-fx/' + item + '.mp4')
      .then(r => r.ok ? r.blob() : Promise.reject(new Error('film ' + r.status)))
      .then(b => URL.createObjectURL(new Blob([b], {type: 'video/mp4'})));
    file.catch(() => files.delete(item));
    files.set(item, file);
  }
  return files.get(item);
}

// One <video> for every film. iPhones only allow sound in a video that was loaded during a tap,
// so primeFilm() is called by the tap that opens the cave.
let film;
export function primeFilm() {
  if (film || calm()) return;
  film = document.createElement('video');
  film.className = 'cvFilm';
  film.setAttribute('aria-hidden', 'true');
  film.playsInline = true;
  film.disablePictureInPicture = true;
  film.disableRemotePlayback = true;
  film.preload = 'auto';
  film.load();
}
/** Reads the most common film ahead of time, except where data is dear. */
export function warmFilm() {
  const net = navigator.connection;
  if (!calm() && !net?.saveData && !/2g|3g/.test(net?.effectiveType || '')) load('kristal-legendary').catch(() => {});
}

/**
 * Plays the reveal of a rare find. `prize()` puts the prize picture on the stage, `shown()` runs as
 * the prize comes out of the film, `plain()` instead of it when there is no film (its own sound).
 * `after`: the film starts no earlier than this time (the pickaxe sound is over). `over()` runs once,
 * when no film plays (any more): the moment for other news with a sound.
 * Returns stop(); stop.settle() ends a film early and leaves the still effect.
 */
export function playReveal(stage, rarity, item, {prize, shown, plain, over = () => {}, after = 0}) {
  let active = true, stopAura, timer, gone;
  const aura = () => { prize(); stopAura = showAura(stage, rarity); };
  function release(fade) {
    active = false;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    stage.classList.remove('cvSoon', 'cvCinema', 'cvCaption');
    if (!film) return;
    film.onended = film.onerror = film.ontimeupdate = film.onplaying = film.onwaiting = null;
    film.pause();
    sfx.film(false); over();
    clearTimeout(gone);
    if (fade) { film.classList.add('cvBye'); gone = setTimeout(() => film.remove(), 360); } else film.remove();
  }
  // Film over (or cut short): the still effect takes its place. `loud`: the prize was never heard.
  function finish(loud, fade) {
    if (!active) return;
    const out = stage.classList.contains('cvCaption');
    release(fade);
    if (out) stage.classList.add('cvSeen');
    aura();
    if (!out && loud) plain();
  }
  function onVisibility() { if (document.hidden) finish(false); }
  const watchdog = ms => { clearTimeout(timer); timer = setTimeout(() => finish(true), ms); };
  const stop = () => {
    if (active) release();
    clearTimeout(gone); film?.remove();
    stage.classList.remove('cvSeen');
    stopAura?.(); stopAura = undefined;
  };
  stop.settle = () => finish(false);

  if (!Object.hasOwn(clips, item) || !item.endsWith('-' + rarity) || calm() || !film) {
    active = false; aura(); plain(); over();
    return stop;
  }
  stage.classList.add('cvSoon');  // the cracked rock trembles until the film is ready
  document.addEventListener('visibilitychange', onVisibility);
  watchdog(LOAD_MS);
  load(item).then(async url => {
    await new Promise(r => setTimeout(r, Math.max(0, after - performance.now())));
    if (!active) return;
    film.classList.remove('cvBye');
    film.onended = () => finish(false, true);
    film.onerror = () => finish(true);
    film.onwaiting = () => watchdog(STALL_MS);
    film.onplaying = () => {
      watchdog((film.duration || 8) * 1000 + 2500);
      if (stage.classList.contains('cvCinema')) return;
      stage.classList.replace('cvSoon', 'cvCinema');
      prize();
    };
    film.ontimeupdate = () => {
      if (film.currentTime < clips[item] || stage.classList.contains('cvCaption')) return;
      stage.classList.add('cvCaption');
      shown();
    };
    film.muted = !sfx.enabled;
    film.volume = .85;
    if (film.src !== url) film.src = url; else film.currentTime = 0;
    stage.prepend(film);
    sfx.film(true);
    watchdog(START_MS);
    film.play().catch(error => {
      if (!active) return;
      if (film.muted || error.name !== 'NotAllowedError') return finish(true);
      film.muted = true;  // this phone refuses sound: the picture alone
      film.play().catch(() => finish(true));
    });
  }).catch(() => finish(true));
  return stop;
}

// Decorative layers only. The actual find and controls stay in the original DOM.
// A short burst, then a slow calm motion that goes on until stop() (next rock, or the cave closes).
// Only transform and opacity move, so the phone's graphics chip does the work.
function showAura(stage, rarity) {
  if (!['legendary', 'mythic', 'secret'].includes(rarity)) return () => {};
  const layer = document.createElement('div');
  layer.className = 'cvReveal';
  layer.setAttribute('aria-hidden', 'true');
  const animations = [];
  function stop() {
    for (const motion of animations) motion.cancel();
    animations.length = 0;
    layer.remove();
    stage.classList.remove('cvRevealing', 'cvQuiet');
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

  const quiet = document.body.classList.contains('lowfx') ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !layer.animate;
  stage.classList.add('cvRevealing');
  stage.prepend(layer);
  const field = part(layer, 'cvField');
  const halo = part(field, 'cvHalo');
  if (quiet) {
    stage.classList.add('cvQuiet');
    return stop;
  }

  animate(layer, [{opacity: 0}, {opacity: 1}], 300);
  animate(halo, [
    {transform: 'scale(.46) rotate(-24deg)', opacity: 0},
    {transform: 'scale(1.09) rotate(-5deg)', opacity: 1, offset: .58},
    {transform: 'scale(1) rotate(0)', opacity: 1}
  ], 900);
  idle(halo, [{transform: 'scale(1)'}, {transform: 'scale(1.035)'}, {transform: 'scale(1)'}], 3800, 900);

  if (rarity === 'mythic') {
    for (let i = 0; i < 4; i++) {
      const arc = part(layer, 'cvArc');
      animate(arc, [{opacity: 0}, {opacity: .95}, {opacity: .2}, {opacity: .7}, {opacity: 0}],
        480, [130, 370, 1430, 2980][i]);
      // then a faint flash now and again, one side at a time
      idle(arc, [{opacity: 0}, {opacity: 0, offset: .9}, {opacity: .7, offset: .92}, {opacity: .15, offset: .94},
        {opacity: .45, offset: .96}, {opacity: 0}], 9000, 1500 + i * 2300, 'linear');
    }
  }
  if (rarity === 'secret') {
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
