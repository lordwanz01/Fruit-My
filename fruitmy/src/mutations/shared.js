// FRUIT MY — shared uniforms + GLSL helpers for mutation shaders.
// One global clock drives every mutation material and effect, so animation costs no
// per-fruit CPU work: all motion happens on the GPU.
export const MU = {
  uTime: { value: 0 },
  uViewH: { value: 800 }, // drawing-buffer height, used to size point sprites
};

let last = -1;
/** Advance the mutation clock (idempotent within a frame; safe to call per display). */
export function tickMutationClock(now = performance.now()) {
  if (now === last) return;
  last = now;
  MU.uTime.value = (now / 1000) % 3600;
}

export const GLSL_NOISE = /* glsl */`
float fm_h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fm_noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fm_h31(i), fm_h31(i + vec3(1,0,0)), f.x), mix(fm_h31(i + vec3(0,1,0)), fm_h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fm_h31(i + vec3(0,0,1)), fm_h31(i + vec3(1,0,1)), f.x), mix(fm_h31(i + vec3(0,1,1)), fm_h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fm_fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * fm_noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
vec3 fm_hsv(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }
mat2 fm_rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;
