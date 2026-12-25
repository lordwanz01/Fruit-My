// Gerai: hidden while closed, tile place, cooking (tip / no tip), seeds and coins, swap, lost answer, book, owner view.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[],bad=[];const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{for(const [k,v] of [['tutorial_off','{"on":true}'],['news_seen','{"off":true}'],['zoom_tip2','{"on":true}'],['push_ask','{"asked":1}']])localStorage.setItem('guest_play_'+k,v)});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400&&/webp|\.js|\.css/.test(r.url()))bad.push(r.url())});
const text=s=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ')).catch(()=>'-');
const home=async()=>{await p.waitForSelector('#loading.done',{timeout:20000,state:'attached'});await p.waitForTimeout(2800);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}};
const coins=async()=>Number((await q('select coins from public.player_state'))[0].coins);
const orders=async()=>(await q('select orders from private.stall_player'))[0].orders;
// cook the first open order; lift inside the gold zone or far from it
const cook=async good=>{await p.click('.stall [data-cook]:not([disabled])');await p.waitForFunction(()=>/ANGKAT/.test(document.querySelector('#stLift').textContent));
 await p.waitForFunction(g=>{const x=parseFloat(document.querySelector('.stMark').style.left),z=document.querySelector('.stZone'),c=parseFloat(z.style.left)+12;if(g?Math.abs(x-c)>4:Math.abs(x-c)<18)return false;document.querySelector('#stLift').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0}));return true},good,{polling:'raf'})};
