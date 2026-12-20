// FRUIT MY — float + spin animator.
// Drives ONE object (the fruit pivot). The platform is never touched, so it stays still.
// Auto-rotation pauses while the user touches and resumes smoothly afterwards.
export class FloatSpin {
  constructor(target, {
    baseY = 0, floatAmp = 0.06, floatSpeed = 1.6, spinSpeed = 0.45,
    resumeDelay = 1.6, friction = 4.5, phase = Math.random() * Math.PI * 2,
  } = {}) {
    Object.assign(this, { target, baseY, floatAmp, floatSpeed, spinSpeed, resumeDelay, friction, phase });
    this.time = 0;
    this.yawVelocity = 0;      // manual inertia (rad/s)
    this.autoBlend = 1;        // 0..1 how much auto-spin is applied
    this.holding = false;
    this.idleTimer = 0;
    this.enabled = true;
  }
  /** Call on touch/pointer down. */
  grab() { this.holding = true; this.yawVelocity = 0; }
  /** Rotate manually by delta radians (from swipe). */
  rotateBy(delta, dt = 1 / 60) {
    this.target.rotation.y += delta;
    this.yawVelocity = delta / Math.max(dt, 1 / 120);
    this.idleTimer = 0;
  }
  /** Call on touch/pointer up: keeps a fling, then resumes auto spin after a delay. */
  release() { this.holding = false; this.idleTimer = 0; }

  update(dt) {
    if (!this.enabled) return;
    this.time += dt;
    const t = this.target;
    // float (smooth sine with a hint of a second harmonic so it feels organic)
    const s = this.time * this.floatSpeed + this.phase;
    t.position.y = this.baseY + Math.sin(s) * this.floatAmp + Math.sin(s * 0.5) * this.floatAmp * 0.25;
    // manual inertia
    if (!this.holding) {
      if (Math.abs(this.yawVelocity) > 1e-3) {
        t.rotation.y += this.yawVelocity * dt;
        this.yawVelocity *= Math.exp(-this.friction * dt);
      }
      this.idleTimer += dt;
    }
    const wantAuto = !this.holding && this.idleTimer > this.resumeDelay ? 1 : 0;
    this.autoBlend += (wantAuto - this.autoBlend) * Math.min(1, dt * 1.5);
    t.rotation.y += this.spinSpeed * this.autoBlend * dt;
  }
  /** Normalised float offset in [-1,1] — used e.g. to scale the contact shadow. */
  get floatOffset() { return (this.target.position.y - this.baseY) / (this.floatAmp || 1); }
}
