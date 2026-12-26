import {readPrefs,writePrefs} from '../preferences.js';
// FRUIT MY V1 — audio: synthesised sound effects + original procedural background music.
//
// Everything is generated live with WebAudio. There are NO audio files and NO samples
// or melodies from any existing game: the music is an original FRUIT MY theme written
// as data below (chords + a pentatonic motif), played by simple synth voices.
//
// Settings (saved locally, UI preferences only — not game data):
//   audio.music  Music ON/OFF
//   audio.sfx    Sound Effects ON/OFF (all effects)
//   sfx.rollOn   "Roll Sound" from the Roll settings (roll + reveal sounds only)
// The page suspends audio while the browser tab is hidden (see main.js).

const KEY = 'fruitmy_v1_audio';
const prefs = { music: true, sfx: true, ...readPrefs(KEY) };
const save = () => writePrefs(KEY, prefs);

let ctx = null, master = null, sfxBus = null, musicBus = null, musicDuck = null, noiseBuf = null, delay = null;
let hidden = false, sceneBus=null;
function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch { return null; }
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? .34 : 0; sfxBus.connect(master);
    musicDuck = ctx.createGain(); musicDuck.gain.value = 1; musicDuck.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(musicDuck);
    // shared echo for plucks (gives the music its airy "garden dome" space)
    delay = ctx.createDelay(1); delay.delayTime.value = 0.375;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2600;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    delay.connect(dl).connect(fb).connect(delay); dl.connect(wet).connect(musicBus);
    // one reusable second of white noise (no per-sound buffer allocations)
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended' && !hidden) ctx.resume().catch(() => {});
  return ctx;
}

