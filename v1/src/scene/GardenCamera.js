// FRUIT MY V1 — touch camera for the garden (no joystick).
//   one finger drag   → orbit around the plaza (with inertia)
//   two finger pinch  → zoom  (mouse wheel on desktop)
//   quick tap         → onTap(x, y)
//   double tap        → reset view
import * as THREE from 'three';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class GardenCamera {
  constructor(camera, el, { onTap, onInteract } = {}) {
    Object.assign(this, { camera, dom: el, onTap, onInteract });
    this.target = new THREE.Vector3(0, 0.6, 0);
    this.az = 0; this.pitch = 0.72; this.dist = 18;        // current
    this.tAz = 0; this.tEl = 0.72; this.tDist = 18;     // goals
    // pitch limits: never flatter than ~18° and never steeper than ~60° (no extreme top-down view)
    this.minEl = 0.32; this.maxEl = 1.05;
    this.minDist = 7; this.maxDist = 30; this.homeDist = 18;
    this.vAz = 0;
    this.pointers = new Map();
    this.lastTap = 0;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, (e) => this.up(e));
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.tDist = clamp(this.tDist * Math.exp(e.deltaY * 0.0012), this.minDist, this.maxDist); this.onInteract?.(); }, { passive: false });
  }
  /** Fit the whole garden for the current aspect ratio. */
  /** Fit the whole garden for the current aspect ratio, leaving room for the HUD. */
  fit(aspect) {
    if (!Number.isFinite(aspect) || aspect <= 0) return; // ignore bogus sizes (hidden tab)
    const portrait = aspect < 0.8;
    const cam = this.camera;
    cam.fov = portrait ? 50 : 36;
    cam.aspect = aspect;
    this.aspect = aspect;
    cam.updateProjectionMatrix();
    this.homePitch = portrait ? 0.86 : 0.76;
    // usable screen box in NDC (side buttons / top bar / bottom actions overlap the edges)
    const shortLandscape = !portrait && innerHeight < 540;
    const box = portrait ? { x: 0.98, top: 0.6, bottom: -0.5 } : shortLandscape ? { x: 0.74, top: 0.6, bottom: -0.56 } : { x: 0.84, top: 0.8, bottom: -0.6 };
    this.target.set(0, 0, 0);
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 8.75, 0, Math.sin(a) * 8.75), new THREE.Vector3(Math.cos(a) * 7.0, 3.0, Math.sin(a) * 7.0));
    }
    const v = new THREE.Vector3();
    const fits = (d) => {
      this.place(0, this.homePitch, d);
      cam.updateMatrixWorld();
      return pts.every((p) => { v.copy(p).project(cam); return Math.abs(v.x) <= box.x && v.y <= box.top && v.y >= box.bottom; });
    };
    // also shift the look-at point so the garden sits in the middle of the free area
    this.viewShift = (box.top + box.bottom) / 2;
    let lo = 6, hi = 140;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    const prevHome = this.homeDist;
    this.homeDist = hi;
    this.maxDist = this.homeDist * 1.3;
    this.minDist = Math.max(6, this.homeDist * 0.3);
    if (!this._fitted) {
      this._fitted = true;
      this.pitch = this.tEl = this.homePitch;
      this.dist = this.tDist = this.homeDist;
    } else {
      // keep the user's relative zoom when rotating the phone
      this.tDist = Math.min(this.maxDist, Math.max(this.minDist, this.homeDist * (this.tDist / prevHome)));
      this.dist = Math.min(this.maxDist, Math.max(this.minDist, this.homeDist * (this.dist / prevHome)));
    }
    this.minEl = portrait ? 0.45 : 0.32;
    this.tEl = clamp(this.tEl, this.minEl, this.maxEl); this.pitch = clamp(this.pitch, this.minEl, this.maxEl);
    this.update(0);
  }
  place(az, pitch, d) {
    const c = this.camera, t = this.target;
    c.position.set(t.x + Math.sin(az) * Math.cos(pitch) * d, t.y + Math.sin(pitch) * d, t.z + Math.cos(az) * Math.cos(pitch) * d);
    c.lookAt(t);
    // vertical screen offset so the garden is centred between the top bar and bottom buttons
    const s = this.viewShift || 0, sx = this.shiftX || 0;
    // (setViewOffset also sets camera.aspect = fullWidth / fullHeight, so keep the real aspect)
    const H = 1000, W = H * (this.aspect || c.aspect);
    if (s || sx) c.setViewOffset(W, H, sx * W / 2, s * H / 2, W, H); else if (c.view) c.clearViewOffset();
  }
  /** Back to the default view (takes the shortest way round, never spins several turns). */
  reset() { this.tAz = Math.round(this.az / (Math.PI * 2)) * Math.PI * 2; this.tEl = this.homePitch; this.tDist = this.homeDist; this.vAz = 0; }
  /** Camera state relative to the current fit (survives re-fits after the tab was hidden). */
  snapshot() { return { az: this.tAz, pitch: this.tEl, rel: this.tDist / this.homeDist }; }
  restore(s) {
    this.pointers.clear(); this.pinch = 0; this.vAz = 0;
    this.az = this.tAz = s.az;
    this.pitch = this.tEl = clamp(s.pitch, this.minEl, this.maxEl);
    this.dist = this.tDist = clamp(s.rel * this.homeDist, this.minDist, this.maxDist);
    this.update(0);
  }
  down(e) {
    try { this.dom.setPointerCapture(e.pointerId); } catch { /* synthetic or already-released pointer */ }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) { this.start = { x: e.clientX, y: e.clientY, t: performance.now() }; this.moved = 0; this.vAz = 0; }
    if (this.pointers.size === 2) { this.pinch = this.pinchDist(); this.moved = 99; }
    this.lastMove = performance.now();
    this.onInteract?.();
  }
  pinchDist() { const [a, b] = [...this.pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }
  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    const now = performance.now(), dt = Math.max(1, now - this.lastMove) / 1000; this.lastMove = now;
    if (this.pointers.size === 1) {
      this.moved += Math.abs(dx) + Math.abs(dy);
      const k = 5.2 / Math.max(320, this.dom.clientWidth);
      this.tAz -= dx * k;
      this.tEl = clamp(this.tEl + dy * k * 0.7, this.minEl, this.maxEl);
      this.vAz = -dx * k / dt;
    } else if (this.pointers.size === 2) {
      const d = this.pinchDist();
      if (this.pinch > 0) this.tDist = clamp(this.tDist * (this.pinch / d), this.minDist, this.maxDist);
      this.pinch = d;
    }
  }
  up(e) {
    if (!this.pointers.has(e.pointerId)) return;
    const wasSingle = this.pointers.size === 1;
    this.pointers.delete(e.pointerId);
    if (wasSingle && this.start) {
      const now = performance.now();
      if (this.moved < 10 && now - this.start.t < 350) {
        if (now - this.lastTap < 320) { this.reset(); this.lastTap = 0; }
        else { this.lastTap = now; this.onTap?.(e.clientX, e.clientY); }
        this.vAz = 0;
      } else if (now - this.lastMove > 80) this.vAz = 0;
      this.vAz = clamp(this.vAz, -4, 4);
    }
    if (this.pointers.size < 2) this.pinch = 0;
    if (this.pointers.size === 1) { const [p] = this.pointers.values(); this.start = null; this.moved = 99; this.lastMove = performance.now(); void p; }
  }
  update(dt) {
    if (!this.pointers.size && Math.abs(this.vAz) > 0.001) {
      this.tAz += this.vAz * dt;
      this.vAz *= Math.exp(-dt * 3.5);
    }
    const k = 1 - Math.exp(-dt * 10);
    this.az += (this.tAz - this.az) * k;
    this.pitch += (this.tEl - this.pitch) * k;
    this.dist += (this.tDist - this.dist) * k;
    // horizontal screen shift (keeps the garden clear of a side panel on wide screens)
    this.shiftX = (this.shiftX || 0) + ((this.tShiftX || 0) - (this.shiftX || 0)) * (1 - Math.exp(-dt * 6));
    this.place(this.az, this.pitch, this.dist);
  }
}
