// Pengembaraan Laut: hidden while closed, map, dive played with the finger, results, traps, boat, lost answer, small screens.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[],bad=[];const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{for(const [k,v] of [['tutorial_off','{"on":true}'],['news_seen','{"off":true}'],['zoom_tip2','{"on":true}'],['push_ask','{"asked":1}']])localStorage.setItem('guest_play_'+k,v)});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400&&/webp|\.js|\.css/.test(r.url()))bad.push(r.url())});
const text=s=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ').trim()).catch(()=>'-');const wait=ms=>p.waitForTimeout(ms);
const home=async()=>{await p.waitForSelector('#loading.done',{timeout:20000,state:'attached'});await wait(2500);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await wait(400)}};
const jetty=async()=>{await p.waitForSelector('#hud .jEnter',{timeout:15000});await p.$eval('#hud .jEnter',e=>e.click());await p.waitForSelector('dialog.jetty #jCast',{timeout:20000});await wait(900)};
const shot=n=>p.screenshot({path:out+'/sea-'+n+'.png'});
const fits=()=>p.evaluate(()=>{const d=document.querySelector('dialog.jetty').getBoundingClientRect(),B=[...document.querySelectorAll('dialog.jetty button')].filter(b=>b.offsetParent&&getComputedStyle(b).visibility!=='hidden');
 const cut=B.filter(b=>{const r=b.getBoundingClientRect();return r.left<d.left-3||r.right>d.right+3||r.top<d.top-3||r.bottom>d.bottom+3}).map(b=>b.id||b.innerText.slice(0,14));
 const hit=B.filter(b=>{const r=b.getBoundingClientRect(),e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !(e&&(b===e||b.contains(e)))}).map(b=>b.id||b.innerText.slice(0,14));return 'cut ['+cut+'] covered ['+hit+']'});
const coins=async()=>Number((await q('select coins from public.player_state'))[0].coins);
const pin=async n=>{await p.tap(`.seaPin:nth-of-type(${n})`);await wait(1200)};
const grab=async n=>{await p.waitForSelector('.seaRun',{timeout:5000});for(let i=0;i<60&&n>0;i++){const at=await p.evaluate(()=>{const e=document.querySelector('.seaRun .lari:not(.got)');if(!e||document.querySelector('.seaRun.out'))return null;const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,document.querySelectorAll('.seaRun .got').length]}).catch(()=>null);if(!at)break;await p.touchscreen.tap(at[0],at[1]);const got=await p.$$eval('.seaRun .got',e=>e.length).catch(()=>at[2]);n-=got-at[2]}};
const help=async k=>{await p.tap('.seaTop .helpQ');await p.waitForSelector('.helpDlg[open]');await wait(300);await shot('help-'+k);
 console.log('? '+k+':',await p.evaluate(()=>[document.querySelectorAll('.helpRow').length,[...document.querySelectorAll('.helpPic')].every(x=>{const i=x.querySelector('img');return i&&i.naturalWidth>0}),document.querySelector('.helpCard h2').textContent].join(' ')));if(await text('.helpCard h2')!=={sea:'Peta Laut',paya:'Paya Bakau',dalam:'Laut Dalam'}[k])console.log('TEST ERROR wrong help card');await p.tap('.helpDlg [data-ok]');await wait(200)};
