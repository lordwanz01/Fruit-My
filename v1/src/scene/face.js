// FRUIT MY V1 — painted chibi faces (canvas textures mapped onto a head patch).
// One texture per expression, regenerated only when the eye colour changes.
import * as THREE from 'three';

const W = 512, H = 256;

function shade(hex, k) {
  const c = new THREE.Color(hex); c.multiplyScalar(k);
  return `#${c.getHexString()}`;
}

/** expression: 'open' | 'blink' | 'happy'; mouth: 'smile' | 'open' | 'cat' */
export function drawFace({ eye = '#2a7bff', expression = 'open', mouth = 'smile', lash = '#2b1d2e', blush = true, eyeY = 0.56, eyeGap = 0.17, eyeW = 46, eyeH = 62 } = {}) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const ey = H * eyeY;
  for (const s of [-1, 1]) {
    const ex = W / 2 + s * W * eyeGap;
    if (expression === 'open') {
      // sclera
      x.fillStyle = '#ffffff';
      x.beginPath(); x.ellipse(ex, ey, eyeW * 0.98, eyeH, 0, 0, Math.PI * 2); x.fill();
      // iris gradient
      const g = x.createLinearGradient(0, ey - eyeH, 0, ey + eyeH);
      g.addColorStop(0, shade(eye, 0.45)); g.addColorStop(0.55, eye); g.addColorStop(1, shade(eye, 1.6));
      x.fillStyle = g;
      x.beginPath(); x.ellipse(ex, ey + 4, eyeW * 0.82, eyeH * 0.9, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = shade(eye, 0.25);
      x.beginPath(); x.ellipse(ex, ey + 2, eyeW * 0.4, eyeH * 0.5, 0, 0, Math.PI * 2); x.fill();
      // sparkle highlights
      x.fillStyle = '#ffffff';
      x.beginPath(); x.ellipse(ex - s * 2 - eyeW * 0.28, ey - eyeH * 0.36, eyeW * 0.26, eyeH * 0.24, 0, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.ellipse(ex + eyeW * 0.3, ey + eyeH * 0.38, eyeW * 0.12, eyeH * 0.1, 0, 0, Math.PI * 2); x.fill();
      // upper lash line
      x.strokeStyle = lash; x.lineCap = 'round'; x.lineWidth = 11;
      x.beginPath(); x.ellipse(ex, ey + 4, eyeW * 1.02, eyeH * 1.0, 0, Math.PI * 1.08, Math.PI * 1.92); x.stroke();
      x.lineWidth = 7;
      x.beginPath(); x.moveTo(ex + s * eyeW * 0.95, ey - eyeH * 0.55); x.lineTo(ex + s * eyeW * 1.22, ey - eyeH * 0.8); x.stroke();
    } else if (expression === 'blink') {
      x.strokeStyle = lash; x.lineCap = 'round'; x.lineWidth = 9;
      x.beginPath(); x.ellipse(ex, ey + eyeH * 0.2, eyeW * 0.95, eyeH * 0.32, 0, Math.PI * 0.08, Math.PI * 0.92); x.stroke();
    } else {
      // happy ^ ^
      x.strokeStyle = lash; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 11;
      x.beginPath(); x.moveTo(ex - eyeW * 0.85, ey + eyeH * 0.25); x.quadraticCurveTo(ex, ey - eyeH * 0.7, ex + eyeW * 0.85, ey + eyeH * 0.25); x.stroke();
    }
    if (blush) {
      const bg = x.createRadialGradient(ex + s * eyeW * 0.6, ey + eyeH * 1.25, 2, ex + s * eyeW * 0.6, ey + eyeH * 1.25, eyeW * 0.85);
      bg.addColorStop(0, 'rgba(255,120,150,0.55)'); bg.addColorStop(1, 'rgba(255,120,150,0)');
      x.fillStyle = bg; x.fillRect(ex - eyeW * 2, ey, eyeW * 4, eyeH * 2.4);
    }
  }
  // mouth
  const my = ey + eyeH * 1.45;
  x.strokeStyle = '#5a2a35'; x.fillStyle = '#7a2f3f'; x.lineWidth = 6; x.lineCap = 'round';
  if (mouth === 'open') {
    x.beginPath(); x.moveTo(W / 2 - 18, my - 4); x.quadraticCurveTo(W / 2, my + 30, W / 2 + 18, my - 4); x.closePath(); x.fill();
    x.fillStyle = '#ff8fa0'; x.beginPath(); x.ellipse(W / 2, my + 10, 9, 5, 0, 0, Math.PI * 2); x.fill();
  } else if (mouth === 'cat') {
    x.beginPath(); x.moveTo(W / 2 - 16, my); x.quadraticCurveTo(W / 2 - 8, my + 10, W / 2, my); x.quadraticCurveTo(W / 2 + 8, my + 10, W / 2 + 16, my); x.stroke();
  } else {
    x.beginPath(); x.moveTo(W / 2 - 12, my); x.quadraticCurveTo(W / 2, my + 12, W / 2 + 12, my); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Sphere patch geometry that covers the front of a head of radius r (faces +Z). */
export function facePatch(r, { width = 1.8, height = 1.1, up = 0.55, seg = 40 } = {}) {
  return new THREE.SphereGeometry(r, seg, Math.round(seg * 0.6), Math.PI / 2 - width / 2, width, Math.PI / 2 - up, height);
}

export function faceMaterial() {
  return new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}
