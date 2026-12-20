// FRUIT MY — mutation system (extension point).
// Every fruit currently uses the "normal" mutation, which changes nothing.
// Future mutations (Gold, Rainbow, Frozen, Galaxy, ...) register here and receive the
// FruitDisplay so they can swap materials, add aura meshes, particles, etc. without
// touching the fruit recipes, platforms or animation code.
const REGISTRY = new Map();

export function registerMutation(key, def) {
  REGISTRY.set(key, { key, label: key, apply() {}, update() {}, remove() {}, ...def });
}

registerMutation('normal', {
  label: 'Normal',
  apply(/* display */) { /* intentionally no visual change */ },
});

export function getMutation(key) { return REGISTRY.get(key) || REGISTRY.get('normal'); }
export function listMutations() { return [...REGISTRY.keys()]; }

/* Example for later (NOT enabled):
registerMutation('gold', {
  label: 'Gold',
  apply(display) {
    display.fruit.traverse((m) => { if (m.isMesh) { m.userData.baseMat = m.material; m.material = goldMaterial; } });
  },
  remove(display) {
    display.fruit.traverse((m) => { if (m.isMesh && m.userData.baseMat) m.material = m.userData.baseMat; });
  },
});
*/
