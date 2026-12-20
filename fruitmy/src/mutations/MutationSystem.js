// FRUIT MY — mutation system.
//
// A mutation is applied to ONE FruitDisplay at a time:
//   apply(display)  – swaps that display's fruit meshes to the mutation skin material
//                     (originals are remembered on each mesh) and attaches an effect group
//                     to the display's pivot (so it floats with the fruit).
//   remove(display) – restores the exact original materials and detaches the effects.
//
// Because every display owns its own Mesh objects (geometry + materials are shared but
// never edited), switching one fruit's mutation never affects any other fruit.
// Fruit geometry, names, IDs, rarities and platform LEDs are never touched.
import * as THREE from 'three';
import { MUTATIONS, getMutationInfo } from './config.js';
import { getMutationMaterial, SKINNED_MUTATIONS } from './mutationMaterials.js';
import { createMutationEffect, warmupMutationShaders } from './effects.js';

const REGISTRY = new Map();

export function registerMutation(key, def) {
  REGISTRY.set(key, { key, label: key, apply() {}, update() {}, remove() {}, ...def });
}

// --------------------------------------------------------------- helpers
function swapMaterials(display, key) {
  display.fruit.traverse((m) => {
    if (!m.isMesh) return;
    if (!m.userData.baseMaterial) m.userData.baseMaterial = m.material;
    const side = m.userData.baseMaterial.side ?? THREE.FrontSide;
    m.material = getMutationMaterial(key, side) || m.userData.baseMaterial;
  });
}
function restoreMaterials(display) {
  display.fruit.traverse((m) => {
    if (m.isMesh && m.userData.baseMaterial) {
      m.material = m.userData.baseMaterial;
      delete m.userData.baseMaterial;
    }
  });
}
function effectScale(display) {
  const u = display.fruit.userData;
  return Math.max(u.height || 1.75, (u.radius || 0.875) * 2) / 1.75;
}

// --------------------------------------------------------------- mutations
registerMutation('normal', { label: 'Normal' }); // original fruit, no aura

for (const info of MUTATIONS) {
  if (info.key === 'normal') continue;
  registerMutation(info.key, {
    label: info.label,
    apply(display) {
      if (SKINNED_MUTATIONS.includes(info.key)) swapMaterials(display, info.key);
      const fx = createMutationEffect(info.key, { lite: !!display.options?.lite });
      if (fx) {
        fx.scale.setScalar(effectScale(display));
        display.pivot.add(fx);
        display.mutationFX = fx;
      }
    },
    remove(display) {
      restoreMaterials(display);
      if (display.mutationFX) { display.mutationFX.removeFromParent(); display.mutationFX = null; }
      // geometries/materials are shared & cached — nothing to dispose per fruit
    },
  });
}

export function getMutation(key) { return REGISTRY.get(key) || REGISTRY.get('normal'); }
export function listMutations() { return [...REGISTRY.keys()]; }
export { getMutationInfo };

/** Optional: compile all mutation shaders up-front (call once after the scene is ready). */
export function warmupMutations(renderer, scene, camera) {
  const probe = new THREE.Mesh(new THREE.SphereGeometry(0.01, 4, 2));
  probe.position.set(0, -999, 0);
  const holder = new THREE.Group();
  for (const k of SKINNED_MUTATIONS) for (const side of [THREE.FrontSide, THREE.DoubleSide]) {
    const m = probe.clone(); m.material = getMutationMaterial(k, side); holder.add(m);
  }
  scene.add(holder);
  try { warmupMutationShaders(renderer, scene, camera); } finally { scene.remove(holder); }
}
