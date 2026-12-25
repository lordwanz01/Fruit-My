import {sfx} from './audio/sfx.js';

// Use the confirmed item, never the rarity alone, to select a baked reveal.
const clips = {
  'kristal-legendary': 2.88, 'buah-legendary': 2.88, 'pet-legendary': 2.88,
  'buah-mythic': 3.68, 'pet-mythic': 3.68,
  'buah-secret': 6.34, 'pet-secret': 6.34
};

export function playReveal(stage, rarity, item) {
  const stone = stage.querySelector('.cvStone');
  item ??= stone?.src?.split('/').pop().split('.')[0];
  if (!Object.prototype.hasOwnProperty.call(clips, item) || !item.endsWith('-' + rarity) ||
      document.body.classList.contains('lowfx') ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return showAura(stage, rarity);
  }

  const film = document.createElement('video');
  film.className = 'cvFilm';
  film.setAttribute('aria-hidden', 'true');
  film.playsInline = true;
  film.disablePictureInPicture = true;
  film.muted = !sfx.enabled;
  let active = true;
  let stopAura;
  let timer;
  function release() {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    film.onended = film.onerror = film.ontimeupdate = film.onplaying = film.onwaiting = null;
    film.pause();
    film.removeAttribute('src');
    film.load();
    film.remove();
    stage.classList.remove('cvCinema', 'cvCaption');
  }
  function finish() {
    if (!active) return;
    release();
    stopAura = showAura(stage, rarity);
  }
  function onVisibility() {
    if (document.hidden) finish();
  }
  function watchdog(ms) {
    clearTimeout(timer);
    timer = setTimeout(finish, ms);
  }
  film.onended = film.onerror = finish;
  film.onwaiting = () => watchdog(2800);
  film.onplaying = () => watchdog(10500);
  film.poster = './v1/assets/gua-latar.webp';
  film.ontimeupdate = () => {
    // Keep localized names, quantities, mutations and the real result in the HUD.
    if (film.currentTime >= clips[item]) stage.classList.add('cvCaption');
  };
  document.addEventListener('visibilitychange', onVisibility);
  stage.classList.add('cvCinema');
  stage.prepend(film);
  film.src = './v1/assets/cave-fx/' + item + '.mp4';
  watchdog(3200);
  film.play().catch(error => {
    if (!active) return;
    if (film.muted || error.name !== 'NotAllowedError') return finish();
    // Some mobile browsers reject audio after the server round trip.
    film.muted = true;
    film.play().catch(finish);
  });
  return () => {
    release();
    stopAura?.();
    stopAura = undefined;
  };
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
