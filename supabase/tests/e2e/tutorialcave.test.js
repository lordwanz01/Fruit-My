// The tutorial's rock in Gua Kristal: the guide comes back after every kind of find, also after a film (Mahkota Emas).
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2];
async function q(sql){const c=new Client({database:process.env.TEST_DB});await c.connect();try{return (await c.query(sql)).rows}finally{await c.end()}}
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:412,height:870},isMobile:true,hasTouch:true});await c.route(/supabase\.(co|com)/,r=>r.abort());
const p=await c.newPage();p.on('pageerror',e=>console.log('PE',e.message));await p.goto('http://127.0.0.1:'+process.env.PORT+'/play/?online=1');await p.waitForSelector('.ld-account button');await p.click('[data-c="guest"]');await p.waitForSelector('#farmerGo');await p.click('#farmerGo');await p.waitForSelector('.tutCard');
await q("insert into public.player_tutorial(user_id,step) select s.user_id,c.step from public.player_state s,public.cfg_tutorial_steps c on conflict do nothing");
const tally={};
for(let n=0;n<4;n++){
 await q(`update public.cfg_game set value=jsonb_set(value,'{odds}','${['[0,0,0,0,100000,0,0,0,0,0,0]','[100000,0,0,0,0,0,0,0,0,0,0]','[0,0,0,0,0,0,0,100000,0,0,0]','[0,0,0,0,0,0,100000,0,0,0,0]'][n]}') where key='cave'`);
 await q('delete from private.cave_player');await q('delete from private.rate_limits').catch(()=>{});
 await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(/^guest_play_tutorial\.\d/.test(k)){const v=JSON.parse(localStorage[k]);delete v.end;delete v.cave;v.started=true;localStorage[k]=JSON.stringify(v)}});
 await p.reload();await p.waitForSelector('#loading.done');await p.waitForSelector('.tutHand.on');
 for(let i=0,h=0;i<200;i++){
  const r=await p.evaluate(()=>{const g=document.querySelector('.tutGuide');if(!g||g.hidden)return 'hidden';if(/Hadiah pertama/.test(g.innerText))return 'found';const x=document.querySelector('.tutRing.on:not(.wait)')?.getBoundingClientRect();return x?[x.left+x.width/2,x.top+x.height/2]:'noring'});
  if(r==='found'){console.log(n,'guide back after',await p.evaluate(()=>document.querySelector('.cvStage').innerText.replace(/\n+/g,' / ').match(/(BAHARU|\+1) .*?\//)?.[0]),'| points at the back button',await p.evaluate(()=>{const a=document.querySelector('.tutRing.on').getBoundingClientRect(),b=document.querySelector('#cvBack').getBoundingClientRect();return Math.abs(a.left+a.width/2-b.left-b.width/2)<5}));await p.waitForTimeout(500);await p.screenshot({path:out+'/tutcave-'+n+'.png'});tally.ok=(tally.ok||0)+1;break}
  if(r==='hidden'){if(++h>90){console.log(n,'STUCK',await p.evaluate(()=>{const c=document.querySelector('.cvStage');return c.className+' | '+c.innerText.replace(/\n+/g,' / ').slice(0,200)}),JSON.stringify(await q('select * from private.cave_player')).slice(0,600));await p.screenshot({path:out+'/stuck'+n+'.png'});tally.stuck=(tally.stuck||0)+1;break}await p.waitForTimeout(200);continue}
  h=0;if(Array.isArray(r))await p.mouse.click(...r);await p.waitForTimeout(350)}
}
console.log(JSON.stringify(tally));if(tally.stuck||tally.ok!==4)throw Error('the guide did not come back');await b.close()})().catch(e=>{console.log('TEST ERROR',e.message);process.exit(1)});