try{
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await home();await jetty();
console.log('closed: map button shown',!!await p.$('#seaGo'));await p.tap('#jIndex');await wait(400);console.log('closed: collection',await text('.jWorld h2'));
const u=(await q('select user_id from public.player_state'))[0].user_id;await q('select private.sea_open()');
await q('insert into private.jetty_player(uid) values ($1) on conflict do nothing',[u]);await q('insert into private.jetty_bag select $1,x,1,10,20 from generate_series(0,3) x on conflict do nothing',[u]);
await p.reload();await home();await jetty();await shot('jetty');console.log('jetty 390:',await fits());
for(const [w,h] of [[320,568],[844,390]]){await p.setViewportSize({width:w,height:h});await wait(400);console.log(`jetty ${w}x${h}:`,await fits());await shot('jetty-'+w)}
await p.setViewportSize({width:390,height:844});await wait(300);
await p.tap('#seaGo');await wait(500);await shot('map');console.log('map:',await text('.seaPin:nth-of-type(2)'),'|',await text('.seaPin:nth-of-type(3)'),'|',await text('.seaPin:nth-of-type(4)'),'|',await fits());
await help('sea');await pin(3);console.log('locked place stays on the map',!!await p.$('.seaMap'),'|',await text('.jNews'));
await q('insert into private.jetty_bag select $1,x,1,10,20 from generate_series(4,6) x on conflict do nothing',[u]);
await p.tap('#seaBack');await wait(500);console.log('back to the jetty',!!await p.$('#jCast'));await p.tap('#jBack');await wait(900);await p.reload();await home();await jetty();await p.tap('#seaGo');await wait(400);
for(const [w,h] of [[320,568],[360,740],[844,390]]){await p.setViewportSize({width:w,height:h});await wait(350);console.log(`map ${w}x${h}:`,await fits());await shot('map-'+w)}
await p.setViewportSize({width:390,height:844});await wait(300);
// Laut Dalam: a finger that follows a safe path
await pin(3);await p.waitForSelector('#seaStart');await wait(300);await shot('dive-intro');console.log('dive intro:',await fits());await help('dalam');
const seen=await p.evaluate(()=>import('./v1/jeti/dive.js').then(m=>{window.DV=m;return Object.keys(m).length}));
const steer=async name=>{
 await p.tap('#seaStart');await p.waitForSelector('.seaIntro',{state:'detached',timeout:8000});const tok=(await q('select token from private.sea_player'))[0].token;
 // the test looks at the same layout the player sees and drags to the safe side
 await p.evaluate(tok=>{const cv=document.querySelector('.seaDive canvas'),f=DV.diveState(tok);window.steps=0;const t0=performance.now();
  window.want=500;
  window.steerId=setInterval(()=>{if(!cv.isConnected)return clearInterval(window.steerId);
   const y=parseInt(document.querySelector('#seaDepth')?.textContent||'0')*100+50,n=(performance.now()-t0)/50,v=26+y/1000,x=window.hookX??500;
   const r=f.rows.find(r=>r.y>y-90),k=Math.floor((y-1400)/540),g=y>=1400&&f.gaps[k],goal=g?g.type==='fish'?DV.fishX(g,Math.round(n)+3):g.type==='pearl'?DV.pearlX(g,3):g.x:500;let aim=goal;
   if(r){const m=Math.round(n+Math.max(0,r.y-y)/v),bad=x=>r.kind===0?Math.abs(x-DV.jellyX(r,m))<165:r.kind===4?Math.min(Math.abs(x-DV.jellyX(r,m)),Math.abs(x-DV.twinX(r,m)))<150:r.kind===1?x<r.w+80:r.kind===2?x>920-r.w:r.kind===3?Math.abs(x-r.g)>r.h-75:Math.abs(x-r.x)<230;
    let best=null;for(let q=40;q<=960;q+=20)if(!bad(q)){const c=Math.abs(q-x)+Math.abs(q-goal)*.3;if(!best||c<best[0])best=[c,q]}if(best)aim=best[1]}
   window.hookX=x+Math.max(-42,Math.min(42,aim-x));window.want=aim},40)},tok);
 // a real finger (browser input, so anything that swallows touches fails here): swipes from the lower half of the screen
 const cdp=await ctx.newCDPSession(p),finger=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:560}]});let on=true;await finger('touchStart',195);
 const drive=(async()=>{while(on){const w=await p.evaluate(()=>document.querySelector('.seaDive:not(.ending) #seaDepth')?window.want:null).catch(()=>null);if(w===null)break;await finger('touchMove',195+(w-500)/1.6*.39);await wait(25)}await finger('touchEnd').catch(()=>{})})();
 for(const [t,n] of [[1500,'a'],[4500,'b'],[8500,'c'],[6000,'d'],[6000,'e'],[5000,'f']]){await wait(t);if(await p.$('.seaDive:not(.ending)'))await shot(name+'-'+n)}
 await p.waitForSelector('.seaGot, .jReveal',{timeout:30000});on=false;await drive;};
