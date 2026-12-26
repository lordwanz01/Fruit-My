// Random Jeti fights judged by the game's rules (fightState in play/v1/jeti/catalog.js), printed as
// SQL rows for parity_test.sql: the server must give exactly the same result for every fight.
import {randomUUID} from 'node:crypto';
import {fightState,surges,target,judge,bossDamage} from '../../../play/v1/jeti/catalog.js';
const N=+process.argv[2]||700,rows=[];
let catches=0,snaps=0;
for(let c=0;c<N;c++){
  const lvl=c%7,tok=randomUUID(),list=surges(lvl,tok),style=Math.floor(c/35)%5,delay=Math.floor(c/175)%4,gear=Math.floor(c/7)%5;
  // players: 0 careful, 1 sloppy (overshoots), 2 holder (snaps), 3 random taps, 4 quits early
  const f=fightState(lvl,list,gear);let tr='',held=false;
  const stop=style===4?10+Math.floor(Math.random()*120):600;
  while(!f.end&&tr.length<stop){
    const tg=target(lvl,Math.max(1,f.n+1-delay),list);
    if(style===0)held=f.pos<tg&&f.tension<70;
    else if(style===1){if(f.pos<tg-4)held=true;else if(f.pos>tg+4)held=false}
    else if(style===2)held=Math.random()<.9;
    else held=Math.random()<.5;
    tr+=held?'1':'0';f.advance(held);
  }
  const end=judge(lvl,tok,tr,gear),ok=end==='catch';catches+=ok;snaps+=end==='snap';
  rows.push(`('${tok}',${lvl},'${tr}',${ok},${bossDamage(lvl,tok,tr,gear)},${gear})`);
}
console.log(`-- ${N} fights: ${catches} catches, ${snaps} snapped lines`);
console.log('insert into pg_temp.cases(token,lvl,trace,expect,dmg,gear) values\n'+rows.join(',\n')+';');
