// FRUIT MY V1 — equipped pet (Phase 1: Banana Monkey placeholder model).
//
// Cute chibi proportions (big head, tiny body), painted eyes, soft fur material.
// Behaviour: idles beside the farmer, wanders around the plaza with little hops,
// pauses, sits, looks at the farmer, wags its tail. The 14 final pet models will
// replace the body; the wander behaviour stays.
// API: createPetPlaceholder() -> { root, hit, react(), update(dt, t, avoidPos, cameraPos) }
import * as THREE from 'three';
import { PLAZA_RADIUS, PLAZA_TOP } from './layout.js';
import { soft, glow, contactShadowMaterial } from './mats.js';
import { drawFace, facePatch, faceMaterial } from './face.js';

export function createPetPlaceholder({ fur = '#a36a43', belly = '#ffe39a', scale = 1.25 } = {}) {
  const F = soft(fur, { rough: 0.62, rim: 0.6, sheen: 0.7 }); // stronger rim light: reads clearly against the plaza
  const B = soft(belly, { rough: 0.6, rim: 0.3 });
  const pink = soft('#ffb0b8', { rough: 0.5 });
  const leafM = soft('#5fcf6a', { rough: 0.45, rim: 0.4 });
  const banana = soft('#ffd84a', { rough: 0.4, rim: 0.35 });
  const s = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 28, 20).scale(sx, sy, sz);
  const meshes = [];
  const add = (p, g, m, pos = [0, 0, 0], rot = [0, 0, 0]) => { const o = new THREE.Mesh(g, m); o.position.set(...pos); o.rotation.set(...rot); p.add(o); meshes.push(o); return o; };

  const root = new THREE.Group(); root.name = 'pet';
  const rig = new THREE.Group(); rig.scale.setScalar(scale); root.add(rig);
  const body = new THREE.Group(); rig.add(body);
  add(body, s(0.21, 1, 0.92, 0.95), F, [0, 0.24, 0]);
  add(body, s(0.15, 1, 1.05, 0.55), B, [0, 0.22, 0.1]);
  // little arms
  const arms = [];
  for (const k of [-1, 1]) { const a = new THREE.Group(); a.position.set(0.17 * k, 0.3, 0.04); body.add(a); add(a, new THREE.CapsuleGeometry(0.045, 0.1, 6, 12), F, [0, -0.07, 0]); a.rotation.z = 0.35 * k; arms.push(a); }
  // feet
  const feet = [];
  for (const k of [-1, 1]) feet.push(add(body, s(0.07, 1, 0.6, 1.35), F, [0.1 * k, 0.04, 0.04]));
  // head
  const head = new THREE.Group(); head.position.set(0, 0.58, 0.02); body.add(head);
  const HR = 0.27;
  add(head, s(HR, 1.05, 0.95, 0.95), F);
  add(head, s(HR * 0.78, 1.15, 0.8, 0.6), B, [0, -0.05, 0.11]);                 // face mask
  const faceMat = faceMaterial();
  faceMat.map = drawFace({ eye: '#3a2414', expression: 'open', mouth: 'cat', eyeGap: 0.15, eyeW: 52, eyeH: 66, eyeY: 0.5 });
  const blinkTex = drawFace({ eye: '#3a2414', expression: 'blink', mouth: 'cat', eyeGap: 0.15, eyeW: 52, eyeH: 66, eyeY: 0.5 });
  const openTex = faceMat.map;
  const face = add(head, facePatch(HR * 1.012, { width: 1.7, height: 1.2, up: 0.5 }), faceMat);
  face.scale.set(1.05, 0.95, 0.95);
  add(head, s(0.03, 1.3, 0.8, 0.8), soft('#5a3424'), [0, -0.05, HR * 0.93]);     // nose
  const ears = [];
  for (const k of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(0.27 * k, 0.04, -0.01); head.add(e);
    add(e, s(0.1, 1, 1, 0.45), F); add(e, s(0.065, 1, 1, 0.3), pink, [0.01 * k, 0, 0.03]);
    ears.push(e);
  }
  // banana-leaf hat + tiny banana charm
  const hat = new THREE.Group(); hat.position.set(0.02, HR * 0.95, 0); head.add(hat);
  add(hat, s(0.09, 1.7, 0.25, 0.75), leafM, [0.06, 0.03, 0], [0, 0, 0.4]);
  add(hat, s(0.08, 1.7, 0.25, 0.7), leafM, [-0.06, 0.02, 0], [0, 0, -0.45]);
  add(hat, new THREE.TorusGeometry(0.06, 0.025, 8, 16, Math.PI * 0.9), banana, [0.0, 0.08, 0], [0, 0, 0.6]);
  // curly tail
  const tail = new THREE.Group(); tail.position.set(0, 0.2, -0.18); body.add(tail);
  add(tail, new THREE.TorusGeometry(0.11, 0.032, 8, 24, Math.PI * 1.6), F, [0, 0.11, -0.05], [0, Math.PI / 2, 0]);
  add(tail, s(0.04), glow('#ffe36a', 1.1), [0, 0.22, -0.1]);
  for (const m of meshes) m.castShadow = m !== face;

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.34 * scale, 24).rotateX(-Math.PI / 2), contactShadowMaterial(0.42));
  shadow.position.y = 0.012; root.add(shadow);
  // generous invisible tap target (tap the pet to see its info)
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * scale, 0.42 * scale, 0.95 * scale, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.45 * scale; root.add(hit);

  // ------------------------------------------------------------ behaviour
  const target = new THREE.Vector3();
  let mode = 'idle', wait = 1.5, yaw = 0, hopT = 0, speed = 0, blinkT = 2, sitU = 0, happy = 0, lookCam = 0;
  const pickTarget = (avoid) => {
    for (let i = 0; i < 10; i++) {
      // anywhere on the plaza ring around the farmer (keeps clear of the farmer's feet)
      const a = Math.random() * Math.PI * 2, r = 1.45 + Math.random() * (PLAZA_RADIUS - 2.05);
      target.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      if (!avoid || target.distanceTo(avoid) > 1.5) return;
    }
  };
  root.position.set(1.4, PLAZA_TOP, 0.9);

  return {
    root, hit,
    /** Tapped: happy jump + wave, then carries on. */
    react() { happy = 1; mode = 'idle'; wait = 1.6; sitU = 0; },
    update(dt, t, avoid, cam) {
      const pos = root.position;
      lookCam = Math.max(0, lookCam - dt);
      if (mode === 'idle' && Math.random() < dt * 0.15) lookCam = 1.6; // now and then it looks at the player
      if (mode === 'idle' || mode === 'sit') {
        wait -= dt;
        const look = (happy > 0 || lookCam > 0) && cam ? cam : avoid;
        if (look) {
          const want = Math.atan2(look.x - pos.x, look.z - pos.z);
          yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 2.5);
        }
        speed = Math.max(0, speed - dt * 3);
        if (wait <= 0) {
          if (mode === 'idle' && Math.random() < 0.3) { mode = 'sit'; wait = 2.5 + Math.random() * 2; }
          else { pickTarget(avoid); mode = 'walk'; }
        }
      } else {
        const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz);
        if (d < 0.1) { mode = 'idle'; wait = 1.2 + Math.random() * 2.2; }
        else {
          const want = Math.atan2(dx, dz);
          yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 5);
          speed = Math.min(1.0, speed + dt * 2.5) * Math.min(1, d * 2 + 0.3);
          pos.x += Math.sin(yaw) * speed * dt; pos.z += Math.cos(yaw) * speed * dt;
          if (avoid) {
            const ax = pos.x - avoid.x, az = pos.z - avoid.z, ad = Math.hypot(ax, az);
            if (ad < 1.15) { pos.x = avoid.x + (ax / ad) * 1.15; pos.z = avoid.z + (az / ad) * 1.15; }
          }
          const r = Math.hypot(pos.x, pos.z), lim = PLAZA_RADIUS - 0.5;
          if (r > lim) { pos.x *= lim / r; pos.z *= lim / r; mode = 'idle'; wait = 0.6; }
        }
      }
      root.rotation.y = yaw;
      const moving = mode === 'walk';
      hopT += dt * (moving ? 10 : 2);
      happy = Math.max(0, happy - dt * 0.9);
      const hop = moving ? Math.abs(Math.sin(hopT)) * 0.11 * speed : happy > 0 ? Math.abs(Math.sin(happy * Math.PI * 3)) * 0.22 * happy : 0;
      sitU += ((mode === 'sit' ? 1 : 0) - sitU) * Math.min(1, dt * 4);
      const breathe = Math.sin(t * 2.6);
      body.position.y = hop - sitU * 0.05;
      body.scale.set(1 + breathe * 0.015, 1 - (moving ? (0.11 - hop) * 0.35 : 0) + breathe * 0.012 - sitU * 0.05, 1 + breathe * 0.015);
      head.rotation.set(-sitU * 0.12 + Math.sin(t * 0.9) * 0.05, 0, Math.sin(t * 1.4) * 0.1);
      ears[0].rotation.z = Math.sin(t * 5.3) * 0.12 * (Math.sin(t * 0.7) > 0.6 ? 1 : 0.2);
      ears[1].rotation.z = -Math.sin(t * 4.7 + 1) * 0.12 * (Math.sin(t * 0.8 + 2) > 0.6 ? 1 : 0.2);
      tail.rotation.set(Math.sin(t * (moving ? 9 : 3.5)) * 0.35, Math.sin(t * 2.2) * 0.25, 0);
      arms[0].rotation.x = moving ? Math.sin(hopT) * 0.6 : happy > 0 ? -2.4 * Math.min(1, happy * 3) + Math.sin(t * 16) * 0.3 : Math.sin(t * 2) * 0.08;
      arms[1].rotation.x = moving ? -Math.sin(hopT) * 0.6 : -Math.sin(t * 2) * 0.08;
      feet[0].position.z = 0.04 + (moving ? Math.sin(hopT) * 0.06 : sitU * 0.06);
      feet[1].position.z = 0.04 - (moving ? Math.sin(hopT) * 0.06 : -sitU * 0.06);
      hat.rotation.z = Math.sin(t * 3 + 1) * 0.08;
      blinkT -= dt;
      faceMat.map = blinkT < 0.12 ? blinkTex : openTex;
      if (blinkT < 0) blinkT = 1.8 + Math.random() * 3;
      shadow.scale.setScalar(1 - hop * 2);
    },
  };
}