// ------------------------------------------------------------------ voices
function tone(freq, { t = 0, dur = 0.18, type = 'sine', vol = 0.5, slide = 0, attack = 0.005, bus, at, detune = 0 } = {}) {
  const c = ensure(); if (!c) return;
  const s = (at ?? c.currentTime) + t, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, s); if (detune) o.detune.value = detune;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), s + dur);
  g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + attack); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  o.connect(g).connect(bus || sceneBus || sfxBus); o.start(s); o.stop(s + dur + 0.05);
  return g;
}
function noise({ t = 0, dur = 0.4, vol = 0.3, from = 400, to = 4000, q = 1.2, type = 'bandpass', bus, at, attackFrac = 0.3 } = {}) {
  const c = ensure(); if (!c) return;
  const s = (at ?? c.currentTime) + t;
  const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, s); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), s + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + dur * attackFrac); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  src.connect(f).connect(g).connect(bus || sceneBus || sfxBus); src.start(s, Math.random() * 0.5); src.stop(s + dur + 0.02);
}
/** Bell / chime: sine with two inharmonic partials. */
function bell(freq, { t = 0, dur = 1.2, vol = 0.25, bus, at } = {}) {
  tone(freq, { t, dur, vol, bus, at, attack: 0.003 });
  if (freq * 2.76 < 16000) tone(freq * 2.76, { t, dur: dur * 0.45, vol: vol * 0.35, bus, at, attack: 0.002 });
  if (freq * 5.4 < 16000) tone(freq * 5.4, { t, dur: dur * 0.2, vol: vol * 0.15, bus, at, attack: 0.002 });
}
/** Soft brass-like stab: detuned saws through a closing lowpass. */
function brass(freqs, { t = 0, dur = 1.2, vol = 0.12, cutoff = 2400 } = {}) {
  const c = ensure(); if (!c) return;
  const s = c.currentTime + t;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(400, s); f.frequency.exponentialRampToValueAtTime(cutoff, s + 0.08); f.frequency.exponentialRampToValueAtTime(700, s + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  f.connect(g).connect(sceneBus || sfxBus);
  for (const fr of freqs) for (const dt of [-7, 7]) {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = dt;
    o.connect(f); o.start(s); o.stop(s + dur + 0.05);
  }
}
const kick = (t = 0, vol = 0.5, at, bus) => tone(120, { t, at, bus, dur: 0.32, vol, slide: 0.3, attack: 0.002 });
function duckMusic(sec) {
  if (!ctx) return;
  const n = ctx.currentTime, g = musicDuck.gain;
  g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(0.25, n + 0.2); g.setValueAtTime(0.25, n + sec); g.linearRampToValueAtTime(1, n + sec + 1.2);
}

// ------------------------------------------------------------------ rarity reveal sounds (7 unique)
const N = (m) => 440 * Math.pow(2, (m - 69) / 12); // midi → Hz
const REVEAL = {
  // clean pop + bright two-note pluck
  common() { tone(N(84), { dur: 0.09, type: 'triangle', vol: 0.22 }); tone(N(88), { t: 0.07, dur: 0.25, type: 'triangle', vol: 0.24 }); },
  // leafy rising marimba + soft green shimmer
  uncommon() {
    [79, 83, 86].forEach((m, i) => { tone(N(m), { t: i * 0.07, dur: 0.3, vol: 0.26 }); tone(N(m) * 4, { t: i * 0.07, dur: 0.05, vol: 0.05 }); });
    noise({ t: 0.12, dur: 0.35, vol: 0.05, from: 5000, to: 9000, q: 3 });
  },
  // blue energy ring: whoosh + sparkling bell arpeggio + ring ping
  rare() {
    noise({ dur: 0.35, vol: 0.12, from: 600, to: 5000 });
    [72, 76, 79, 84].forEach((m, i) => bell(N(m), { t: 0.1 + i * 0.06, dur: 0.7, vol: 0.18 }));
    tone(N(96), { t: 0.38, dur: 0.6, vol: 0.08 });
  },
  // purple burst: thump + whoosh + detuned stab + mystic arpeggio
  epic() {
    kick(0, 0.45); noise({ dur: 0.5, vol: 0.18, from: 300, to: 6000 });
    brass([N(62), N(69), N(74)], { t: 0.05, dur: 0.6, vol: 0.07, cutoff: 3200 });
    [74, 77, 81, 86, 89].forEach((m, i) => bell(N(m), { t: 0.12 + i * 0.055, dur: 0.8, vol: 0.15 }));
  },
  // gold cinematic: fanfare chord, cascading coins of light, warm sub boom
  legendary(d) {
    kick(d, 0.6); tone(N(38), { t: d, dur: 1.4, vol: 0.3, slide: 0.7 });
    brass([N(60), N(64), N(67), N(72)], { t: d, dur: 1.8, vol: 0.09, cutoff: 3000 });
    brass([N(65), N(69), N(72), N(77)], { t: d + 0.45, dur: 1.6, vol: 0.07, cutoff: 2600 });
    [96, 91, 88, 84, 79, 76, 72].forEach((m, i) => bell(N(m), { t: d + 0.1 + i * 0.08, dur: 1.2, vol: 0.13 }));
    noise({ t: d, dur: 1.4, vol: 0.06, from: 7000, to: 11000, q: 2 });
  },
  mythic(d) {
    // Each discharge follows the corresponding bolt on the canvas.
    for(let i=0;i<6;i++){
      const t=d+.095*i;
      noise({t,dur:.105,vol:.18,from:6100,to:450,q:.85,attackFrac:.035});
      tone(1380-i*105,{t,dur:.1,slide:.24,vol:.06});
    }
    kick(d,.65);tone(N(38),{t:d,dur:1.25,vol:.32,slide:.72});
    brass([N(50),N(56)],{t:d,dur:.43,vol:.078,cutoff:1800});
    kick(d+.37,.38);
    brass([N(50),N(57),N(62),N(65)],{t:d+.37,dur:1.25,vol:.078,cutoff:2300});
    [74,77,81,86,89].forEach((m,i)=>bell(N(m),{t:d+.43+i*.092,dur:.86,vol:.13}));
  },
  secret(d) {
    // Two impacts, then a resolving choir as the outer gate opens.
    kick(d,.66);kick(d+.21,.45);
    tone(186,{t:d,dur:.67,vol:.3,slide:.22,type:'triangle'});
    noise({t:d,dur:.94,vol:.2,from:7300,to:240,q:.8,attackFrac:.035});
    [38,50,57,62,66].forEach((m,i)=>tone(N(m),{t:d+.02*i,dur:1.85,vol:i ? .104 : .26,attack:.09}));
    [86,81,78,74].forEach((m,i)=>bell(N(m),{t:d+.14+i*.089,dur:.85,vol:.1}));
    kick(d+.75,.43);
    brass([N(55),N(62),N(71)],{t:d+.75,dur:1.26,vol:.065,cutoff:1450});
    [79,83,86,90,93].forEach((m,i)=>bell(N(m),{t:d+.76+i*.105,dur:1.02,vol:.105}));
  },
};
// build-up played during the cinematic "charge" (only when a cinematic actually runs)
const CHARGE = {
  legendary(d) { noise({ dur: d, vol: 0.14, from: 300, to: 7000, attackFrac: 0.9 }); tone(N(55), { dur: d, vol: 0.08, slide: 2, attack: d * 0.8, type: 'triangle' }); },
  mythic(d) {
    noise({ dur: d, vol: 0.16, from: 120, to: 1400, q: 0.6, attackFrac: 0.9 });
    for (let i = 0; i < 5; i++) noise({ t: 0.2 + i * (d / 5), dur: 0.05, vol: 0.12, from: 3000, to: 900, attackFrac: 0.1 });
    tone(N(37), { dur: d, vol: 0.18, attack: d * 0.7, type: 'sawtooth', slide: 1.5 });
  },
  secret(d) {
    // heartbeat in the dark, then a reversed swell into silence
    for (let i = 0; i < 3; i++) { kick(i*d*.29,.4); kick(i*d*.29+.12,.22); }
    noise({ t: d * 0.45, dur: d * 0.55 - 0.11, vol: 0.14, from: 800, to: 12000, attackFrac: 0.97 });
  },
};

// ------------------------------------------------------------------ public sfx API
const cues={
 open:[69,76],close:[74,65],chat:[74,81],plot:[62,69],seed:[76,79],pet:[74,81,78],
 wave:[69,74,78],on:[71,78],off:[74,66],up:[81],down:[74],shine:[81,86,93],
 aura:[78,85,90],equip:[69,76,81],saved:[74,78,81],lock:[60,55],unlock:[60,72],
 uproot:[74,69,62],sell:[76,83,88],auto:[62,69,74],stop:[69,62]
};
function ui(key){
 if(!prefs.sfx||hidden)return;
 const chime=['shine','aura','equip','sell','saved'].includes(key);
 const notes=cues[key]||[74];
 notes.forEach((m,i)=>{
  const t=.052*i;
  if(chime)bell(N(m),{t,dur:.4,vol:.085});
  else tone(N(m),{t,dur:.14,type:'triangle',vol:.13,slide:key==='pet'?1.32:.96});
 });
 if(key==='lock'||key==='unlock'||key==='uproot')noise({dur:.095,vol:.08,from:2400,to:360,attackFrac:.04});
}
function hatch(shiny,instant){
 if(!prefs.sfx||hidden)return;
 const d=instant?0:.88;
 if(!instant)for(const t of [0,.32,.62,.72]){
  noise({t,dur:.09,from:4000,to:550,vol:.15,attackFrac:.04});
  tone(460+t*350,{t,dur:.1,slide:.55,vol:.15});
 }
 noise({t:d,dur:.42,from:500,to:6200,vol:.12,attackFrac:.12});
 [74,78,81,86].forEach((m,i)=>bell(N(m),{t:d+i*.068,dur:.8,vol:.13}));
 if(shiny)[90,93,98].forEach((m,i)=>bell(N(m),{t:d+.32+i*.09,dur:1.1,vol:.08}));
}

const NIGHT = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]]; // Am F G Em, one chord every 4 beats
let stallTicks = 0;
export const sfx = {
  // Start the audio graph during a real gesture, including on mobile Safari.
  fishing(event, value=0) {
    if(hidden || !prefs.sfx) return;
    const c=ensure();
    if(!c) return;
    const at=c.currentTime;
    const pluck=(m,t,vol=.2,dur=.5)=>bell(N(m),{t,dur,vol,at});
    const hit=(freq,t,vol,dur,slide)=>tone(freq,{type:'triangle',t,vol,dur,slide,at});
    const wash=(from,to,t,dur,vol)=>noise({from,to,t,dur,vol,at,attackFrac:.09});
    if(event==='cast'){
      wash(490,3800,0,.24,.16);hit(420,.03,.13,.23,2.1);
      wash(3200,540,.59,.28,.26);hit(680,.62,.32,.15,.42);
    }else if(event==='nibble'){
      // Two soft pecks at the float.
      hit(520,0,.07,.05,.6);hit(470,.11,.06,.05,.6);wash(2600,900,0,.08,.05);
    }else if(event==='surge'){
      // The fish thrashes: a heavy splash and a rod thud.
      wash(2200,300,0,.34,.3);hit(150,0,.36,.18,.55);wash(3600,900,.12,.18,.14);
    }else if(event==='strain'){
      // The line creaks under too much pull.
      hit(940,0,.05,.07,1.25);
    }else if(event==='snap'){
      // The line breaks: a sharp twang, then slack.
      hit(1250,0,.3,.06,.35);hit(330,.02,.22,.32,.5);wash(5200,700,0,.16,.2);
    }else if(event==='bite'){
      wash(1700,400,0,.19,.32);hit(220,0,.48,.12,2.6);pluck(83,.073,.29,.42);
    }else if(event==='reel'){
      // Brass ratchet with a pitched pawl, brighter as tension increases.
      const f=680+value*7;
      wash(4800,1250,0,.043,.17);hit(f,0,.165,.049,.56);
      hit(f*.64,.028,.067,.036,.7);
    }else if(event==='bar'){
      pluck([67,71,74,79,83,86][value],0,.14,.28);
      hit(290+value*70,0,.12,.09,1.5);
    }else if(event==='miss'){
      hit(415,0,.24,.26,.48);wash(900,200,0,.32,.13);
    }else if(event==='catch'){
      wash(3300,580,0,.34,.27);hit(240,0,.48,.18,.44);
      const cascade=(notes,start,gap,volume=.23,length=.85)=>{
        notes.forEach((note,i)=>{
          const time=start+i*gap;
          pluck(note,time,volume,length);
          pluck(note,time+.17,volume*.18,length*.75);
        });
      };
      if(value<3){
        cascade([72,76,79,84],.025,.075,.24,.57);
      }else if(value===3){
        // Epic — syncopated crystal run.
        hit(147,0,.4,.42,.96);cascade([62,69,74,78,81],.04,.065);
        cascade([86,90],.46,.115,.22,1.05);
      }else if(value===4){
        // Legendary — bright fanfare with a ringing high octave.
        cascade([60,64,67,72,76,79,84],0,.078);
        [48,55,64,72].forEach(m=>hit(N(m),.48,.16,1.45,1));
        cascade([91,88,96],.64,.105,.15,1.05);
      }else if(value===5){
        // Mythic — thunder, twin strikes and a dark resolving chord.
        wash(670,90,0,1.1,.52);hit(181,0,.53,.68,.29);
        for(const t of [.08,.33]){wash(6400,370,t,.18,.35);hit(980,t,.17,.15,.23)}
        cascade([57,64,69,72,76,81],.11,.094,.24,1.1);
        [45,52,60].forEach(m=>hit(N(m),.62,.2,1.6,1));
        pluck(88,.8,.23,1.25);
      }else{
        // Secret — rising eclipse, then suspended bells with long echoes.
        hit(115,0,.46,1.65,.5);
        noise({from:210,to:4300,dur:.82,vol:.21,attackFrac:.78,at});
        cascade([95,90,83,78,71],0,.085,.15,1.1);
        [47,54,61,66].forEach(m=>tone(N(m),{at,t:.62,dur:2.1,attack:.14,vol:.17}));
        cascade([71,78,83,85,90,95],.67,.129,.23,1.4);
        pluck(102,1.59,.085,1.23);
      }
    }
  },
  ui, hatch,
  get enabled() { return prefs.sfx; },
  rollOn: true, // "Roll Sound" setting
  unlock() { if (!hidden && (prefs.sfx || prefs.music)) { ensure(); music.sync(); } },
  click() { if (prefs.sfx) tone(620, { dur: 0.05, type: 'triangle', vol: 0.2 }); },
  roll() { if (prefs.sfx && this.rollOn) { noise({ dur: 0.3, vol: 0.12, from: 300, to: 3000 }); tone(300, { dur: 0.26, type: 'triangle', vol: 0.15, slide: 2.2 }); } },
  /** Rarity reveal. `delay` = cinematic charge time in seconds (0 when the reveal is instant/short). */
  reveal(rarity, delay = 0, cinematic=false, quiet=false) {
    if (!prefs.sfx || !this.rollOn || hidden || !ensure()) return;
    if(quiet && ['common','uncommon','rare'].includes(rarity)){
      tone(N({common:74,uncommon:78,rare:81}[rarity]),{dur:.15,vol:.07});
      return;
    }
    const bus=cinematic?ctx.createGain():null;
    if(bus)bus.connect(sfxBus);
    // Route only these scheduled voices through a fadeable bus.
    sceneBus=bus;
    try{
      if(delay>0)CHARGE[rarity]?.(delay);
      REVEAL[rarity]?.(delay);
    }finally{sceneBus=null}
    if(CHARGE[rarity])duckMusic(delay+2.2);
    if(bus)return ()=>{
      const n=ctx.currentTime;
      bus.gain.setTargetAtTime(0,n,.012);
      const g=musicDuck.gain;
      g.cancelScheduledValues(n);g.setTargetAtTime(1,n,.16);
      setTimeout(()=>bus.disconnect(),90);
    };
  },
  /** One coin reaching the balance (i = order in the burst → rising pitch). */
  coin(i = 0) { if (prefs.sfx) { const f = N(88 + (i % 6) * 2); tone(f, { dur: 0.08, type: 'square', vol: 0.05 }); tone(f * 1.5, { t: 0.04, dur: 0.14, vol: 0.09 }); } },
  /** A plot's coins burst off the platform. */
  collect() { if (prefs.sfx) { noise({ dur: 0.18, vol: 0.06, from: 4000, to: 9000, q: 2 }); tone(N(84), { dur: 0.12, vol: 0.12, type: 'triangle' }); } },
  /** Collect All: golden fanfare. */
  /** A film with its own sound plays (true) or is over (false): the music makes room. */
  film(on) {
    if (!ctx || !prefs.sfx) return;
    const n = ctx.currentTime, g = musicDuck.gain;
    g.cancelScheduledValues(n); g.setTargetAtTime(on ? 0 : 1, n, on ? .08 : .4);
  },
  // Gerai: knife, mixing (ticks while the button is held), serving; a good step rings.
  stall(event, good) {
    clearInterval(stallTicks);
    if (hidden || !prefs.sfx || event === 'stop') return;
    if (event === 'hold') {
      let n = 0;
      stallTicks = setInterval(() => { if (hidden || !prefs.sfx) return; noise({ dur: .09, vol: .07, from: 700 + n * 130, to: 1500 + n * 170, attackFrac: .3 }); tone(190 + n++ * 16, { dur: .08, vol: .07, type: 'triangle', slide: 1.15 }); }, 125);
      return;
    }
    if (event === 'chop') { noise({ dur: .07, vol: .22, from: 3400, to: 700, attackFrac: .04 }); tone(300, { dur: .08, vol: .2, slide: .5, type: 'triangle' }); }
    else if (event === 'mix') { noise({ dur: .16, vol: .13, from: 2200, to: 500, attackFrac: .1 }); tone(260, { dur: .12, vol: .14, slide: .7, type: 'triangle' }); }
    else { noise({ dur: .22, vol: .09, from: 900, to: 4200, attackFrac: .3 }); tone(420, { dur: .12, vol: .14, slide: 1.3, type: 'triangle' }); }
    if (good) [81, 88].forEach((m, i) => bell(N(m), { t: .04 + i * .06, dur: .5, vol: .13 }));
  },
  // Kelong Malam (jeti/night.js): the band is scheduled a moment ahead; the melody sounds when a squid is caught.
  night: {
    /** The audio clock and how late the speaker is, or null while there is no sound. */
    clock() {
      if (hidden || !prefs.sfx) return null;
      const c = ensure();
      return c && c.state === 'running' ? { now: c.currentTime, lag: Math.min(.25, c.outputLatency || c.baseLatency || 0) } : null;
    },
    /** One half beat of the band: n counts half beats, v is the verse (0 slow, 1 lively, 2 fast). */
    beat(at, n, v, ms) {
      const s = n % 16, ch = NIGHT[(n >> 3) % 4], half = ms / 2000;
      if (s % 2 === 0) kick(0, s % 8 === 0 ? .5 : .32, at);
      else noise({ at, dur: .06, vol: .1, from: 2600, to: 900, attackFrac: .05 });
      if (s % 4 === 2) { tone(260, { at, dur: .1, vol: .16, slide: .7, type: 'triangle' }); noise({ at, dur: .05, vol: .12, from: 4200, to: 1600, attackFrac: .05 }); }
      if (s % 8 === 0 || s % 8 === 3 || s % 8 === 6) tone(N(ch[0] - 12), { at, dur: half * 2.4, vol: .34, attack: .01 });
      if (s % 8 === 0) for (const m of ch) tone(N(m), { at, dur: half * 8, vol: .045, attack: .12, type: 'triangle' });
      if (v && s % 2) tone(N(ch[(n >> 1) % 3] + 12), { at, dur: .16, vol: .05, type: 'triangle' });
      if (v > 1) noise({ at, dur: .03, vol: .05, from: 8000, to: 10000, type: 'highpass', attackFrac: .1 });
    },
    hit(t, lane, perfect, gold) {
      if (hidden || !prefs.sfx) return;
      const m = NIGHT[(t >> 3) % 4][lane] + 12;
      bell(N(m), { dur: .5, vol: perfect ? .34 : .2 });
      if (perfect) tone(N(m + 12), { dur: .22, vol: .1, type: 'triangle' });
      if (gold) [12, 16, 19, 24].forEach((x, i) => bell(N(m + x), { t: .05 + i * .05, dur: .6, vol: .14 }));
      noise({ dur: .1, vol: .1, from: 1500, to: 4200, attackFrac: .1 });
    },
    miss() { if (!hidden && prefs.sfx) tone(150, { dur: .16, vol: .2, slide: .6, type: 'triangle' }); },
    puff() { if (!hidden && prefs.sfx) { noise({ dur: .3, vol: .3, from: 900, to: 160 }); tone(210, { dur: .3, vol: .3, slide: .4, type: 'sawtooth' }); } },
  },
  // Pickaxe on rock: 1 and 2 crack it, 3 breaks it open; a well-timed hit rings.
  mine(n, good) {
    if (hidden || !prefs.sfx) return;
    noise({ dur: 0.09 + n * 0.03, vol: 0.2, from: 2600, to: 500, attackFrac: 0.05 });
    tone(210 - n * 25, { dur: 0.14, vol: 0.3, slide: 0.5, type: 'triangle' });
    if (good) [84, 91].forEach((m, i) => bell(N(m + n * 2), { t: i * 0.06, dur: 0.5, vol: 0.13 }));
    if (n === 3) noise({ t: 0.08, dur: 0.35, vol: 0.18, from: 900, to: 180, attackFrac: 0.05 });
  },
  collectAll() {
    if (!prefs.sfx) return;
    [79, 83, 86, 91].forEach((m, i) => bell(N(m), { t: i * 0.07, dur: 0.9, vol: 0.14 }));
    brass([N(67), N(71), N(74)], { t: 0.25, dur: 0.9, vol: 0.05, cutoff: 3200 });
    noise({ t: 0.2, dur: 0.8, vol: 0.05, from: 8000, to: 12000, q: 2 });
  },
  plotUnlock() { if (prefs.sfx) { noise({ dur: 0.5, vol: 0.1, from: 200, to: 2000 }); [72, 79, 84].forEach((m, i) => bell(N(m), { t: 0.25 + i * 0.08, dur: 1, vol: 0.15 })); } },
  plant() { if (prefs.sfx) { tone(N(67), { dur: 0.12, vol: 0.18, slide: 0.7 }); noise({ t: 0.02, dur: 0.15, vol: 0.06, from: 900, to: 400 }); tone(N(79), { t: 0.12, dur: 0.25, vol: 0.14, type: 'triangle' }); } },
  mature() { if (prefs.sfx) [84, 88, 91].forEach((m, i) => tone(N(m), { t: i * 0.06, dur: 0.3, vol: 0.09, type: 'triangle' })); },
  pop() { if (prefs.sfx) tone(N(76), { dur: 0.12, vol: 0.14, slide: 1.6, type: 'triangle' }); },
  // Tap on the companion: a short chirp, brighter for rarer pets.
  petTap(level = 0) {
    if (!prefs.sfx || hidden) return;
    const lift = Math.min(6, level);
    [79, 83, 86].forEach((m, i) => tone(N(m + lift), { t: i * 0.06, dur: 0.12, type: 'triangle', vol: 0.11, slide: 1.25 }));
    if (level >= 4) bell(N(91 + lift), { t: 0.2, dur: 0.6, vol: 0.07 });
  },
  // Companion cheers (rare roll, Collect All).
  petCheer() {
    if (!prefs.sfx || hidden) return;
    [81, 86, 90].forEach((m, i) => tone(N(m), { t: i * 0.07, dur: 0.1, type: 'triangle', vol: 0.08, slide: 1.3 }));
  },
  error() { if (prefs.sfx) tone(180, { dur: 0.18, type: 'square', vol: 0.1 }); },
};

