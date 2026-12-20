// FRUIT MY V1 — reflection environment for the garden renderer.
//
// The PMREM environment map lives ONLY on the GPU (it is a render target, not an image),
// so when Android Chrome drops the WebGL context in the background it is wiped and
// cannot be re-uploaded automatically. Everything metallic (platforms, plaza ring,
// trims) then renders black. V1 therefore owns its environment map and rebuilds it
// after every `webglcontextrestored` (see Game.onContextRestored in main.js).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

export function makeEnvMap(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return tex;
}
