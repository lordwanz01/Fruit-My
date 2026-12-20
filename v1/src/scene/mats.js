// FRUIT MY V1 — shared stylised materials for the garden, character, pet and icons.
// "Soft toy" look: MeshStandard/Physical + a gentle fresnel rim so shapes read
// clearly against the garden without needing post-processing.
import * as THREE from 'three';

const cache = new Map();

/** Adds a soft rim light to any MeshStandardMaterial / MeshPhysicalMaterial. */
export function addRim(mat, { strength = 0.35, power = 2.4, tint = '#ffffff', mixBase = 0.5 } = {}) {
  const uRim = { value: strength }, uPow = { value: power }, uTint = { value: new THREE.Color(tint) }, uMix = { value: mixBase };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.uRimS = uRim; sh.uniforms.uRimP = uPow; sh.uniforms.uRimT = uTint; sh.uniforms.uRimM = uMix;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRimS, uRimP, uRimM; uniform vec3 uRimT;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fmR = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), uRimP);
        totalEmissiveRadiance += mix(uRimT, diffuseColor.rgb, uRimM) * fmR * uRimS;`);
  };
  const key = mat.customProgramCacheKey?.() || '';
  mat.customProgramCacheKey = () => key + '|v1rim';
  mat.userData.rim = uRim;
  return mat;
}

/** Soft matte "vinyl toy" material (skin, cloth, fur). */
export function soft(color, { rough = 0.62, rim = 0.32, sheen = 0, map = null } = {}) {
  const m = sheen
    ? new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0, sheen, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff'), map })
    : new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, map });
  return addRim(m, { strength: rim });
}

/** Glossy painted plastic / lacquer (shoes, gadgets, icons). */
export function gloss(color, { rough = 0.28, clearcoat = 0.6, rim = 0.25, metal = 0 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat, clearcoatRoughness: 0.2 });
  return addRim(m, { strength: rim });
}

/** Polished metal (trims, coins, platforms). */
export function metal(color, { rough = 0.25, rim = 0.15 } = {}) {
  return addRim(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 1 }), { strength: rim, mixBase: 0.8 });
}

/** Unlit glowing colour (LEDs, energy). */
export function glow(color, intensity = 1) {
  const k = `glow|${color}|${intensity}`;
  if (!cache.has(k)) cache.set(k, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false }));
  return cache.get(k);
}

/** Soft radial contact-shadow texture (shared). */
let shadowTex = null;
export function contactShadowMaterial(opacity = 0.35) {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    shadowTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ map: shadowTex, color: '#0b2420', transparent: true, opacity, depthWrite: false, toneMapped: false });
}
