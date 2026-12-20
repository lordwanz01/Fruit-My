# FRUIT MY — 3D Fruit Asset Pack

48 smooth, stylised 3D collectible fruits for **FRUIT MY**, plus futuristic rarity platforms, float/spin animation, touch controls, **7 animated mutations** and a mobile‑first 3D gallery. Built with **Three.js r187**, no build step and no external CDN (Three.js is vendored).

![Master preview](preview/master-preview.png)

![Mutations preview](preview/mutations-preview.png)

---

## 1. Run it

ES modules need to be served over HTTP. Opening `index.html` straight from disk (`file://`) will not work.

```bash
cd fruitmy
npx http-server -p 8080 -c-1 .     # or: python3 -m http.server 8080
```

| URL | What it is |
|---|---|
| `http://localhost:8080/` | **Interactive gallery**: filter, search, select, swipe-rotate and pinch-zoom every fruit; *Garden* mode shows the filtered fruits at the same time |
| `http://localhost:8080/#durian` | Deep link straight to a fruit (any catalog `id`) |
| `http://localhost:8080/examples/single-fruit.html` | Minimal integration example (3 plots) |
| `http://localhost:8080/preview.html` | Live master-preview sheet |

To test on an Android phone, run the server on your PC and open `http://<your-PC-LAN-IP>:8080` in Chrome on the phone (same Wi‑Fi).

Regenerate the PNG previews (needs Node and Playwright):

```bash
node tools/render-preview.mjs                                   # preview/master-preview.png
node tools/render-preview.mjs preview/mutations-preview.png "sheet=mutations&ids=nanas,rambutan,markisa,cempedak,delima,durian-sukang"
node tools/render-preview.mjs out.png "mutation=galaxy"          # all 48 in one mutation
```

## 2. Controls (gallery)

* **Swipe left/right** rotates the fruit (with inertia). Auto-rotation pauses while you touch and eases back in about 1.6 s after release.
* **Pinch** (or the mouse wheel) zooms.
* **‹ ›** buttons or the arrow keys step through the fruits.
* **Mutation bar**: preview any of the 7 mutations on the selected fruit instantly.
* **Garden**: swipe turns the whole garden, pinch zooms, tap a fruit to inspect it (it keeps its mutation). The mutation bar applies one mutation to every fruit, or **Random** rolls each fruit using the official odds.
* The platform never moves. Only the fruit floats and spins.

## 3. Project structure

```
fruitmy/
├─ index.html                 gallery page
├─ preview.html               master preview sheet
├─ preview/master-preview.png all 48 designs in one image
├─ examples/single-fruit.html minimal integration
├─ vendor/three/              three.module.js + three.core.js + 2 addons (MIT)
├─ tools/render-preview.mjs   headless PNG renderer
└─ src/
   ├─ FruitDisplay.js         fruit + platform + animation + mutation (one unit)
   ├─ core/
   │  ├─ kit.js               procedural modelling kit (blobs, sweeps, leaves, spikes, cut halves…)
   │  ├─ materials.js         14 shared materials (stylised rim light + static glow channel)
   │  ├─ math.js              seeded noise / cellular / gradients
   │  ├─ rarity.js            rarity tiers + LED colours
   │  └─ stage.js             renderer + lighting rig
   ├─ fruits/
   │  ├─ catalog.js           the official 48 (id, name, rarity, lore, mutation)
   │  ├─ FruitFactory.js      createFruit(id): build once, cache, share
   │  └─ recipes/             common.js … secret.js (one function per fruit)
   ├─ platform/Platform.js    createPlatform(rarity)
   ├─ animation/FloatSpin.js  float + auto-spin + manual rotation with inertia
   ├─ controls/TouchInspect.js swipe / pinch / tap (Pointer Events)
   ├─ mutations/MutationSystem.js  'normal' registered; extension point for later
   └─ gallery/                gallery app + CSS
```

## 4. Integrating into the game