let trace='';p.on('request',r=>{if(/rpc\/sea/.test(r.url())&&/finish/.test(r.postData()||'')&&!trace)trace=JSON.parse(r.postData()).p_args.trace});
let c0=await coins();await steer('dive');console.log('finger steers: left',(trace.match(/1/g)||[]).length>5,'right',(trace.match(/2/g)||[]).length>5);
for(let i=0;i<4&&await p.$('.jReveal');i++){await wait(1700);await p.tap('.jGo');await wait(500)}
await wait(900);await shot('result');console.log('dive:',(await text('.seaGot')).slice(0,150),'| coins',await coins()-c0,'|',await fits());
// the fullest card there is: chest and five fish, on a small phone too
await p.evaluate(()=>{const L=document.querySelector('.seaList');while(L.children.length<5)L.insertAdjacentHTML('beforeend','<div class="seaFish" style="--tone:#77ff9b;--i:0"><em>BAHARU</em><img alt="" src="./v1/jeti/art/5.webp"><b>Tuna Sirip Kuning</b><small>Uncommon<br>1.20 kg</small></div>');
 if(!document.querySelector('.seaChest'))document.querySelector('.seaSum').insertAdjacentHTML('beforebegin','<div class="seaChest"><img alt="" src="./v1/jeti/art/5.webp"><b>+500 coin</b><small>Peti dasar laut · sekali sehari</small></div>')});
