// FRUIT MY V1 — chibi futuristic farmer (Phase 1 visual model, placeholder for final art).
//
// Smooth rounded geometry, painted anime face, soft "vinyl toy" materials.
// API (stable for later phases):
//   createCharacter({ gender, colors }) -> { root, hit, setColors(colors), emote(name), update(dt, t, ctx) }
// The 7 colour slots match the approved customisation list:
//   hair, eyes, skin, main (clothing), secondary (clothing), shoes, backpack.
import * as THREE from 'three';
import { soft, gloss, metal, glow, contactShadowMaterial } from './mats.js';
import { drawFace, facePatch, faceMaterial } from './face.js';

export const EMOTES = ['wave', 'jump', 'spin', 'cheer'];
export const CHARACTER_HEIGHT = 2.45;

const V2 = (a, b) => new THREE.Vector2(a, b);
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([a, b]) => V2(a, b)), seg);
const sph = (r, sx = 1, sy = 1, sz = 1, seg = 28) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)).scale(sx, sy, sz);
const cap = (r, len, seg = 18) => new THREE.CapsuleGeometry(r, len, 8, seg);
// smooth teardrop (hair locks), tip pointing -Y
const tear = (r, len) => lathe([[0, -len], [r * 0.35, -len * 0.7], [r * 0.85, -len * 0.25], [r, 0], [r * 0.8, r * 0.6], [0, r * 0.95]], 20);

