// Easier start: the goal card, the "?" cards, the mutation card and the guides on the first visit to
// Mancing, Gua and Gerai. Uses real taps, so a card that is covered or takes no taps fails here.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2];
async function q(sql){const c=new Client({database:process.env.TEST_DB});await c.connect();try{return (await c.query(sql)).rows}finally{await c.end()}}
const must=(ok,m)=>{console.log(ok?'ok -':'FAILED CHECK -',m);if(!ok)throw Error(m)};
(async()=>{await q('select private.stall_open()');const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:760},isMobile:true,hasTouch:true});await c.route(/supabase\.(co|com)/,r=>r.abort());
const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
await p.goto('http://127.0.0.1:'+process.env.PORT+'/play/?online=1');await p.waitForSelector('.ld-account button');await p.click('[data-c="guest"]');await p.waitForSelector('#farmerGo');await p.click('#farmerGo');await p.waitForSelector('.tutCard');
must(await p.$eval('.goalCard',e=>e.hidden),'no goal card during the tutorial');
await q("insert into public.player_tutorial(user_id,step) select s.user_id,c.step from public.player_state s,public.cfg_tutorial_steps c where c.sort<=6 on conflict do nothing");
await q("insert into public.player_seeds(user_id,fruit_id,mutation,count) select user_id,'betik','normal',3 from public.player_state");
await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(/^guest_play_tutorial\.\d/.test(k)){const v=JSON.parse(localStorage[k]);v.end=true;localStorage[k]=JSON.stringify(v)}localStorage.guest_play_news_seen='{"off":true}'});
await p.reload();await p.waitForSelector('#loading.done');
const tapAt=async s=>{const b=await (await p.$(s)).boundingBox();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)};   // tiles that bob are never 'stable'
const quiet=async()=>{if(await p.$('#sheet.on')){await p.tap('#sheetClose');await p.waitForTimeout(400)}};
await p.waitForTimeout(2500);await quiet();
must(await p.isVisible('.gPlantAll')&&!await p.isVisible('.goalCard'),'empty plots: Plant all shows, the goal card waits');
await p.click('.gPlantAll',{force:true});await p.waitForSelector('.goalCard',{state:'visible'});await p.waitForTimeout(1500);await quiet();
const goal=()=>p.$eval('.goalCard',e=>e.innerText.replace(/\n+/g,' | '));
must(/Roll 5 kali.*0\/5/.test(await goal()),'first goal: '+await goal());await p.screenshot({path:out+'/goal-1.png'});
await p.tap('.goalCard');await p.waitForSelector('.goalPoint .tutHand');
must(await p.evaluate(()=>{const a=document.querySelector('.goalPoint .tutRing').getBoundingClientRect(),b=document.querySelector('#btnRoll').getBoundingClientRect();return Math.abs(a.left+a.width/2-b.left-b.width/2)<3}),'a tap points at ROLL');await p.screenshot({path:out+'/goal-hand.png'});
// a mutated seed is explained once
await q("update public.cfg_mutations set odds=case mutation when 'gold' then 100 else 0 end").catch(e=>console.log('odds',e.message));
await p.tap('#btnRoll');await p.waitForSelector('#rollPanel[data-state="expanded"]');await p.waitForTimeout(400);if(!await p.$('.mutCard')){await p.tap('#rpRoll')}
await p.waitForSelector('.mutCard',{timeout:15000});await p.waitForTimeout(400);await p.screenshot({path:out+'/help-mutation.png'});
must(/Gold/.test(await p.innerText('.mutCard')),'mutation card: '+(await p.innerText('.mutCard')).replace(/\n+/g,' ').slice(0,170));
await p.tap('.helpDlg [data-ok]');must(/Mutasi Gold!.*1\.5/.test(await p.innerText('#rpAdded')),'roll line: '+await p.innerText('#rpAdded'));await p.screenshot({path:out+'/roll-mutation.png'});
await p.waitForTimeout(3200);await p.tap('#rpRoll');await p.waitForTimeout(3000);must(!await p.$('.helpDlg[open]'),'mutation card only once');
await p.tap('#rollPanel .helpQ');await p.waitForSelector('.helpDlg[open]');await p.waitForTimeout(300);await p.screenshot({path:out+'/help-roll.png'});await p.tap('.helpDlg [data-ok]');await p.tap('#rpClose');await p.waitForTimeout(400);
// "?" in every panel, three sentences each
for(const k of ['seeds','pets','index','visit','leaderboard','shop']){await p.tap(`.medal[data-panel="${k}"]`);await p.waitForSelector('#sheetHelp',{state:'visible'});await p.waitForTimeout(500);if(k==='seeds'||k==='shop')await p.screenshot({path:`${out}/help-btn-${k}.png`});
 await p.tap('#sheetHelp');await p.waitForSelector('.helpDlg[open]');await p.waitForTimeout(250);await p.screenshot({path:`${out}/help-${k}.png`});
 const r=await p.evaluate(()=>[document.querySelectorAll('.helpRow').length,[...document.querySelectorAll('.helpPic')].every(x=>x.querySelector('img,svg')&&(!x.querySelector('img')||x.querySelector('img').naturalWidth>0)),document.querySelector('.helpCard h2').textContent]);
 must(r[0]===3&&r[1],'"?" '+k+': '+r[2]);await p.tap('.helpDlg [data-ok]');await quiet()}
