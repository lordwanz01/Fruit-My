// FRUIT MY · Laut Dalam: rules of one dive (second version, after the owner found the first too easy).
// private.sea_dive() on the server replays the trace with exactly the same integer steps, so change both
// together (supabase/tests/jeti/sea_cases.mjs compares them).
// Units: x is 0-1000 across the water, depth is in cm (300 m in all). One step is 50 ms.
export const STEP_MS=50,FLOOR=30000,ROWS=52,MAX_STEPS=800,ZONES=[10000,20000];
export const JELLY=0,LEFT=1,RIGHT=2,GATE=3,TWIN=4,SHARK=5;
export const SHIELD=0,MAGNET=1,TURBO=2;
const seedOf=token=>parseInt(String(token).replace(/-/g,'').slice(0,7),16)%9973+1;
const rnd=(seed,i,m)=>seed*(37*i*i+101*i+17)%9973%m;
const wave=t=>{t%=64;return t<32?t-16:48-t};
const clamp=x=>Math.max(60,Math.min(940,x));
// Ten chances per zone: calm water, sharks and currents, then the dark.
const KINDS=[[0,0,0,0,1,1,2,2,3,3],[0,4,4,1,2,3,3,3,5,5],[4,4,4,3,3,3,3,5,5,5]];
export const zoneOf=y=>y<ZONES[0]?0:y<ZONES[1]?1:2;
export function layout(token){
 const s=seedOf(token),rows=[],gaps=[],flows=[];
 for(let k=0;k<ROWS;k++){
  const y=1400+540*k,z=zoneOf(y);
  rows.push({y,kind:k<2?JELLY:KINDS[z][rnd(s,7*k,10)],x:120+rnd(s,7*k+1,761),w:[260,300,330][z]+rnd(s,7*k+2,181),a:[5,7,9][z],p:rnd(s,7*k+3,64),
   g:240+rnd(s,7*k+4,521),h:[215,195,180][z],d:rnd(s,7*k+5,2)?1:-1});
  // what lies between this row and the next: a trail of five pearls, or nothing
  gaps.push(rnd(s,500+3*k,10)<5?{type:'pearl',x:200+rnd(s,501+3*k,601),dx:[-45,0,45][rnd(s,502+3*k,3)]}:null);
 }
 [4,12,20,29,39].forEach((g,i)=>{gaps[g+rnd(s,400+i,3)]={type:'fish',i:i+1,x:200+rnd(s,410+i,601),p:rnd(s,415+i,64)}});
 [8,24,35].forEach((g,i)=>{gaps[g+rnd(s,420+i,3)]={type:'power',i:i+1,power:rnd(s,425+i,3),x:180+rnd(s,430+i,641)}});
 for(let i=0;i<3;i++)flows.push({y:10500+3200*i+rnd(s,440+i,1200),push:rnd(s,445+i,2)?17:-17});
 return {rows,gaps,flows};
}
export const FLOW=1300;
export const midY=k=>1400+540*k+270;
export const pearlY=(k,j)=>1400+540*k+85+92*j;
export const pearlX=(g,j)=>clamp(g.x+g.dx*(j-2));
export const jellyX=(r,n)=>clamp(r.x+r.a*wave(n+r.p));
export const twinX=(r,n)=>1000-jellyX(r,n);
/** A shark's place depends on how far the hook still has to fall: it is at r.x when the hook gets there. */
export const sharkX=(r,y)=>r.x+r.d*Math.trunc((y-r.y)*3/5);
export const fishX=(g,n)=>clamp(g.x+11*wave(n+g.p));
/** Free space between the hook and a row's obstacle; below 0 it is a hit. */
function room(r,x,y,n){
 switch(r.kind){
  case JELLY:return Math.abs(x-jellyX(r,n))-85;
  case TWIN:return Math.min(Math.abs(x-jellyX(r,n)),Math.abs(x-twinX(r,n)))-85;
  case LEFT:return x-r.w-30;
  case RIGHT:return 970-r.w-x;
  case GATE:return r.h-30-Math.abs(x-r.g);
  default:return Math.abs(x-sharkX(r,y))-130;
 }
}
const TALL=[70,75,75,75,70,60];
/** advance('0' straight | '1' left | '2' right) returns 'snap' (three hits), 'floor' (300 m) or ''. */
export function diveState(token){
 const l=layout(token),taken=new Set();
 const f={...l,x:500,y:0,n:0,lives:3,safe:0,fish:[],pearls:0,near:0,shield:0,magnet:0,boost:0,end:'',events:[],flow:0,lostFish:0,taken};
 let pass=0;
 f.advance=c=>{
  if(f.end)return f.end;
  const n=++f.n;f.events=[];
  f.y+=26+Math.floor(f.y/1000)+(f.boost>0?40:0);
  const y=f.y;
  f.flow=0;for(const w of f.flows)if(y>=w.y&&y<w.y+FLOW)f.flow=w.push;
  f.x=Math.max(40,Math.min(960,f.x+(c==='1'?-52:c==='2'?52:0)+f.flow));
  const x=f.x,free=n>f.safe&&f.boost===0;
  if(f.boost>0)f.boost--;
  if(f.magnet>0)f.magnet--;
  if(y>=1130){
   const r=f.rows[Math.floor((y-1130)/540)];
   if(r&&free&&Math.abs(y-r.y)<TALL[r.kind]&&room(r,x,y,n)<0){
    if(f.shield){f.shield=0;f.safe=n+14;f.events.push('block')}
    else{
     f.lives--;f.safe=n+24;f.events.push('hit');
     if(!f.lives){f.lostFish=f.fish.length>>1;f.fish.length-=f.lostFish;f.pearls>>=1;return f.end='snap'}
    }
   }
  }
  const p=f.rows[pass];
  if(p&&y>=p.y){pass++;if(n>f.safe&&free&&room(p,x,y,n)>=0&&room(p,x,y,n)<45){f.near++;f.pearls+=2;f.events.push('near')}}
  if(y>=1400){
   const k=Math.floor((y-1400)/540),g=f.gaps[k];
   if(g?.type==='pearl'){for(let j=0;j<5;j++)if(!taken.has(k*5+j)&&Math.abs(y-pearlY(k,j))<=50&&Math.abs(x-pearlX(g,j))<(f.magnet>0?340:72)){taken.add(k*5+j);f.pearls++;f.events.push('pearl')}}
   else if(g&&!taken.has(k*5)&&Math.abs(y-midY(k))<80){
    if(g.type==='fish'&&Math.abs(x-fishX(g,n))<120){taken.add(k*5);f.fish.push(g.i);f.events.push('fish')}
    if(g.type==='power'&&Math.abs(x-g.x)<95){taken.add(k*5);f.events.push('power');f.power=g.power;if(g.power===SHIELD)f.shield=1;else if(g.power===MAGNET)f.magnet=120;else f.boost=26}
   }
  }
  if(y>=FLOOR){f.y=FLOOR;return f.end='floor'}
  return '';
 };
 return f;
}
