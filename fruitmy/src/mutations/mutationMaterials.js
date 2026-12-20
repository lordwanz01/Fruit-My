// FRUIT MY — mutation "skin" materials.
// Each mutation has ONE shared material (per face-side variant) used by every fruit with
// that mutation. They read the fruit's original vertex colours as a luminance/detail map,
// so every one of the 48 designs keeps its shape, pattern and leaves — only the surface
// changes. Fruit geometry is never modified (Void's wobble is done in the vertex shader).
import * as THREE from 'three';
import { MU, GLSL_NOISE } from './shared.js';

const cache = new Map();

// Per-mutation shader snippets.
//  frag: runs after <color_fragment>; may rewrite diffuseColor. L = original luminance.
//  emit: runs after <emissivemap_fragment>; adds to totalEmissiveRadiance. fres = rim term.
//  vert: optional, runs after <begin_vertex>; may offset `transformed`.
const DEFS = {
  gold: {
    params: { metalness: 1.0, roughness: 0.2 },
    frag: `
      vec3 g = mix(vec3(0.36, 0.18, 0.03), vec3(1.0, 0.74, 0.2), smoothstep(0.03, 0.55, L));
      g = mix(g, vec3(1.0, 0.95, 0.72), smoothstep(0.72, 1.0, L));
      diffuseColor.rgb = g;`,
    emit: `
      float sweep = fract((vObj.y * 0.55 + vObj.x * 0.25) - uTime * 0.32);
      float band = exp(-pow((sweep - 0.5) * 9.0, 2.0));
      totalEmissiveRadiance += vec3(1.0, 0.78, 0.35) * (band * 0.75 + fres * 0.55 + 0.04);`,
  },
  rainbow: {
    params: { metalness: 0.15, roughness: 0.25 },
    frag: `
      float hue = fract(vObj.y * 0.45 + vObj.x * 0.18 + vObj.z * 0.12 - uTime * 0.12);
      diffuseColor.rgb = fm_hsv(vec3(hue, 0.62, 1.0)) * (0.45 + 0.6 * L);`,
    emit: `
      float hue2 = fract(vObj.y * 0.45 - uTime * 0.12 + 0.33 + fres * 0.4);
      totalEmissiveRadiance += fm_hsv(vec3(hue2, 0.75, 1.0)) * (fres * 0.95 + 0.12);`,
  },
  diamond: {
    params: { metalness: 0.55, roughness: 0.04, flatShading: true },
    frag: `
      vec3 ice = mix(vec3(0.38, 0.66, 1.0), vec3(0.95, 0.99, 1.0), smoothstep(0.05, 0.95, L));
      diffuseColor.rgb = ice;`,
    emit: `
      vec3 cell = floor(vObj * 20.0);
      float h = fm_h31(cell);
      float tw = pow(max(0.0, sin(uTime * 2.6 + h * 60.0)), 24.0) * step(0.72, h);
      vec3 irid = fm_hsv(vec3(fract(fres * 0.9 + vObj.y * 0.3 + uTime * 0.05), 0.35, 1.0));
      totalEmissiveRadiance += vec3(0.55, 0.85, 1.0) * fres * 0.9 + irid * fres * 0.35 + vec3(1.0) * tw * 2.4 + vec3(0.06, 0.1, 0.14);`,
  },
  toxic: {
    params: { metalness: 0.0, roughness: 0.22 },
    frag: `
      vec3 sl = mix(vec3(0.05, 0.22, 0.04), vec3(0.45, 1.0, 0.2), smoothstep(0.05, 0.8, L));
      diffuseColor.rgb = sl;`,
    emit: `
      vec3 q = vObj * 2.6;
      q.xz = fm_rot(uTime * 0.6 + vObj.y * 2.2) * q.xz;
      float n = fm_fbm(q + vec3(0.0, -uTime * 0.9, 0.0));
      float vein = smoothstep(0.035, 0.0, abs(n - 0.5));
      float pulse = 0.65 + 0.35 * sin(uTime * 3.0 + vObj.y * 4.0);
      totalEmissiveRadiance += vec3(0.45, 1.0, 0.12) * (vein * 1.6 * pulse + fres * 0.8) + vec3(0.02, 0.08, 0.0);`,
  },
  galaxy: {
    params: { metalness: 0.2, roughness: 0.35 },
    frag: `
      vec3 p = vObj * 2.0;
      p.xz = fm_rot(uTime * 0.08) * p.xz;
      float n1 = fm_fbm(p + vec3(uTime * 0.05));
      float n2 = fm_fbm(p * 1.7 - vec3(uTime * 0.04) + 4.0);
      vec3 neb = mix(vec3(0.03, 0.02, 0.12), vec3(0.42, 0.1, 0.72), smoothstep(0.3, 0.7, n1));
      neb = mix(neb, vec3(1.0, 0.32, 0.66), smoothstep(0.55, 0.85, n2) * 0.8);
      neb = mix(neb, vec3(0.2, 0.75, 1.0), smoothstep(0.62, 0.9, n1 * n2 * 1.8) * 0.7);
      fmNeb = neb;
      diffuseColor.rgb = neb * (0.55 + 0.6 * L);`,
    emit: `
      vec3 sc = floor(vObj * 34.0);
      float sh = fm_h31(sc);
      float star = step(0.9, sh) * (0.5 + 0.5 * sin(uTime * 3.0 + sh * 80.0));
      totalEmissiveRadiance += fmNeb * 0.75 + vec3(1.0) * star * 1.8 + vec3(0.6, 0.45, 1.0) * fres * 0.9;`,
  },
  void: {
    params: { metalness: 0.4, roughness: 0.3 },
    vert: `
      float wob = sin(uTime * 2.7 + position.y * 9.0 + position.x * 6.0) * sin(uTime * 1.9 + position.z * 8.0);
      transformed += normal * wob * 0.012;`,
    frag: `
      diffuseColor.rgb = vec3(0.025, 0.0, 0.045) * (0.6 + 0.8 * L);`,
    emit: `
      vec3 q = vObj * 3.4 + vec3(0.0, uTime * 0.25, 0.0);
      float c = abs(fm_noise(q) - fm_noise(q * 1.9 + 3.0));
      float flick = 0.55 + 0.45 * step(0.35, fract(sin(floor(uTime * 9.0) * 12.9898) * 43758.5));
      float crack = smoothstep(0.045, 0.0, c) * flick;
      totalEmissiveRadiance += vec3(0.72, 0.2, 1.0) * (pow(fres, 1.4) * 1.5 + crack * 2.0) + vec3(1.0, 0.85, 1.0) * crack * crack * 0.8;`,
  },
};

function build(key, side) {
  const d = DEFS[key];
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side, ...d.params });
  mat.name = `fruitmy/mutation/${key}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = MU.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvObj = position;\n${d.vert || ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vObj;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float L = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 fmNeb = vec3(0.0);
        ${d.frag}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fres = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.2);
        ${d.emit}`);
  };
  mat.customProgramCacheKey = () => `fruitmy-mut-${key}`;
  return mat;
}

/** Shared mutation material for a given mutation + face side. */
export function getMutationMaterial(key, side = THREE.FrontSide) {
  if (!DEFS[key]) return null;
  const k = `${key}:${side}`;
  if (!cache.has(k)) cache.set(k, build(key, side));
  return cache.get(k);
}
export const SKINNED_MUTATIONS = Object.keys(DEFS);
