// Garden extras in the browser against the real server functions: Plant all, visitor,
// watering, swap to a better seed, decorations (shop, garden, visit view).
const {chromium}=require('playwright');const {Client}=require('pg');
const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await p.waitForSelector('#loading.done',{timeout:20000});
const [{user_id:me}]=await q('select user_id from public.player_profiles order by public_id desc limit 1');
await q("insert into public.player_tutorial(user_id,step) select $1,step from public.cfg_tutorial_steps on conflict do nothing",[me]);
await q("update public.player_state set coins=3000000, visitor_at=now()-interval '1 second' where user_id=$1",[me]);
await q("update public.player_plots set unlocked=true where user_id=$1 and plot<=7",[me]);
await q("insert into public.player_seeds(user_id,fruit_id,mutation,count) values ($1,'durian','gold',2),($1,'manggis','normal',3),($1,'pisang','normal',4) on conflict (user_id,fruit_id,mutation) do update set count=excluded.count",[me]);
await q("insert into public.player_decor(user_id,decor_id,slot) values ($1,'wau',1),($1,'tanglung',3),($1,'pelita',4),($1,'pancut',5),($1,'gerbang',2),($1,'arca',6) on conflict do nothing",[me]);
await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(2000);
for(let i=0;i<3;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}}
await p.waitForTimeout(1200);
console.log('loaded gp',await p.evaluate(()=>!!document.querySelector('.gBadge')), 'errs',errs);console.log('pill',await p.$eval('.gPlantAll',e=>e.hidden?'hidden':e.textContent),'visitor',await p.$eval('.gVisitor',e=>e.hidden),'decor',await p.$$eval('.gDecor',e=>e.length),'dots',await p.$$eval('.mDot',e=>e.map(x=>x.parentElement.dataset.panel).join()));
await p.screenshot({path:out+'/garden-plus-1.png'});
const top=await p.evaluate(()=>{const r=document.querySelector('.gPlantAll').getBoundingClientRect();const e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return e.className+'|'+e.tagName+' rect '+[r.left,r.top,r.width,r.height].map(Math.round)});console.log('top at pill',top);await p.click('.gPlantAll',{force:true});await p.waitForTimeout(1500);console.log('toast1',await p.$eval('.toast',e=>e.textContent).catch(()=>'?'));
console.log('after plantAll plots',(await q('select plot,fruit_id,mutation from public.player_plots where user_id=$1 and fruit_id is not null order by plot',[me])).map(r=>r.plot+':'+r.fruit_id+'/'+r.mutation).join(' '));
await p.screenshot({path:out+'/garden-plus-2.png'});
await p.click('.gVisitor',{force:true});await p.waitForTimeout(1500);console.log('toast',await p.$eval('#toast, .toast',e=>e.textContent).catch(()=>'?'));
// water plot 1 via badge
const w=await p.$$('.gBadge .gWater:not([hidden])');console.log('water badges',w.length);
if(w[0]){await w[0].click({force:true});await p.waitForTimeout(1200)}
console.log('watered',(await q('select plot from public.player_plots where user_id=$1 and watered',[me])).map(r=>r.plot).join());
// swap: give better seed then open plot 5
await q("insert into public.player_seeds(user_id,fruit_id,mutation,count) values ($1,'durian','void',1) on conflict (user_id,fruit_id,mutation) do update set count=1",[me]);
await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(1500);for(let i=0;i<3;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}}
await p.waitForTimeout(1200);console.log('up badges',await p.$$eval('.gBadge .gUp:not([hidden])',e=>e.length));
await p.click('.plotBtn >> nth=4',{force:true});await p.waitForTimeout(800);await p.screenshot({path:out+'/garden-plus-3.png'});
// the countdown must not rebuild the card: the button under the finger stays the same element
console.log('card over 2.5 s:',JSON.stringify(await p.evaluate(async()=>{const c=document.querySelector('#plotCard'),b=c.querySelector('#gpSwap'),t=c.innerText;await new Promise(r=>setTimeout(r,2500));return{countdownMoved:c.innerText!==t,sameButton:b===c.querySelector('#gpSwap')&&b.isConnected,english:/Ready in|Remove plant/.test(c.innerText)}})),'(expected true, true, false)');
const sw=await p.$('#gpSwap');if(sw){await sw.click();await p.waitForTimeout(1500)}
console.log('plot5 now',(await q('select fruit_id,mutation from public.player_plots where user_id=$1 and plot=5',[me]))[0]);
await p.click('#sheetClose').catch(()=>{});await p.waitForTimeout(400);
await p.click('.medal[data-panel="shop"]');await p.waitForTimeout(800);await p.screenshot({path:out+'/garden-plus-4.png'});
// decoration shop closed (owner request 2026-12-23): no decor in the shop or the garden
console.log('shop has decorations:',!!await p.$('#sheetBody .gpDecorGrid'),'(expected false) | garden decorations shown:',await p.$$eval('.gDecor',e=>e.length),'(expected 0)');
console.log('decor saved',(await q('select decor_id,slot from public.player_decor where user_id=$1 order by decor_id',[me])).map(r=>r.decor_id+':'+r.slot).join(' '));
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
