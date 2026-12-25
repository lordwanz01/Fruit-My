// Gua Kristal: tile beside the dock, tapping, finds, collection, slow network, a second tab, Auto Roll.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[];const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}');localStorage.setItem('guest_play_zoom_tip2','{"on":true}');localStorage.setItem('guest_play_push_ask','{"asked":1}')});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
const text=s=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ')).catch(()=>'-');
const home=async()=>{await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(3500);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}};
const rock=async()=>{for(let i=0;i<3;i++){await p.click('#cvHit');await p.waitForTimeout(260)}await p.waitForSelector('.cvStage.found',{timeout:9000})};
try{
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await home();
for(const [w,h] of [[360,740],[390,844],[412,915]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(700);
 console.log(w+'x'+h,await p.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect(),t=R('.caveEnter'),rows=new Set([...document.querySelectorAll('.dock .medal')].map(e=>Math.round(e.getBoundingClientRect().top)));
  const hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;const over=['.jEnter','.gPlantAll','.dock','#btnCollect','.dlTile'].filter(s=>document.querySelector(s)&&!document.querySelector(s).hidden&&hit(t,R(s)));
  const plots=[...document.querySelectorAll('.plotBtn')].filter(e=>{const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return document.elementFromPoint(x,y)?.closest('.caveEnter')}).length;
  return 'dock tiles '+document.querySelectorAll('.dock .medal').length+' in '+rows.size+' row | tile '+[t.left,t.top,t.right,t.bottom].map(Math.round)+' | overlaps: '+(over.join()||'none')+' | plots covered: '+plots}));
 await p.screenshot({path:out+`/cave-home-${w}.png`})}
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(500);
await p.click('#btnAuto');await p.waitForTimeout(600);const auto=await p.$eval('#autoSub',e=>e.textContent);
await p.click('#fmCave');await p.waitForTimeout(900);console.log('auto roll before',auto,'| in the cave',await p.$eval('#autoSub',e=>e.textContent),'|',await text('.cave footer'));await p.screenshot({path:out+'/cave-1.png'});
const ms=await p.evaluate(async()=>{const o=document.querySelector('.cave output'),t=performance.now();document.querySelector('#cvHit').click();while(!/retak/.test(o.textContent)&&performance.now()-t<3000)await new Promise(requestAnimationFrame);return Math.round(performance.now()-t)});
await p.waitForTimeout(300);await p.click('#cvRock');await p.waitForTimeout(300);await p.screenshot({path:out+'/cave-2.png'});await p.click('#cvHit');await p.waitForSelector('.cvStage.found');await p.waitForTimeout(500);await p.screenshot({path:out+'/cave-3.png'});
let [r]=await q('select taps,counts,last_item from private.cave_player');console.log('crack shown after',ms+'ms | find:',await text('.cave output'),'| server taps',r.taps,'item',r.last_item);
// slow network: 1.2 s per call, cracks still at once
await p.route('**/rpc/cave_step',async x=>{await new Promise(f=>setTimeout(f,1200));await x.continue()});
await p.waitForTimeout(300);await p.click('#cvHit');await p.waitForTimeout(300);const t0=Date.now();await rock();console.log('slow network: find after',((Date.now()-t0)/1000).toFixed(1)+'s | server taps',(await q('select taps from private.cave_player'))[0].taps);
// refused by the server, then normal again
await p.unroute('**/rpc/cave_step');await p.waitForTimeout(800);await p.click('#cvHit');await p.waitForTimeout(300);
await q("update private.cave_player set taps=taps+1");await p.click('#cvHit');await p.waitForTimeout(800);console.log('count moved elsewhere:',await text('#cvHit'),'| server',(await q('select taps%3 t from private.cave_player'))[0].t);
await p.click('#cvHit');await p.waitForTimeout(300);await p.click('#cvHit');await p.waitForSelector('.cvStage.found');
// a Secret pet, then the collection
await p.route('**/rpc/cave_step',async x=>{const res=await x.fetch();const j=await res.json();if(j.taps%3===0){j.item=10;j.counts[10]=1}await x.fulfill({response:res,json:j})});
await p.waitForTimeout(800);await p.click('#cvHit');await p.waitForTimeout(300);await rock();await p.waitForTimeout(500);console.log('secret:',await text('.cave output'),'|',await p.$eval('.cvStage',e=>e.dataset.rarity));await p.screenshot({path:out+'/cave-4.png'});
for(const [n,i] of [['legendary',5],['mythic',9]]){await p.unroute('**/rpc/cave_step');await p.route('**/rpc/cave_step',async x=>{const res=await x.fetch();const j=await res.json();if(j.taps%3===0)j.item=i;await x.fulfill({response:res,json:j})});await p.waitForTimeout(800);await p.click('#cvHit');await p.waitForTimeout(300);await rock();await p.waitForTimeout(600);await p.screenshot({path:out+'/cave-'+n+'.png'})}
await p.click('#cvBag');await p.waitForTimeout(500);console.log('collection:',await text('.cave h3'),'| hidden',await p.$$eval('.cvLocked',e=>e.length),'| cards',await p.$$eval('.cave figure',e=>e.length));await p.screenshot({path:out+'/cave-5.png'});
await p.click('#cvBag');await p.click('#cvBack');await p.waitForTimeout(400);console.log('garden back:',await p.evaluate(()=>!document.querySelector('dialog[open]')&&!document.body.classList.contains('jettyOpen')));
await p.unroute('**/rpc/cave_step');await p.reload();await home();await p.click('#fmCave');await p.waitForTimeout(900);await p.click('#cvBag');await p.waitForTimeout(300);
const shown=await p.$$eval('.cave figure small',e=>e.reduce((a,x)=>a+(+(/×([\d,]+)/.exec(x.textContent)?.[1]||'0').replace(',','')),0));const [{n}]=await q('select (select sum(x) from unnest(counts) x)::int n from private.cave_player');console.log('after reload: collection',shown,'| server',n);
// guest playtest
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/?local=1');await home();await p.click('#fmCave');await p.waitForTimeout(500);await rock();console.log('local playtest:',await text('.cave output'),'|',await text('.cave footer small'));
}catch(e){console.log('TEST ERROR',e.message);await p.screenshot({path:out+'/cave-error.png'})}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
