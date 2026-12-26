const {chromium}=require('playwright');
const out=process.argv[2]||'.',URL0='http://127.0.0.1:'+(process.env.PORT||8080)+'/play/?online=1';
const log=(...a)=>console.log(...a);
async function page(b,name){
 const ctx=await b.newContext({viewport:{width:412,height:870},isMobile:true,hasTouch:true});
 // Safety: a test must never reach a real Supabase project.
 await ctx.route(/supabase\.(co|com)/,r=>{console.error('BLOCKED real Supabase request',r.request().url());return r.abort()});
 // The guided tutorial has its own test (tutorial.test.js); here it stays out of the way.
 await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
 const p=await ctx.newPage();p.errors=[];
 p.on('pageerror',e=>p.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errors.push(m.text())});
 p.on('dialog',d=>d.accept());return p;
}
// After loading, a brand-new garden is asked to choose a farmer once (male here).
// Moves every planted fruit's server timeline into the past (test database only).
const {Client}=require('pg');
async function age(secs){const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();
 await c.query(`update public.player_plots set planted_at=planted_at-make_interval(secs=>$1),mature_at=mature_at-make_interval(secs=>$1),
  collected_at=collected_at-make_interval(secs=>$1),accrual_at=accrual_at-make_interval(secs=>$1) where fruit_id is not null`,[secs]);await c.end()}
const ready=async p=>{await p.waitForSelector('#loading.done',{timeout:20000});
 const go=await p.waitForSelector('#farmerGo',{timeout:1500}).catch(()=>null);
 if(go){console.log('  farmer chooser:',await p.$eval('#sheetBody h2',e=>e.textContent));await go.click();await p.waitForTimeout(400)}
 // The daily login reward opens by itself after ~1.5 s; close it so the test can go on.
 if(await p.waitForSelector('#sheet.on[data-kind="daily"]',{timeout:3500}).catch(()=>null)){await p.click('#sheetClose');await p.waitForTimeout(400)}};
