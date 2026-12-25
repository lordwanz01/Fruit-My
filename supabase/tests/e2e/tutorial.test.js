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
  // weak signal: every action answers late, the 'grow' step never arrives, the first name is refused
  let grow=0,named=0;
  await ctx.route('**/rpc/game_action',async r=>{const a=r.request().postDataJSON();await new Promise(f=>setTimeout(f,900));
   if(a.p_type==='name'&&!named++)return r.fulfill({json:{error:'That name is already taken.',code:'rejected'}});await r.continue()});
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
 let seen=new Set(),shots=0,last='',firstRoll=null,waitChecked=false,coinChecked=false,tour=0;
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
  // waiting for the first coin: the seconds count down on the card and the plot, and a tap on the plot does nothing
  if(/Coin pertama masuk/.test(c)&&!coinChecked){coinChecked=true;
   const sec=async()=>+(await card()).match(/dalam (\d+)/)?.[1],a=await sec(),tag=await p.$$eval('.terrace .plotBtn b',b=>b.map(x=>x.textContent).find(x=>/^coin/.test(x)));
   const bx=await (await p.$('.tutRing')).boundingBox();await p.mouse.click(bx.x+bx.width/2,bx.y+bx.height/2);await p.waitForTimeout(2100);
   log(name,'first coin countdown:',a>0&&a<=10,'goes down',await sec()<a,'| plot shows',tag.replace(/\d+/,'N'),'| plot stays closed',!await p.evaluate(()=>document.querySelector('#sheet.on')));}
  const next=await p.$('.tutBtns [data-next]');if(next){tour++;await next.click();await p.waitForTimeout(400);continue}
  const skip=await p.$('.tutBtns [data-s]');
  if(skip){await p.waitForTimeout(500);await p.screenshot({path:`${out}/tut-${name}-install.png`});log(name,'tour cards:',tour,'| install card buttons:',await p.$$eval('.tutBtns button',b=>b.map(x=>x.textContent).join(' / ')));await skip.click();continue}
  if(/Tulis nama|Type your farmer name/.test(c)){await p.fill('#farmerName','Tutor'+Math.floor(Math.random()*9e4));await p.waitForTimeout(500);continue}
  if(/Simpan nama|Save name/.test(c)&&await p.$('#rename')){log(name,'suggested name fits:',/^[A-Za-z0-9]{3,16}$/.test(await p.inputValue('#farmerName')));await p.click('#rename');await p.waitForTimeout(900);continue}
  const ring=await p.$('.tutRing.on:not(.wait)'),hand=await p.$('.tutHand.on');
  if(ring&&hand){
   const bx=await ring.boundingBox();if(!bx){await p.waitForTimeout(300);continue}   // the guide stepped aside meanwhile (a find is playing)
   const x=bx.x+bx.width/2,y=bx.y+bx.height/2;
   if(await p.$('dialog.jetty[open] #jPull')){
    await p.evaluate(()=>{let held=false;const key=t=>document.querySelector('#jPull')?.dispatchEvent(new KeyboardEvent(t,{key:' ',bubbles:true}));
     window.__bot=setInterval(()=>{const m=document.querySelector('.jBar b'),z=document.querySelector('.jBar i');
      if(!m||!z){clearInterval(window.__bot);return}
      const want=parseFloat(m.style.left)<parseFloat(z.style.left);
      if(want&&!held){held=true;key('keydown')}else if(!want&&held){held=false;key('keyup')}},40)});
    await p.waitForSelector('.jReveal, dialog.jetty[open] #jCast',{timeout:70000});await p.evaluate(()=>clearInterval(window.__bot));
    log(name,'fight result:',await p.$('.jReveal')?'caught '+(await p.textContent('.jName')).trim():'lost');continue;
   }
   if(await p.$('dialog.jetty[open] #jCast')){await p.mouse.move(x,y);await p.mouse.down();await p.waitForTimeout(500);await p.mouse.up();await p.waitForTimeout(400);continue}
   if(await p.$('dialog.jetty[open] #jStrike.jNow')){await p.$eval('#jStrike',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));await p.waitForTimeout(400);continue}
   await p.mouse.click(x,y);await p.waitForTimeout(700);
   if(firstRoll===null&&/ROLL/.test(c)&&await p.$('#rpName'))await p.waitForTimeout(1500);
   continue;
  }
  await p.waitForTimeout(800);
 }
 const st=await p.evaluate(()=>window.__g?.state||null).catch(()=>null);
 log(name,'guide removed:',await p.waitForFunction(()=>!document.querySelector('.tutGuide'),null,{timeout:6000}).then(()=>true,()=>false));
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
     (select count(*) from public.player_plots x where x.user_id=s.user_id and x.fruit_id is not null) planted,(select count(*) from public.player_pets x where x.user_id=s.user_id) pets,(select sum(qty) from private.jetty_bag j where j.uid=s.user_id) fish
     from public.player_state s order by s.updated_at desc limit 1`);
  log('online server record:',JSON.stringify(r[0]));
  await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(1500);
  log('online after reload, guide shown:',!!await p.$('.tutGuide'));
  if(process.env.FAULT){
   // left the game right after the first fish: the guide must go on, not freeze on the fishing step
   await q("delete from public.player_tutorial where step='fish'");
   await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(/^guest_play_tutorial\.\d/.test(k)){const v=JSON.parse(localStorage[k]);delete v.end;delete v.cave;localStorage[k]=JSON.stringify(v)}});
   await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(3000);
   log('fish caught earlier:',(await p.$eval('.tutCard',e=>e.innerText.replace(/\n+/g,' | ')).catch(()=>'(none)')).slice(0,90),'| pointing at',await p.evaluate(()=>{const a=document.querySelector('.tutRing.on')?.getBoundingClientRect(),b=document.querySelector('#fmCave').getBoundingClientRect();return a&&Math.abs(a.left+a.width/2-b.left-b.width/2)<4?'Gua':'?'}));
  }
 }
 if(only!=='online'){
  const p=await play(b,'http://127.0.0.1:'+(process.env.PORT||8080)+'/play/?local=1','local');
  const s=await p.evaluate(()=>JSON.parse(localStorage.getItem('fruitmy.play.guest.v1')).state);
  log('local seeds after the tutorial:',s.seeds.map(x=>x.rarity+':'+x.fruit+'×'+x.count).join(','),'| rolls',s.rolls,'| pets',s.pals.length,'| coins',s.coins);
 }
 await b.close();
})();