await q("update public.player_state set rolls=30");
// one place at a time: Mancing
const near=(a,b)=>p.evaluate(([a,b])=>{const x=document.querySelector(a)?.getBoundingClientRect(),y=document.querySelector(b)?.getBoundingClientRect();return !!x&&!!y&&Math.abs(x.left+x.width/2-y.left-y.width/2)<4},[a,b]);
await tapAt('.jEnter');await p.waitForSelector('.tutGuide.soft .tutHand.on',{timeout:15000});await p.waitForTimeout(900);await p.screenshot({path:out+'/guide-fish.png'});
must(await near('.tutRing.on','#jCast'),'Mancing: the hand points at BALING');
await p.tap('.jSide>.helpQ');await p.waitForSelector('.helpDlg[open]');await p.waitForTimeout(300);must(true,'Mancing: "?" can be tapped while the guide is on');await p.screenshot({path:out+'/help-jetty.png'});await p.tap('.helpDlg [data-ok]');
for(let i=0;i<120&&!await p.$('.jReveal');i++){const ring=await p.$('.tutRing.on:not(.wait)');const bx=ring&&await ring.boundingBox();if(!bx){await p.waitForTimeout(300);continue}
 const x=bx.x+bx.width/2,y=bx.y+bx.height/2;
   if(await p.$('dialog.jetty[open] #jPull')){
    await p.evaluate(()=>{let held=false;const key=t=>document.querySelector('#jPull')?.dispatchEvent(new KeyboardEvent(t,{key:' ',bubbles:true}));
     window.__bot=setInterval(()=>{const m=document.querySelector('.jBar b'),z=document.querySelector('.jBar i');
      if(!m||!z){clearInterval(window.__bot);return}
      const want=(e=>e(m)<e(z))(x=>{const r=x.getBoundingClientRect();return r.left+r.width/2});
      if(want&&!held){held=true;key('keydown')}else if(!want&&held){held=false;key('keyup')}},40)});
    await p.waitForSelector('.jReveal, dialog.jetty[open] #jCast',{timeout:70000});await p.evaluate(()=>clearInterval(window.__bot));
    console.log('fight result:',await p.$('.jReveal')?'caught '+(await p.textContent('.jName')).trim():'lost');continue;
   }
   if(await p.$('dialog.jetty[open] #jCast')){await p.mouse.move(x,y);await p.mouse.down();await p.waitForTimeout(500);await p.mouse.up();await p.waitForTimeout(400);continue}
   if(await p.$('dialog.jetty[open] #jStrike.jNow')){await p.$eval('#jStrike',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));await p.waitForTimeout(400);continue}

 await p.waitForTimeout(300)}
await p.waitForSelector('.jReveal');await p.waitForTimeout(2500);await p.click('.jGo');await p.waitForSelector('.tutBtns [data-next]',{timeout:9000});await p.waitForTimeout(500);await p.screenshot({path:out+'/guide-fish-end.png'});
must(await near('.tutRing.on','#jSell'),'after the first fish: Jual');await p.tap('.tutBtns [data-next]');await p.waitForTimeout(400);must(!await p.$('.tutGuide'),'Mancing guide is over');
await p.tap('#jBack');await p.waitForSelector('dialog.jetty[open]',{state:'detached',timeout:8000}).catch(()=>{});await p.waitForTimeout(900);await quiet();
await tapAt('.jEnter');await p.waitForSelector('#jCast');await p.waitForTimeout(1800);must(!await p.$('.tutGuide'),'second visit: no guide');await p.tap('#jBack');await p.waitForTimeout(1500);
// Gerai: its card opens by itself the first time
await tapAt('#fmStall');await p.waitForSelector('.helpDlg[open]',{timeout:9000});await p.waitForTimeout(300);await p.screenshot({path:out+'/help-stall.png'});await p.tap('.helpDlg [data-ok]');await p.waitForTimeout(400);await p.screenshot({path:out+'/stall-btn.png'});
await p.tap('dialog.stall .helpQ');await p.waitForSelector('.helpDlg[open]');await p.tap('.helpDlg [data-ok]');await p.tap('#stBack');await p.waitForTimeout(600);
// Gua: the guide comes back after every kind of find, also after a film
const ODDS=['[0,0,0,0,100000,0,0,0,0,0,0]','[100000,0,0,0,0,0,0,0,0,0,0]','[0,0,0,0,0,0,0,100000,0,0,0]','[0,0,0,0,0,0,100000,0,0,0,0]'];
for(let n=0;n<4;n++){
 await q(`update public.cfg_game set value=jsonb_set(value,'{odds}','${ODDS[n]}') where key='cave'`);
 await q('delete from private.cave_player');await q('delete from private.rate_limits').catch(()=>{});
 await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(/^guest_play_firsts/.test(k)){const v=JSON.parse(localStorage[k]);v.cave=false;localStorage[k]=JSON.stringify(v)}});
 await p.reload();await p.waitForSelector('#loading.done');await p.waitForTimeout(1500);await quiet();await p.waitForSelector('#fmCave');await tapAt('#fmCave');await p.waitForSelector('.tutGuide.soft .tutHand.on',{timeout:15000});
 if(!n){await p.waitForTimeout(500);await p.screenshot({path:out+'/guide-cave.png'})}
 let ok=false;for(let i=0;i<110&&!ok;i++){ok=!!await p.$('.tutBtns [data-next]');if(ok)break;
  const h=await p.evaluate(()=>{const g=document.querySelector('.tutGuide');const x=g&&!g.hidden&&document.querySelector('.tutRing.on')?.getBoundingClientRect();return x&&[x.left+x.width/2,document.querySelector('#cvHit').getBoundingClientRect().top+20]});if(h)await p.touchscreen.tap(...h);await p.waitForTimeout(420)}
 must(ok&&await near('.tutRing.on','#cvBag'),'Gua find '+n+': the guide comes back and points at Koleksi');
 if(!n)await p.screenshot({path:out+'/guide-cave-end.png'});await p.tap('.tutBtns [data-next]');await p.waitForTimeout(300);must(!await p.$('.tutGuide'),'Gua guide is over');
 await p.tap('.cave .helpQ');await p.waitForSelector('.helpDlg[open]');if(!n){await p.waitForTimeout(300);await p.screenshot({path:out+'/help-cave.png'})}await p.tap('.helpDlg [data-ok]')}
