// Gua Kristal reveal effects (Legendary, Mythic, Secret): every find by owner preview, real finds,
// phone sizes, controls stay tappable, clean-up, low graphics, reduced motion, slow phone.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[],bad=[];
const open=async(opt={},store)=>{const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,storageState:store,...opt});await ctx.route(/supabase\.(co|com)/,r=>r.abort());await ctx.route('**/cave-fx/*.mp4*',r=>r.abort());
 await ctx.addInitScript(()=>{for(const [k,v] of [['tutorial_off','{"on":true}'],['news_seen','{"off":true}'],['zoom_tip2','{"on":true}'],['push_ask','{"asked":1}']])localStorage.setItem('guest_play_'+k,v)});
 const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400&&/webp|js|css/.test(r.url()))bad.push(r.url())});return p};
const home=async p=>{await p.waitForSelector('#loading.done',{timeout:20000,state:'attached'});await p.waitForTimeout(2500);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}};
const enter=async p=>{await p.tap('#fmCave');await p.waitForFunction(()=>document.querySelector('.cvMark')&&/KETUK/.test(document.querySelector('#cvHit').textContent));await p.waitForTimeout(400)};
const preview=async(p,i)=>{if(await p.$('.cave section[hidden]'))await p.click('#cvBag');await p.waitForTimeout(200);await p.$eval('[data-how="1"]',e=>e.click());await p.$$eval('.cave figure img',(e,i)=>e[i].click(),i)};
const check=p=>p.evaluate(()=>{const s=document.querySelector('.cvStage'),R=e=>e.getBoundingClientRect(),h=document.querySelector('#cvHit'),r=R(h),at=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2),st=R(document.querySelector('.cvStone')),ha=document.querySelector('.cvHalo');const top=document.elementFromPoint(st.left+st.width/2,st.top+st.height/2);
 return {layers:s.querySelectorAll('.cvReveal').length,button:at===h,prize:!!top?.closest('#cvRock'),centred:ha?Math.round(Math.abs(R(ha).left+R(ha).width/2-st.left-st.width/2)):null,back:document.elementFromPoint(R(document.querySelector('#cvBack')).left+20,R(document.querySelector('#cvBack')).top+20)?.id==='cvBack',quiet:s.classList.contains('cvQuiet'),wide:document.documentElement.scrollWidth<=innerWidth}});
