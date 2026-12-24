// Garden mood: sky by hour, weather, growth stages, rare platforms, coin count-up, hush before a cinematic, frame rate.
const {chromium}=require('playwright');const {Client}=require('pg');
const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}');localStorage.setItem('guest_play_zoom_tip2','{"on":true}');localStorage.setItem('guest_play_push_ask','{"asked":1}');
 const s=JSON.parse(sessionStorage.getItem('mood')||'{"h":12,"w":""}');window.__fmHour=s.h;window.__fmWeather=s.w});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
const closeSheets=async()=>{for(let i=0;i<4;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
const sky=()=>p.$eval('.terrace',e=>e.dataset.sky+(e.dataset.wx?'+'+e.dataset.wx:''));
const load=async(h,w)=>{await p.evaluate(s=>sessionStorage.setItem('mood',JSON.stringify(s)),{h,w});await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(3500);await closeSheets();await p.waitForTimeout(600)};
const fps=()=>p.evaluate(()=>new Promise(r=>{let n=0;const t=performance.now();const f=()=>{n++;performance.now()-t<3000?requestAnimationFrame(f):r(Math.round(n/3))};requestAnimationFrame(f)}));
try{
 await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(1500);
 const [{user_id:me}]=await q('select user_id from public.player_profiles order by public_id desc limit 1');
 const plant=(plot,f,m,grow,age)=>q("update public.player_plots set unlocked=true, fruit_id=$3, mutation=$4, rate=5, grow_ms=$5::bigint, planted_at=now()-$6::float*interval '1 ms', mature_at=now()+($5::float-$6::float)*interval '1 ms', accrual_at=now()+($5::float-$6::float)*interval '1 ms' where user_id=$1 and plot=$2",[me,plot,f,m,grow,age]);
 const rar=Object.fromEntries((await q("select distinct on (rarity) rarity::text r,id from public.cfg_fruits where rarity in ('legendary','mythic','secret') order by rarity,id")).map(x=>[x.r,x.id]));
 await plant(1,rar.legendary,'normal',1000,600000);await plant(2,rar.mythic,'normal',1000,600000);await plant(3,rar.secret,'normal',1000,600000);await plant(4,'pisang','gold',1000,600000);
 await plant(5,'rambutan','normal',3600000,600000);await plant(6,'rambutan','normal',3600000,1800000);await plant(7,rar.mythic,'normal',3600000,3000000);await plant(8,'pisang','normal',16000,0);
 await load(12,'');console.log('noon:',await sky());
 console.log('rare platforms:',await p.$$eval('.plotBtn[data-rarity]',e=>e.map(x=>x.dataset.rarity+'/'+x.dataset.mode).join(' ')));
 console.log('growing plants drawn:',await p.$$eval('.plotBtn .gStage',e=>e.length),'| small fruit stage:',await p.$$eval('.plotBtn[data-mode=growing]>img:not(.gMini)',e=>e.length));
 await p.screenshot({path:out+'/mood-day.png'});
 const sparks=await p.waitForSelector('.gSparks',{timeout:16000,state:'attached'}).catch(()=>null);console.log('ripe sparks:',!!sparks);
 const c0=await p.evaluate(()=>window.__game?.state?.coins??null);
 const seen=await p.evaluate(()=>new Promise(r=>{const s=new Set(),v=document.getElementById('coinVal'),o=new MutationObserver(()=>s.add(v.textContent));o.observe(v,{childList:true,characterData:true,subtree:true});document.getElementById('btnCollect').click();setTimeout(()=>{o.disconnect();r([s.size,v.textContent])},1800)}));
 const [{coins}]=await q('select coins from public.player_state where user_id=$1',[me]);
 console.log('balance rolled through',seen[0],'values, ends at',seen[1],'| server',coins);
 for(const [h,w,n] of [[7,'leaves','dawn'],[19,'rainbow','dusk'],[22,'','night'],[22,'rain','rain']]){await load(h,w);await p.screenshot({path:out+'/mood-'+n+'.png'});console.log(n+':',await sky(),'| moving pieces',await p.$$eval('.amLayer i',e=>e.length),'| fps',await fps())}
 const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});console.log('slow phone (CPU x4), night rain: fps',await fps());await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
 await p.click('#btnSettings');await p.waitForSelector('#moodTog');await p.click('#moodTog');console.log('mood off:',await sky());await p.click('#moodTog');
 await p.click('#lowTog');console.log('low graphics hides moving pieces:',await p.$eval('.amLayer',e=>getComputedStyle(e).display));await p.click('#lowTog');await closeSheets();
 for(const t of ['legendary','mythic','secret']){
  await p.evaluate(async t=>{const m=await import(new URL('./v1/src/roll/SpecialReveal.js',location.href.replace(/[^/]*$/,'')));const {CATALOG}=await import(new URL('./fruitmy/src/fruits/catalog.js',location.href.replace(/play\/.*$/,'')));window.__done=0;m.playReveal({fruit:CATALOG.find(f=>f.rarity===t).id,rarity:t,mutation:'normal'},'Test','#fff',()=>window.__done=1)},t);
  await p.waitForTimeout(t==='secret'?700:400);const hush=!!await p.$('.fruitCinema.hush');await p.screenshot({path:out+'/hush-'+t+'.png'});
  await p.waitForTimeout(3200);const open=await p.$eval('.fruitCinema',e=>!e.classList.contains('hush')&&e.querySelector('.fcStage').clientWidth>0);await p.screenshot({path:out+'/cine-'+t+'.png'});
  await p.mouse.click(195,420);await p.waitForTimeout(200);console.log(t,'hush:',hush,'| scene opens:',open,'| tap closes:',await p.evaluate(()=>window.__done===1&&!document.querySelector('.fruitCinema')));
 }
}catch(e){console.log('TEST ERROR',e.message);await p.screenshot({path:out+'/mood-error.png'})}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
