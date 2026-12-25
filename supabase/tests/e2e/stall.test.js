// Gerai: hidden while closed, tile place, the three cooking steps (stars, tip, hearts), seeds and coins,
// swap, lost answer, book, owner view, every screen size with the real pictures.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[],bad=[];const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{for(const [k,v] of [['tutorial_off','{"on":true}'],['news_seen','{"off":true}'],['zoom_tip2','{"on":true}'],['push_ask','{"asked":1}']])localStorage.setItem('guest_play_'+k,v)});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400&&/webp|\.js|\.css/.test(r.url()))bad.push(r.url())});
const text=s=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ').trim()).catch(()=>'-');
const home=async()=>{await p.waitForSelector('#loading.done',{timeout:20000,state:'attached'});await p.waitForTimeout(2800);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}};
const coins=async()=>Number((await q('select coins from public.player_state'))[0].coins);
const player=async()=>(await q('select orders,friends,served from private.stall_player'))[0];
const open=async()=>{await p.tap('#fmStall');await p.waitForSelector('.stCard, .stall .stAll b');await p.waitForTimeout(600)};
const click=s=>p.$eval(s,e=>e.click());
// One dish: good[k] says whether step k should land in the gold zone. The page presses in its own frame.
const steps=(good,upto=3)=>p.evaluate(async({good,upto})=>{const B=document.querySelector('#stLift'),Z=document.querySelector('.stZone'),M=document.querySelector('.stMark'),raf=()=>new Promise(requestAnimationFrame);
 const ev=n=>B.dispatchEvent(new PointerEvent(n,{bubbles:true,cancelable:true,button:0,pointerId:7}));const x=e=>parseFloat(e.style.left);
 for(let k=0;k<upto;k++){for(let i=0;i<400&&(B.disabled||!document.querySelector('.stWork').classList.contains('s'+k)||document.querySelector('.stWork').classList.contains('cut'));i++)await raf();
  const c=x(Z)+parseFloat(Z.style.width)/2,hold=document.querySelector('.stBar').classList.contains('hold');
  const ok=()=>good[k]?Math.abs(x(M)-c)<=4:Math.abs(x(M)-c)>=22;
  if(hold){ev('pointerdown');for(let i=0;i<200&&!ok();i++)await raf();ev('pointerup')}else{for(let i=0;i<400&&!ok();i++)await raf();ev('pointerdown');ev('pointerup')}await raf()}},{good,upto});
