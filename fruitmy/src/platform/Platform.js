// FRUIT MY — futuristic display platforms.
// Completely separate from fruit models. Geometry is built once and shared by every
// platform; only LED materials/textures differ per rarity (cached per rarity).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { RARITIES } from '../core/rarity.js';

export const PLATFORM_RADIUS = 1.38;
export const PLATFORM_TOP = 0.06; // y of the pad surface

const sharedByLod = new Map();
const perRarity = new Map();

function lathe(points, seg = 64) {
  const g = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  g.deleteAttribute('uv');
  return g;
}

function buildShared(lite = false) {
  const SEG = lite ? 36 : 72, TSEG = lite ? 48 : 96;
  // main body: bevelled disc with a lower skirt
  const body = lathe([[0, -0.34], [1.05, -0.34], [1.22, -0.3], [1.3, -0.2], [1.4, -0.12], [1.42, -0.02], [1.36, 0.03], [1.26, 0.045], [1.14, 0.05], [1.12, 0.035], [1.1, 0.035], [0, 0.035]], SEG);
  // dark bezel ring between pad and LED
  const bezel = lathe([[1.06, 0.03], [1.12, 0.065], [1.16, 0.065], [1.2, 0.03]], SEG);
  // little vents/ticks around the bevel (merged)
  const tick = new THREE.BoxGeometry(0.035, 0.018, 0.1);
  tick.deleteAttribute('uv');
  const ticks = [];
  const NT = lite ? 18 : 36;
  for (let i = 0; i < NT; i++) {
    const a = (i / NT) * Math.PI * 2;
    const m = new THREE.Matrix4().makeRotationY(-a).setPosition(Math.cos(a) * 1.31, 0.03, Math.sin(a) * 1.31);
    const t = tick.clone(); t.applyMatrix4(m); ticks.push(t);
  }
  const tickGeo = mergeGeometries(ticks);
  const rimLED = new THREE.TorusGeometry(1.415, 0.022, lite ? 4 : 8, TSEG).rotateX(Math.PI / 2).translate(0, -0.07, 0);
  const innerLED = new THREE.TorusGeometry(1.135, 0.016, lite ? 4 : 6, TSEG).rotateX(Math.PI / 2).translate(0, 0.066, 0);
  const baseLED = new THREE.TorusGeometry(1.12, 0.012, lite ? 3 : 6, TSEG).rotateX(Math.PI / 2).translate(0, -0.34, 0);
  for (const g of [rimLED, innerLED, baseLED]) g.deleteAttribute('uv');
  const ledGeo = mergeGeometries([rimLED, innerLED, baseLED]);
  const pad = new THREE.CircleGeometry(1.07, SEG).rotateX(-Math.PI / 2).translate(0, PLATFORM_TOP - 0.02, 0);
  const halo = new THREE.RingGeometry(1.0, 1.9, SEG).rotateX(-Math.PI / 2).translate(0, -0.335, 0);
  const shadow = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2).translate(0, PLATFORM_TOP - 0.012, 0);

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#2a3142', metalness: 0.85, roughness: 0.32 });
  const bodyMatObsidian = new THREE.MeshStandardMaterial({ color: '#07070a', metalness: 0.6, roughness: 0.14 });
  const bezelMat = new THREE.MeshStandardMaterial({ color: '#0f131c', metalness: 0.6, roughness: 0.4 });
  const tickMat = new THREE.MeshStandardMaterial({ color: '#4a5670', metalness: 0.9, roughness: 0.3 });

  const shadowTex = radialTexture([[0, 'rgba(0,0,0,0.55)'], [0.55, 'rgba(0,0,0,0.25)'], [1, 'rgba(0,0,0,0)']]);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false });
  return { body, bezel, tickGeo, ledGeo, pad, halo, shadow, bodyMat, bodyMatObsidian, bezelMat, tickMat, shadowMat };
}

function radialTexture(stops, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, s] of stops) g.addColorStop(t, s);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function hexA(hex, a) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}