// ------------------------------------------------------------------ original background music
// "Kebun Neon" — FRUIT MY garden theme (original, 92 BPM, 16-bar loop).
// D major pentatonic over a lydian-tinted progression; marimba-like plucks, warm pad,
// round bass, shaker and a soft heartbeat kick. Light enough to loop for hours.
const BPM = 92, STEP = 60 / BPM / 4;                     // 16th note
const CHORDS = [                                          // one chord per bar (midi notes)
  [50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 64], [45, 52, 57, 61, 64],
  [50, 57, 62, 66, 71], [47, 54, 59, 62, 69], [43, 50, 55, 59, 66], [45, 52, 57, 59, 64],
  [43, 50, 55, 59, 62], [45, 52, 57, 61, 64], [47, 54, 59, 62, 66], [42, 49, 54, 57, 61],
  [43, 50, 55, 59, 64], [45, 52, 57, 61, 66], [50, 57, 62, 66, 69], [45, 52, 57, 61, 64],
];
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83];  // D pentatonic, two octaves
// melody motif per bar: [step(0-15), scale index, length in steps]; -1 bars use variation
const MOTIF = [
  [[0, 5, 2], [3, 4, 1], [4, 5, 2], [6, 7, 2], [10, 6, 2], [12, 5, 4]],
  [[2, 4, 2], [4, 3, 2], [7, 4, 1], [8, 2, 4], [14, 3, 2]],
  [[0, 2, 2], [3, 3, 1], [4, 4, 2], [6, 5, 2], [8, 7, 4], [12, 6, 2], [14, 5, 2]],
  [[0, 4, 6], [8, 3, 2], [10, 2, 2], [12, 1, 4]],
];
const SPARK = [[6, 9], [14, 8], [10, 9], [3, 7]];         // occasional high "digital dew" blips

