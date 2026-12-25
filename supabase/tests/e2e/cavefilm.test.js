// Gua Kristal films (Legendary, Mythic, Secret): each real find plays its own film to the end with one
// sound at a time; skip, mute, clean-up, owner trial, slow or blocked phones, sizes.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
const NAMES={4:'kristal-legendary',5:'buah-legendary',6:'buah-mythic',7:'buah-secret',8:'pet-legendary',9:'pet-mythic',10:'pet-secret'};
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[];const base='http://127.0.0.1:'+(process.env.PORT||8080)+'/play/';
const open=async(opt={})=>{const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,...opt});await ctx.route(/supabase\.(co|com)/,r=>r.abort());
 await ctx.addInitScript(()=>{for(const [k,v] of [['tutorial_off','{"on":true}'],['news_seen','{"off":true}'],['zoom_tip2','{"on":true}'],['push_ask','{"asked":1}']])if(!localStorage.getItem('guest_play_'+k))localStorage.setItem('guest_play_'+k,v);
  window.__a=[];for(const T of [OscillatorNode,AudioBufferSourceNode]){const s=T.prototype.start;T.prototype.start=function(t=0,...r){if(this.context.state)window.__a.push(performance.now()+Math.max(0,t-this.context.currentTime)*1000);return s.call(this,t,...r)}}
  window.__log=()=>{const st=document.querySelector('.cvStage'),t0=performance.now(),L=window.__l={ev:[],film:null};let was='';
   const loop=()=>{const f=document.querySelector('.cvFilm:not(.cvBye)'),k=['cvSoon','cvCinema','cvCaption','cvHeld','cvRevealing'].filter(x=>st.classList.contains(x)).join('+');
    if(k!==was){was=k;L.ev.push([Math.round(performance.now()-t0),k||'-',f&&!f.paused?+f.currentTime.toFixed(2):null])}
    if(f&&!f.paused&&f.currentTime>0){const v=f.getVideoPlaybackQuality();L.film={size:f.videoWidth+'x'+f.videoHeight,muted:f.muted,frames:v.totalVideoFrames,lost:v.droppedVideoFrames,at:+f.currentTime.toFixed(2)};L.start??=performance.now();L.stop=performance.now()}
    if(st.querySelectorAll('.cvFilm').length>1)L.two=true;if(k.includes('cvCinema')&&k.includes('cvRevealing')&&!k.includes('cvHeld'))L.two=true;window.__raf=requestAnimationFrame(loop)};cancelAnimationFrame(window.__raf);loop()}});
 const p=await ctx.newPage();p.reqs=[];p.on('request',r=>/\.mp4/.test(r.url())&&p.reqs.push(r.url().split('/').pop().replace('.mp4?v=','@')));p.on('pageerror',e=>errs.push(e.message));return p};
