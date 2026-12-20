// FRUIT MY — fruit factory.
// Builds a fruit from its recipe ONCE, merges all parts per material (usually 2–5 draw
// calls per fruit) and caches the geometry. Every later createFruit() call returns a
// new lightweight Group that shares the cached geometry + shared materials, so a garden
// with dozens of fruits costs almost no extra memory.
import * as THREE from 'three';
import * as K from '../core/kit.js';
import { getMaterial } from '../core/materials.js';
import { RECIPES } from './recipes/index.js';
import { CATALOG, getFruitInfo } from './catalog.js';

const TARGET_SIZE = 1.75; // largest dimension of every fruit after normalisation
const cache = new Map();

function buildEntry(id) {
  const recipe = RECIPES[id];
  if (!recipe) throw new Error(`No recipe for fruit "${id}"`);
  const parts = new Map();
  const add = (matKey, geo) => {
    if (!geo) return;
    if (!parts.has(matKey)) parts.set(matKey, []);
    parts.get(matKey).push(geo);
  };
  const opts = recipe(add, K) || {};
  const meshes = [];
  const box = new THREE.Box3();
  let tris = 0;
  for (const [key, list] of parts) {
    const geo = K.merge(list);
    geo.computeBoundingBox();
    box.union(geo.boundingBox);
    geo.name = `${id}/${key}`;
    tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    meshes.push({ key, geo });
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = (opts.size || TARGET_SIZE) / Math.max(size.x, size.y, size.z);
  // bake normalisation into geometry so instances need no extra transforms
  for (const m of meshes) {
    m.geo.translate(-center.x, -center.y, -center.z);
    m.geo.scale(scale, scale, scale);
    m.geo.computeBoundingSphere();
    m.geo.computeBoundingBox();
  }
  return { meshes, tris: Math.round(tris), height: size.y * scale, radius: Math.max(size.x, size.z) * scale * 0.5 };
}

export function getFruitStats(id) {
  if (!cache.has(id)) cache.set(id, buildEntry(id));
  const e = cache.get(id);
  return { tris: e.tris, drawCalls: e.meshes.length, height: e.height, radius: e.radius };
}

/** Create a renderable fruit (THREE.Group). Geometry/material are shared & cached. */
export function createFruit(id) {
  if (!cache.has(id)) cache.set(id, buildEntry(id));
  const entry = cache.get(id);
  const g = new THREE.Group();
  g.name = `fruit:${id}`;
  for (const { key, geo } of entry.meshes) {
    const mesh = new THREE.Mesh(geo, getMaterial(key));
    mesh.name = `${id}:${key}`;
    mesh.userData.fruitId = id;
    g.add(mesh);
  }
  g.userData = { ...getFruitInfo(id), height: entry.height, radius: entry.radius, tris: entry.tris };
  return g;
}

export function isFruitBuilt(id) { return cache.has(id); }
export function prebuildFruit(id) { getFruitStats(id); }
export { CATALOG };