const shown=()=>p.waitForSelector('.stCook.done',{timeout:15000});
const cook=async good=>{await click('#stCookIt');await steps(good);await shown()};
const next=async()=>{await p.waitForTimeout(800);await p.tap('#stLift');await p.waitForSelector('.stall main:not([hidden])')};
const result=async()=>(await text('.stResult'))+' | '+await p.$$eval('.stResult .on',e=>e.length)+' stars | '+await text('.stCook small');
try{
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await home();
console.log('closed: tile for a player',!!await p.$('#fmStall'));
await q('select private.stall_open()');
await q("insert into public.player_discoveries(user_id,fruit_id,mutation) select s.user_id,f.id,'normal' from public.player_state s,public.cfg_fruits f where f.source='roll' on conflict do nothing");
await q("insert into public.player_seeds(user_id,fruit_id,mutation,count) select s.user_id,f.id,'normal',case when f.rarity='epic' then 0 else 20 end from public.player_state s,public.cfg_fruits f where f.source='roll' on conflict (user_id,fruit_id,mutation) do update set count=20");
await p.reload();await home();
for(const [w,h] of [[320,568],[360,740],[390,844],[412,915],[844,390]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(600);
 console.log('home '+w+'x'+h,await p.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect(),t=R('#fmStall'),hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
  const over=['#fmCave','.jEnter','.dock','#btnCollect','#btnRoll','.dlTile','.gPlantAll'].filter(s=>{const e=document.querySelector(s);return e&&!e.hidden&&e.getBoundingClientRect().width&&hit(t,R(s))});
  const plots=[...document.querySelectorAll('.plotBtn')].filter(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.stallEnter')}).length;
  return [t.left,t.top,t.right,t.bottom].map(Math.round)+' | overlaps: '+(over.join()||'none')+' | plots covered: '+plots}));await p.screenshot({path:out+`/stall-home-${w}.png`})}
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(400);
await p.click('#btnAuto');await p.waitForTimeout(500);await open();await p.waitForTimeout(300);await p.screenshot({path:out+'/stall-list.png'});
let P=await player();const kinds=()=>p.$$eval('.stQueue button',e=>e.map(x=>x.classList.contains('done')?'done':x.classList.contains('ready')?'ready':'short').join());
console.log('queue:',await kinds(),'| auto roll',await p.$eval('#autoSub',e=>e.textContent),'| owner tools',!!await p.$('#stRenew'),'| customers',P.orders.map(o=>o.guest).join(''));
// the epic order lacks seeds
await p.tap('.stQueue button:nth-child(6)');await p.waitForTimeout(500);console.log('short order:',await text('.stGo'));await p.screenshot({path:out+'/stall-short.png'});await p.tap('.stQueue button:nth-child(1)');await p.waitForTimeout(600);
// three stars, watched step by step
const seeds=async f=>(await q("select count from public.player_seeds where fruit_id=$1 and mutation='normal'",[f]))[0].count;const need=async id=>Object.entries((await q('select need from private.stall_recipe where id=$1',[id]))[0].need);
const o=P.orders[0],[f0,n0]=(await need(o.recipe))[0],s0=await seeds(f0);let c0=await coins();
await click('#stCookIt');await p.waitForTimeout(500);await p.screenshot({path:out+'/stall-step1.png'});await steps([1],1);await p.waitForTimeout(130);await p.screenshot({path:out+'/stall-cut.png'});
await p.waitForFunction(()=>/TAHAN/.test(document.querySelector('#stLift').textContent));await p.evaluate(()=>document.querySelector('#stLift').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:7})));await p.waitForTimeout(450);await p.screenshot({path:out+'/stall-hold.png'});
await p.evaluate(async()=>{const Z=document.querySelector('.stZone'),M=document.querySelector('.stMark'),c=parseFloat(Z.style.left)+parseFloat(Z.style.width)/2;for(let i=0;i<200&&parseFloat(M.style.left)<c-2;i++)await new Promise(requestAnimationFrame);document.querySelector('#stLift').dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:7}))});
await p.waitForFunction(()=>document.querySelector('.stWork').classList.contains('s2'));await p.waitForTimeout(250);await p.screenshot({path:out+'/stall-step3.png'});
await p.evaluate(async()=>{const B=document.querySelector('#stLift'),Z=document.querySelector('.stZone'),M=document.querySelector('.stMark'),raf=()=>new Promise(requestAnimationFrame);while(B.disabled)await raf();const c=parseFloat(Z.style.left)+parseFloat(Z.style.width)/2;for(let i=0;i<400&&Math.abs(parseFloat(M.style.left)-c)>4;i++)await raf();B.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:7}))});
await shown();await p.waitForTimeout(650);await p.screenshot({path:out+'/stall-perfect.png'});P=await player();
console.log('three good steps:',await result(),'| coins +'+(await coins()-c0),'| seeds -'+(s0-await seeds(f0)),'need',n0,'| hearts',P.friends[o.guest],'| server stars',P.orders[0].stars);
await next();c0=await coins();const s1=JSON.stringify(await player());await click('#stCookIt');await steps([1],1);await p.click('#stBack');await p.waitForTimeout(900);console.log('back while cooking: order again',!!await p.$('#stCookIt'),'| nothing used',s1===JSON.stringify(await player())&&c0===await coins());
await cook([0,1,0]);console.log('one good step:',await result(),'| coins +'+(await coins()-c0));await next();
// the button is held too long: it spills over and ends by itself
c0=await coins();await click('#stCookIt');await steps([0],1);await p.waitForFunction(()=>/TAHAN/.test(document.querySelector('#stLift').textContent));await p.evaluate(()=>document.querySelector('#stLift').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:7})));await p.waitForFunction(()=>document.querySelector('.stBar.miss'),null,{timeout:4000});console.log('held too long: ends at',await p.$eval('.stMark',e=>e.style.left));
await p.waitForFunction(()=>document.querySelector('.stWork.s2')&&!document.querySelector('#stLift').disabled);await p.evaluate(async()=>{const Z=document.querySelector('.stZone'),M=document.querySelector('.stMark'),c=parseFloat(Z.style.left)+parseFloat(Z.style.width)/2;for(let i=0;i<400&&Math.abs(parseFloat(M.style.left)-c)<20;i++)await new Promise(requestAnimationFrame);document.querySelector('#stLift').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:7}))});await shown();await p.waitForTimeout(500);await p.screenshot({path:out+'/stall-plain.png'});console.log('no good step:',await result(),'| coins +'+(await coins()-c0));await next();
// swap
const before=(await player()).orders.map(x=>x.recipe);await click('#stSwap');await p.waitForTimeout(700);const after=(await player()).orders.map(x=>x.recipe);console.log('swap: orders changed',before.filter((x,i)=>x!==after[i]).length,'| swap button left',!!await p.$('#stSwap'));
// the answer is lost once: paid once
c0=await coins();let lost=0;await p.route('**/rpc/stall',async x=>{if(!lost++){await x.fetch();return x.abort()}await x.continue()});await click('#stCookIt');await steps([1,1,1]);await p.waitForFunction(()=>document.querySelector('.stCook.done')||/Cuba lagi/.test(document.querySelector('#stLift').textContent),null,{timeout:15000});
if(!await p.$('.stCook.done')){await p.waitForTimeout(900);await p.tap('#stLift')}await shown();await p.unroute('**/rpc/stall');console.log('lost answer:',await result(),'| paid once +'+(await coins()-c0));await next();
// book
await p.click('#stBook');await p.waitForTimeout(500);console.log('book:',await p.$$eval('.stall section h3',e=>e.map(x=>x.textContent).join(' / ')),'| locked',await p.$$eval('.stall figure.lock',e=>e.length),'| customers',await text('.stPals'));await p.screenshot({path:out+'/stall-book.png'});await p.click('#stBack');console.log('back closes the book first:',await p.evaluate(()=>document.querySelector('.stall section').hidden&&document.querySelector('.stall').open));
// all served
await q("update public.player_seeds set count=50");await p.click('#stBack');await p.waitForTimeout(400);console.log('garden back:',await p.evaluate(()=>!document.querySelector('dialog[open]')&&!document.body.classList.contains('jettyOpen')),'| coins shown',await text('#coinVal'),'=',await coins());
await open();for(let i=0;i<6&&await p.$('#stCookIt');i++){await cook([1,1,1]);await next()}
console.log('all served:',await text('.stall .stAll'),'|',await text('.stTop'),'|',await kinds());await p.screenshot({path:out+'/stall-all.png'});
await p.click('#stBack');
// closed again: gone for players, there for the owner
await q("update public.cfg_game set value=value||'{\"open\":false}' where key='stall'");await p.reload();await home();console.log('closed again: tile',!!await p.$('#fmStall'));
await q('insert into private.admins(user_id) select user_id from public.player_state on conflict do nothing');await p.reload();await home();await open();await click('#stRenew');await p.waitForTimeout(900);console.log('owner: queue after renew',await kinds());
// every size: nothing cut off, nothing over the buttons
for(const [w,h] of [[320,568],[360,640],[360,740],[412,915],[820,1180],[844,390],[667,375]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(450);
 const see=s=>p.evaluate(s=>{const seen=[...document.querySelectorAll(s)].filter(e=>e.offsetWidth);return seen.filter(e=>{const r=e.getBoundingClientRect();return r.left<-1||r.top<-1||r.right>innerWidth+1||r.bottom>innerHeight+1||(!e.disabled&&!e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))}).map(e=>e.id||e.className).join()||'ok'},s);
 const l=await see('.stall button, .stSay, .stCard, .stNeed');await p.screenshot({path:out+`/stall-${w}x${h}.png`});await click('#stCookIt');await p.waitForTimeout(950);const k=await see('.stall .stCook button, .stBar, .stSteps, .stCook small');await p.screenshot({path:out+`/stall-${w}x${h}-cook.png`});await p.click('#stBack');console.log('screen '+w+'x'+h+': order',l,'| cooking',k)}
await p.setViewportSize({width:390,height:844});await p.click('#stBack');
}catch(e){console.log('TEST ERROR',e.message);await p.screenshot({path:out+'/stall-error.png'})}
console.log('missing files:',bad.join()||'none');console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
