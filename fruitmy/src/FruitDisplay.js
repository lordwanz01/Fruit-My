// FRUIT MY — FruitDisplay: fruit + platform + animation + mutation, as one unit.
//
//   root (stationary, place it anywhere in your garden)
//    ├─ platform            (createPlatform — never animated)
//    └─ pivot               (FloatSpin animates position.y + rotation.y)
//        ├─ fruit           (createFruit — shared geometry/materials)
//        └─ mutationFX      (optional; added/removed by the mutation system)
import * as THREE from 'three';
import { createFruit } from './fruits/FruitFactory.js';
import { createPlatform, PLATFORM_TOP } from './platform/Platform.js';
import { FloatSpin } from './animation/FloatSpin.js';
import { getMutation } from './mutations/MutationSystem.js';
import { tickMutationClock } from './mutations/shared.js';
import { getFruitInfo } from './fruits/catalog.js';

export class FruitDisplay {
  constructor(fruitId, { platform = true, lite = false, mutation, spinSpeed = 0.45, floatAmp = 0.07, hover = 0.32 } = {}) {
    const info = getFruitInfo(fruitId);
    if (!info) throw new Error(`Unknown fruit "${fruitId}"`);
    this.info = info;
    this.options = { lite };
    this.mutationFX = null;
    this.root = new THREE.Group();
    this.root.name = `display:${fruitId}`;
    this.fruit = createFruit(fruitId);
    this.pivot = new THREE.Group();
    this.pivot.add(this.fruit);
    const h = this.fruit.userData.height;
    const baseY = PLATFORM_TOP + hover + h / 2;
    this.pivot.position.y = baseY;
    this.root.add(this.pivot);
    if (platform) {
      this.platform = createPlatform(info.rarity, { lite });
      this.root.add(this.platform);
      this.shadow = this.platform.userData.shadow;
      this._shadowBase = Math.min(1.0, 0.45 + this.fruit.userData.radius * 0.6);
    }
    this.anim = new FloatSpin(this.pivot, { baseY, floatAmp, spinSpeed });
    this.pivot.rotation.y = -0.6;
    this.mutationKey = null;
    this.setMutation(mutation || info.mutation || 'normal');
  }
  /** Switch this fruit's mutation. Old effects/materials are fully removed first. */
  setMutation(key) {
    key = getMutation(key).key;
    if (key === this.mutationKey) return;
    if (this.mutationKey) getMutation(this.mutationKey).remove(this);
    this.mutationKey = key;
    getMutation(key).apply(this);
  }
  update(dt) {
    tickMutationClock();
    this.anim.update(dt);
    if (this.shadow) {
      const s = this._shadowBase * (1 - this.anim.floatOffset * 0.08);
      this.shadow.scale.set(s, 1, s);
    }
    getMutation(this.mutationKey).update(this, dt);
  }
  dispose() {
    getMutation(this.mutationKey).remove(this);
    this.root.removeFromParent();
    // geometry/materials are shared & cached by the factories, so nothing to free here.
  }
}
