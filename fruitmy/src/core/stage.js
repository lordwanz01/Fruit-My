// FRUIT MY — shared renderer + lighting rig ("studio") tuned for mobile.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

export function createRenderer(canvas, { preserve = false, maxDpr = 2 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: preserve });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

let envTex = null;
export function getEnvironment(renderer) {
  if (!envTex) {
    const pm = new THREE.PMREMGenerator(renderer);
    envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }
  return envTex;
}

/** Adds the FRUIT MY lighting rig to a scene. */
export function addStudioLights(scene, renderer) {
  scene.environment = getEnvironment(renderer);
  scene.environmentIntensity = 0.55;
  const hemi = new THREE.HemisphereLight('#e6efff', '#3a2f55', 0.9);
  const key = new THREE.DirectionalLight('#fff4e6', 2.3);
  key.position.set(2.5, 4, 3.5);
  const fill = new THREE.DirectionalLight('#bcd4ff', 0.7);
  fill.position.set(-3.5, 1.5, 2);
  const rim = new THREE.DirectionalLight('#d9c8ff', 1.4);
  rim.position.set(-1.5, 2.5, -4);
  scene.add(hemi, key, fill, rim);
  return { hemi, key, fill, rim };
}
