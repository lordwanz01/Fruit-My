// Random songs judged by the game's rules (play/v1/jeti/kelong.js), printed as SQL rows for kelong_parity.sql.
import {randomUUID} from 'node:crypto';
import {chart,judgeNight,rankOf,PUFF,SONG} from '../../../play/v1/jeti/kelong.js';
const N=+process.argv[2]||400,rows=[],per={};
const gauss=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(6.283*Math.random());
// [spread of the timing in ms, misses, taps a puffer fish, wrong taps]
const WHO={expert:[28,.01,0,0],person:[55,.05,.03,2],beginner:[85,.15,.1,5],mash:null,idle:[0,1,0,0]};
for(let c=0;c<N;c++){
 const name=Object.keys(WHO)[c%5],w=WHO[name],tok=randomUUID(),notes=chart(tok);let taps=[];
 if(w){for(const n of notes)if(Math.random()>=(n.k===PUFF?1-w[2]:w[1]))taps.push(Math.max(0,Math.round(n.t+gauss()*w[0]))*4+n.l);
  for(let i=0;i<w[3];i++)taps.push(Math.floor(2600+Math.random()*(SONG-2600))*4+Math.floor(Math.random()*3))}
 else for(let t=2400;t<2400+130*133;t+=130)for(let l=0;l<3;l++)taps.push(t*4+l);
 taps.sort((a,b)=>a-b);taps=taps.slice(0,400);
 const {catches,f}=judgeNight(tok,taps),p=per[name]??={n:0,pct:0,out:0,got:0,notes:0,S:0};
 p.n++;p.pct+=f.pct();p.out+=f.out;p.got+=catches;p.notes+=notes.length;p.S+=rankOf(f.pct())[0]==='S';
 rows.push(`('${tok}','[${taps}]',${f.pct()},${f.perfect},${f.good},${f.miss},${f.best},${f.out},${catches})`);
}
console.log('-- '+N+' songs of '+SONG+' ms | '+Object.entries(per).map(([k,p])=>`${k}: ${(p.pct/p.n).toFixed(0)}% catches ${(p.got/p.n).toFixed(1)} S ${(p.S/p.n).toFixed(2)} lamp out ${(p.out/p.n).toFixed(2)} notes ${(p.notes/p.n).toFixed(0)}`).join(' | '));
console.log('insert into pg_temp.songs(token,taps,pct,perfect,good,miss,combo,lamp_out,catches) values\n'+rows.join(',\n')+';');
