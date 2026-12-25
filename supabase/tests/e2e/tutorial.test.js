// The guided tutorial, played only by following the pointing hand (online and local).
const {chromium}=require('playwright');
const {Client}=require('pg');
const out=process.argv[2]||'.',only=process.argv[3]||'';
const log=(...a)=>console.log(...a);
async function q(sql,v){const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const r=await c.query(sql,v);await c.end();return r.rows}
async function play(b,url,name){
 const ctx=await b.newContext({viewport:{width:412,height:870},isMobile:true,hasTouch:true});
 await ctx.route(/supabase\.(co|com)/,r=>r.abort());
 if(process.env.FAULT&&url.includes('online')){
  // weak signal: every action answers late, the 'grow' step gets lost three times
  let grow=0;
  await ctx.route('**/rpc/game_action',async r=>{await new Promise(f=>setTimeout(f,900));await r.continue()});
  await ctx.route('**/rpc/complete_tutorial_step',r=>r.request().postDataJSON().p_step==='grow'&&grow++<3?r.fulfill({status:503,json:{message:'busy'}}):r.continue());
 }
 const p=await ctx.newPage();const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.goto(url);
 if(url.includes('online')){await p.waitForSelector('.ld-account button');await p.click('[data-c="guest"]');}
 await p.waitForSelector('#loading.done',{timeout:20000});
 await p.waitForSelector('#farmerGo');await p.click('#farmerGo');
 await p.waitForSelector('.tutGuide .tutCard');
 log(name,'skip button:',await p.$$eval('.tutGuide button',b=>b.length));
 const card=()=>p.$eval('.tutCard',e=>e.innerText.replace(/\n+/g,' | ')).catch(()=>'(none)');
 // a tap outside the pointed button does nothing
 await p.mouse.click(40,560);await p.waitForTimeout(300);
 log(name,'tap elsewhere blocked:',!await p.evaluate(()=>document.querySelector('#sheet.on')),'| auto off',await p.$eval('#btnAuto',e=>e.getAttribute('aria-pressed')));
 let seen=new Set(),shots=0,last='',firstRoll=null,waitChecked=false,firstCoinWait=false,taps=0;
 for(let i=0;i<400;i++){
  const c=await card();
  if(c!==last){last=c;log(' ',name,'>',c.slice(0,150));
   if(shots<26&&!seen.has(c.slice(0,30))){seen.add(c.slice(0,30));await p.screenshot({path:`${out}/tut-${name}-${String(shots++).padStart(2,'0')}.png`})}}
  if(/Tutorial selesai|Tutorial complete/i.test(c))break;
  // while waiting (fruit growing), ROLL and the dock stay locked
  if(/tumbuh/.test(c)&&!waitChecked){waitChecked=true;
   for(const sel of ['#btnRoll','.medal[data-panel="seeds"]','#btnProfile']){const bx=await (await p.$(sel)).boundingBox();await p.mouse.click(bx.x+bx.width/2,bx.y+bx.height/2);await p.waitForTimeout(250)}
   log(name,'locked while growing:',await p.evaluate(()=>document.body.dataset.roll!=='expanded'&&!document.querySelector('#sheet.on')));}
  if(await p.$('.fruitCinema')){await p.waitForTimeout(2500);await p.mouse.click(206,435);await p.waitForTimeout(600);continue}
  if(/Coin masuk dalam/.test(c))firstCoinWait=true;   // must not happen: the first coin is there as soon as the fruit is ripe
  const skip=await p.$('.tutBtns [data-s]');
  if(skip){await p.waitForTimeout(500);await p.screenshot({path:`${out}/tut-${name}-install.png`});log(name,'first coin made the player wait:',firstCoinWait,'| taps:',taps,'| install card buttons:',await p.$$eval('.tutBtns button',b=>b.map(x=>x.textContent).join(' / ')));await skip.click();continue}
  const ring=await p.$('.tutRing.on:not(.wait)'),hand=await p.$('.tutHand.on');
  if(ring&&hand){
   const bx=await ring.boundingBox();if(!bx){await p.waitForTimeout(300);continue}   // the guide stepped aside meanwhile (a find is playing)
   const x=bx.x+bx.width/2,y=bx.y+bx.height/2;
   taps++;await p.mouse.click(x,y);await p.waitForTimeout(700);
   if(firstRoll===null&&/ROLL/.test(c)&&await p.$('#rpName'))await p.waitForTimeout(1500);
   continue;
  }
  await p.waitForTimeout(800);
 }
 const st=await p.evaluate(()=>window.__g?.state||null).catch(()=>null);
 log(name,'guide removed:',await p.waitForFunction(()=>!document.querySelector('.tutGuide'),null,{timeout:6000}).then(()=>true,()=>false));
 if(firstCoinWait||!(taps>0&&taps<16))throw Error(name+' tutorial: waited for the first coin or too many taps '+taps);
 log(name,'errors:',errors.length?errors:'none');
 return p;
}
(async()=>{
 const b=await chromium.launch();
 if(only!=='local'){
  await q('select private.stall_open()');
  const p=await play(b,'http://127.0.0.1:'+(process.env.PORT||8080)+'/play/?online=1','online');
  const r=await q(`select (select string_agg(step,',' order by c.sort) from public.player_tutorial t join public.cfg_tutorial_steps c using(step) where t.user_id=s.user_id) steps,
     s.coins,(select string_agg(f.rarity||':'||sd.fruit_id,',') from public.player_seeds sd join public.cfg_fruits f on f.id=sd.fruit_id where sd.user_id=s.user_id and sd.fruit_id<>'pisang') rolled,
     (select count(*) from public.player_plots x where x.user_id=s.user_id and x.fruit_id is not null) planted,(select count(*) from public.player_pets x where x.user_id=s.user_id) pets,s.equipped_pet is not null worn
     from public.player_state s order by s.updated_at desc limit 1`);
  log('online server record:',JSON.stringify(r[0]));
  if(r[0].steps!=='plant,grow,collect,roll,eggs,hatch'||!r[0].worn||+r[0].planted!==2)throw Error('tutorial record');
  await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(1500);
  log('online after reload, guide shown:',!!await p.$('.tutGuide'));
 }
 if(only!=='online'){
  const p=await play(b,'http://127.0.0.1:'+(process.env.PORT||8080)+'/play/?local=1','local');
  const s=await p.evaluate(()=>JSON.parse(localStorage.getItem('fruitmy.play.guest.v1')).state);
  log('local seeds after the tutorial:',s.seeds.map(x=>x.rarity+':'+x.fruit+'×'+x.count).join(','),'| rolls',s.rolls,'| pets',s.pals.length,'| coins',s.coins);
 }
 await b.close();
})().catch(e=>{console.log('TEST ERROR',e.message);process.exit(1)});