const music = {
  playing: false, nextT: 0, step: 0, timer: null,
  sync() {
    const want = prefs.music && !hidden;
    if (want && !this.playing) this.start(); else if (!want && this.playing) this.stop();
  },
  start() {
    const c = ensure(); if (!c) return;
    this.playing = true;
    this.nextT = c.currentTime + 0.1; this.step = 0;
    const g = musicBus.gain; g.cancelScheduledValues(c.currentTime); g.setValueAtTime(g.value, c.currentTime); g.linearRampToValueAtTime(0.5, c.currentTime + 2.5);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.schedule(), 60);
    this.schedule();
  },
  stop() {
    this.playing = false;
    clearInterval(this.timer); this.timer = null;
    if (ctx) { const g = musicBus.gain; g.cancelScheduledValues(ctx.currentTime); g.setValueAtTime(g.value, ctx.currentTime); g.linearRampToValueAtTime(0, ctx.currentTime + 0.6); }
  },
  schedule() {
    if (!ctx || !this.playing) return;
    if (this.nextT < ctx.currentTime - 0.2) this.nextT = ctx.currentTime + 0.05; // resync after a stall
    while (this.nextT < ctx.currentTime + 0.25) { this.play(this.step, this.nextT); this.nextT += STEP; this.step = (this.step + 1) % (16 * 16); }
  },
  play(step, at) {
    const bar = Math.floor(step / 16), s = step % 16, ch = CHORDS[bar % 16], B = musicBus;
    const loop = Math.floor(step / 256);
    // pad: one soft chord per bar
    if (s === 0) for (const m of ch.slice(1)) tone(N(m), { at, dur: STEP * 16 + 0.4, vol: 0.022, attack: 0.6, type: 'triangle', bus: B, detune: (m % 3 - 1) * 6 });
    // bass: syncopated root
    if (s === 0 || s === 6 || s === 10) tone(N(ch[0] - 12), { at, dur: STEP * (s === 0 ? 5 : 3), vol: 0.13, attack: 0.01, bus: B });
    // kick (soft heartbeat) + shaker
    if (s === 0 || s === 8) kick(0, 0.12, at, B);
    if (s % 2 === 0) noise({ at, dur: 0.05, vol: s % 4 === 2 ? 0.03 : 0.015, from: 7000, to: 9000, q: 1.5, type: 'highpass', bus: B, attackFrac: 0.1 });
    // marimba motif (bars 4–15; the first 4 bars are an intro with pad + groove only)
    if (bar >= 4 || loop > 0) {
      const motif = MOTIF[bar % 4];
      for (const [st, idx, len] of motif) if (st === s) {
        const shift = bar >= 12 ? 1 : 0, f = N(SCALE[Math.min(SCALE.length - 1, idx + shift)]);
        const g = tone(f, { at, dur: STEP * len + 0.25, vol: 0.075, attack: 0.004, bus: B });
        tone(f * 4, { at, dur: 0.06, vol: 0.012, attack: 0.002, bus: B });
        if (g) g.connect(delay);
      }
    }
    // digital dew
    const sp = SPARK[bar % 4];
    if (bar % 2 === 1 && s === sp[0]) tone(N(SCALE[sp[1]] + 12), { at, dur: 0.4, vol: 0.02, bus: B });
  },
};

// ------------------------------------------------------------------ settings + lifecycle
export const audio = {
  get music() { return prefs.music; },
  get sfx() { return prefs.sfx; },
  setMusic(on) { prefs.music = on; save(); if (on) ensure(); music.sync(); },
  setSfx(on) { prefs.sfx = on; save(); if(ctx)sfxBus.gain.setTargetAtTime(on ? .34 : 0,ctx.currentTime,.012); },
  /** Browser tab hidden: stop everything (no audio in the background). */
  suspend() { hidden = true; music.sync(); if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
  resume() { hidden = false; if (ctx) ctx.resume().catch(() => {}); music.sync(); },
  get musicPlaying() { return music.playing; },
};