try{
let p=await open();await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await home(p);
await q('insert into private.admins(user_id) select user_id from public.player_state on conflict do nothing');await p.reload();await home(p);await enter(p);await p.waitForTimeout(500);console.log('backgrounds ready before any find:',await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/cave-fx/.test(e.name)&&e.responseEnd).length),'/ 3');
// all exclusives and every crystal
for(const i of [0,1,2,3,4,5,6,7,8,9,10]){await preview(p,i);await p.waitForTimeout(i>3?1100:300);const r=await check(p);console.log('item',i,await p.$eval('.cvStage',e=>e.dataset.rarity),JSON.stringify(r));if(i>3)await p.screenshot({path:out+`/rev-${i}.png`})}
// moment by moment
for(const [n,i] of [['legendary',5],['mythic',9],['secret',7]]){await preview(p,i);for(const t of [150,450,1500]){await p.waitForTimeout(t===150?150:t===450?300:1050);await p.screenshot({path:out+`/rev-${n}-${t}.png`})}await p.waitForTimeout(7500);await p.screenshot({path:out+`/rev-${n}-end.png`});console.log(n,'after 9 s: moving parts',await p.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running'&&a.effect.target?.closest?.('.cvReveal')).length),'| only transform/opacity',await p.evaluate(()=>document.getAnimations().filter(a=>a.effect.target?.closest?.('.cvReveal')).every(a=>a.effect.getKeyframes().every(k=>Object.keys(k).every(x=>['offset','easing','composite','computedOffset','transform','opacity'].includes(x)))))),await p.waitForTimeout(600),await p.screenshot({path:out+`/rev-${n}-end2.png`})}
await p.tap('#cvHit');await p.waitForTimeout(500);console.log('next rock: layers',await p.$$eval('.cvReveal',e=>e.length),'| running animations',await p.evaluate(()=>document.getAnimations().filter(a=>a.effect?.target?.closest?.('.cvReveal')).length),'| class',await p.$eval('.cvStage',e=>e.className));
await preview(p,10);await p.waitForTimeout(300);await p.click('#cvBack');await p.waitForTimeout(300);console.log('closed mid-effect: layers',await p.$$eval('.cvReveal',e=>e.length));
await enter(p);console.log('reopened: layers',await p.$$eval('.cvReveal',e=>e.length),'| class',await p.$eval('.cvStage',e=>e.className));
for(let k=0;k<12;k++){await preview(p,[5,6,7,8,9,10][k%6]);await p.waitForTimeout(60)}console.log('12 quick previews: layers',await p.$$eval('.cvReveal',e=>e.length));await p.waitForTimeout(700);
// a real Secret, from three real hits
const [{value:cfg}]=await q("select value from public.cfg_game where key='cave'");await q("update public.cfg_game set value=jsonb_set(value,'{odds}','[0,0,0,0,0,0,0,0,0,0,100000]') where key='cave'");
await p.tap('#cvHit');for(let i=0;i<3;i++){await p.waitForTimeout(650);await p.tap('#cvHit')}await p.waitForSelector('.cvStage.found');await p.waitForTimeout(1000);console.log('real secret:',await p.$eval('.cave output',e=>e.innerText.replace(/\s+/g,' ')),JSON.stringify(await check(p)),'| pets',(await q('select pet_id from public.player_pets')).map(x=>x.pet_id).join());await p.screenshot({path:out+'/rev-real.png'});
await q("update public.cfg_game set value=$1 where key='cave'",[JSON.stringify(cfg)]);
// slow phone
const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
for(const [n,i] of [['crystal',2],['legendary',5],['mythic',9],['secret',10]]){await preview(p,i);const f=await p.evaluate(()=>new Promise(ok=>{let n=0,worst=0,t0=performance.now(),l=t0;const s=t=>{n++;worst=Math.max(worst,t-l);l=t;t-t0<3000?requestAnimationFrame(s):ok([Math.round(n*1000/(t-t0)),Math.round(worst)])};requestAnimationFrame(s)}));console.log('CPU/4',n,f[0]+' fps, worst frame',f[1]+' ms')}
await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
// phone sizes
for(const [w,h] of [[320,568],[360,740],[412,915],[844,390]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(300);await preview(p,10);await p.waitForTimeout(1100);console.log(w+'x'+h,JSON.stringify(await check(p)),'label over name:',await p.evaluate(()=>{const R=s=>document.querySelector(s)?.getBoundingClientRect(),a=R('.fdrCine'),b=R('.cave output');return !!a&&a.bottom>b.top&&a.top<b.bottom&&a.left<b.right&&b.left<a.right}));await p.screenshot({path:out+`/rev-${w}.png`})}
await p.setViewportSize({width:390,height:844});await p.evaluate(()=>document.body.classList.add('lowfx'));await preview(p,9);await p.waitForTimeout(400);console.log('low graphics',JSON.stringify(await check(p)),'nodes',await p.$$eval('.cvReveal *',e=>e.length),'moving',await p.evaluate(()=>document.getAnimations().filter(a=>a.effect.target?.closest?.('.cvReveal')).length));await p.screenshot({path:out+'/rev-lowfx.png'});
const store=await p.context().storageState();const p2=await open({reducedMotion:'reduce'},store);await p2.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await home(p2);await enter(p2);await p2.waitForTimeout(500);await preview(p2,5);await p2.waitForTimeout(400);console.log('reduced motion',JSON.stringify(await check(p2)));
await p2.screenshot({path:out+'/rev-reduced.png'});
await p2.context().close();
}catch(e){console.log('TEST ERROR',e.message)}
console.log('missing files:',bad.join()||'none');console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
