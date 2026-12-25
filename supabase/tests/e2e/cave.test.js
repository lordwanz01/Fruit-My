// Gua Kristal: tile beside the dock, tapping, finds, collection, slow network, a second tab, Auto Roll.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[];const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}');localStorage.setItem('guest_play_zoom_tip2','{"on":true}');localStorage.setItem('guest_play_push_ask','{"asked":1}')});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
const text=s=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ')).catch(()=>'-');
const home=async()=>{await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(3500);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}};
// one hit, on time or not: wait for the marker, then press like a finger
const hit=async good=>{await p.waitForFunction(g=>{const m=document.querySelector('.cvMark'),z=document.querySelector('.cvZone');if(!m)return false;const x=parseFloat(m.style.left),c=parseFloat(z.style.left)+10;if(window.__n===undefined)window.__n=-1;const n=document.querySelectorAll('.cvDots .ok,.cvDots .no').length;if(n===3||document.querySelector('.cvStage.found,.cvStage.idle'))return false;const ok=g?Math.abs(x-c)<3:Math.abs(x-c)>16;if(!ok||x===0)return false;document.querySelector('#cvHit').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0}));return document.querySelectorAll('.cvDots .ok,.cvDots .no').length>n},good,{polling:'raf',timeout:15000})};
const next=async()=>{await p.waitForTimeout(800);if(await p.$('.cvStage.found')){await p.tap('#cvHit');await p.waitForTimeout(150)}};
const rock=async(good=true)=>{await next();for(let i=0;i<3;i++)await hit(good);await p.waitForSelector('.cvStage.found',{timeout:12000})};
const force=async i=>q("update public.cfg_game set value=jsonb_set(value,'{odds}',(select jsonb_agg(case when g=$1 then 100000 else 0 end order by g) from generate_series(0,10) g)) where key='cave'",[i]);
try{
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await home();
for(const [w,h] of [[360,740],[390,844],[412,915]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(700);
 console.log(w+'x'+h,await p.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect(),t=R('.caveEnter'),rows=new Set([...document.querySelectorAll('.dock .medal')].map(e=>Math.round(e.getBoundingClientRect().top)));
  const hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;const over=['.jEnter','.gPlantAll','.dock','#btnCollect','.dlTile'].filter(s=>document.querySelector(s)&&!document.querySelector(s).hidden&&hit(t,R(s)));
  const plots=[...document.querySelectorAll('.plotBtn')].filter(e=>{const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return document.elementFromPoint(x,y)?.closest('.caveEnter')}).length;
  return 'dock tiles '+document.querySelectorAll('.dock .medal').length+' in '+rows.size+' row | tile '+[t.left,t.top,t.right,t.bottom].map(Math.round)+' | overlaps: '+(over.join()||'none')+' | plots covered: '+plots}));
 await p.screenshot({path:out+`/cave-home-${w}.png`})}
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(500);
const [{value:cfg}]=await q("select value from public.cfg_game where key='cave'");
await p.click('#btnAuto');await p.waitForTimeout(600);const auto=await p.$eval('#autoSub',e=>e.textContent);
await p.tap('#fmCave');await p.waitForTimeout(900);console.log('auto roll before',auto,'| in the cave',await p.$eval('#autoSub',e=>e.textContent),'|',await text('.cvLeft'),'|',await text('.cave footer'));await p.screenshot({path:out+'/cave-1.png'});
await force(2);await hit(true);await p.waitForTimeout(150);console.log('first hit:',await text('.cave output'));await p.screenshot({path:out+'/cave-2.png'});await hit(true);await hit(true);await p.waitForSelector('.cvStage.found');await p.waitForTimeout(500);await p.screenshot({path:out+'/cave-3.png'});
console.log('3 good hits:',await text('.cave output'),'|',await text('.cave small'),'|',await text('.cvLeft'),'| server stock',(await q('select stock from private.cave_player'))[0].stock.join());
await rock(false);console.log('3 bad hits:',await text('.cave output'),'| stock',(await q('select stock from private.cave_player'))[0].stock.join());
// slow network, then an answer that never arrives: one draw only
await p.route('**/rpc/cave',async x=>{await new Promise(f=>setTimeout(f,1200));await x.continue()});await rock();console.log('slow network:',await text('.cave output'));await p.unroute('**/rpc/cave');
const used=async()=>(await q('select used from private.cave_player'))[0].used;const u0=await used();let lost=0;
await p.route('**/rpc/cave',async x=>{if(!lost++){await x.fetch();return x.abort()}await x.continue()});await rock();console.log('answer lost once: rocks used',await used()-u0,'| calls',lost);await p.unroute('**/rpc/cave');
// exclusives: a real pet and a real seed
await force(10);await rock();await p.waitForTimeout(900);console.log('secret pet:',await text('.cave output'),'|',await text('.cave small'),'|',await text('.fdrCine'));await p.screenshot({path:out+'/cave-4.png'});
await force(6);await rock();await p.waitForTimeout(900);console.log('mythic fruit:',await text('.cave output'),'|',await text('.cave small'));await p.screenshot({path:out+'/cave-5.png'});
await force(4);await rock();
// sell
const coins=async()=>Number((await q('select coins from public.player_state'))[0].coins);const c0=await coins();const st=(await q('select stock from private.cave_player'))[0].stock.map(Number),want=st.reduce((a,n,i)=>a+n*cfg.prices[i],0);
await p.click('#cvBag');await p.waitForTimeout(600);await p.screenshot({path:out+'/cave-6.png'});const btn=await text('#cvAll');await p.click('#cvAll');await p.waitForTimeout(700);console.log('sell all:',btn,'| expected',want,'| earned',await coins()-c0,'|',await text('.cvNote'),'| button now off',await p.$eval('#cvAll',e=>e.disabled));
await p.evaluate(()=>{document.querySelector('.cave section').scrollTop=9999});await p.waitForTimeout(200);await p.screenshot({path:out+'/cave-7.png'});
// last rock of the day
await p.click('#cvBag');await p.click('#cvBack');await q('update private.cave_player set used=29');await q("update public.cfg_game set value=$1 where key='cave'",[JSON.stringify(cfg)]);await p.waitForTimeout(400);
console.log('garden back:',await p.evaluate(()=>!document.querySelector('dialog[open]')&&!document.body.classList.contains('jettyOpen')),'| coins shown',await text('#coinNum'));
await p.tap('#fmCave');await p.waitForTimeout(800);await rock();await next();console.log('after rock 30:',await text('.cave output'),'|',await text('.cvLeft'),'|',await text('#cvHit'));await p.screenshot({path:out+'/cave-8.png'});await p.tap('#cvHit');await p.waitForTimeout(400);
// equip the pet and plant the fruit in the garden, then see them after a reload
await p.reload();await home();const act=(ty,a)=>p.evaluate(([t,a])=>window.__game?.act?.(t,a),[ty,a]);
console.log('garden pet:',(await q('select pet_id from public.player_pets')).map(x=>x.pet_id).join());
await p.click('.dock .medal:nth-child(1)').catch(()=>{});await p.waitForTimeout(900);console.log('seed panel has Ruby Rambutan:',await p.evaluate(()=>/Ruby Rambutan/.test(document.querySelector('#sheet').innerText)),'| pictures broken:',await p.$$eval('#sheet img',e=>e.filter(i=>i.complete&&!i.naturalWidth&&i.loading!=='lazy').length));await p.screenshot({path:out+'/cave-seeds.png'});await p.click('#sheetClose');await p.waitForTimeout(400);
await p.click('.dock .medal:nth-child(2)');await p.waitForTimeout(700);await p.evaluate(()=>[...document.querySelectorAll('#sheet [data-egg]')].find(b=>b.dataset.egg==='mine')?.click());await p.waitForTimeout(700);await p.screenshot({path:out+'/cave-pets.png'});console.log('egg pets counted:',await p.evaluate(()=>/(\d+) \/ 14/.exec(document.querySelector('#sheet').innerText)?.[1]));console.log('pets panel has Eclipse Tapir:',await p.evaluate(()=>/Eclipse Tapir/.test(document.querySelector('#sheet').innerText)));await p.click('#sheetClose');
await q("update public.player_plots set fruit_id='gua-ruby-rambutan',mutation='normal',planted_at=now()-interval '3 hours',mature_at=now()-interval '1 hour' where plot=1").catch(e=>console.log('plant:',e.message));await p.reload();await home();await p.screenshot({path:out+'/cave-garden.png'});
// owner preview: tap a picture in Collection, nothing is given, no rock used
await q('insert into private.admins(user_id) select user_id from public.player_state on conflict do nothing');await q('update private.cave_player set used=0');await p.reload();await home();await p.tap('#fmCave');await p.waitForTimeout(1200);
const before=JSON.stringify(await q('select used,stock,counts from private.cave_player')),pets0=(await q('select count(*)::int n from public.player_pets'))[0].n;
await p.click('#cvBag');await p.waitForTimeout(500);console.log('owner note:',await text('.cvOwner'));
for(const [i,n] of [[10,'secret'],[6,'mythic'],[4,'legendary']]){await p.click('#cvBag').catch(()=>{});if(await p.$('.cave section[hidden]'))await p.click('#cvBag');await p.waitForTimeout(300);await p.click('[data-how="1"]');await p.$$eval('.cave figure img',(e,i)=>e[i].click(),i);await p.waitForTimeout(900);console.log('preview '+n+':',await text('.cave output'),'|',await text('.cave small'),'|',await text('.fdrCine'));await p.screenshot({path:out+'/cave-preview-'+n+'.png'})}
await p.tap('#cvHit');await p.waitForTimeout(800);console.log('after preview:',await text('.cave output'),'| nothing given:',JSON.stringify(await q('select used,stock,counts from private.cave_player'))===before&&(await q('select count(*)::int n from public.player_pets'))[0].n===pets0);
// the same from breaking the rock: three hits, then the chosen find
await p.click('#cvBag');await p.waitForTimeout(300);await p.screenshot({path:out+'/cave-how.png'});const used0=JSON.stringify(await q('select used,stock,counts,rock from private.cave_player')),finds0=(await q('select count(*)::int n from public.rare_finds'))[0].n;await p.click('[data-how="0"]');const calls=[];p.on('request',r=>{if(/rpc\/cave/.test(r.url()))calls.push(r.postData())});
await p.$$eval('.cave figure img',e=>e[9].click());await p.waitForTimeout(300);console.log('trial start:',await text('.cave output'),'|',await text('.cave small'),'| layers',await p.$$eval('.cvReveal',e=>e.length));for(let k=0;k<3;k++){await p.tap('#cvHit');await p.waitForTimeout(150);if(k===0)await p.screenshot({path:out+'/cave-trial-hit.png'});await p.waitForTimeout(500)}
await p.waitForTimeout(700);console.log('trial find:',await text('.cave output'),'|',await text('.cave small'),'| layers',await p.$$eval('.cvReveal',e=>e.length));await p.screenshot({path:out+'/cave-trial-find.png'});await p.waitForTimeout(300);await p.tap('#cvHit');await p.waitForTimeout(500);
console.log('trial gave nothing:',JSON.stringify(await q('select used,stock,counts,rock from private.cave_player'))===used0&&(await q('select count(*)::int n from public.rare_finds'))[0].n===finds0&&(await q('select count(*)::int n from public.player_pets'))[0].n===pets0,'| server calls',calls.length,'| then',await text('.cave small'));
// leave half way through a trial, come back: a real rock
await p.click('#cvBag');await p.waitForTimeout(200);await p.$$eval('.cave figure img',e=>e[10].click());await p.waitForTimeout(300);await p.tap('#cvHit');await p.waitForTimeout(100);await p.click('#cvBack');await p.waitForTimeout(400);await p.tap('#fmCave');await p.waitForFunction(()=>/kristal 2x/.test(document.querySelector('.cave small').textContent),null,{timeout:8000});console.log('after leaving a trial:',await text('.cave small'));
await rock();console.log('real rock after preview:',await text('.cave output'));await p.click('#cvBack');
// guest playtest
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/?local=1');await home();await p.tap('#fmCave');await p.waitForTimeout(500);await rock();console.log('local playtest:',await text('.cave output'),'|',await text('.cvLeft'));
}catch(e){console.log('TEST ERROR',e.message);await p.screenshot({path:out+'/cave-error.png'})}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