Copy `src/` and `vendor/` into your site and add an import map (or point a bundler's `three` alias at your own Three.js ≥ r160):

```html
<script type="importmap">
{ "imports": { "three": "./vendor/three/three.module.js", "three/addons/": "./vendor/three/addons/" } }
</script>
```

### Show a fruit on its platform

```js
import { FruitDisplay } from './src/FruitDisplay.js';

const plot = new FruitDisplay('durian-sukang');  // id from catalog.js
plot.root.position.set(x, 0, z);                  // place it in your garden
scene.add(plot.root);

// in your render loop
plot.update(dt);
```

### Lower-level building blocks

```js
import { createFruit } from './src/fruits/FruitFactory.js';   // THREE.Group, shared geometry
import { createPlatform } from './src/platform/Platform.js';  // THREE.Group, stationary
import { FloatSpin } from './src/animation/FloatSpin.js';
import { TouchInspect } from './src/controls/TouchInspect.js';

const fruit = createFruit('mangga');         // ~1.75 units tall/wide, centred at origin
const pad = createPlatform('legendary');     // LED colour from rarity, never the fruit colour
const anim = new FloatSpin(pivotGroup, { baseY: 1.3 });
new TouchInspect(canvas, {
  onStart: () => anim.grab(), onEnd: () => anim.release(),
  onRotate: (d, dt) => anim.rotateBy(d, dt), onZoom: (f) => { /* dolly camera */ },
});
```

`fruit.userData` holds `{ id, name, rarity, index, lore, mutation, height, radius, tris }`.

### Hooking into your existing systems (unchanged)

This pack does **not** touch your live website, Supabase, Google login or RNG. Map whatever your RNG/database stores to the catalog `id` (or the display `name`):

```js
import { CATALOG } from './src/fruits/catalog.js';
const byName = Object.fromEntries(CATALOG.map((f) => [f.name, f.id]));
const display = new FruitDisplay(byName[row.fruit_name]);
```

Slugs: `pisang, betik, tembikai, nanas, oren, epal, anggur, mangga, kelapa, jambu-batu, rambutan, langsat, manggis, nangka, ciku, salak, laici, kedondong, mata-kucing, limau-bali, dokong, duku, pulasan, kuini, bacang, binjai, durian-belanda, markisa, cermai, kundang, rambai, sentul, tarap, bambangan, dabai, tampoi, marang, cempedak, durian, buah-tin, buah-zaitun, delima, matoa, nam-nam, keranji, buah-mentega, belimbing-merah, durian-sukang`.

### Mutations

| Mutation | Odds (config) | Look |
|---|---|---|
| Normal | 70% | Original fruit, no aura |
| Gold | 15% | Polished gold skin with a light sweep, golden ray aura, twinkling sparkles, rising motes, golden energy streams |
| Rainbow | 7% | Flowing iridescent hue skin, spinning prism rings, rainbow halo, colourful confetti spiral |
| Diamond | 4% | Faceted ice-crystal skin with glints, icy cross-flare halo, star sparkles, orbiting crystal shards |
| Toxic | 2% | Slime skin with swirling glowing veins, green mist vortex, rising bubbles, toxic energy spirals |
| Galaxy | 1.5% | Moving nebula skin full of stars, spiral-galaxy aura, star field, orbiting particle disk, comet orbits |
| Void | 0.5% | Black skin with violet fresnel and flickering cracks, vertex distortion wobble, dark vortex, purple lightning, inward-spiralling particles, orbiting obsidian shards |

```js
plot.setMutation('galaxy');   // only this fruit changes
plot.setMutation('normal');   // original materials restored, effects removed
new FruitDisplay('durian', { mutation: 'void' });
```

**Odds are configuration only** (`src/mutations/config.js`). Nothing is connected to your live RNG or database. When you are ready, the live game can use the same table:

```js
import { rollMutation, MUTATIONS } from './src/mutations/config.js';
const key = rollMutation();            // 'normal' | 'gold' | … (uses Math.random by default)
```

How it works (`src/mutations/`):

* `MutationSystem.js` applies a mutation per `FruitDisplay`. It swaps that display's meshes to a shared mutation material (remembering each original on the mesh) and adds an effect group to the display's pivot, so effects float and turn with the fruit. `remove()` restores the exact original materials and detaches the group.
* `mutationMaterials.js` holds one shared skin material per mutation. It reuses each fruit's vertex colours as a detail map, so all 48 designs keep their patterns. Fruit geometry is never modified.
* `effects.js` contains the aura, particle, ribbon/lightning and shard layers. They are animated entirely on the GPU from one clock, so there is no per-frame CPU work. Geometry and materials are cached and shared, and a mutated fruit adds only 3–4 draw calls.
* `config.js` holds the official table and `shared.js` the clock and GLSL helpers.
* Platforms always keep their rarity LED colour.

New mutations can be added with `registerMutation(key, { apply, update, remove })`.

## 5. Art direction

The style is smooth, stylised and cartoon-like, with glossy vertex-colour gradients, a soft rim light and chunky readable silhouettes. Rarity shows in the trims, which build up tier by tier:

| Tier | Platform LED | Design language |
|---|---|---|
| Common | White | Clean, iconic single fruits; glossy two-tone leaves |
| Uncommon | Green | Texture and pairs: hair, scales, peeled twins, clusters |
| Rare | Blue | Cut reveals, speckles and the chrome **growth collar** (FRUIT MY's signature trim) |
| Epic | Purple | Fantasy: crystal leaves, prism crowns, static luminous veins and seams |
| Legendary | Gold | Polished gold crowns, branches and leaves, jewels, ruby arils |
| Mythic | Red | Static crimson and gold halo rings, glowing runes, ember cores, filigree |
| Secret | White on a black obsidian platform | Obsidian and white light: red starfruit with a star slice; split black durian with glowing crimson flesh |

Glows are **static** material properties. There are no animated auras, lightning or particles, as specified for the Normal mutation.

## 6. Performance notes (Android)

* **Shared everything.** There are 14 materials for all 48 fruits, and colour lives in vertex colours, so there are only a few shader programs. Platform geometry is built once and only the LED materials differ per rarity.
* **Few draw calls.** Each fruit's parts are merged per material, averaging **3.7 draw calls per fruit**.
* **Moderate polygon counts.** The average fruit is about **10k triangles** (range 3.7k–22.5k).
* **Build once, cache.** A fruit's geometry is generated the first time it is requested (about 15 ms on desktop) and reused by every later instance. Generation is deterministic, so every device gets identical models.
* **Mobile settings.** Pixel ratio is capped at 2 (1.5 in Garden mode). There are no shadow maps; a cheap contact-shadow decal is used instead. Dense gardens use `lite` platforms (a lower-detail mesh with no floor halo) and `lite` mutation effects (about 60% fewer particles and ribbons).
* **Mutations in the garden.** A 48-fruit garden with every fruit mutated adds about 150–190 draw calls and up to about 4.3k GPU-animated points. All mutation shaders are pre-compiled after the gallery loads, so the first switch doesn't stutter.
* **Live thumbnails.** Gallery thumbnails are rendered from the real 3D models at runtime, one per frame, so startup isn't blocked.

## 7. Licence notes

Three.js is MIT licensed (`vendor/three/LICENSE`). All fruit models are generated procedurally by this project's code; no external models or textures are used.
