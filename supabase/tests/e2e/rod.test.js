// Jeti: left column never overlaps, combo card, fight controls (hold anywhere, smooth float, late frames), rod upgrade;
// pets: more than 200 sold in one go, hatch 5 and 10.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[],bad=[];const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{for(const [k,v] of [['tutorial_off','{"on":true}'],['news_seen','{"off":true}'],['zoom_tip2','{"on":true}'],['push_ask','{"asked":1}']])localStorage.setItem('guest_play_'+k,v)});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400&&/webp|\.js|\.css/.test(r.url()))bad.push(r.url())});
const text=s=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ').trim()).catch(()=>'-');const wait=ms=>p.waitForTimeout(ms);const shot=n=>p.screenshot({path:out+'/rod-'+n+'.png'});
const must=(ok,m)=>{console.log(ok?'ok -':'TEST ERROR',m)};
const home=async()=>{await p.waitForSelector('#loading.done',{timeout:20000,state:'attached'});await wait(2500);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await wait(400)}};
const jetty=async()=>{await p.waitForSelector('#hud .jEnter',{timeout:15000});await p.$eval('#hud .jEnter',e=>e.click());await p.waitForSelector('dialog.jetty #jCast',{timeout:20000});await wait(700)};
const cover=()=>p.evaluate(()=>{const E=[...document.querySelectorAll('.jSide>*,.jWorld main>*,.jWorld header>b,.jWorld header>button,.jWorld footer button,.jWorld footer output')].map(e=>[e.id||e.className,e.getBoundingClientRect()]),r=[];
 for(let i=0;i<E.length;i++)for(let j=i+1;j<E.length;j++){const [a,A]=E[i],[b,B]=E[j];if(Math.min(A.right,B.right)-Math.max(A.left,B.left)>2&&Math.min(A.bottom,B.bottom)-Math.max(A.top,B.top)>2)r.push(a+' x '+b)}return r.join(', ')});
const cast=async()=>{const x=await(await p.$('#jCast')).boundingBox();await p.mouse.move(x.x+x.width/2,x.y+x.height/2);await p.mouse.down();await wait(400);await p.mouse.up();await p.waitForSelector('#jStrike.jNow',{timeout:14000});await p.$eval('#jStrike',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true})));await p.waitForSelector('.jMeter')};
// follows the fish by what is on the screen, with real touches on the lake (not on the button)
const pull=()=>p.evaluate(()=>new Promise(done=>{const w=document.querySelector('.jWorld'),bar=document.querySelector('.jBar'),m=bar.querySelector('b'),z=bar.querySelector('i'),t=document.querySelector('#jPull');let held=false,last=null,jump=0,n=0;
 const mid=e=>{const r=e.getBoundingClientRect();return r.left+r.width/2},W=bar.getBoundingClientRect().width;let at=performance.now();w.setPointerCapture=()=>{};
 const ev=k=>w.querySelector('canvas').dispatchEvent(new PointerEvent(k,{bubbles:true,cancelable:true,pointerId:7,button:0}));
 const tick=()=>{if(!m.isConnected||!t.isConnected){return done({jump:Math.round(jump*1000)/10,n,hint:window.hint})}const now=performance.now(),x=mid(m);if(last!==null)jump=Math.max(jump,Math.abs(x-last)/W/Math.max(16,now-at)*16);last=x;at=now;n++;
  const want=x<mid(z)&&!t.classList.contains('jDanger');if(want!==held){held=want;ev(held?'pointerdown':'pointerup');if(held)window.hint=t.classList.contains('jHeld')}requestAnimationFrame(tick)};tick()}));
