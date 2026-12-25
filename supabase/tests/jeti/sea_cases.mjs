// Random dives judged by the game's rules (diveState in play/v1/jeti/dive.js), printed as SQL rows for sea_parity.sql.
import {randomUUID} from 'node:crypto';
import {diveState,jellyX,fishX,depthAt,MAX_STEPS} from '../../../play/v1/jeti/dive.js';
const N=+process.argv[2]||600,rows=[],sum={snap:0,floor:0,up:0},per=[[0,0,0],[0,0,0],[0,0,0]];
for(let c=0;c<N;c++){
 const tok=randomUUID(),f=diveState(tok),style=c%4;let tr='',dir='0',end='';
 const stop=style===3?20+Math.floor(Math.random()*400):MAX_STEPS;
 while(!end&&tr.length<stop){
  if(style===0||style===1){ // 0 careful player, 1 slow to react
   const look=style?6:14,n=f.n,r=f.rows.find(r=>r.y>f.y-60),fish=f.fish.find((s,i)=>s.y>f.y-60&&!f.got.includes(i+1)&&s.y-f.y<900);
   let aim=fish&&(!r||fish.y<r.y)?fishX(fish,n):500;
   if(r&&(!fish||r.y<fish.y)&&r.y-depthAt(n)<look*40){const j=r.kind===0?jellyX(r,n+4):0;
    if(r.kind===1)aim=Math.max(aim,r.w+90);else if(r.kind===2)aim=Math.min(aim,910-r.w);else if(Math.abs(aim-j)<150)aim=j>500?j-190:j+190}
   dir=aim<f.x-20?'1':aim>f.x+20?'2':'0';
  }else if(Math.random()<.15)dir='012'[Math.floor(Math.random()*3)];
  tr+=dir;end=f.advance(dir);
 }
 sum[end||'up']++;if(style<3){per[style][0]++;per[style][1]+=end==='floor';per[style][2]+=f.got.length}
 rows.push(`('${tok}','${tr}','${end||'up'}',${f.y},'[${f.got.join(', ')}]',${f.x})`);
}
console.log(`-- ${N} dives ${JSON.stringify(sum)}; floor rate and fish per dive: careful ${per[0][1]/per[0][0]} ${per[0][2]/per[0][0]}, slow ${per[1][1]/per[1][0]} ${per[1][2]/per[1][0]}, random ${per[2][1]/per[2][0]} ${per[2][2]/per[2][0]}`);
console.log('insert into pg_temp.dives(token,trace,outcome,depth,fish,x) values\n'+rows.join(',\n')+';');