for(const [w,h] of [[320,568],[844,390],[390,844]]){await p.setViewportSize({width:w,height:h});await wait(350);console.log(`full result ${w}x${h}:`,await fits());await shot('full-'+w)}
const row=(await q('select best_depth,token,pearl_coins from private.sea_player'))[0];console.log('server depth',row.best_depth,'| pearl coins',row.pearl_coins,'| token used',row.token===null,'| sea fish in the bag',(await q('select count(*) n from private.jetty_bag where item>=30'))[0].n);
// again, pulled up early, with the answer lost once
await p.tap('[data-b="0"]');await wait(500);const bag0=(await q('select coalesce(sum(qty),0) n from private.jetty_bag'))[0].n;await p.tap('#seaStart');await p.waitForSelector('.seaIntro',{state:'detached'});await wait(1500);
let lost=0;await p.route('**/rpc/sea',async r=>{if(/finish/.test(r.request().postData())&&!lost++){await r.fetch();return r.abort()}await r.continue()});
await p.tap('#seaUpNow');await p.waitForSelector('.seaGot',{timeout:9000});await p.unroute('**/rpc/sea');await wait(500);console.log('pulled up:',(await text('.seaGot')).slice(0,80),'| answer lost',lost>0,'| bag unchanged',bag0===(await q('select coalesce(sum(qty),0) n from private.jetty_bag'))[0].n);
await p.tap('[data-b="1"]');await wait(500);
// Paya Bakau
await pin(2);await shot('swamp');console.log('swamp:',await text('.seaHint'),'|',await fits());await help('paya');
await p.tap('.seaSpot.hot');await wait(400);await shot('swamp-card');console.log('card:',await text('.seaCard'));await p.tap('[data-h="8"]');await wait(700);await p.tap('.seaSpot:not(.set)');await wait(300);await p.tap('[data-h="1"]');await wait(700);
console.log('traps',JSON.stringify(await q('select hours,hot from private.sea_trap order by hours')),'|',await text('.seaHint'));await shot('swamp-set');
await p.tap('.seaSpot:not(.set)');await wait(300);console.log('third trap: card',!!await p.$('.seaCard'),'|',await text('.jNews'));
await q("update private.sea_trap set ready_at=now()-interval '1 second'");await p.tap('#seaBack');await wait(400);await p.tap('#seaBack');await wait(500);await p.tap('#jBack');await wait(900);await p.reload();await home();
console.log('garden: red mark on Mancing',await p.$eval('.jEnter .jAlert',e=>!e.hidden));await jetty();console.log('map button mark:',await text('#seaGo .jDot'));await p.tap('#seaGo');await wait(500);await pin(2);await shot('swamp-full');
const n0=Number((await q('select coalesce(sum(qty),0) n from private.jetty_bag where item>=38'))[0].n);await p.tap('.seaSpot.full.hot');await p.waitForSelector('.seaRun',{timeout:5000});await wait(500);await shot('scramble');console.log('scramble:',await p.$$eval('.seaRun .lari',e=>e.length),'to catch,',await p.$$eval('.seaRun .buntal',e=>e.length),'puffer fish');
await grab(3);await p.waitForSelector('.seaGot, .jReveal',{timeout:14000});for(let i=0;i<4&&await p.$('.jReveal');i++){await wait(1700);await p.tap('.jGo');await wait(500)}await wait(800);await shot('swamp-result');
console.log('lifted:',(await text('.seaGot h3')),'| in the bag',Number((await q('select sum(qty) n from private.jetty_bag where item>=38'))[0].n)-n0);
for(const [w,h] of [[320,568],[844,390]]){await p.setViewportSize({width:w,height:h});await wait(350);console.log(`result ${w}x${h}:`,await fits());await shot('result-'+w)}
await p.setViewportSize({width:390,height:844});await wait(300);
// a Mythic catch plays the prize film, then the card
await q("create or replace function private.rand() returns double precision language sql volatile set search_path='' as $f$ select 0.9960::double precision $f$");
await p.tap('[data-b="0"]');await wait(500);await p.tap('.seaSpot.full');await grab(9);await p.waitForSelector('.jReveal[data-tier="5"]',{timeout:8000});await wait(1800);await shot('mythic');console.log('film:',await text('.jReveal .jName'));await p.tap('.jGo');await p.waitForSelector('.seaGot',{timeout:5000});await wait(600);console.log('after the film:',(await text('.seaGot')).slice(0,70),'| announced',(await q('select count(*) n from public.rare_finds where jetty_item>=30'))[0].n);
await p.tap('[data-b="0"]');await wait(500);for(const [w,h] of [[320,568],[844,390]]){await p.setViewportSize({width:w,height:h});await wait(350);console.log(`swamp ${w}x${h}:`,await fits());await shot('swamp-'+w)}
await p.setViewportSize({width:390,height:844});await p.tap('#seaBack');await wait(500);
// boat
await q('update public.player_state set coins=50000');await p.tap('#seaBack');await wait(400);await p.tap('#jBack');await wait(900);await p.reload();await home();await jetty();await p.tap('#seaGo');await wait(400);await p.tap('#seaShip');await wait(400);await shot('boat');
await p.tap('#seaUp');await wait(300);console.log('one tap: boat',(await q('select boat from private.sea_player'))[0].boat);await p.tap('#seaUp');await wait(900);console.log('two taps: boat',(await q('select boat from private.sea_player'))[0].boat,'| coins',await coins(),'| shown',await text('.seaCoin'));
// the collection and selling know the new fish
await p.tap('#seaBack');await wait(500);await p.tap('#jIndex');await wait(500);console.log('collection:',await text('.jWorld h2'));await p.tap('#jReturn');await wait(400);const before=await coins();await p.tap('#jSell');await wait(400);await shot('sell');await p.tap('#jConfirm');await wait(900);console.log('sold all:',await coins()-before>0,'| left',(await q('select sum(worth) n from private.jetty_bag'))[0].n);
await p.tap('#jBack');await wait(900);console.log('garden back',!await p.$('dialog.jetty[open]'));
}catch(e){console.log('TEST ERROR',e.message);await shot('error')}
console.log('page errors',JSON.stringify(errs),'missing',JSON.stringify(bad));await c.end();await b.close()})();
