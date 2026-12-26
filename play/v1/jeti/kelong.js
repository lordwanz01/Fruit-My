// FRUIT MY · Kelong Malam: rules of one song (candat sotong, owner approved 2026-12-26).
// Squid swim to three lamps in time with the music; tap a lamp when one reaches it.
// private.kelong_play() on the server builds the same song from the token and judges the same taps,
// so change both together (supabase/tests/jeti/kelong_cases.mjs compares them).
// Times are whole milliseconds from the start of the song.
export const LEAD=2600,VERSES=[[600,24],[520,28],[450,32]]; // [ms per beat, beats]: slow, lively, fast
export const SONG=LEAD+VERSES.reduce((n,[ms,beats])=>n+ms*beats,0);
export const SQUID=0,GOLD=1,PUFF=2;
export const PERFECT=70,GOOD=150,TOUCH=110; // TOUCH: how close a tap must be to hit a puffer fish
export const LAMP=80;
const ON=[80,88,92],OFF=[8,28,42],PUFFS=[0,24,32],DOUBLE=14;
const seedOf=token=>parseInt(String(token).replace(/-/g,'').slice(0,7),16)%9973+1;
const rnd=(seed,i,m)=>seed*(37*i*i+101*i+17)%9973%m;

/** Everything that swims up during the song, in order: {t, l: lamp 0-2, k: SQUID, GOLD or PUFF}. */
export function chart(token){
 const s=seedOf(token),notes=[];let t0=LEAD,i=0,prev=0,last=-9;
 VERSES.forEach(([ms,beats],v)=>{
  const gold=10+rnd(s,1200+v,10);
  for(let b=0;b<beats;b++)for(let h=0;h<2;h++,i++){
   if(h&&b===beats-1)continue; // a breath before the next verse
   const t=t0+b*ms+h*ms/2,k=6*i,g=!h&&b===gold;
   if(!g&&rnd(s,k,100)>=(h?OFF:ON)[v]){
    if(rnd(s,k+1,100)<PUFFS[v])notes.push({t,l:rnd(s,k+2,3),k:PUFF});
    continue;
   }
   const l=last===i-1?(prev+1+rnd(s,k+3,2))%3:rnd(s,k+3,3); // never the same lamp twice in a row at speed
   prev=l;last=i;notes.push({t,l,k:g?GOLD:SQUID});
   if(v&&!h&&!g&&rnd(s,k+4,100)<DOUBLE)notes.push({t,l:(l+1+rnd(s,k+5,2))%3,k:SQUID});
  }
  t0+=ms*beats;
 });
 return notes;
}
export const RANKS=[['S',90,4],['A',75,3],['B',55,2],['C',30,1]]; // from this percent: this many catches
export const rankOf=pct=>RANKS.find(r=>pct>=r[1])||['D',0,0];
/** One song. tap(t, lamp) and advance(t) must come in order of time. */
export function nightState(token){
 const notes=chart(token),f={notes,lamp:LAMP,combo:0,best:0,score:0,perfect:0,good:0,miss:0,out:false,events:[]};
 let at=0;
 f.max=notes.reduce((n,x)=>n+(x.k===PUFF?0:x.k===GOLD?6:2),0);
 const light=n=>{f.lamp=Math.max(0,Math.min(100,f.lamp+n));if(!f.lamp)f.out=true};
 f.advance=t=>{
  while(!f.out&&at<notes.length&&notes[at].t+(notes[at].k===PUFF?TOUCH:GOOD)<t){
   const n=notes[at++];if(n.done||n.k===PUFF)continue;
   n.done='miss';f.miss++;f.combo=0;light(-7);f.events.push({type:'miss',n});
  }
 };
 f.tap=(t,l)=>{
  f.advance(t);if(f.out)return;
  for(let j=at;j<notes.length&&notes[j].t-t<=GOOD;j++){
   const n=notes[j],d=Math.abs(t-n.t);
   if(n.l!==l||n.done||d>(n.k===PUFF?TOUCH:GOOD))continue;
   if(n.k===PUFF){n.done='puff';f.combo=0;light(-15);f.events.push({type:'puff',n});return}
   const p=d<=PERFECT;n.done=p?'perfect':'good';
   f.score+=(p?2:1)*(n.k===GOLD?3:1);p?f.perfect++:f.good++;
   f.combo++;f.best=Math.max(f.best,f.combo);light(p?3:2);f.events.push({type:n.done,n});return;
  }
  f.combo=0;light(-3);f.events.push({type:'empty',l});
 };
 f.pct=()=>Math.floor(100*f.score/f.max);
 /** Catches: by rank, and at least one when the lamp still burns at the end. */
 f.finish=()=>{f.advance(SONG+1000);return Math.max(f.out?0:1,rankOf(f.pct())[2])};
 return f;
}
/** All the taps of a song at once, as the server does. */
export function judgeNight(token,taps){
 const f=nightState(token);
 for(const x of taps)f.tap(x>>2,x&3);
 return {catches:f.finish(),f};
}
