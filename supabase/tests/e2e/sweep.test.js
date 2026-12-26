// Pre-launch sweep: opens every panel and screen as the owner and as a normal player,
// on a small Android and a tall iPhone viewport, and reports any page error.
// Also checks: test tools are owner-only, and the pet never covers the Jeti fight panel.
const {chromium}=require('playwright');
const {Client}=require('pg');
const out=process.argv[2]||'.',URL0='http://127.0.0.1:'+(process.env.PORT||8080)+'/play/?online=1';
const log=(...a)=>console.log(...a);
async function q(sql,v){const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const r=await c.query(sql,v);await c.end();return r.rows}
async function page(b,vp){
 const ctx=await b.newContext({viewport:vp,isMobile:true,hasTouch:true});
 await ctx.route(/supabase\.(co|com)/,r=>r.abort());
 await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
 const p=await ctx.newPage();p.errors=[];
 p.on('pageerror',e=>p.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errors.push(m.text())});
 p.on('dialog',d=>d.accept());return p;
}
const ready=async p=>{await p.waitForSelector('#loading.done',{timeout:20000});
 const go=await p.waitForSelector('#farmerGo',{timeout:1500}).catch(()=>null);if(go){await go.click();await p.waitForTimeout(400)}
 for(let i=0;i<3;i++){if(await p.waitForSelector('#sheet.on',{timeout:2500}).catch(()=>null)){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
const close=async p=>{if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(350)}};
async function sweep(p,name,admin){
 const seen=[];
 const tap=async(sel,label)=>{const el=await p.$(sel);if(!el){seen.push(label+':MISSING');return false}await el.click({force:true});await p.waitForTimeout(700);seen.push(label);return true};
 // dock panels
 for(const k of ['seeds','pets','index','leaderboard','visit','shop']){await tap(`.medal[data-panel="${k}"]`,k);await p.screenshot({path:`${out}/sweep-${name}-${k}.png`});await close(p)}
 // pets: album tab, my pets
 await tap('.medal[data-panel="pets"]','pets');for(const t of ['[data-egg="celestial"]','[data-egg="mine"]','[data-egg="album"]'])await tap('#sheetBody '+t,'pets '+t);await close(p);
 // settings, profile, roll panel + settings
 await tap('#btnSettings','settings');await close(p);
 await tap('#btnProfile','profile');await p.waitForTimeout(800);
 await p.waitForSelector('#pStats .stats',{timeout:6000}).catch(()=>{});log(name,'profile stats:',await p.$$eval('#pStats .stat',e=>e.length),'cells |',(await p.$eval('#pStats',e=>e.innerText).catch(()=>'none')).replace(/\n/g,' ').slice(0,160));
 const adminBtn=!!await p.$('#adminBtn');log(name,'admin button visible:',adminBtn,'(expected',admin+')');
 if(adminBtn){await p.click('#adminBtn');await p.waitForTimeout(900);
  for(const t of ['overview','economy','players','reports','coins','log','errors','backup','server','test']){await p.click(`#sheetBody [data-t="${t}"]`);await p.waitForTimeout(900);seen.push('admin '+t)}
  await p.screenshot({path:`${out}/sweep-${name}-admin-test.png`});
  log(name,'Ujian tab:',(await p.$$eval('#sheetBody [data-fr],#sheetBody [data-pet]',b=>b.length)),'preview buttons');
  await p.click('#sheetBody [data-pet]');await p.waitForTimeout(2500);
  log(name,'pet preview cinematic:',!!await p.$('dialog.fruitCinema[open]'));
  await p.mouse.click(200,400);await p.waitForTimeout(800);
 }
 await close(p);
 await tap('#btnRoll','roll');await p.waitForTimeout(3500);
 await tap('#rpSettings','roll settings');
 log(name,'roll settings preview buttons:',(await p.$$('#sheetBody .pv button')).length,'(expected 0 online)');
 await close(p);if(await p.$('#rpClose'))await p.click('#rpClose').catch(()=>{});await p.waitForTimeout(400);
 // chat
 await tap('#chatToggle','chat');await p.waitForTimeout(500);await tap('#chatToggle','chat close');
 // Jeti: every panel, then one fight to check the pet stays clear of the fight panel
 await tap('.jEnter','jetty');await p.waitForSelector('dialog.jetty[open] #jCast',{timeout:30000});
 log(name,'Latihan visible:',!!await p.$('#jPractice'),'(expected',admin+')');
 for(const k of ['Missions','Index','Rank','Odds','Aqua','Bag','Sell']){
  if(!await tap('#j'+k,'jetty '+k))continue;await p.waitForTimeout(500);
  const back=await p.$('dialog.jetty[open] #jReturn');if(back){await back.click();await p.waitForTimeout(600)}
  await p.waitForSelector('dialog.jetty[open] #jCast',{timeout:8000}).catch(()=>seen.push('jetty '+k+':NO RETURN'));
 }
 log(name,'jetty panels:',seen.filter(x=>/jetty/.test(x)).join(', '));
 if(!await p.$('#jCast')){await p.screenshot({path:`${out}/sweep-${name}-nocast.png`});log(name,'jetty html:',(await p.$eval('dialog.jetty',e=>e.innerText)).slice(0,300).replace(/\n+/g,' | '))}
 const cast=await (await p.$('#jCast')).boundingBox();
 await p.mouse.move(cast.x+cast.width/2,cast.y+cast.height/2);await p.mouse.down();await p.waitForTimeout(500);await p.mouse.up();
 await p.waitForSelector('#jStrike.jNow',{timeout:20000});await p.$eval('#jStrike',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));
 await p.waitForSelector('footer .jMeter',{timeout:8000});await p.waitForTimeout(700);
 const pal=await p.evaluate(()=>{const e=document.querySelector('.jPal');return e?getComputedStyle(e).opacity:'no pet'});
 log(name,'pet opacity during fight:',pal,'(expected 0)');
 await p.screenshot({path:`${out}/sweep-${name}-fight.png`});
 await p.evaluate(()=>{let held=false;const key=t=>document.querySelector('#jPull')?.dispatchEvent(new KeyboardEvent(t,{key:' ',bubbles:true}));
  window.__bot=setInterval(()=>{const m=document.querySelector('.jBar b'),z=document.querySelector('.jBar i');if(!m||!z){clearInterval(window.__bot);return}
   const want=(e=>e(m)<e(z))(x=>{const r=x.getBoundingClientRect();return r.left+r.width/2});if(want&&!held){held=true;key('keydown')}else if(!want&&held){held=false;key('keyup')}},40)});
 await p.waitForSelector('.jReveal, dialog.jetty[open] #jCast',{timeout:70000});
 log(name,'fight:',await p.$('.jReveal')?'caught':'lost');
 const missing=seen.filter(s=>/MISSING|NO RETURN/.test(s));
 log(name,'screens opened:',seen.length,'| missing:',missing.join(', ')||'none');
 log(name,'errors:',p.errors.filter(e=>!/E2E test error/.test(e)).join(' | ')||'none');
}
(async()=>{
 const b=await chromium.launch();
 try{
  // owner on a small Android phone
  const A=await page(b,{width:360,height:740});await A.goto(URL0);await A.click('[data-c="guest"]');await ready(A);
  const pidA=Number((await A.textContent('#pTag')).match(/\d{6}/)?.[0]||0);
  await q("insert into private.admins(user_id) select user_id from public.player_profiles order by created_at desc limit 1 on conflict do nothing");
  await q("select private.add_coins(user_id, 20000, 'test_grant', null, null, true) from public.player_profiles order by created_at desc limit 1");
  await A.reload();await ready(A);
  await A.click('.medal[data-panel="pets"]');await A.click('#sheetBody [data-hatch]');await A.waitForTimeout(2500);
  for(let i=0;i<3&&await A.$('dialog.fruitCinema[open]');i++){await A.mouse.click(180,370);await A.waitForTimeout(500)}
  await close(A);await close(A);
  await sweep(A,'owner-360',true);
  // normal player on a tall iPhone
  const B=await page(b,{width:390,height:844});await B.goto(URL0);await B.click('[data-c="guest"]');await ready(B);
  await q("select private.add_coins(user_id, 20000, 'test_grant', null, null, true) from public.player_profiles order by created_at desc limit 1");
  await B.reload();await ready(B);
  await B.click('.medal[data-panel="pets"]');await B.click('#sheetBody [data-hatch]');await B.waitForTimeout(2500);
  for(let i=0;i<3&&await B.$('dialog.fruitCinema[open]');i++){await B.mouse.click(195,420);await B.waitForTimeout(500)}
  await close(B);await close(B);
  await sweep(B,'player-390',false);
  log('beta label online:',await B.$eval('#testflag',e=>e.hidden?'hidden':e.textContent).catch(()=>'none'));
 }catch(e){console.log('TEST CRASH',e)}
 await b.close();
})();