const home=async p=>{await p.waitForSelector('#loading.done',{timeout:20000,state:'attached'});await p.waitForTimeout(2500);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}};
const enter=async p=>{await p.tap('#fmCave');await p.waitForFunction(()=>/KETUK/.test(document.querySelector('#cvHit')?.textContent));await p.waitForTimeout(400)};
const force=i=>q("update public.cfg_game set value=jsonb_set(value,'{odds}',(select jsonb_agg(case when g=$1 then 100000 else 0 end order by g) from generate_series(0,10) g)) where key='cave'",[i]);
const hits=async p=>{for(let i=0;i<3;i++){await p.waitForTimeout(600);await p.tap('#cvHit')}};
const state=p=>p.evaluate(()=>{const s=document.querySelector('.cvStage'),l=window.__l,f=l.film;return{steps:l.ev.map(e=>e[0]+'ms '+e[1]+(e[2]!==null?' @'+e[2]+'s':'')).join(' > '),film:f,mix:l.two?'TWO AT ONCE':'one at a time',otherSounds:l.start?window.__a.filter(t=>t>l.start+30&&t<l.stop-30).length:null,text:s.querySelector('output').innerText.replace(/\s+/g,' '),stone:s.querySelector('.cvStone').src.split('/').pop()}});
const quiet=p=>p.evaluate(()=>({films:document.querySelectorAll('.cvFilm').length,auras:document.querySelectorAll('.cvReveal').length,cls:document.querySelector('.cvStage').className}));
const list=async p=>{if(await p.$('.cave section[hidden]'))await p.tap('#cvBag');await p.waitForTimeout(250)};
const pick=async(p,i,how)=>{await list(p);await p.$eval(`[data-how="${how}"]`,e=>e.click());await p.$$eval('.cave figure img',(e,i)=>e[i].click(),i)};
const over=p=>p.waitForFunction(()=>document.querySelector('.cvReveal')&&(document.querySelector('.cvHeld')||!document.querySelector('.cvFilm')),null,{timeout:16000});
const PART=process.env.PART||'1';
try{
if(PART==='1'){let p=await open();await p.goto(base);await p.click('[data-c="guest"]');await home(p);
console.log('video type supported:',await p.evaluate(()=>document.createElement('video').canPlayType('video/mp4; codecs="avc1.4d401f,mp4a.40.2"')));
const [{value:cfg}]=await q("select value from public.cfg_game where key='cave'");
await p.evaluate(async()=>(await import(new URL('./v1/src/audio/sfx.js',location.href))).audio.setMusic(false));
await enter(p);await p.waitForTimeout(3200);console.log('read ahead on entry:',p.reqs.join()||'none');
// 1. real finds, from three hits to the end of the film
for(const i of [4,5,6,7,8,9,10]){await force(i);if(await p.$('.cvStage.found')){await p.waitForTimeout(800);await p.tap('#cvHit')}await p.reqs.splice(0);await p.evaluate(()=>window.__log());await hits(p);
 await p.waitForSelector('.cvCinema',{timeout:8000});await p.waitForTimeout(900);await p.screenshot({path:`${out}/film-${i}-a.png`});await p.waitForSelector('.cvCaption',{timeout:9000});await p.waitForTimeout(700);await p.screenshot({path:`${out}/film-${i}-b.png`});await over(p);await p.waitForTimeout(500);await p.screenshot({path:`${out}/film-${i}-c.png`});
 console.log('real',NAMES[i],'| file',p.reqs.join()||'(already read)',JSON.stringify(await state(p)))}
// 2. next rock in the middle: silence, and a clean rock
await force(9);await p.tap('#cvHit');await p.evaluate(()=>window.__log());await hits(p);await p.waitForSelector('.cvCinema');await p.waitForTimeout(500);const v=await p.$('.cvFilm');await p.tap('#cvHit');await p.waitForTimeout(150);
console.log('skip at 0.7 s+:',JSON.stringify(await quiet(p)),'| film paused',await v.evaluate(e=>e.paused),'|',await p.$eval('#cvHit',e=>e.textContent));
// skip while the file is still being read (nothing may start later)
await hits(p);await p.waitForSelector('.cvStage.found');await p.waitForTimeout(720);await p.tap('#cvHit');await p.waitForTimeout(1500);console.log('skip early:',JSON.stringify(await quiet(p)));
// 3. Collection, tab hidden, and leaving in the middle
await hits(p);await p.waitForSelector('.cvCinema');await p.waitForTimeout(400);await p.tap('#cvBag');await p.waitForTimeout(300);console.log('collection opened:',JSON.stringify(await quiet(p)));await p.tap('#cvBag');await p.waitForTimeout(200);console.log('closed again:',await p.$eval('.cvStone',e=>e.src.split('/').pop()),await p.$eval('.cave output',e=>getComputedStyle(e).opacity));
await p.tap('#cvHit');await hits(p);await p.waitForSelector('.cvCinema');await p.waitForTimeout(300);await p.evaluate(()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});await p.waitForTimeout(200);console.log('tab hidden:',JSON.stringify(await quiet(p)));await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
await p.waitForTimeout(700);await p.tap('#cvHit');await hits(p);await p.waitForSelector('.cvCinema');await p.waitForTimeout(300);const v2=await p.$('.cvFilm');await p.tap('#cvBack');await p.waitForTimeout(300);console.log('left the cave:',JSON.stringify(await quiet(p)),'| paused',await v2.evaluate(e=>e.paused));
// 4. sound switched off in Settings
await p.evaluate(async()=>{(await import(new URL('./v1/src/audio/sfx.js',location.href))).audio.setSfx(false)});
await q("update public.cfg_game set value=$1 where key='cave'",[JSON.stringify(cfg)]);
// 5. owner trial, all seven from breaking the rock (muted here), nothing given
await q('insert into private.admins(user_id) select user_id from public.player_state on conflict do nothing');const mute=await p.evaluate(async()=>(await import(new URL('./v1/src/audio/sfx.js',location.href))).sfx.enabled);console.log('sound setting now:',mute);
await p.evaluate(()=>{localStorage.setItem('guest_play_x','{}')});await p.reload();await home(p);await enter(p);await p.waitForTimeout(500);
const bag=JSON.stringify(await q('select used,stock,counts from private.cave_player'));
for(const i of [4,5,6,7,8,9,10]){await pick(p,i,0);await p.evaluate(()=>window.__log());await hits(p);await p.waitForSelector('.cvCaption',{timeout:12000});const s=await state(p);console.log('trial',NAMES[i],'|',s.steps,'| muted',s.film?.muted,'|',s.text,'|',await p.$eval('.cvStone',e=>e.src.split('/').pop()),'| label',await p.$eval('.fdrCine',e=>getComputedStyle(e).opacity).catch(()=>'-'))}
await over(p);await pick(p,6,1);await p.waitForSelector('.cvCinema',{timeout:8000});console.log('effect only: film plays, nothing given:',JSON.stringify(await q('select used,stock,counts from private.cave_player'))===bag);
// 6. slow phone
const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
for(const i of [8,6,7]){await pick(p,i,1);await p.evaluate(()=>window.__log());await p.waitForSelector('.cvCaption',{timeout:14000});await over(p);const s=await state(p);console.log('slow phone',NAMES[i],JSON.stringify(s.film),s.steps)}
await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
// 7. sizes: the prize name, label and button stay clear of each other
for(const [w,h] of [[320,568],[360,640],[360,800],[412,915],[844,390],[820,1180]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(300);await pick(p,10,1);await p.waitForSelector('.cvCaption',{timeout:12000});await p.waitForTimeout(250);await p.screenshot({path:`${out}/film-${w}.png`});
 console.log(w+'x'+h,JSON.stringify(await p.evaluate(()=>{const R=s=>document.querySelector(s)?.getBoundingClientRect(),f=R('.cvFilm'),o=R('.cave output'),l=R('.fdrCine'),h=R('#cvHit');const hit=(a,b)=>a&&b&&a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;return{film:[f.left,f.top,f.width,f.height].map(Math.round),prizeEndsAt:Math.round(f.top+f.height*.64),nameTop:Math.round(o.top),labelOverName:!!hit(l,o),nameOverButton:!!hit(o,h),inside:h.bottom<=innerHeight}})))}
await p.setViewportSize({width:390,height:844});
await p.context().close();
}else{
// 8. phones that refuse sound, a dead file, a very slow file, low graphics, reduced motion
const again=async(opt,prep,lead='')=>{const x=await open({serviceWorkers:'block',...opt});await prep(x);await x.goto(base);await x.click('[data-c="guest"]');await home(x);await q('insert into private.admins(user_id) select user_id from public.player_state on conflict do nothing');await x.reload();await home(x);if(lead)await x.evaluate(lead);await enter(x);await x.waitForTimeout(500);return x};
let x=await again({},x=>x.addInitScript(()=>{const pl=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){return this.muted?pl.call(this):Promise.reject(new DOMException('no','NotAllowedError'))}}));
await pick(x,9,1);await x.evaluate(()=>window.__log());await x.waitForSelector('.cvCaption',{timeout:9000});console.log('sound refused by the phone:',JSON.stringify((await state(x)).film));await x.context().close();
x=await again({},x=>x.route('**/cave-fx/*.mp4*',r=>r.fulfill({status:404,body:''})));await pick(x,9,1);await x.evaluate(()=>{window.__a.length=0;window.__log()});await x.waitForTimeout(900);console.log('file missing:',JSON.stringify(await quiet(x)),'| own sound played',await x.evaluate(()=>window.__a.length>0));await x.context().close();
x=await again({},x=>x.route('**/cave-fx/*.mp4*',async r=>{await new Promise(f=>setTimeout(f,11000));await r.continue().catch(()=>{})}));await pick(x,9,0);await hits(x);await x.waitForSelector('.cvSoon');await x.screenshot({path:out+'/film-wait.png'});await x.evaluate(()=>{window.__a.length=0;window.__log()});await over(x);await x.waitForTimeout(3500);console.log('very slow file:',JSON.stringify(await quiet(x)),(await state(x)).steps,'| own sound',await x.evaluate(()=>window.__a.length>0));
await x.tap('#cvHit');await pick(x,9,1);await x.waitForSelector('.cvCinema',{timeout:3000});console.log('second time: film plays from the file kept');await x.context().close();
x=await again({},async()=>{},()=>document.body.classList.add('lowfx'));await pick(x,9,1);await x.waitForTimeout(700);console.log('low graphics:',JSON.stringify(await quiet(x)),'| files read',x.reqs.length);await x.context().close();
x=await again({},x=>x.addInitScript(()=>{window.__g=[];const f=AudioParam.prototype.setTargetAtTime;AudioParam.prototype.setTargetAtTime=function(...a){window.__g.push([Math.round(performance.now()),this.value.toFixed(2),a[0]]);return f.apply(this,a)}}));await pick(x,9,1);await x.waitForSelector('.cvCinema');await x.waitForTimeout(600);const g1=await x.evaluate(()=>window.__g.slice(-1));await over(x);await x.waitForTimeout(300);console.log('music during the film',JSON.stringify(g1),'after',JSON.stringify(await x.evaluate(()=>window.__g.slice(-1))));await x.context().close();
x=await again({reducedMotion:'reduce'},async()=>{});await pick(x,9,1);await x.waitForTimeout(700);console.log('reduced motion:',JSON.stringify(await quiet(x)),'| files read',x.reqs.length);await x.context().close();
}}catch(e){console.log('TEST ERROR',e.message)}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
