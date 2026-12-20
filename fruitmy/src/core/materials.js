// FRUIT MY — shared material library.
// All fruits share this small set of materials. Colour comes from per-vertex colours,
// so a single material instance serves every fruit (huge saving on mobile: few shader
// programs, few state changes). A soft stylised rim light and an optional per-vertex
// "glow" channel are injected into MeshStandardMaterial.
import * as THREE from 'three';

const cache = new Map();

function withRim(mat, { rim = 0.35, rimPower = 2.6, glow = 1.6, rimWhite = 0.45 } = {}) {
  mat.userData.rim = { value: rim };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimStrength = mat.userData.rim;
    shader.uniforms.uRimPower = { value: rimPower };
    shader.uniforms.uGlowStrength = { value: glow };
    shader.uniforms.uRimWhite = { value: rimWhite };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;\nuniform float uRimStrength;\nuniform float uRimPower;\nuniform float uGlowStrength;\nuniform float uRimWhite;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fmRim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), uRimPower);
        totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(1.0), uRimWhite) * fmRim * uRimStrength;
        totalEmissiveRadiance += diffuseColor.rgb * vGlow * uGlowStrength;`);
  };
  mat.customProgramCacheKey = () => 'fruitmy-rim';
  return mat;
}

const DEFS = {
  // skins
  gloss:   () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.0 }), { rim: 0.28 }),
  satin:   () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.0 }), { rim: 0.32 }),
  matte:   () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.0 }), { rim: 0.38 }),
  velvet:  () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.0 }), { rim: 0.85, rimPower: 1.7, rimWhite: 0.25 }),
  flesh:   () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.0 }), { rim: 0.15 }),
  pearl:   () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.0 }), { rim: 0.6, rimPower: 1.5, rimWhite: 0.7 }),
  // foliage
  leaf:    () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.0, side: THREE.DoubleSide }), { rim: 0.22 }),
  stem:    () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.0 }), { rim: 0.2 }),
  // premium trims
  gold:    () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 1.0, side: THREE.DoubleSide }), { rim: 0.25, rimWhite: 0.1 }),
  chrome:  () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 1.0, side: THREE.DoubleSide }), { rim: 0.15 }),
  gem:     () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.25, flatShading: true }), { rim: 0.55, rimPower: 1.4, rimWhite: 0.2, glow: 1.0 }),
  crystal: () => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.15, side: THREE.DoubleSide }), { rim: 0.45, rimPower: 1.8, rimWhite: 0.3 }),
  obsidian:() => withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.35 }), { rim: 0.35, rimWhite: 0.6 }),
  // unlit glow (static emissive details only — no animated effects)
  glow:    () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};

export const MATERIAL_KEYS = Object.keys(DEFS);

export function getMaterial(key) {
  if (!cache.has(key)) {
    if (!DEFS[key]) throw new Error(`Unknown fruit material "${key}"`);
    const m = DEFS[key]();
    m.name = `fruitmy/${key}`;
    cache.set(key, m);
  }
  return cache.get(key);
}
