// Decorative layers only. The actual find and controls stay in the original DOM.
export function playReveal(stage, rarity) {
  const duration = {legendary: 5000, mythic: 6000, secret: 8000}[rarity];
  if (!duration) return () => {};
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

  if (rarity === 'mythic') {
    for (let i = 0; i < 4; i++) {
      const arc = part(layer, 'cvArc');
      animate(arc, [{opacity: 0}, {opacity: .95}, {opacity: .2}, {opacity: .7}, {opacity: 0}],
        480, [130, 370, 1430, 2980][i]);
    }
  }
  if (rarity === 'secret') {
    const moon = part(halo, 'cvMoon');
    animate(moon, [{transform: 'translateX(-55%)'}, {transform: 'translateX(0)'}], 1500);
  }

  const orbit = part(field, 'cvOrbit');
  const count = rarity === 'legendary' ? 12 : 8;
  for (let i = 0; i < count; i++) {
    const ray = part(orbit, 'cvRay');
    ray.style.transform = 'rotate(' + (360 * i / count) + 'deg)';
    const gem = part(ray, 'cvGem');
    animate(gem, [{opacity: 0, transform: 'scale(.25)'}, {opacity: 1},
      {opacity: .55}, {opacity: 1}, {opacity: 0}], duration - 800, i * 55);
  }
  animate(orbit, [{transform: 'rotate(0)'}, {transform: 'rotate(150deg)'}], duration);
  return stop;
}
