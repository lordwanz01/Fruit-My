// =========================================================
// FRUIT MY — Efek 2D: kelopak sakura jatuh & ripple butang
// =========================================================

export class Petals {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.petals = []; this.count = 26; this.enabled = true;
    this.resize(); addEventListener('resize', () => this.resize());
    this.last = performance.now();
    this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.w = innerWidth; this.h = innerHeight;
    this.c.width = this.w * dpr; this.c.height = this.h * dpr;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  setCount(n) { this.count = n; }
  setEnabled(on) { this.enabled = on; if (!on) this.g.clearRect(0, 0, this.w, this.h); }
  spawn(top = false) {
    return {
      x: Math.random() * this.w, y: top ? -20 : Math.random() * this.h,
      s: 5 + Math.random() * 7, vy: 22 + Math.random() * 38, vx: -10 + Math.random() * 25,
      r: Math.random() * Math.PI * 2, vr: (Math.random() - .5) * 2.4,
      f: Math.random() * Math.PI * 2, vf: 1.5 + Math.random() * 2.5, sway: Math.random() * Math.PI * 2,
      hue: 320 + Math.random() * 25, a: .65 + Math.random() * .35,
    };
  }
  loop(now) {
    requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.last) / 1000, .05); this.last = now;
    if (!this.enabled || document.hidden) return;
    while (this.petals.length < this.count) this.petals.push(this.spawn(this.petals.length > 0));
    if (this.petals.length > this.count) this.petals.length = this.count;
    const g = this.g; g.clearRect(0, 0, this.w, this.h);
    for (const p of this.petals) {
      p.sway += dt; p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.sway * 1.3) * 18) * dt;
      p.r += p.vr * dt; p.f += p.vf * dt;
      if (p.y > this.h + 20 || p.x < -30 || p.x > this.w + 30) Object.assign(p, this.spawn(true));
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.f) * .8 + .2);
      const s = p.s;
      const gr = g.createLinearGradient(0, -s, 0, s);
      gr.addColorStop(0, `hsla(${p.hue},100%,92%,${p.a})`); gr.addColorStop(1, `hsla(${p.hue},90%,72%,${p.a})`);
      g.fillStyle = gr; g.beginPath();
      g.moveTo(0, -s);
      g.bezierCurveTo(s * .9, -s * .7, s * .75, s * .55, 0, s);
      g.bezierCurveTo(-s * .75, s * .55, -s * .9, -s * .7, 0, -s);
      g.fill();
      // takuk kecil sakura
      g.fillStyle = 'rgba(30,10,60,.35)'; g.beginPath(); g.moveTo(-s * .18, -s); g.lineTo(0, -s * .72); g.lineTo(s * .18, -s); g.fill();
      g.restore();
    }
  }
}

export function attachRipples(root = document) {
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('.fx-btn'); if (!b) return;
    const r = b.getBoundingClientRect();
    const s = document.createElement('span'); s.className = 'ripple';
    s.style.left = (e.clientX - r.left) + 'px'; s.style.top = (e.clientY - r.top) + 'px';
    const holder = b.querySelector('.roll-inner, .rb-ico') || b;
    if (holder !== b) { const hr = holder.getBoundingClientRect(); s.style.left = (e.clientX - hr.left) + 'px'; s.style.top = (e.clientY - hr.top) + 'px'; }
    if (getComputedStyle(holder).position === 'static') holder.style.position = 'relative';
    if (holder !== b) holder.style.overflow = 'hidden';
    holder.appendChild(s); setTimeout(() => s.remove(), 600);
    if (navigator.vibrate) try { navigator.vibrate(8); } catch {}
  }, { passive: true });
}
