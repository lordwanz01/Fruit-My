// FRUIT MY — touch / mouse inspection controls.
// • one-finger swipe left/right  -> onRotate(deltaRadians)
// • two-finger pinch / mouse wheel -> onZoom(factor)
// • quick tap                     -> onTap(clientX, clientY)
// Uses Pointer Events so it works on Android Chrome, iOS Safari and desktop.
export class TouchInspect {
  constructor(el, { onRotate, onZoom, onTap, onStart, onEnd, rotateSpeed = 0.012 } = {}) {
    Object.assign(this, { el, onRotate, onZoom, onTap, onStart, onEnd, rotateSpeed });
    this.pointers = new Map();
    this.pinchDist = 0;
    this.downAt = null;
    this.moved = 0;
    this.lastT = 0;
    el.style.touchAction = 'none';
    this._down = this._down.bind(this); this._move = this._move.bind(this);
    this._up = this._up.bind(this); this._wheel = this._wheel.bind(this);
    el.addEventListener('pointerdown', this._down);
    el.addEventListener('pointermove', this._move);
    el.addEventListener('pointerup', this._up);
    el.addEventListener('pointercancel', this._up);
    el.addEventListener('pointerleave', this._up);
    el.addEventListener('wheel', this._wheel, { passive: false });
  }
  _down(e) {
    this.el.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) {
      this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
      this.moved = 0;
      this.onStart?.();
    } else if (this.pointers.size === 2) {
      this.pinchDist = this._dist();
    }
    this.lastT = performance.now();
  }
  _move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const now = performance.now();
    const dt = Math.max(1, now - this.lastT) / 1000;
    this.lastT = now;
    const dx = e.clientX - p.x;
    p.x = e.clientX; p.y = e.clientY;
    if (this.pointers.size === 1) {
      this.moved += Math.abs(dx);
      this.onRotate?.(dx * this.rotateSpeed, dt);
    } else if (this.pointers.size === 2) {
      const d = this._dist();
      if (this.pinchDist > 0) this.onZoom?.(this.pinchDist / d);
      this.pinchDist = d;
      this.moved += 100; // a pinch is never a tap
    }
  }
  _up(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) {
      if (this.downAt && this.moved < 8 && performance.now() - this.downAt.t < 350) this.onTap?.(e.clientX, e.clientY);
      this.downAt = null;
      this.onEnd?.();
    } else if (this.pointers.size === 1) {
      this.pinchDist = 0;
    }
  }
  _wheel(e) {
    e.preventDefault();
    this.onZoom?.(Math.exp(e.deltaY * 0.0012));
  }
  _dist() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  dispose() {
    const el = this.el;
    el.removeEventListener('pointerdown', this._down);
    el.removeEventListener('pointermove', this._move);
    el.removeEventListener('pointerup', this._up);
    el.removeEventListener('pointercancel', this._up);
    el.removeEventListener('pointerleave', this._up);
    el.removeEventListener('wheel', this._wheel);
  }
}
