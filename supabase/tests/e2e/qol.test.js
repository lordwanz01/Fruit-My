// Coin history, low graphics, auto collect and quick sell, in the browser against the
// real server functions.
const {chromium}=require('playwright');const {Client}=require('pg');
const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}');localStorage.setItem('guest_play_zoom_tip2','{"on":true}');window.__fmAutoCollectMs=1000});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
const closeSheets=async()=>{for(let i=0;i<3;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
const coins=async me=>Number((await q('select coins from public.player_state where user_id=$1',[me]))[0].coins);
try{
 await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await p.waitForSelector('#loading.done',{timeout:20000});
 const [{user_id:me}]=await q('select user_id from public.player_profiles order by public_id desc limit 1');
 await q("insert into public.player_tutorial(user_id,step) select $1,step from public.cfg_tutorial_steps on conflict do nothing",[me]);
 await q("delete from public.player_seeds where user_id=$1",[me]);
 await q("insert into public.player_seeds(user_id,fruit_id,mutation,count) values ($1,'pisang','normal',25),($1,'kelapa','gold',20),($1,'rambutan','normal',7),($1,'durian','normal',3)",[me]);
 const [{rarity:jr}]=await q("select rarity from public.cfg_fruits where id='rambutan'");
 await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(2000);await closeSheets();
 // ---- quick sell
 const c0=await coins(me);
 await p.click('.medal[data-panel="seeds"]',{force:true}).catch(()=>p.click('#btnSeeds'));await p.waitForSelector('#qSell');
 console.log('quick sell label:',(await p.textContent('#qSell')).trim());
 await p.click('#qSell');await p.waitForTimeout(300);console.log('after first tap:',(await p.textContent('#qSell')).trim());
 await p.click('#qSell');await p.waitForTimeout(1500);
 const left=(await q("select fruit_id||':'||mutation||'='||count s from public.player_seeds where user_id=$1 order by 1",[me])).map(r=>r.s).join(' ');
 console.log('seeds after quick sell:',left,'| rambutan rarity',jr,'| coins +',await coins(me)-c0);
 await p.screenshot({path:out+'/qol-seeds.png'});await closeSheets();
 // ---- coin history
 await q("select private.add_coins($1, 777, 'daily_login', null, null, false)",[me]);
 await p.click('#btnProfile');await p.waitForSelector('#chBtn');await p.click('#chBtn');await p.waitForSelector('.chRow',{timeout:8000});
 console.log('coin history rows:',await p.$$eval('.chRow',e=>e.length),'| first:',(await p.$eval('.chRow',e=>e.innerText)).replace(/\n/g,' '));
 await p.screenshot({path:out+'/qol-history.png'});await closeSheets();
 // ---- low graphics
 await p.click('#btnSettings');await p.waitForSelector('#lowTog');await p.click('#lowTog');
 console.log('low graphics on:',await p.evaluate(()=>document.body.classList.contains('lowfx')));
 await closeSheets();await p.reload();await p.waitForSelector('#loading.done');
 console.log('low graphics kept after reload:',await p.evaluate(()=>document.body.classList.contains('lowfx')),'| pet sparkle shown:',await p.evaluate(()=>{const e=document.querySelector('.palFx');return e?getComputedStyle(e).display!=='none':'no element'}));
 await p.screenshot({path:out+'/qol-lowfx.png'});
 await p.waitForTimeout(1500);await closeSheets();
 await p.click('#btnSettings');await p.waitForSelector('#lowTog');await p.click('#lowTog');await closeSheets();
 console.log('low graphics off again:',!(await p.evaluate(()=>document.body.classList.contains('lowfx'))));
 // ---- auto collect
 await q("update public.player_plots set fruit_id='pisang', mutation='normal', planted_at=now()-interval '10 minutes', mature_at=now()-interval '9 minutes', accrual_at=now()-interval '9 minutes' where user_id=$1 and plot=1",[me]).catch(e=>console.log('plot set:',e.message));
 await p.reload();await p.waitForSelector('#loading.done');await p.waitForTimeout(1500);await closeSheets();
 await p.mouse.click(5,400);  // a touch: the player is active
 const a0=await coins(me);await p.waitForTimeout(20000);
 console.log('auto collect: coins +',await coins(me)-a0,'(expected > 0) | harvest rows:',(await q("select count(*) n from public.coin_transactions where user_id=$1 and reason='harvest'",[me]))[0].n);
}catch(e){console.log('TEST ERROR',e.message)}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