await p.tap('#cvBack');await p.waitForTimeout(900);await quiet();
// goals move on by themselves
await q("update public.player_profiles set username='Penguji'||(random()*9999)::int");await q("update public.player_state set coins=21000");
await q("insert into public.player_discoveries(user_id,fruit_id,mutation) select s.user_id,f.id,'normal' from public.player_state s cross join (select id from public.cfg_fruits order by id limit 17) f on conflict do nothing");
await q("update private.stall_player set served=1");await q("insert into public.player_pet_found(user_id,pet_id,shiny) select s.user_id,c.id,false from public.player_state s cross join (select id from public.cfg_pets where egg='nature' limit 2) c on conflict do nothing");await p.reload();await p.waitForSelector('#loading.done');await p.waitForTimeout(3500);await quiet();
must(/Petak 5: kumpul 50,000 coin.*42%/.test(await goal()),'later goal: '+await goal());await p.screenshot({path:out+'/goal-plot5.png'});
await q("update public.player_state set coins=60000");await p.reload();await p.waitForSelector('#loading.done');await p.waitForTimeout(3500);await quiet();must(/Buka petak 5/.test(await goal()),'enough coins: '+await goal());
// the sea steps: kinds, trap, kinds, dive; only once the sea is open
must(!/jenis ikan/.test(await goal()),'no sea goal while the sea is closed');
await q('select private.sea_open()');await q('delete from private.jetty_bag');await q("insert into private.jetty_bag select user_id,0,1,10,20 from public.player_state");
const again=async()=>{await p.reload();await p.waitForSelector('#loading.done');await p.waitForTimeout(3500);await quiet();return goal()};
let sg=await again();must(/3 jenis ikan: buka Paya Bakau.*1\/3/.test(sg),'sea goal 1: '+sg);await p.screenshot({path:out+'/goal-sea.png'});
await p.tap('.goalCard');await p.waitForSelector('.goalPoint .tutHand');must(await near('.goalPoint .tutRing','.jEnter'),'the hand points at Mancing');
await q("insert into private.jetty_bag select user_id,x,1,10,20 from public.player_state,generate_series(1,2) x");sg=await again();must(/Pasang bubu/.test(sg),'sea goal 2: '+sg);
await q("insert into private.sea_player(uid) select user_id from public.player_state on conflict do nothing");await q("insert into private.sea_trap(uid,spot,hours,ready_at) select user_id,0,1,now()+interval '1 hour' from public.player_state");
sg=await again();must(/6 jenis ikan: buka Laut Dalam.*3\/6/.test(sg),'sea goal 3: '+sg);
await q("insert into private.jetty_bag select user_id,x,1,10,20 from public.player_state,generate_series(3,5) x");sg=await again();must(/Menyelam/.test(sg),'sea goal 4: '+sg);
await q("update private.sea_player set best_depth=1200");sg=await again();must(/petak 5/i.test(sg),'after the sea: '+sg);
console.log('errors:',errors.filter(e=>!/ERR_FAILED/.test(e)).join(' | ')||'none');if(errors.some(e=>!/ERR_FAILED/.test(e)))throw Error('page errors');
await b.close()})().catch(e=>{console.log('TEST ERROR',e.message);process.exit(1)});
