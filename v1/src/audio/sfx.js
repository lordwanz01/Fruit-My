// FRUIT MY V1 — tiny synthesised sound effects (WebAudio, no audio files to download).
// All sounds respect the "Roll Sound" setting via sfx.enabled.
let ctx = null, master = null;
const ensure = () => {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.32; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
};
function tone(freq, { t = 0, dur = 0.18, type = 'sine', vol = 0.5, slide = 0, attack = 0.005 } = {}) {
  const c = ensure(); if (!c) return;
  const s = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, s);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), s + dur);
  g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + attack); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  o.connect(g).connect(master); o.start(s); o.stop(s + dur + 0.05);
}
function noise({ t = 0, dur = 0.4, vol = 0.3, from = 400, to = 4000 } = {}) {
  const c = ensure(); if (!c) return;
  const s = c.currentTime + t, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
  f.frequency.setValueAtTime(from, s); f.frequency.exponentialRampToValueAtTime(to, s + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  src.connect(f).connect(g).connect(master); src.start(s); src.stop(s + dur);
}
const NOTES = { common: [660, 880], uncommon: [587, 784, 988], rare: [523, 659, 784, 1047], epic: [440, 554, 659, 880, 1109] };

export const sfx = {
  enabled: true,
  unlock() { if (this.enabled) ensure(); },
  click() { if (this.enabled) tone(520, { dur: 0.06, type: 'triangle', vol: 0.25 }); },
  roll() { if (this.enabled) { noise({ dur: 0.35, vol: 0.18, from: 300, to: 3000 }); tone(300, { dur: 0.3, type: 'triangle', vol: 0.2, slide: 2.2 }); } },
  reveal(rarity) {
    if (!this.enabled) return;
    const n = NOTES[rarity];
    if (n) { n.forEach((f, i) => tone(f, { t: i * 0.07, dur: 0.35, type: 'triangle', vol: 0.3 })); return; }
    // legendary+ : charge, boom, shimmering chord
    const base = rarity === 'legendary' ? 392 : rarity === 'mythic' ? 311 : 262;
    noise({ dur: 1.1, vol: 0.2, from: 200, to: 6000 });
    tone(base / 2, { t: 1.1, dur: 1.2, type: 'sawtooth', vol: 0.18, slide: 0.5 });
    noise({ t: 1.1, dur: 0.6, vol: 0.35, from: 3000, to: 200 });
    [1, 1.26, 1.5, 2, 2.52].forEach((k, i) => tone(base * k, { t: 1.15 + i * 0.06, dur: 1.4, type: 'triangle', vol: 0.22 }));
  },
  coin() { if (this.enabled) { tone(1320, { dur: 0.1, type: 'square', vol: 0.12 }); tone(1760, { t: 0.07, dur: 0.18, type: 'square', vol: 0.12 }); } },
  error() { if (this.enabled) tone(180, { dur: 0.2, type: 'square', vol: 0.15 }); },
};
