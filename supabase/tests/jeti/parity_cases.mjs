// Random Jeti fights judged by the game's rules (play/v1/jeti/catalog.js), printed as SQL rows
// for parity_test.sql: the server must give exactly the same result for every fight.
import {randomUUID} from 'node:crypto';
import {step,need,surges,target,inside,tense,surging,SNAP,ticks} from '../../../play/v1/jeti/catalog.js';
const N=+process.argv[2]||700,rows=[];
let catches=0,snaps=0;
for(let c=0;c<N;c++){
  const lvl=c%7,tok=randomUUID(),list=surges(lvl,tok),style=Math.floor(c/7)%4,delay=Math.floor(c/28)%4;
  // players: 0 careful, 1 sloppy (overshoots), 2 holder (snaps), 3 random taps
  let pos=50,ten=0,good=0,tr='',held=false,snapped=false;
  for(let i=1;i<=ticks(lvl,list)&&good<need(lvl);i++){
    const tg=target(lvl,Math.max(1,i-delay),list);
    if(style===0)held=pos<tg&&ten<70;
    else if(style===1){if(pos<tg-4)held=true;else if(pos>tg+4)held=false}
    else if(style===2)held=pos<tg+12;
    else held=Math.random()<.5;
    tr+=held?'1':'0';pos=step(pos,held,lvl);
    ten=tense(ten,held,lvl,!!surging(list,i));
    if(ten>=SNAP){snapped=true;break}
    if(inside(pos,lvl,i,list))good++;
  }
  if(tr.length<26)tr=tr.padEnd(26,'0');  // the server needs 26 steps; a snap stays a snap
  // judge the padded trace again exactly as the game would
  pos=50;ten=0;good=0;snapped=false;
  for(let i=1;i<=tr.length;i++){const h=tr[i-1]==='1';pos=step(pos,h,lvl);ten=tense(ten,h,lvl,!!surging(list,i));
    if(ten>=SNAP){snapped=true;break}if(inside(pos,lvl,i,list))good++}
  const ok=!snapped&&good>=need(lvl);catches+=ok;snaps+=snapped;
  rows.push(`('${tok}',${lvl},'${tr}',${ok})`);
}
console.log(`-- ${N} fights: ${catches} catches, ${snaps} snapped lines`);
console.log('insert into pg_temp.cases(token,lvl,trace,expect) values\n'+rows.join(',\n')+';');
