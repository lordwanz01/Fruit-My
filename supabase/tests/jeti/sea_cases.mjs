// Random dives judged by the game's rules (diveState in play/v1/jeti/dive.js), printed as SQL rows for sea_parity.sql.
import {randomUUID} from 'node:crypto';
import {diveState,jellyX,twinX,sharkX,fishX,pearlX,MAX_STEPS,JELLY,TWIN,LEFT,RIGHT,GATE} from '../../../play/v1/jeti/dive.js';
const N=+process.argv[2]||600,rows=[],sum={snap:0,floor:0,up:0},per=[0,1,2,3].map(()=>({n:0,floor:0,fish:0,pearls:0,depth:0,steps:0}));
for(let c=0;c<N;c++){
 const tok=randomUUID(),f=diveState(tok),style=c%5,late=[];let off=0,tr='',dir='0',end='',aim=500;
 const stop=style===4?20+Math.floor(Math.random()*600):MAX_STEPS;
 while(!end&&tr.length<stop){
  if(style<3){ // 0 quick player, 1 slower one (looks less far ahead, decides less often), 2 like a person: 0.25 s late and not exact
   if(f.n%(style?5:2)===0){
    const v=26+f.y/1000,r=f.rows.find(r=>r.y>f.y-70),k=Math.floor((f.y-1400)/540),g=f.y>=1400&&f.gaps[k],eta=r?Math.max(0,(r.y-f.y)/v):99;
    const goal=g&&!f.taken.has(k*5+4)?g.type==='fish'?fishX(g,f.n+3):g.type==='pearl'?pearlX(g,3):g.x:500;
    aim=goal;
    if(r&&eta<[13,9,22][style]){
     const m=f.n+Math.round(eta),bad=x=>r.kind===JELLY?Math.abs(x-jellyX(r,m))<150:r.kind===TWIN?Math.min(Math.abs(x-jellyX(r,m)),Math.abs(x-twinX(r,m)))<140:r.kind===LEFT?x<r.w+70:r.kind===RIGHT?x>930-r.w:r.kind===GATE?Math.abs(x-r.g)>r.h-60:Math.abs(x-r.x)<210;
     let best=null;for(let x=40;x<=960;x+=20)if(!bad(x)){const q=Math.abs(x-f.x)+Math.abs(x-goal)*.3;if(best===null||q<best[0])best=[q,x]}
     if(best)aim=best[1];
    }
    if(style===2&&f.n%6===0)off=(Math.random()-.5)*110;
   }
   late.push(aim+off);const go=late[Math.max(0,late.length-(style===2?5:1))];
   dir=go<f.x-26?'1':go>f.x+26?'2':'0';
  }else if(Math.random()<.15)dir='012'[Math.floor(Math.random()*3)];
  tr+=dir;end=f.advance(dir);
 }
 sum[end||'up']++;if(style<4){const p=per[style];p.n++;p.floor+=end==='floor';p.fish+=f.fish.length;p.pearls+=f.pearls;p.depth+=f.y/100;p.steps+=f.n}
 rows.push(`('${tok}','${tr}','${end||'up'}',${f.y},'[${f.fish.join(', ')}]',${f.x},${f.pearls},${f.near})`);
}
const show=p=>`floor ${(p.floor/p.n).toFixed(2)} fish ${(p.fish/p.n).toFixed(1)} pearls ${(p.pearls/p.n).toFixed(0)} depth ${(p.depth/p.n).toFixed(0)} m ${(p.steps/p.n/20).toFixed(0)} s`;
console.log(`-- ${N} dives ${JSON.stringify(sum)} | quick: ${show(per[0])} | slower: ${show(per[1])} | person: ${show(per[2])} | random: ${show(per[3])}`);
console.log('insert into pg_temp.dives(token,trace,outcome,depth,fish,x,pearls,near) values\n'+rows.join(',\n')+';');
