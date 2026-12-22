// Farmer outfit colours. The 2.5D farmer art is a single picture per pose, so an
// outfit colour is made by re-tinting only the clothing colours of that picture
// (the green or teal parts) in a canvas, once per picture and colour, then reused.
// Skin, hair, eyes and the cream parts are left untouched. "Original" shows the
// artwork exactly as drawn. The choice is saved as the character's 'main' colour.
const OUTFITS = [
  {id: 'original', hex: null, ms: 'Asal', en: 'Original'},
  {id: 'blue', hex: '#3c6fe0', hue: 220, sat: 1.1, ms: 'Biru', en: 'Blue'},
  {id: 'purple', hex: '#8d4fe0', hue: 275, sat: 1.1, ms: 'Ungu', en: 'Purple'},
  {id: 'pink', hex: '#e0569c', hue: 330, sat: 1.15, ms: 'Merah jambu', en: 'Pink'},
  {id: 'red', hex: '#d63a45', hue: 356, sat: 1.35, ms: 'Merah', en: 'Red'},
  {id: 'brown', hex: '#9a6236', hue: 26, sat: 1.1, ms: 'Coklat', en: 'Brown'},
];
export {OUTFITS};
/** Saved for "Original": the starting colour, which is not one of the tints. */
export const ORIGINAL_MAIN = '#21c7a8';
/** The outfit preset for a saved 'main' colour (unknown colours show the original art). */
export const outfitOf = hex => OUTFITS.find(o => o.hex && o.hex === String(hex || '').toLowerCase()) || OUTFITS[0];

const done = new Map(), pending = new Map(), listeners = new Set();
/** Called with (src, hex) whenever a tinted picture becomes ready. */
export const onDressed = fn => listeners.add(fn);
const keyOf = (src, o) => src + '|' + o.id;

function tint(img, o) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d', {willReadFrequently: true});
  x.drawImage(img, 0, 0);
  const data = x.getImageData(0, 0, c.width, c.height), p = data.data;
  const H = o.hue / 60;
  let seen = 0;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] === 0) continue;
    seen++;
    const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < .02 || mx < .12) continue;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
    const s = d / mx;
    // Clothing = green to teal, soft edges so outlines blend.
    const w = Math.min(1, Math.max(0, (h - 63) / 12)) * Math.min(1, Math.max(0, (212 - h) / 12)) *
              Math.min(1, Math.max(0, (s - .12) / .1)) * Math.min(1, Math.max(0, (mx - .12) / .1));
    if (w <= 0) continue;
    const ns = Math.min(1, s * o.sat), C = mx * ns, X = C * (1 - Math.abs(H % 2 - 1)), m = mx - C, k = Math.floor(H) % 6;
    const [nr, ng, nb] = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][k];
    p[i] = (r * (1 - w) + (nr + m) * w) * 255;
    p[i + 1] = (g * (1 - w) + (ng + m) * w) * 255;
    p[i + 2] = (b * (1 - w) + (nb + m) * w) * 255;
  }
  // Read-back blocked (all pixels empty): show the artwork as drawn rather than an invisible farmer.
  if (!seen) return Promise.resolve(null);
  x.putImageData(data, 0, 0);
  return new Promise(ok => c.toBlob(b => ok(b ? URL.createObjectURL(b) : c.toDataURL()), 'image/webp', .92));
}

/** Tinted copy of `src` for the saved colour, as a promise of its URL. */
export function dressAsync(src, hex) {
  const o = outfitOf(hex);
  if (!o.hex) return Promise.resolve(src);
  const key = keyOf(src, o);
  if (done.has(key)) return Promise.resolve(done.get(key));
  if (!pending.has(key)) pending.set(key, new Promise(ok => {
    const img = new Image();
    img.onload = () => tint(img, o).then(made => {
      const url = made || src;
      done.set(key, url); pending.delete(key);
      document.querySelectorAll('img[data-dress]').forEach(i => { if (i.dataset.dress === key) i.src = url; });
      listeners.forEach(fn => fn(src, hex)); ok(url);
    })
      .catch(() => { pending.delete(key); ok(src); });
    img.onerror = () => { pending.delete(key); ok(src); };
    img.onload = ((load) => () => { try { load(); } catch { pending.delete(key); ok(src); } })(img.onload);
    img.src = src;
  }));
  return pending.get(key);
}
/** The tinted copy if it is ready, otherwise the original (and starts tinting it). */
export function dress(src, hex) {
  const o = outfitOf(hex);
  if (!o.hex) return src;
  const key = keyOf(src, o);
  if (done.has(key)) return done.get(key);
  dressAsync(src, hex);
  return src;
}
/** img attributes for markup: the tinted copy when ready, swapped in when it finishes. */
export const dressAttr = (src, hex) => `src="${dress(src, hex)}" data-dress="${keyOf(src, outfitOf(hex))}"`;
