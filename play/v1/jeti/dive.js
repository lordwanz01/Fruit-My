// FRUIT MY · Laut Dalam: rules of one dive. private.sea_dive() on the server replays the trace with
// exactly the same integer steps, so change both together (supabase/tests/jeti/sea_cases.mjs compares them).
// Units: x is 0-1000 across the water, depth is in cm. One step is 50 ms.
export const STEP_MS=50,FLOOR=10000,ROWS=22,MAX_STEPS=520;
const seedOf=token=>parseInt(String(token).replace(/-/g,'').slice(0,7),16)%9973+1;
const rnd=(seed,i,m)=>seed*(37*i*i+101*i+17)%9973%m;
const wave=t=>{t%=64;return t<32?t-16:48-t};
export const depthAt=n=>14*n+Math.floor(n*n/50);
/** Obstacles (kind 0 jellyfish, 1 coral from the left, 2 coral from the right) and the three fish shadows. */
export function layout(token){
 const s=seedOf(token),rows=[],fish=[];
 for(let k=0;k<ROWS;k++){
  const t=rnd(s,5*k,10);
  rows.push({y:900+420*k,kind:k<2||t<5?0:t<7?1:t<9?2:0,x:120+rnd(s,5*k+1,761),w:240+rnd(s,5*k+2,201),a:3+Math.min(k,10),p:rnd(s,5*k+3,64)});
 }
 for(let i=0;i<3;i++)fish.push({y:1110+420*(3+7*i+rnd(s,200+i,3)),x:140+rnd(s,210+i,721),p:rnd(s,220+i,64)});
 return {rows,fish};
}
export const jellyX=(r,n)=>Math.max(60,Math.min(940,r.x+r.a*wave(n+r.p)));
export const fishX=(f,n)=>f.x+6*wave(n+f.p);
/** advance('0' straight | '1' left | '2' right) returns 'snap' (three hits), 'floor' (100 m) or ''. */
export function diveState(token){
 const {rows,fish}=layout(token);
 const f={rows,fish,x:500,y:0,n:0,lives:3,safe:0,got:[],end:'',event:''};
 f.advance=c=>{
  if(f.end)return f.end;
  const n=++f.n;f.event='';
  f.x=Math.max(40,Math.min(960,f.x+(c==='1'?-40:c==='2'?40:0)));
  const y=f.y=depthAt(n);
  if(n>f.safe&&y>=690){
   const r=rows[Math.floor((y-690)/420)];
   if(r){
    const hit=r.kind===0?Math.abs(y-r.y)<80&&Math.abs(f.x-jellyX(r,n))<95:Math.abs(y-r.y)<90&&(r.kind===1?f.x<r.w+30:f.x>970-r.w);
    if(hit){f.lives--;f.safe=n+20;f.event='hit';if(!f.lives){f.lost=f.got.pop();return f.end='snap'}}
   }
  }
  fish.forEach((s,i)=>{if(Math.abs(y-s.y)<90&&!f.got.includes(i+1)&&Math.abs(f.x-fishX(s,n))<110){f.got.push(i+1);f.event='fish'}});
  if(y>=FLOOR){f.y=FLOOR;return f.end='floor'}
  return '';
 };
 return f;
}