async function q(sql,v){const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const r=await c.query(sql,v);await c.end();return r.rows}
const toast=p=>p.waitForTimeout(500).then(()=>p.textContent('#toast'));
async function openProfile(p){await p.click('#btnProfile');await p.waitForSelector('#acct .btnrow',{timeout:5000})}
(async()=>{
 const b=await chromium.launch();
 // ---- device A: new guest
 const A=await page(b);
 // this browser already finished/hid the LOCAL playtest tutorial: a new online account must still get the farmer choice
 await A.context().addInitScript(()=>{if(!localStorage.getItem('guest_play_tutorial'))localStorage.setItem('guest_play_tutorial','{"done":["plant","grow"],"hidden":true,"farmer":true}')});
 await A.goto(URL0);
 await A.waitForSelector('.ld-account button');await A.screenshot({path:out+'/online-1-choose.png'});
 await A.click('[data-c="guest"]');await ready(A);
 log('A tag:',await A.textContent('#pTag'),'| name:',await A.textContent('#pName'),'| coins:',await A.textContent('#coinVal'));
 log('A tutorial (off in this test):',!await A.$('.tutGuide'));
 // ---- real server gameplay (Phase 2B): plant -> grow -> collect -> roll -> hatch
 await A.click('.plotBtn >> nth=0');await A.waitForSelector('#plotCard .seed');await A.click('#plotCard .seed');
 log('A plant toast:',await toast(A));
 await age(30+105);  // move the server clock: the Pisang has been ripe for 105 s = 10 coins
 await A.click('#btnCollect');await A.waitForTimeout(1200);
 log('A collect:',await A.textContent('#coinVal'),'coins | tutorial:',(await A.$eval('.tutorial',e=>e.innerText).catch(()=>'-')).replace(/\n/g,' '));
 await A.click('#btnRoll');await A.waitForTimeout(400);await A.click('#rpRoll');await A.waitForTimeout(1800);
 log('A roll:',await A.textContent('#rpName'),'|',(await A.textContent('#rpAdded')).trim());
 await A.screenshot({path:out+'/online-2b-roll.png'});
 await A.click('#rpClose');await A.waitForTimeout(400);
 await A.click('[data-panel="pets"]');await A.waitForSelector('[data-hatch]');await A.click('[data-hatch]');await A.waitForTimeout(1500);
 // a rare hatch plays a cinematic that waits for one tap
 for(let i=0;i<3&&await A.$('dialog.fruitCinema[open]');i++){await A.waitForTimeout(3500);await A.mouse.click(200,400);await A.waitForTimeout(500)}
 log('A hatch:',await A.$eval('#sheetBody h2',e=>e.textContent),'|',await A.$eval('#sheetBody .petFocus b',e=>e.textContent).catch(()=>'-'),'| coins',await A.textContent('#coinVal'));
 await A.screenshot({path:out+'/online-2b-hatch.png'});
 await A.click('#sheetClose');await A.waitForTimeout(400);
 // "while you were away" report after an hour away, then Collect All through the server
 await age(600);
 // the game saves 'last seen' on pagehide; this later listener backdates it by an hour
 await A.evaluate(()=>{const old=()=>localStorage.setItem('fruitmy.seen.v1',String(Date.now()-3600e3));addEventListener('pagehide',old);document.addEventListener('visibilitychange',old)});
 await A.reload();await ready(A);
 await A.waitForSelector('#sheetBody .away',{timeout:12000});
 log('A away report:',(await A.$eval('#sheetBody .away',e=>e.innerText)).replace(/\n+/g,' | '));
 await A.waitForTimeout(800);await A.screenshot({path:out+'/online-2b-away.png'});
 await A.click('#awayCollect');await A.waitForTimeout(1800);
 log('A after away Collect All:',await A.textContent('#coinVal'),'coins');
 // plot card: pet bonus and time until the 8 h cap
 await A.click('.plotBtn >> nth=0');await A.waitForSelector('#plotCard .stats');
 log('A plot card:',(await A.$eval('#plotCard .stats',e=>e.innerText)).replace(/\n+/g,' | '));
 await A.click('#sheetClose');await A.waitForTimeout(400);
 // second pet, then sell it (two taps); the equipped first pet cannot be sold
 // (economy v2: the first egg was free, the second costs 5,000; the test database grants them)
 await q("select private.add_coins(user_id, 5000, 'test_grant', null, null, true) from public.player_profiles where public_id=100001");
 await A.reload();await ready(A);
 await A.click('[data-panel="pets"]');await A.waitForSelector('[data-hatch]');await A.click('[data-hatch]');await A.waitForTimeout(1500);
 for(let i=0;i<3&&await A.$('dialog.fruitCinema[open]');i++){await A.waitForTimeout(3500);await A.mouse.click(200,400);await A.waitForTimeout(500)}
 await A.click('#sheetBody [data-back]');await A.waitForTimeout(300);await A.click('#sheetBody [data-egg="mine"]');await A.waitForTimeout(300);
 await A.click('#sheetBody .petStack >> nth=1');await A.waitForSelector('#sheetBody [data-sell]');
 const coinsBeforeSale=await A.textContent('#coinVal');
 await A.click('#sheetBody [data-sell]');log('A sell first tap:',await A.textContent('#sheetBody [data-sell]'));
 await A.screenshot({path:out+'/online-2b-sell-armed.png'});
 await A.click('#sheetBody [data-sell]');log('A pet sold toast:',await toast(A),'| coins',coinsBeforeSale,'->',await A.textContent('#coinVal'));
 log('A pets left:',await A.$$eval('#sheetBody .petStack',e=>e.map(x=>x.innerText.replace(/\n+/g,' ')).join(' / ')).catch(()=>'-'));
 // pet album: the sold pet stays in the album (server record)
 await A.click('#sheetBody .albumLink');await A.waitForSelector('#sheetBody .albumEgg');
 log('A pet album:',await A.$eval('#sheetBody .lead',e=>e.textContent.trim()),'| filled',await A.$$eval('#sheetBody .albumSlot[data-on=true]',e=>e.map(x=>x.querySelector('b').textContent).join(', ')),'| silhouettes',await A.$$eval('#sheetBody .albumSlot[data-on=false]',e=>e.length));
 await A.screenshot({path:out+'/online-2b-album.png'});
 await A.click('#sheetBody [data-back]');await A.waitForTimeout(300);await A.click('#sheetBody [data-egg="mine"]');await A.waitForTimeout(300);
 await A.click('#sheetBody .petStack >> nth=0').catch(()=>{});await A.waitForTimeout(400);
 log('A equipped pet sell button disabled:',await A.$eval('#sheetBody [data-sell]',e=>e.disabled).catch(()=>'no button'));
 // name the equipped pet; it shows on the garden companion and to visitors
 await A.fill('#petNick','Si Comot');await A.click('#sheetBody [data-nick]');log('A pet name toast:',await toast(A));
 await A.click('#sheetClose');await A.waitForTimeout(400);
 await A.click('#pal');await A.waitForTimeout(300);log('A tap pet -> tag:',(await A.$eval('#pal .palTag',e=>e.innerText).catch(()=>'-')).replace(/\n+/g,' '),'| hearts',await A.$$eval('#pal .bond',e=>e.length),'| tier fx',await A.$eval('#pal',e=>e.dataset.tier+' '+e.querySelectorAll('.palFx i').length+' particles'));
 await A.screenshot({path:out+'/online-2b-pet-tap.png'});
 await A.click('#pal .palTag');await A.waitForTimeout(500);log('A tag opens:',await A.$eval('#sheetBody h2',e=>e.textContent.trim()));
 await A.click('#sheetClose');await A.waitForTimeout(400);
 // achievements: worked out by the server; pick an unlocked title (the test raises the real counter first)
 await (async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();
   await c.query("update public.player_state set rolls=10000 where user_id=(select user_id from public.player_profiles where public_id=100001)");await c.end()})();
 await openProfile(A);await A.click('#achBtn');await A.waitForSelector('#sheetBody .achs');
 log('A achievements:',await A.$eval('#sheetBody .achs .lead',e=>e.innerText),'| titles',await A.$$eval('#sheetBody [data-title]',e=>e.map(x=>x.innerText).join(', ')));
 await A.click('#sheetBody [data-title="roll_10k"]');log('A title toast:',await toast(A));
 await A.screenshot({path:out+'/online-2b-achievements.png'});
 await A.click('#sheetClose');await A.waitForTimeout(400);
 // rename + gender saved online
 await A.click('#scrim').catch(()=>{});await A.waitForTimeout(600);
 await openProfile(A);await A.screenshot({path:out+'/online-2-profile-guest.png'});
 await A.fill('#farmerName','Kak Durian');await A.click('#rename');log('A rename toast:',await toast(A));
 await A.click('#farmer');await A.waitForSelector('[data-gender="female"]');await A.click('[data-gender="female"]');await A.waitForTimeout(500);
 await A.click('[data-outfit="blue"]');await A.waitForTimeout(700);
 log('A outfit:',await A.$eval('[data-outfit][aria-pressed=true]',e=>e.innerText.trim()),'| farmer tinted',(await A.$eval('#farmer img',e=>e.src)).startsWith('blob:'));
 await A.screenshot({path:out+'/online-2-outfit.png'});
 await A.reload();await ready(A);
 log('A after reload:',await A.textContent('#pName'),'| gender saved:',await A.evaluate(()=>document.querySelector('#farmer').classList.contains('boy')?'male':'female'));
 // tampering from the console: direct RPC with a forged action
 log('A forged collect (asks for 999999 coins):',JSON.stringify(await A.evaluate(async()=>{
   const k=JSON.parse(localStorage.getItem('fruitmy.online.auth'));
   const call=(fn,body)=>fetch('http://127.0.0.1:'+(location.port==='8080'?54321:+location.port+1000)+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+k.access_token},body:JSON.stringify(body)}).then(r=>r.json());
   const rev=(await call('game_load',{})).revision;
   const r=await fetch('http://127.0.0.1:'+(location.port==='8080'?54321:+location.port+1000)+'/rest/v1/rpc/game_action',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+k.access_token},body:JSON.stringify({p_type:'collect',p_revision:rev,p_args:{plot:0,coins:999999},p_request:crypto.randomUUID()})});
   const j=await r.json();return {code:j.code,error:j.error,coins:j.state?.coins};})));
 // link Google -> same garden
 await openProfile(A);await Promise.all([A.waitForURL(/code=/),A.click('[data-a="link"]')]);await ready(A);
 log('A after link:',await A.textContent('#pTag'),'|',await A.textContent('#pName'));
 await openProfile(A);await A.screenshot({path:out+'/online-3-profile-google.png'});
 log('A account text:',(await A.textContent('#acct')).trim().slice(0,90));
 // ---- device B: sign in with the same Google account -> same garden
 const B=await page(b);await B.goto(URL0);await B.waitForSelector('.ld-account button');
 await B.click('[data-c="google"]');await ready(B);
 log('B (2nd device) :',await B.textContent('#pTag'),'|',await B.textContent('#pName'));
 // ---- device C: another guest tries to link the SAME Google account
 const C=await page(b);await C.goto(URL0);await C.waitForSelector('.ld-account button');await C.click('[data-c="guest"]');await ready(C);
 const cName=await C.textContent('#pName');
 await openProfile(C);await Promise.all([C.waitForURL(/error_code=/),C.click('[data-a="link"]')]);await ready(C);
 log('C link conflict toast:',await toast(C),'| still own garden:',(await C.textContent('#pName'))===cName,await C.textContent('#pTag'));
 // ---- Phase 3: chat, visit, like, friends
 await B.click('#chatToggle');await B.waitForTimeout(800);
 log('B chat placeholder:',await B.getAttribute('#chatInput','placeholder'),'| disabled',await B.$eval('#chatInput',e=>e.disabled));
 await B.fill('#chatInput','Salam semua!');await B.press('#chatInput','Enter');await B.waitForTimeout(1200);
 await B.fill('#chatInput','visit http://evil.example');await B.press('#chatInput','Enter');log('B link toast:',await toast(B));
 {const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();
  await c.query(`insert into public.rare_finds (user_id,kind,fruit_id,mutation,rarity) select user_id,'fruit','tarap','gold','epic' from public.player_profiles where username='Kak Durian'`);
  await c.query(`insert into public.rare_finds (user_id,kind,pet_id,rarity) select user_id,'pet','durian-dragon','legendary' from public.player_profiles where username='Kak Durian'`);
  await c.query(`insert into public.rare_finds (user_id,kind,jetty_item,rarity) select user_id,'jetty',29,'secret' from public.player_profiles where username='Kak Durian'`);await c.end()}
 await C.click('#chatToggle');await C.waitForTimeout(1500);
 log('C announcements:',await C.$$eval('#chatMsgs .announce',e=>e.map(x=>x.innerText.trim())));await C.screenshot({path:out+'/online-3-chat.png'});
 log('C dock labels:',(await C.$$eval('.dock .medal>span',e=>e.map(x=>x.innerText))).join(','));
 await B.click('#btnAuto');await B.waitForTimeout(300);await B.click('#chatInput');await B.setViewportSize({width:412,height:430});await B.waitForTimeout(3500);
 await B.screenshot({path:out+'/online-3-typing.png'});
 log('B typing layout: chat width',await B.$eval('#chat',e=>Math.round(e.getBoundingClientRect().width)),'| dock hidden',await B.$eval('.dock',e=>getComputedStyle(e).display==='none'));
 await B.click('#btnAuto').catch(()=>{});await B.setViewportSize({width:412,height:870});await B.evaluate(()=>document.activeElement.blur());await B.waitForTimeout(300);
 log('C (guest) chat:',(await C.textContent('#chatMsgs')).trim(),'| input disabled',await C.$eval('#chatInput',e=>e.disabled),'|',await C.getAttribute('#chatInput','placeholder'));
 await C.click('#chatToggle');
 await C.click('[data-panel="visit"]');await C.waitForSelector('#socTabs');await C.waitForTimeout(1000);
 log('C online list:',(await C.$$eval('#socBody .soc-player b',e=>e.map(x=>x.textContent))).join(', '));
 await C.screenshot({path:out+'/online-3-visit.png'});
 await C.click('[data-tab="search"]');await C.fill('#socQ','Kak');await C.press('#socQ','Enter');await C.waitForTimeout(800);
 log('C search "Kak":',(await C.$$eval('#socList .soc-player b',e=>e.map(x=>x.textContent))).join(', '));
 await C.click('#socList .soc-player');await C.waitForSelector('.soc-plots');
 log('C visit title:',await C.$eval('#sheetBody i.ttl',e=>e.textContent).catch(()=>'-'),'| badges',await C.$$eval('#sheetBody .chip',e=>e.map(x=>x.textContent).filter(x=>x.includes('★')).join('')));
 log('C visit outfit:',await C.$eval('#sheetBody img.soc-face',e=>e.dataset.dress.split('|')[1]+' '+(e.src.startsWith('blob:')?'tinted':'original')).catch(()=>'-'));
 log('C visit pet line:',await C.$eval('#sheetBody .lead',e=>e.textContent.trim()).catch(()=>'-'));
 log('C visits:',await C.$eval('#sheetBody h2',e=>e.textContent.trim()),'| plots',await C.$$eval('.soc-plot',e=>e.length),'| like btn disabled? (guest)',await C.$eval('#socLike',e=>e.disabled));
 await C.click('#socLike');log('C guest like toast:',await toast(C));
 await C.screenshot({path:out+'/online-3-garden.png'});
 await C.click('#sheetClose');
 // B (Google) finds C by ID, likes and adds friend
 const cId=(await C.evaluate(()=>window.game?.state?.player?.publicId))||null;
 await B.click('#chatToggle');await B.click('[data-panel="visit"]');await B.waitForSelector('#socTabs');
 await B.click('[data-tab="search"]');await B.fill('#socQ',cName.replace(/\D/g,'')||String(cId));await B.press('#socQ','Enter');await B.waitForTimeout(800);
 await B.click('#socList .soc-player');await B.waitForSelector('#socLike');
 await B.click('#socLike');log('B like toast:',await toast(B),'| likes',await B.textContent('#socLikes'));
 await B.click('[data-f="request"]');log('B friend toast:',await toast(B));
 await B.click('#sheetClose');await B.waitForTimeout(300);
 // ---- Jeti Rimba: floating Memancing tile -> loading screen -> lake -> back to the garden
 {await B.waitForSelector('#hud .jEnter',{timeout:8000});
  const tile=await B.$eval('#hud .jEnter',e=>{const r=e.getBoundingClientRect();return {label:e.innerText,w:Math.round(r.width),bottom:Math.round(r.bottom),right:Math.round(innerWidth-r.right)}});
  log('Jeti tile:',JSON.stringify(tile),'| dock tiles',await B.$$eval('.dock .medal',e=>e.length));
  await B.screenshot({path:out+'/online-4-garden-tile.png'});
  const coins0=await B.textContent('#coinVal');
  await B.click('#hud .jEnter',{force:true});
  await B.waitForSelector('dialog.jLoad[open]',{timeout:3000});
  await B.waitForTimeout(250);await B.screenshot({path:out+'/online-4-loading.png'});
  log('Jeti loading:',await B.$eval('dialog.jLoad h1',e=>e.textContent),'| tip',!!(await B.textContent('.jlTip')).trim());
  await B.waitForSelector('dialog.jetty[open] #jCast',{timeout:15000});log('B pet on the jetty:',await B.$eval('.jPal',e=>e.dataset.tier).catch(()=>'none'));
  await B.waitForSelector('dialog.jetty[open] #jCast',{timeout:15000});
  log('Jeti loaded to',await B.$eval('.jlPct',e=>e.textContent).catch(()=>'(closed)'),'| hero',await B.$eval('.jHero',e=>e.getAttribute('src')));
  await B.waitForTimeout(700);await B.screenshot({path:out+'/online-4-jetty.png'});
  await B.click('#jMissions');await B.waitForSelector('.jMission');
  log('Jeti missions:',(await B.$$eval('.jMission b',e=>e.map(x=>x.textContent))).join(' | '));
  await B.click('#jReturn');await B.waitForSelector('dialog.jetty[open] #jCast');
  log('Jeti loader gone:',await B.$('dialog.jLoad')===null);
  await B.waitForTimeout(600);log('Jeti practice hidden for players:',!await B.$('#jPractice'));
  // Cast: pecks (short buzzes) during a 4-9 s wait, then one long buzz until SENTAP stops it.
  await B.evaluate(()=>{window.__vib=[];navigator.vibrate=p=>{window.__vib.push(p);return true}});
  const castJ=async()=>{const bx=await (await B.$('#jCast')).boundingBox();await B.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);
    await B.mouse.down();await B.waitForTimeout(450);await B.mouse.up();};
  const say=()=>B.textContent('.jetty footer output').catch(()=>'');
  // 1. Strike too early: the fish grows wary (the bite comes 2 s later), the cast goes on, no rest.
  const castAt=Date.now();
  await castJ();await B.waitForSelector('#jStrike.jWait');await B.waitForTimeout(900);
  await B.$eval('#jStrike',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));
  await B.waitForTimeout(200);
  log('Jeti early strike:',await say(),'| still waiting',!!await B.$('#jStrike.jWait'));
  // 2. The same cast: pecks, the long buzz, SENTAP stops it.
  await B.waitForSelector('.jBang',{timeout:12000});
  const biteMs=Date.now()-castAt,pecks=await B.evaluate(()=>window.__vib.filter(v=>Array.isArray(v)&&v[0]===22).length);
  log('Jeti bite after',(biteMs/1000).toFixed(1)+'s | pecks',pecks,'| long buzz',await B.evaluate(()=>window.__vib.some(v=>v>=1000)),'| text',await say());
  await B.$eval('#jStrike',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));
  log('Jeti strike stops buzz:',await B.evaluate(()=>window.__vib.includes(0)),'| fight',!!await B.$('.jMeter'),'| strain on TARIK',!!await B.$('#jPull .jStrain'));
  // 3. Hold TARIK without letting go: the line turns red and snaps.
  {const bx=await (await B.$('#jPull')).boundingBox();await B.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);await B.mouse.down();
   await B.waitForTimeout(1300);await B.screenshot({path:out+'/online-4-tension.png'});
   log('Jeti TARIK while holding:',await B.$eval('.jLineTxt',e=>e.textContent).catch(()=>'(gone)'),'| red fill',await B.$eval('.jStrain',e=>e.style.height).catch(()=>'(gone)'));
   await B.waitForSelector('dialog.jetty[open] #jCast',{timeout:6000});await B.mouse.up();}
  log('Jeti after holding:',await say(),'| BALING',await B.$eval('#jCast',e=>e.textContent.trim()));
  await castJ();await B.waitForTimeout(300);log('Jeti cast again at once (no rest):',await say(),'| waiting',!!await B.$('#jStrike.jWait'));
  // 4. A real catch (a simple bot holds TARIK while the float is left of the fish zone).
  //    Every fish already has a tiny best weight, so the catch is a new record.
  const bUid=(await q("select uid from private.jetty_player order by hook_at desc nulls last limit 1"))[0].uid;
  await q("insert into private.jetty_bag(uid,item,qty,best,worth) select $1,i,0,1,0 from generate_series(0,23) i on conflict do nothing",[bUid]);
  await B.click('#jBack');await B.waitForFunction(()=>!document.querySelector('dialog.jetty[open]'),null,{timeout:3000});
  await B.click('#hud .jEnter',{force:true});await B.waitForSelector('dialog.jetty[open] #jCast',{timeout:15000});
  let caught=null;
  for(let attempt=0;attempt<3&&!caught;attempt++){
    await B.waitForFunction(()=>!document.querySelector('#jCast.jCool'),null,{timeout:12000});
    await castJ();await B.waitForSelector('.jBang',{timeout:12000});
    await B.$eval('#jStrike',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));
    await B.evaluate(()=>{let held=false;const key=(t)=>document.querySelector('#jPull')?.dispatchEvent(new KeyboardEvent(t,{key:' ',bubbles:true}));
      window.__bot=setInterval(()=>{const m=document.querySelector('.jBar b'),z=document.querySelector('.jBar i'),tx=document.querySelector('.jLineTxt');
        if(!m||!z){clearInterval(window.__bot);return}
        const want=(e=>e(m)<e(z))(x=>{const r=x.getBoundingClientRect();return r.left+r.width/2})&&!/putus/.test(tx?.textContent||'');
        if(want&&!held){held=true;key('keydown')}else if(!want&&held){held=false;key('keyup')}},40)});
    await B.waitForSelector('.jReveal, dialog.jetty[open] #jCast',{timeout:70000});
    await B.evaluate(()=>clearInterval(window.__bot));
    if(await B.$('.jReveal'))caught=true;else{log('  bot attempt',attempt+1,':',await say());}
  }
  if(caught){
    await B.waitForTimeout(3400);
    log('Jeti catch:',(await B.textContent('.jName')).trim(),'| tag',(await B.$eval('.jTag',e=>e.innerText.split('\n').join(' ')).catch(()=>'(none)')),'| share ready',await B.$eval('.jShare',e=>!e.disabled).catch(()=>false),'| go',await B.textContent('.jGo'));
    await B.screenshot({path:out+'/online-4-record.png'});
    const t0=Date.now(),dl=B.waitForEvent('download',{timeout:8000}).catch(()=>null);await B.click('.jShare');const file=await dl;log('Jeti share took',Date.now()-t0,'ms');
    log('Jeti share card:',file?file.suggestedFilename():'(no download)');
    if(file)await file.saveAs(out+'/online-4-card.jpg');
    await B.click('.jGo');await B.waitForSelector('dialog.jetty[open] #jCast');
    log('Jeti after catch, BALING:',await B.$eval('#jCast',e=>e.textContent.trim()));
  }
  // 5. Aquarium: pick two catches, save, see them in the garden.
  await B.click('#jAqua');await B.waitForSelector('.jAquaGrid [data-a]');
  const picks=await B.$$('.jAquaGrid [data-a]');await picks[0].click();await picks[1].click();
  await B.waitForTimeout(400);await B.screenshot({path:out+'/online-4-aquarium-pick.png'});
  await B.click('#jConfirm');await B.waitForSelector('dialog.jetty[open] #jCast');log('Aquarium saved:',await say());
  await B.click('#jBack');await B.waitForFunction(()=>!document.querySelector('dialog.jetty[open]'),null,{timeout:3000});
  log('Jeti back to garden | coins',coins0,'->',await B.textContent('#coinVal'),'| tile still there',!!await B.$('#hud .jEnter'));
  await B.waitForTimeout(500);log('Garden aquarium tile:',await B.$eval('#hud .jAqua',e=>!e.hidden),'| fish',await B.$$eval('#hud .jAqua .fmFish',e=>e.length));
  await B.screenshot({path:out+'/online-4-garden-aquarium.png'});
  await B.click('#hud .jAqua');await B.waitForSelector('#sheetBody .fmTank.big');await B.waitForTimeout(600);
  log('Aquarium sheet:',(await B.$$eval('#sheetBody .fmTankList b',e=>e.map(x=>x.textContent))).join(', '));
  await B.screenshot({path:out+'/online-4-aquarium-sheet.png'});await B.evaluate(()=>document.querySelector('#scrim')?.click());await B.waitForTimeout(400);
  await C.click('[data-panel="visit"]').catch(()=>{});await C.waitForSelector('#socTabs');await C.click('[data-tab="search"]');await C.fill('#socQ','Kak');await C.press('#socQ','Enter');await C.waitForTimeout(800);
  await C.click('#socList .soc-player');await C.waitForSelector('.soc-plots');await C.waitForSelector('#socAqua .fmTank',{timeout:5000}).catch(()=>{});
  log('C sees B aquarium:',(await C.$$eval('#socAqua .fmTankList b',e=>e.map(x=>x.textContent))).join(', ')||'(none)');
  await C.waitForTimeout(500);await C.screenshot({path:out+'/online-4-visit-aquarium.png'});await C.evaluate(()=>document.querySelector('#scrim')?.click());await C.waitForTimeout(400);
  await B.click('#chatToggle').catch(()=>{});await B.waitForTimeout(1500);
  log('Jeti badges call:',JSON.stringify(await B.evaluate(()=>import('./v1/src/online/backend.js').then(m=>m.jetty('badges',{publicId:'100001'})))));
  log('B jetty announcement:',(await B.$$eval('#chatMsgs .announce',e=>e.map(x=>x.innerText.trim()))).filter(x=>/Leviathan/.test(x)));
  await B.click('#chatToggle').catch(()=>{});}
 // ---- Rankings and the 7-day login reward
 {if(await B.$('#sheet.on'))await B.click('#sheetClose');await B.waitForTimeout(300);
  await B.click('[data-panel="leaderboard"]',{force:true});await B.waitForSelector('#rkTabs');await B.waitForSelector('.rk-row, #rkList .lead:not(:empty)');await B.waitForTimeout(600);
  log('Ranking tabs:',(await B.$$eval('#rkTabs button',e=>e.map(x=>x.textContent))).join(','),'| me:',(await B.textContent('#rkMe')).replace(/\s+/g,' '));
  await B.click('[data-b="rolls"]');await B.waitForTimeout(800);
  log('Ranking rolls:',(await B.$$eval('.rk-row',e=>e.map(x=>x.innerText.replace(/\s+/g,' ')))).join(' | '));
  await B.screenshot({path:out+'/online-5-ranking.png'});
  await B.click('#sheetClose');await B.waitForTimeout(300);
  if(!await B.$('#dlClaim')){await openProfile(B);await B.click('#dailyBtn');}
  await B.waitForSelector('#dlClaim');await B.screenshot({path:out+'/online-5-daily.png'});
  const before=await B.textContent('#coinVal');await B.click('#dlClaim');await B.waitForTimeout(1500);
  log('Daily reward:',await toast(B),'| coins',before,'->',await B.textContent('#coinVal'),'| claimed card',await B.$eval('.dl-day.done',e=>e.innerText.replace(/\s+/g,' ')));
  await B.click('#sheetClose');await B.waitForTimeout(300);}
 // ---- PWA install + owner admin panel, announcements, maintenance
 {const db=async(q,v)=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const r=await c.query(q,v);await c.end();return r.rows};
  const man=await B.evaluate(()=>fetch('./manifest.webmanifest').then(r=>r.json()));
  const icons=await B.evaluate(m=>Promise.all(m.icons.map(i=>new Promise(ok=>{const im=new Image();im.onload=()=>ok(im.naturalWidth);im.onerror=()=>ok(0);im.src=i.src}))),man);
  log('PWA manifest:',man.name,man.start_url,man.display,'| icons',icons.join(','),'| link',await B.getAttribute('link[rel=manifest]','href'));
  await B.click('#btnSettings');await B.waitForSelector('#pwaBtn');log('Settings install row:',(await B.textContent('#pwaBtn')).trim());await B.click('#sheetClose');await B.waitForTimeout(300);
  // C is not the owner: no admin button, and the server refuses admin calls
  await openProfile(C);await C.waitForTimeout(800);log('C admin button:',!!await C.$('#adminBtn'),'| C admin call:',JSON.stringify(await C.evaluate(()=>import('./v1/src/online/backend.js').then(m=>m.social.admin('overview')))));
  await C.click('#sheetClose');
  await db("insert into private.admins(user_id) select id from auth.users where email is not null on conflict do nothing");await B.reload();await ready(B);
  // Owner practice at the Jeti: pick a tier, fight it locally, no reward and no server call.
  await B.click('#hud .jEnter',{force:true});await B.waitForSelector('dialog.jetty[open] #jPractice',{timeout:15000});
  await B.click('#jPractice');await B.waitForSelector('.jPick button');log('Practice tiers:',(await B.$$eval('.jPick button',e=>e.map(x=>x.textContent))).join(','));
  await B.screenshot({path:out+'/online-6-practice.png'});
  log('Practice prizes (Mythic + Secret):',(await B.$$eval('[data-item]',e=>e.length)));
  await B.click('[data-item="28"]');await B.waitForSelector('.jTrain');log('Practice banner:',await B.textContent('.jTrain'));
  const calls0=(await db("select count(*)::int n from private.jetty_player where token is not null"))[0].n;
  {const bx=await (await B.$('#jCast')).boundingBox();await B.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);await B.mouse.down();await B.waitForTimeout(450);await B.mouse.up();}
  await B.waitForSelector('.jBang',{timeout:12000});
  // a surge lasts half a second: the page itself notes it, however slow the screenshots are
  await B.evaluate(()=>{window.__surged=false;const k=()=>{if(document.querySelector('.jMeter .jBar.surge'))window.__surged=true;else requestAnimationFrame(k)};k()});
  await B.$eval('#jStrike',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));
  await B.waitForSelector('.jArrow.left, .jArrow.right',{timeout:6000});await B.waitForTimeout(150);
  log('Practice surge warning:',await B.textContent('.jCaption span'),'| arrow',await B.$eval('.jArrow',e=>e.className));
  await B.screenshot({path:out+'/online-6-practice-surge.png'});
  await B.waitForFunction(()=>window.__surged,null,{timeout:3000});await B.screenshot({path:out+'/online-6-practice-surging.png'});
  await B.waitForSelector('dialog.jetty[open] #jCast',{timeout:12000});await B.waitForTimeout(300);
  log('Practice result:',await B.textContent('.jetty footer output'),'| server casts open',calls0,'->',(await db("select count(*)::int n from private.jetty_player where token is not null"))[0].n);
  // Odds list: prizes never caught are mysteries (no preview); a caught one previews its catch screen.
  await B.click('#jOdds');await B.waitForSelector('[data-id="23"]');
  log('Odds mysteries:',await B.$$eval('.jGroup article.jMyst',e=>e.length),'of 8 | names',await B.$$eval('.jGroup article',e=>e.map(x=>x.querySelector('div').firstChild.textContent).join(',')));
  const myst=await B.$('.jGroup article.jMyst');if(myst){await myst.click();await B.waitForTimeout(300);log('Mystery tap:',await B.textContent('.jNews').catch(()=>'-'),'| reveal',!!await B.$('.jReveal'))}
  await B.click('.jGroup article:not(.jMyst)');await B.waitForSelector('.jReveal');
  await B.waitForTimeout(1600);await B.screenshot({path:out+'/online-6-secret.png'});
  await B.click('.jGo');await B.waitForTimeout(400);await B.click('#jReturn').catch(()=>{});await B.waitForSelector('dialog.jetty[open] #jCast',{timeout:5000});
  await B.click('#jPractice');log('Practice ended:',await B.textContent('.jetty footer output'),'| banner gone',!await B.$('.jTrain'));
  await B.click('#jBack');await B.waitForFunction(()=>!document.querySelector('dialog.jetty[open]'),null,{timeout:3000});
  await openProfile(B);await B.waitForSelector('#adminBtn',{timeout:5000});await B.click('#adminBtn');await B.waitForSelector('.ad-stat');await B.waitForTimeout(400);
  log('Admin overview:',(await B.$$eval('.ad-stat',e=>e.slice(0,4).map(x=>x.innerText.replace(/\s+/g,' ')))).join(' | '));
  await B.screenshot({path:out+'/online-6-admin.png'});
  await B.click('[data-t="players"]');await B.waitForSelector('#adRes .ad-row');log('Admin players:',await B.$$eval('#adRes .ad-row',e=>e.length));
  await B.click('#adRes .ad-row');await B.waitForSelector('.ad-head');await B.waitForTimeout(300);
  log('Admin player:',(await B.textContent('.ad-head')).replace(/\s+/g,' ').trim().slice(0,90),'| tx rows',await B.$$eval('.ad-scroll',e=>e.map(x=>x.children.length).join('/')));
  await B.screenshot({path:out+'/online-6-player.png'});
  await B.click('[data-t="coins"]');await B.waitForSelector('#adTx .ad-row, #adTx .lead:not(:empty)');await B.waitForTimeout(400);log('Admin transactions:',await B.$$eval('#adTx .ad-row',e=>e.length));
  await B.click('[data-t="server"]');await B.waitForSelector('#adSend');
  await B.fill('#adText','Event durian malam ini jam 9!');await B.click('#adSend');log('Announce:',await toast(B));
  await C.reload();await ready(C);await C.waitForSelector('.svn',{timeout:8000});log('C banner:',(await C.textContent('.svn span')));
  await C.screenshot({path:out+'/online-6-notice.png'});
  await C.click('.svn button');await C.waitForTimeout(500);log('C banner closed:',!await C.$('.svn'));
  await B.waitForSelector('#adMaint');await B.fill('#adMsg','Kemas kini 10 minit');await B.click('#adMaint');log('Maintenance on:',await toast(B));
  await C.reload();await C.waitForSelector('.mt',{timeout:10000});log('C maintenance screen:',(await C.textContent('.mt-card')).replace(/\s+/g,' ').trim(),'| owner button',!!await C.$('.mt-owner'));
  await C.screenshot({path:out+'/online-6-maintenance.png'});
  await B.reload();await ready(B);log('B (owner) still plays during maintenance:',!await B.$('.mt'),await B.textContent('#pName'));
  await openProfile(B);await B.waitForSelector('#adminBtn');await B.click('#adminBtn');await B.click('[data-t="server"]');await B.waitForSelector('#adMaint');
  await B.click('#adMaint');log('Maintenance off:',await toast(B));
  await C.waitForSelector('#loading.done',{timeout:30000});await C.waitForTimeout(500);log('C back in the game after maintenance:',!await C.$('.mt'));
  // owner clears the global chat: C's open game empties at its next poll
  await C.waitForFunction(()=>document.querySelectorAll('#chatMsgs .msg').length>0,null,{timeout:30000}).catch(()=>{});
  log('C chat lines before clear:',await C.$$eval('#chatMsgs .msg',e=>e.length));
  log('B admin chat info:',(await B.$eval('#adChat',e=>e.closest('.ad, .raw, div').innerText.match(/Sekarang dipaparkan:[^\n]*/)?.[0]||'-')));
  await B.click('#adChat');log('B clear chat:',await toast(B));
  await C.waitForFunction(()=>document.querySelectorAll('#chatMsgs .msg').length===0,null,{timeout:30000});
  log('C chat after clear:',await C.$$eval('#chatMsgs .msg',e=>e.length),'lines | ticker',JSON.stringify(await C.textContent('#chatLast')));
  // ---- connection lost during a roll: the roll waits, then is sent once
  {const rolls=()=>C.evaluate(()=>import('./v1/src/online/backend.js').then(m=>m.api({type:'load'})).then(d=>d.state.rolls));
   const r0=await rolls();
   await C.click('#btnRoll');await C.waitForTimeout(500);
   await C.context().setOffline(true);await C.click('#rpRoll');await C.waitForTimeout(1500);
   log('C offline pill:',await C.$eval('.nl',e=>e.className+' | '+e.textContent).catch(()=>'none'));
   await C.screenshot({path:out+'/online-7-offline.png'});
   await C.waitForTimeout(2000);await C.context().setOffline(false);await C.waitForTimeout(2500);
   log('C after reconnect:',await C.$eval('.nl',e=>e.className+' | '+e.textContent).catch(()=>'none'),'| rolls',r0,'->',await rolls(),'| toast',await C.textContent('#toast'));
   await C.click('#rpClose').catch(()=>{});await C.waitForTimeout(400);}
  // ---- a script error in C's browser reaches the owner's Ralat tab
  await C.evaluate(()=>setTimeout(()=>{throw new Error('E2E test error from device C')},0));await C.waitForTimeout(1500);
  await B.click('[data-t="errors"]');await B.waitForSelector('#adBody .ad-rep, #adBody .lead');await B.waitForTimeout(300);
  log('Admin errors:',(await B.$$eval('#adBody .ad-rep p',e=>e.map(x=>x.textContent.trim()))).join(' | '));
  await B.screenshot({path:out+'/online-7-errors.png'});
  // ---- backups: list, take one now, download, restore a player
  await B.click('[data-t="backup"]');await B.waitForSelector('#adBkNow');
  log('Backups:',await B.$$eval('#adBody .ad-row',e=>e.length),'|',(await B.$$eval('#adBody .ad-stat',e=>e.map(x=>x.innerText.replace(/\s+/g,' ')))).join(' | '));
  await B.click('#adBkNow');await B.waitForTimeout(1200);log('Backup now:',await toast(B),'| rows',await B.$$eval('#adBody .ad-row',e=>e.length));
  await B.screenshot({path:out+'/online-8-backup.png'});
  const [dl]=await Promise.all([B.waitForEvent('download'),B.click('[data-dl]')]);
  const file=out+'/backup-download.json';await dl.saveAs(file);const j=JSON.parse(require('fs').readFileSync(file,'utf8'));
  log('Backup download:',dl.suggestedFilename(),'| players',j.players.length,'| has seeds',!!j.players[0].data.seeds);
  await B.click('[data-t="players"]');await B.waitForSelector('#adRes .ad-row');await B.click('#adRes .ad-row');await B.waitForSelector('#adRestore');
  await B.click('#adRestore');await B.waitForSelector('#adBody [data-b]');log('Restore choices:',await B.$$eval('#adBody [data-b]',e=>e.length));
  await B.click('#adBody [data-b]');await B.waitForSelector('.ad-head');log('Restore:',await toast(B));
  await B.click('[data-t="log"]');await B.waitForSelector('#adBody .ad-row');log('Admin log:',(await B.$$eval('#adBody .ad-row span',e=>e.map(x=>x.textContent.trim()))).slice(0,4).join(' | '));
  await B.click('#sheetClose');await B.waitForTimeout(300);}
 // logout -> back to the account choice
 await openProfile(B);await B.click('[data-a="out"]');await B.waitForSelector('.ld-account button');log('B logout -> choose screen shown');
 // expected on C: the maintenance refusal (403) and the deliberate test error
 C.errors=C.errors.filter(e=>!/E2E test error|status of 403|ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/.test(e));
 for(const [n,p] of [['A',A],['B',B],['C',C]])log(n,'errors:',p.errors.length?p.errors:'none');
 await b.close();
})().catch(e=>{console.error('TEST CRASH',e);process.exit(1)});