const shown=()=>p.waitForSelector('.stCook.done',{timeout:12000});
const next=async()=>{await p.waitForTimeout(700);await p.tap('#stLift');await p.waitForSelector('.stall main:not([hidden])')};
try{
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await home();
console.log('closed: tile for a player',!!await p.$('#fmStall'));
await q('select private.stall_open()');
await q("insert into public.player_discoveries(user_id,fruit_id,mutation) select s.user_id,f.id,'normal' from public.player_state s,public.cfg_fruits f where f.source='roll' on conflict do nothing");
await q("insert into public.player_seeds(user_id,fruit_id,mutation,count) select s.user_id,f.id,'normal',case when f.rarity='epic' then 0 else 20 end from public.player_state s,public.cfg_fruits f where f.source='roll' on conflict (user_id,fruit_id,mutation) do update set count=20");
await p.reload();await home();
for(const [w,h] of [[320,568],[360,740],[390,844],[412,915],[844,390]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(600);
 console.log('home '+w+'x'+h,await p.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect(),t=R('#fmStall'),hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
  const over=['#fmCave','.jEnter','.dock','#btnCollect','#btnRoll','.dlTile'].filter(s=>{const e=document.querySelector(s);return e&&!e.hidden&&e.getBoundingClientRect().width&&hit(t,R(s))});
  const plots=[...document.querySelectorAll('.plotBtn')].filter(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.stallEnter')}).length;
  const pl=document.querySelector('.gPlantAll');if(pl&&!pl.hidden){const m=R('.jEnter'),xs=[];const a=pl.getAnimations()[0];for(const at of [0,500,1000,1500]){if(a){a.pause();a.currentTime=at}const r=pl.getBoundingClientRect();xs.push(Math.round(r.left)+'-'+Math.round(r.right));if(hit(r,m))over.push('pill/Mancing');if(hit(r,t))over.push('pill/Gerai')}a?.play();over.push('pill '+[...new Set(xs)].join(' ')+' gap '+Math.round(t.right)+'-'+Math.round(m.left))}
  return [t.left,t.top,t.right,t.bottom].map(Math.round)+' | overlaps: '+(over.join()||'none')+' | plots covered: '+plots}));await p.screenshot({path:out+`/stall-home-${w}.png`})}
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(400);
await p.click('#btnAuto');await p.waitForTimeout(500);await p.tap('#fmStall');await p.waitForSelector('.stOrder');await p.waitForTimeout(500);await p.screenshot({path:out+'/stall-list.png'});
console.log('list:',await p.$$eval('.stOrder',e=>e.length),'orders |',await text('.stTop'),'| epic missing:',await p.$$eval('.stall [data-cook][disabled]',e=>e.map(x=>x.textContent).join()),'| auto roll',await p.$eval('#autoSub',e=>e.textContent),'| owner tools',!!await p.$('#stRenew'));
console.log('order names:',await p.$$eval('.stOrder h3',e=>e.map(x=>x.textContent).join(', ')));
// perfect, then missed
let o=await orders(),c0=await coins();const need=async id=>Object.entries((await q('select need from private.stall_recipe where id=$1',[id]))[0].need);
const seeds=async f=>(await q("select count from public.player_seeds where fruit_id=$1 and mutation='normal'",[f]))[0].count;const [f0,n0]=(await need(o[0].recipe))[0];const s0=await seeds(f0);
await cook(true);await p.waitForTimeout(80);await shown();await p.waitForTimeout(400);await p.screenshot({path:out+'/stall-perfect.png'});console.log('perfect:',await text('.stCook output'),'|',await text('.stCook small'),'| coins +'+(await coins()-c0),'| seeds -'+(s0-await seeds(f0)),'need',n0);
await next();c0=await coins();await p.click('.stall [data-cook]:not([disabled])');await p.waitForTimeout(1000);await p.screenshot({path:out+'/stall-cook.png'});await p.click('#stBack');await p.waitForTimeout(200);console.log('back while cooking: list again',!!await p.$('.stall main:not([hidden]) .stOrder'),'| coins',await coins()-c0);
await cook(false);await shown();console.log('missed:',await text('.stCook output'),'| coins +'+(await coins()-c0));await next();
// the answer is lost once: paid once
c0=await coins();let lost=0;await p.route('**/rpc/stall',async x=>{if(!lost++){await x.fetch();return x.abort()}await x.continue()});await cook(true);await p.waitForFunction(()=>document.querySelector('.stCook.done')||/Cuba lagi/.test(document.querySelector('#stLift').textContent),null,{timeout:15000});if(!await p.$('.stCook.done')){console.log('lost answer:',await text('.stCook small'));await p.waitForTimeout(900);await p.tap('#stLift')}await shown();const got=await coins()-c0;await p.unroute('**/rpc/stall');console.log('after a lost answer: paid',got,'=',(await orders()).filter(x=>x.done).slice(-1).map(x=>x.pay+x.tip).join(),'| calls',lost);await next();
// swap
const before=(await orders()).map(x=>x.recipe);await p.click('.stall [data-swap]');await p.waitForTimeout(700);const after=(await orders()).map(x=>x.recipe);console.log('swap: orders changed',before.filter((x,i)=>x!==after[i]).length,'| swap buttons left',await p.$$eval('.stall [data-swap]',e=>e.length));
// book
await p.click('#stBook');await p.waitForTimeout(400);console.log('book:',await text('.stall section h3'),'| locked',await p.$$eval('.stall figure.lock',e=>e.length),'| broken pictures',await p.$$eval('.stall img',e=>e.filter(i=>i.complete&&!i.naturalWidth&&i.getAttribute('src')).length));await p.screenshot({path:out+'/stall-book.png'});await p.click('#stBook');
// all served
await q("update public.player_seeds set count=50");await p.click('#stBack');await p.waitForTimeout(300);console.log('garden back:',await p.evaluate(()=>!document.querySelector('dialog[open]')&&!document.body.classList.contains('jettyOpen')),'| coins shown',await text('#coinVal'),'=',await coins());
await p.tap('#fmStall');await p.waitForSelector('.stOrder');while(await p.$('.stall [data-cook]:not([disabled])')){await cook(true);await shown();await next()}
console.log('all served:',await text('.stAll'),'|',await text('.stTop'));await p.screenshot({path:out+'/stall-all.png'});
for(const [w,h] of [[320,568],[360,740],[844,390]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(300);console.log('screen '+w+'x'+h+' fits:',await p.evaluate(()=>document.querySelector('.stall main').scrollWidth<=document.querySelector('.stall main').clientWidth))}
await p.setViewportSize({width:390,height:844});
// closed again: gone for players, there for the owner
await q("update public.cfg_game set value=value||'{\"open\":false}' where key='stall'");await p.reload();await home();console.log('closed again: tile',!!await p.$('#fmStall'));
await q('insert into private.admins(user_id) select user_id from public.player_state on conflict do nothing');await p.reload();await home();await p.tap('#fmStall');await p.waitForSelector('.stOrder');await p.click('#stRenew');await p.waitForTimeout(700);console.log('owner: open orders after renew',await p.$$eval('.stall [data-cook]',e=>e.length));await p.screenshot({path:out+'/stall-owner.png'});
for(const [w,h] of [[320,568],[844,390]]){await p.setViewportSize({width:w,height:h});await p.click('.stall [data-cook]:not([disabled])');await p.waitForTimeout(900);const r=await p.evaluate(()=>{const e=document.querySelector('#stLift').getBoundingClientRect();return e.bottom<=innerHeight&&e.top>=0});console.log('cooking '+w+'x'+h+' button on screen:',r);await p.screenshot({path:out+`/stall-cook-${w}.png`});await p.click('#stBack')}
await p.setViewportSize({width:390,height:844});await p.click('#stBack');
}catch(e){console.log('TEST ERROR',e.message);await p.screenshot({path:out+'/stall-error.png'})}
console.log('missing files:',bad.join()||'none');console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