// Holographic pad texture: dark glass, hex grid, concentric scan rings (static).
function padTexture(led, secret) {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  const bg = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  bg.addColorStop(0, secret ? '#141418' : '#1b2233');
  bg.addColorStop(0.7, secret ? '#0a0a0d' : '#111725');
  bg.addColorStop(1, secret ? '#020203' : '#080b12');
  x.fillStyle = bg; x.fillRect(0, 0, S, S);
  // hex grid
  x.save();
  x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 6, 0, Math.PI * 2); x.clip();
  x.strokeStyle = hexA(led, secret ? 0.1 : 0.13); x.lineWidth = 1.5;
  const r = 22, h = r * Math.sqrt(3);
  for (let row = -1; row < S / h + 1; row++) for (let col = -1; col < S / (r * 1.5) + 1; col++) {
    const cx = col * r * 1.5, cy = row * h + (col % 2 ? h / 2 : 0);
    x.beginPath();
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    x.closePath(); x.stroke();
  }
  // centre glow
  const cg = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.42);
  cg.addColorStop(0, hexA(led, secret ? 0.22 : 0.28)); cg.addColorStop(1, hexA(led, 0));
  x.fillStyle = cg; x.fillRect(0, 0, S, S);
  x.restore();
  // rings
  const ring = (rad, w, a, dash) => { x.setLineDash(dash || []); x.strokeStyle = hexA(led, a); x.lineWidth = w; x.beginPath(); x.arc(S / 2, S / 2, rad, 0, Math.PI * 2); x.stroke(); };
  ring(S / 2 - 8, 6, 0.9);
  ring(S / 2 - 26, 2, 0.45, [18, 10]);
  ring(S * 0.3, 2, 0.35);
  ring(S * 0.18, 1.5, 0.25, [4, 8]);
  x.setLineDash([]);
  // compass marks
  x.strokeStyle = hexA(led, 0.7); x.lineWidth = 4;
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    x.beginPath(); x.moveTo(S / 2 + Math.cos(a) * (S / 2 - 46), S / 2 + Math.sin(a) * (S / 2 - 46));
    x.lineTo(S / 2 + Math.cos(a) * (S / 2 - 30), S / 2 + Math.sin(a) * (S / 2 - 30)); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function rarityMaterials(rarity) {
  if (perRarity.has(rarity)) return perRarity.get(rarity);
  const R = RARITIES[rarity] || RARITIES.common;
  const secret = rarity === 'secret';
  const ledColor = new THREE.Color(R.led).multiplyScalar(secret ? 2.2 : 1.6);
  const mats = {
    led: new THREE.MeshBasicMaterial({ color: ledColor, toneMapped: false }),
    tickGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(R.led).multiplyScalar(0.9), toneMapped: false }),
    pad: new THREE.MeshBasicMaterial({ map: padTexture(R.led, secret), toneMapped: false }),
    halo: new THREE.MeshBasicMaterial({
      map: radialTexture([[0, hexA(R.led, 0)], [0.52, hexA(R.led, 0)], [0.56, hexA(R.led, secret ? 0.55 : 0.45)], [0.7, hexA(R.led, 0.12)], [1, hexA(R.led, 0)]], 256),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }),
  };
  perRarity.set(rarity, mats);
  return mats;
}

/**
 * Create a platform for a rarity. Returns a THREE.Group (stationary).
 * opts.lite: lower-detail mesh and no floor halo (for dense gardens).
 */
export function createPlatform(rarity = 'common', { lite = false } = {}) {
  if (!sharedByLod.has(lite)) sharedByLod.set(lite, buildShared(lite));
  const S = sharedByLod.get(lite), M = rarityMaterials(rarity);
  const secret = rarity === 'secret';
  const g = new THREE.Group();
  g.name = `platform:${rarity}`;
  g.add(new THREE.Mesh(S.body, secret ? S.bodyMatObsidian : S.bodyMat));
  g.add(new THREE.Mesh(S.bezel, S.bezelMat));
  g.add(new THREE.Mesh(S.tickGeo, secret ? M.tickGlow : S.tickMat));
  g.add(new THREE.Mesh(S.ledGeo, M.led));
  g.add(new THREE.Mesh(S.pad, M.pad));
  const shadow = new THREE.Mesh(S.shadow, S.shadowMat);
  shadow.name = 'contactShadow';
  shadow.renderOrder = 1;
  g.add(shadow);
  if (!lite) {
    const halo = new THREE.Mesh(S.halo, M.halo);
    halo.renderOrder = 2;
    g.add(halo);
  }
  g.userData = { rarity, shadow, top: PLATFORM_TOP, radius: PLATFORM_RADIUS };
  return g;
}