export function createCharacter({ gender = 'female', colors = {} } = {}) {
  const M = {
    hair: soft('#ff7aa8', { rough: 0.45, rim: 0.4, sheen: 0.5 }),
    skin: soft('#ffd9c2', { rough: 0.55, rim: 0.28 }),
    main: soft('#21c7a8', { rough: 0.6, rim: 0.3, sheen: 0.35 }),
    secondary: soft('#f5f2e8', { rough: 0.6, rim: 0.3 }),
    shoes: gloss('#ff9f2e', { rough: 0.3 }),
    backpack: gloss('#5b4bff', { rough: 0.32 }),
  };
  const trim = metal('#cfd8e3', { rough: 0.22 });
  const neon = glow('#6ff7e8', 1.25);
  const liquid = new THREE.MeshPhysicalMaterial({ color: '#7dffb2', emissive: '#3dff9a', emissiveIntensity: 0.9, roughness: 0.1, transmission: 0, clearcoat: 1 });
  const faceMat = faceMaterial();

  const root = new THREE.Group(); root.name = 'character';
  const body = new THREE.Group(); root.add(body);          // bob / squash / weight shift
  const meshes = [];
  const add = (parent, geo, mat, p = [0, 0, 0], r = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r); parent.add(m); meshes.push(m); return m;
  };

  // ---------------------------------------------------------------- legs + boots
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(0.17 * s, 0.56, 0); body.add(leg);
    add(leg, cap(0.12, 0.2), M.secondary, [0, -0.16, 0]);
    // chunky rounded boot
    add(leg, sph(0.17, 1, 0.7, 1.32), M.shoes, [0, -0.42, 0.05]);
    add(leg, new THREE.CylinderGeometry(0.155, 0.16, 0.06, 24), trim, [0, -0.5, 0.05], [0, 0, 0]).scale.set(1, 1, 1.3);
    add(leg, new THREE.TorusGeometry(0.13, 0.018, 6, 24).rotateX(Math.PI / 2), neon, [0, -0.3, 0.02]);
    legs.push(leg);
  }
  // ---------------------------------------------------------------- torso (overalls)
  const torso = new THREE.Group(); torso.position.y = 0.6; body.add(torso);
  add(torso, lathe([[0, 0], [0.3, 0.02], [0.37, 0.14], [0.36, 0.3], [0.33, 0.44], [0.27, 0.54], [0.14, 0.6], [0, 0.61]]), M.main);
  add(torso, lathe([[0.372, 0.06], [0.38, 0.12], [0.375, 0.2], [0.362, 0.24]], 40), M.secondary);           // waistband
  add(torso, new THREE.TorusGeometry(0.372, 0.03, 8, 40).rotateX(Math.PI / 2), trim, [0, 0.2, 0]);           // belt
  add(torso, new THREE.BoxGeometry(0.12, 0.07, 0.03), neon, [0, 0.2, 0.37]);                                 // buckle light
  // bib + straps
  const bib = add(torso, new THREE.CylinderGeometry(0.36, 0.37, 0.24, 32, 1, true, -0.55, 1.1), M.secondary, [0, 0.33, 0]);
  bib.material = M.secondary;
  for (const s of [-1, 1]) {
    add(torso, new THREE.TorusGeometry(0.2, 0.032, 8, 20, Math.PI * 0.9), M.secondary, [0.14 * s, 0.5, 0], [Math.PI / 2, 0, s > 0 ? -0.15 : Math.PI + 0.15]).rotation.order = 'YXZ';
    add(torso, sph(0.035), trim, [0.13 * s, 0.44, 0.31]);                                                     // buttons
  }
  // leaf emblem on the bib
  add(torso, sph(0.06, 1.5, 0.75, 0.35), glow('#9dff8a', 1.1), [0, 0.34, 0.37], [0, 0, 0.6]);
  add(torso, new THREE.TorusGeometry(0.26, 0.06, 10, 28).rotateX(Math.PI / 2), M.secondary, [0, 0.58, 0]);  // collar
  // ---------------------------------------------------------------- backpack: seed tank
  const pack = new THREE.Group(); pack.position.set(0, 0.32, -0.36); torso.add(pack);
  add(pack, cap(0.19, 0.2, 22), M.backpack, [0, 0, 0]);
  add(pack, cap(0.1, 0.16, 16), liquid, [0, 0, -0.13]);                                   // glowing seed liquid window
  add(pack, new THREE.TorusGeometry(0.19, 0.025, 8, 28).rotateX(Math.PI / 2), trim, [0, 0.16, 0]);
  add(pack, new THREE.TorusGeometry(0.19, 0.025, 8, 28).rotateX(Math.PI / 2), trim, [0, -0.16, 0]);
  add(pack, new THREE.CylinderGeometry(0.09, 0.11, 0.08, 18), trim, [0, 0.31, 0]);
  const antenna = new THREE.Group(); antenna.position.set(0.1, 0.34, 0); pack.add(antenna);
  add(antenna, new THREE.CylinderGeometry(0.012, 0.016, 0.3, 6), trim, [0, 0.15, 0]);
  add(antenna, sph(0.05), neon, [0, 0.32, 0]);
  // ---------------------------------------------------------------- arms
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(0.33 * s, 0.47, 0); torso.add(sh);
    add(sh, sph(0.13), M.main, [0, 0, 0]);
    add(sh, cap(0.095, 0.2), M.main, [0.02 * s, -0.17, 0]);
    add(sh, new THREE.TorusGeometry(0.1, 0.022, 6, 20).rotateX(Math.PI / 2), M.secondary, [0.025 * s, -0.31, 0]);
    add(sh, sph(0.11, 1, 0.95, 1), M.secondary, [0.03 * s, -0.42, 0.01]);   // glove
    sh.rotation.z = 0.22 * s;
    arms.push(sh);
  }
  // ---------------------------------------------------------------- head
  const neck = new THREE.Group(); neck.position.y = 1.22; body.add(neck);
  const head = new THREE.Group(); head.position.y = 0.5; neck.add(head);
  const HR = 0.62;
  add(head, sph(HR, 1.04, 0.94, 0.98, 40), M.skin);
  const face = add(head, facePatch(HR * 1.006, { width: 1.85, height: 1.15, up: 0.55 }), faceMat);
  face.scale.set(1.04, 0.94, 0.98);
  face.castShadow = false;
  for (const s of [-1, 1]) add(head, sph(0.11, 0.6, 1, 0.9), M.skin, [HR * 1.0 * s, -0.04, 0]);       // ears
  // hair: back volume + crown + bangs + side locks
  add(head, sph(HR * 1.08, 1.06, 0.9, 1.02, 40), M.hair, [0, 0.1, -0.06]);
  const bangs = [[-0.42, 0.18, 0.4, 0.5], [-0.24, 0.27, 0.5, 0.2], [-0.06, 0.29, 0.54, -0.05], [0.13, 0.28, 0.52, -0.25], [0.31, 0.23, 0.46, -0.45], [0.47, 0.12, 0.34, -0.7]];
  for (const [bx, by, bz, rz] of bangs) add(head, tear(0.17, 0.34), M.hair, [bx, by, bz], [-0.45, 0, rz]);
  for (const s of [-1, 1]) add(head, tear(0.15, 0.5), M.hair, [0.58 * s, -0.1, 0.12], [-0.1, 0, 0.12 * s]);
  if (gender === 'female') {
    for (const s of [-1, 1]) {
      add(head, sph(0.2), M.hair, [0.56 * s, 0.4, -0.2]);                                         // buns
      add(head, new THREE.TorusGeometry(0.15, 0.035, 8, 24), neon, [0.56 * s, 0.4, -0.2], [0, Math.PI / 2, 0]);
      add(head, tear(0.15, 0.62), M.hair, [0.72 * s, 0.05, -0.28], [0.15, 0, 0.35 * s]);         // twin tails
    }
  } else {
    add(head, tear(0.16, 0.42), M.hair, [0.1, 0.7, 0.05], [Math.PI - 0.4, 0, -0.5]);             // swept tuft
    add(head, tear(0.13, 0.34), M.hair, [-0.15, 0.68, -0.05], [Math.PI - 0.6, 0, 0.6]);
    add(head, tear(0.2, 0.38), M.hair, [0, -0.08, -0.55], [0.6, 0, 0]);
  }
  // tech headset over one ear
  add(head, new THREE.TorusGeometry(HR * 1.1, 0.03, 8, 40, Math.PI), M.secondary, [0, 0.05, 0], [0, 0, 0]).rotation.set(0, Math.PI / 2, 0);
  add(head, new THREE.CylinderGeometry(0.13, 0.13, 0.08, 24), M.secondary, [HR * 1.08, -0.02, 0], [0, 0, Math.PI / 2]);
  add(head, new THREE.TorusGeometry(0.09, 0.018, 6, 20), neon, [HR * 1.13, -0.02, 0], [0, Math.PI / 2, 0]);
  // FRUIT MY sprout (ahoge)
  const sprout = new THREE.Group(); sprout.position.set(-0.06, 0.62, 0.05); head.add(sprout);
  const leafMat = soft('#5fcf6a', { rough: 0.45, rim: 0.35 });
  add(sprout, new THREE.CylinderGeometry(0.016, 0.022, 0.2, 8), soft('#3b9a4d'), [0, 0.1, 0]);
  add(sprout, sph(0.1, 1.6, 0.28, 0.85), leafMat, [0.13, 0.21, 0], [0, 0, 0.45]);
  add(sprout, sph(0.085, 1.6, 0.28, 0.85), leafMat, [-0.11, 0.19, 0], [0, 0, -0.45]);

  for (const m of meshes) { m.castShadow = m !== face; }
  // soft contact shadow (in addition to real shadows when enabled)
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 32).rotateX(-Math.PI / 2), contactShadowMaterial(0.42));
  shadow.position.y = 0.01; root.add(shadow);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.5, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 1.25; root.add(hit);

  // ---------------------------------------------------------------- faces
  let eyeColor = '#2a7bff';
  let faces = {};
  const buildFaces = () => {
    for (const t of Object.values(faces)) t.dispose();
    faces = {
      open: drawFace({ eye: eyeColor, expression: 'open' }),
      blink: drawFace({ eye: eyeColor, expression: 'blink' }),
      happy: drawFace({ eye: eyeColor, expression: 'happy', mouth: 'open' }),
    };
    faceMat.map = faces.open; faceMat.needsUpdate = true;
  };
  let faceState = 'open';
  const setFace = (s) => { if (s !== faceState) { faceState = s; faceMat.map = faces[s]; } };

  function setColors(c = {}) {
    for (const k of ['hair', 'skin', 'main', 'secondary', 'shoes', 'backpack']) if (c[k]) M[k].color.set(c[k]);
    if (c.eyes && c.eyes !== eyeColor) { eyeColor = c.eyes; buildFaces(); }
  }
  buildFaces();
  setColors(colors);

  // ---------------------------------------------------------------- animation
  let emote = null, emoteT = 0, blinkT = 2.5, look = { yaw: 0, pitch: 0 }, lookGoal = { yaw: 0, pitch: 0 }, lookT = 0, idleVarT = 6, idleVar = null, idleVarU = 0;
  const E_DUR = { wave: 1.9, jump: 0.95, spin: 1.15, cheer: 1.7, stretch: 2.4, hop: 1.3, tilt: 2.2 };
  const IDLE_VARIANTS = ['stretch', 'tilt', 'hop'];
  let idleIdx = 0;

  return {
    root, hit, setColors,
    emote(name) { emote = name; emoteT = 0; },
    get busy() { return !!emote; },
    /** ctx: { lookAt?: Vector3 (world) } */
    update(dt, t, ctx = {}) {
      const breathe = Math.sin(t * 2.1);
      // weight shift + breathing
      body.position.set(Math.sin(t * 0.55) * 0.02, 0, 0);
      body.rotation.set(0, 0, Math.sin(t * 0.55) * 0.025);
      body.scale.set(1, 1, 1);
      torso.scale.set(1 + breathe * 0.012, 1 + breathe * 0.008, 1 + breathe * 0.012);
      neck.position.y = 1.22 + breathe * 0.006;
      // look-around: mostly toward the camera, sometimes at the pet or the sky
      lookT -= dt;
      if (lookT <= 0) {
        const r = Math.random();
        if (r < 0.62) lookGoal = { yaw: 0, pitch: 0.06 }; // mostly makes eye contact with the player
        else if (r < 0.75 && ctx.petDir != null) lookGoal = { yaw: THREE.MathUtils.clamp(ctx.petDir, -0.9, 0.9), pitch: -0.18 };
        else lookGoal = { yaw: (Math.random() - 0.5) * 1.1, pitch: (Math.random() - 0.3) * 0.25 };
        lookT = 2 + Math.random() * 3;
      }
      const k = Math.min(1, dt * 3);
      look.yaw += (lookGoal.yaw - look.yaw) * k; look.pitch += (lookGoal.pitch - look.pitch) * k;
      head.rotation.set(look.pitch, look.yaw, Math.sin(t * 0.8) * 0.04);
      torso.rotation.y = look.yaw * 0.2;
      arms[0].rotation.set(Math.sin(t * 1.05) * 0.06, 0, -0.22 - breathe * 0.025);
      arms[1].rotation.set(-Math.sin(t * 1.05) * 0.06, 0, 0.22 + breathe * 0.025);
      legs[0].rotation.set(0, 0, 0); legs[1].rotation.set(0, 0, 0);
      sprout.rotation.z = Math.sin(t * 2.6) * 0.14; sprout.rotation.x = Math.sin(t * 1.9) * 0.08;
      antenna.rotation.z = Math.sin(t * 3.1) * 0.12;
      // blink
      blinkT -= dt;
      let fs = blinkT < 0.13 ? 'blink' : 'open';
      if (blinkT < 0) blinkT = 2 + Math.random() * 3.5;
      // occasional idle variation (stretch)
      idleVarT -= dt;
      // cycles through stretch → head tilt → happy hop, every 7–13 s
      if (!emote && !idleVar && idleVarT < 0) { idleVar = IDLE_VARIANTS[idleIdx++ % IDLE_VARIANTS.length]; idleVarU = 0; }
      if (idleVar) {
        idleVarU += dt / E_DUR[idleVar];
        const e = Math.sin(Math.PI * Math.min(1, idleVarU));
        if (idleVar === 'stretch') {
          arms[0].rotation.z = -0.22 - e * 2.6; arms[1].rotation.z = 0.22 + e * 2.6;
          arms[0].rotation.x = arms[1].rotation.x = -e * 0.2;
          torso.scale.y *= 1 + e * 0.04; head.rotation.x = -e * 0.25;
          if (e > 0.6) fs = 'happy';
        } else if (idleVar === 'tilt') {
          head.rotation.z += e * 0.32; head.rotation.x += e * 0.06;
          body.rotation.z -= e * 0.05;
          arms[0].rotation.z = -0.22 - e * 0.35; arms[0].rotation.x = -e * 0.5;   // hand to hip
          if (e > 0.4) fs = 'happy';
        } else if (idleVar === 'hop') {
          const h = Math.abs(Math.sin(idleVarU * Math.PI * 2)) * e;
          body.position.y += h * 0.14;
          body.scale.set(1 - h * 0.03, 1 + h * 0.05, 1 - h * 0.03);
          arms[0].rotation.z = -0.22 - h * 0.9; arms[1].rotation.z = 0.22 + h * 0.9;
          fs = 'happy';
        }
        if (idleVarU >= 1) { idleVar = null; idleVarT = 7 + Math.random() * 6; }
      }
      // emotes
      if (emote) {
        emoteT += dt;
        const u = Math.min(1, emoteT / E_DUR[emote]), env = Math.sin(Math.PI * u);
        fs = 'happy';
        if (emote === 'wave') {
          arms[1].rotation.z = 0.22 + env * 2.55;
          arms[1].rotation.x = Math.sin(emoteT * 13) * 0.28 * env;
          head.rotation.z += env * 0.14;
        } else if (emote === 'jump') {
          const h = Math.sin(Math.PI * u);
          body.position.y = h * 0.6;
          const sq = u < 0.12 ? 1 - Math.sin((u / 0.12) * Math.PI) * 0.14 : 1;
          body.scale.set(2 - sq, sq, 2 - sq);
          arms[0].rotation.z = -0.22 - h * 1.7; arms[1].rotation.z = 0.22 + h * 1.7;
          legs[0].rotation.x = legs[1].rotation.x = -h * 0.45;
        } else if (emote === 'spin') {
          body.rotation.y = (1 - Math.pow(1 - u, 3)) * Math.PI * 2;
          body.position.y = env * 0.2;
          arms[0].rotation.z = -0.22 - env * 1.1; arms[1].rotation.z = 0.22 + env * 1.1;
        } else if (emote === 'cheer') {
          body.position.y = Math.abs(Math.sin(emoteT * 9)) * 0.15 * env;
          arms[0].rotation.z = -0.22 - env * 2.6 + Math.sin(emoteT * 18) * 0.15 * env;
          arms[1].rotation.z = 0.22 + env * 2.6 - Math.sin(emoteT * 18) * 0.15 * env;
        }
        if (u >= 1) emote = null;
      }
      setFace(fs);
      shadow.scale.setScalar(1 - Math.min(0.45, body.position.y * 0.6));
    },
  };
}