const done=async()=>{await p.waitForSelector('.jReveal, dialog.jetty #jCast',{timeout:20000});const won=!!await p.$('.jReveal');for(let i=0;i<4&&await p.$('.jReveal');i++){await wait(1800);if(await p.$('.jGo'))await p.tap('.jGo').catch(()=>{});await wait(500)}return won};
try{
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await home();
const u=(await q('select user_id from public.player_state'))[0].user_id;await q('select private.sea_open()');await q('select private.shop_open()');
await q('insert into private.jetty_player(uid) values ($1) on conflict do nothing',[u]);await q('update private.jetty_player set combo=3,day=private.my_day()');await q('insert into private.jetty_bag select $1,x,1,10,20 from generate_series(0,8) x on conflict do nothing',[u]);
await q("update public.cfg_game set value='{\"min\":600,\"max\":900}' where key='jetty_wait_ms'");
await q("insert into public.player_pets(user_id,pet_id) select $1,'banana-monkey' from generate_series(1,460)",[u]);await q("update public.player_state set equipped_pet=(select min(id) from public.player_pets),coins=500000");
await q("update public.cfg_game set value=value||'{\"open\":true,\"enabled\":true}' where key='boss'");
await p.reload();await home();await jetty();
must(!!await p.$('.jBossBar')&&!!await p.$('.jCombo')&&!!await p.$('#seaGo'),'boss, combo and sea map on the jetty');
for(const [w,h] of [[320,568],[360,640],[390,844],[430,932],[844,390]]){await p.setViewportSize({width:w,height:h});await wait(300);await p.evaluate(()=>{const e=document.querySelector('.jBossBar small');if(e)e.textContent='Tewas! Masih boleh lawan · 4 cubaan'});const r=await cover();must(!r,`jetty ${w}x${h}: nothing overlaps ${r}`);await shot('jetty-'+w)}
await p.setViewportSize({width:390,height:844});await wait(300);
must(/Combo ×3 2 lagi: \+50 coin/.test(await text('.jCombo')),'combo says: '+await text('.jCombo'));
await p.tap('.jCombo');await wait(400);await shot('combo');must(/×5 = \+50.*Baki bonus hari ini: 2000/.test(await text('.helpDlg')),'combo card');await p.tap('.helpDlg [data-ok]');await wait(200);
// a Secret fight with the plain rod, touching the lake
let r,won;
for(let i=0;i<2;i++){await cast();if(!i){await wait(700);await shot('fight')}r=await pull();won=await done();console.log('  try',i,JSON.stringify(r),'won',won,'| level',JSON.stringify((await q('select difficulty,combo,last_reply from private.jetty_player'))[0]).slice(0,160),'|',await text('footer'));if(won)break}
must(won&&r.hint,'caught by holding the lake');must(r.jump<6,'float glides: largest step in 16 ms '+r.jump+'%');
must((await q('select gear from private.jetty_player'))[0].gear===1,'the server used the new rules');
must(/Combo ×4/.test(await text('.jCombo')),'combo goes on: '+await text('.jCombo'));
// a Secret with the plain rod, then one that gets away
const real=(await q("select pg_get_functiondef('public.jetty(text,jsonb)'::regprocedure) d"))[0].d,lvl=n=>q(real.replace('update private.jetty_player set token = gen_random_uuid()',`lvl := ${n}; idx := case when ${n}=6 then 22 else 20 end; update private.jetty_player set token = gen_random_uuid()`));
await lvl(6);won=false;for(let i=0;i<4&&!won;i++){await cast();if(!i){await wait(300);await shot('secret')}r=await pull();won=await done();console.log('  secret try',i,won,'jump',r.jump)}must(won&&(await q('select 1 from private.jetty_bag where item=22')).length===1,'a Secret fish can be caught with the plain rod');
await lvl(5);await cast();await p.waitForSelector('dialog.jetty #jCast',{timeout:20000});await wait(300);must(/Joran lebih kuat ada di Kedai/.test(await text('footer output')),'lost: '+await text('footer output'));await shot('lost');await q(real);
// a call comes in: the page stops drawing for 3 s, the fight waits
await cast();const m0=await p.evaluate(()=>new Promise(ok=>{requestAnimationFrame(()=>{const t=performance.now();while(performance.now()-t<3000);requestAnimationFrame(()=>requestAnimationFrame(()=>ok(document.querySelector('.jPct')?.textContent||'gone')))})}));
must(parseInt(m0)>=25,'after 3 s without drawing the meter is still '+m0);await pull();await done();
// the rod
await p.tap('#jBack');await wait(900);await p.click('[data-panel="shop"]');await p.waitForSelector('#sheet.on #shBox');await p.tap('#shBox [data-tab=up]');await wait(400);await shot('shop');
for(let i=0;i<3;i++){await p.tap('[data-up=joran]');await wait(150);await p.tap('[data-up=joran]');await wait(800)}
await p.$eval('.shUp[data-k=joran]',e=>e.scrollIntoView({block:'center'}));await wait(300);await shot('shop3');must((await q('select up from private.shop_player'))[0].up.joran===3&&!await p.$('[data-up=joran]'),'rod level 3: '+await text('.shUp[data-k=joran] .grow'));
await p.click('#sheetClose');await wait(400);await jetty();await shot('rod3');await cast();await wait(900);await shot('fight3');await pull();await done();must((await q('select gear from private.jetty_player'))[0].gear===4,'the best rod is in the water');
await p.tap('#jBack');await wait(900);
// pets: 459 sold at once (the worn one stays)
const n=async()=>(await q('select count(*)::int n from public.player_pets'))[0].n,coins=async()=>Number((await q('select coins from public.player_state'))[0].coins);
const n0=await n();let c0=await coins();await p.click('[data-panel="pets"]');await p.waitForSelector('[data-egg=mine]');await p.click('[data-egg=mine]');await wait(300);await p.tap('[data-multi]');await wait(200);await p.tap('[data-pmall]');await wait(200);await shot('sell');
await p.tap('#pmSell');await wait(200);await p.tap('#pmSell');for(let i=0;i<40&&await n()>1;i++)await wait(250);await wait(800);must(n0>400&&await n()===1&&await coins()>c0+400000,`sold ${n0-1} pets in one go, +${await coins()-c0}`);await shot('sold');
// hatch 10 and 5
await p.click('[data-egg=nature]');await wait(300);await shot('hatch');c0=await coins();const closeFilm=async()=>{for(let i=0;i<30&&!await p.$('.manyGot');i++){if(await p.$('.fruitCinema'))await p.mouse.click(195,420);await wait(700)}};
await p.tap('[data-hatchn="10"]');await closeFilm();await wait(1200);await shot('hatched');must(await n()===11&&await coins()===c0-50000&&await p.$$eval('.manyGot .petStack',e=>e.length)===10,'10 eggs: 10 pets, 50,000 coins');
must(await p.$eval('[data-again]',e=>e.disabled),'waits for the cooldown: '+await text('[data-again]'));
await p.setViewportSize({width:320,height:568});await wait(300);await shot('hatched-320');must(await p.evaluate(()=>{const s=document.querySelector('#sheetBody');return s.scrollWidth<=s.clientWidth+1}),'10 pets fit 320');await p.setViewportSize({width:390,height:844});
await p.waitForSelector('[data-back]');await p.tap('.hatchBar [data-back]');await p.waitForSelector('[data-hatchn="5"]:not([disabled])',{timeout:9000});await p.tap('[data-hatchn="5"]');await closeFilm();await wait(800);must(await n()===16,'5 eggs: 5 pets');
await p.tap('[data-mine]');await wait(400);must(/Pet saya|My pets/.test(await text('.nestTabs [aria-pressed=true]')),'on to My pets');
}catch(e){console.log('TEST ERROR',e.message.slice(0,300));await shot('error')}
must(!errs.length&&!bad.length,'no page errors, no missing files '+errs+bad);await b.close();await c.end()})();
