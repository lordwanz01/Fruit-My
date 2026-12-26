// Owner test prizes + Jeti exclusives as real items: the owner gives himself the Secret
// Jeti fruit (Void) and the Thunder Shark pet; both play the real animation, show their
// Jeti picture in Benih / Pet saya, the fruit can be planted and the pet equipped.
const {chromium}=require('playwright');
const {Client}=require('pg');
const out=process.argv[2]||'.',URL0='http://127.0.0.1:'+(process.env.PORT||8080)+'/play/';
const log=(...a)=>console.log(...a);
async function q(sql,v){const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const r=await c.query(sql,v);await c.end();return r.rows}
const ready=async p=>{await p.waitForSelector('#loading.done',{timeout:20000});
 const go=await p.waitForSelector('#farmerGo',{timeout:1500}).catch(()=>null);if(go){await go.click();await p.waitForTimeout(400)}
 for(let i=0;i<3;i++){if(await p.waitForSelector('#sheet.on',{timeout:2500}).catch(()=>null)){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
const close=async p=>{if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(350)}};
const dismiss=async p=>{for(let i=0;i<4&&await p.$('dialog.fruitCinema[open]');i++){await p.mouse.click(195,420);await p.waitForTimeout(500)}};
(async()=>{
 const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await ctx.route(/supabase\.(co|com)/,r=>r.abort());
 await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
 const p=await ctx.newPage();p.errors=[];
 p.on('pageerror',e=>p.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errors.push(m.text())});
 p.on('dialog',d=>d.accept());
 try{
  await p.goto(URL0);await p.click('[data-c="guest"]');await ready(p);
  const [{user_id:me}]=await q('select user_id from public.player_profiles order by public_id desc limit 1');
  await q('insert into private.admins(user_id) values ($1) on conflict do nothing',[me]);
  await p.reload();await ready(p);
  const admin=async()=>{await p.click('#btnProfile');await p.waitForTimeout(700);await p.click('#adminBtn');await p.waitForTimeout(800);
   await p.click('#sheetBody [data-t="test"]');await p.waitForSelector('#gFruitGo')};
  await admin();await p.screenshot({path:out+'/grants-panel.png',fullPage:false});
  await p.selectOption('#gFruit','jeti-abyss');await p.selectOption('#gMut','void');await p.click('#gFruitGo');
  const cine=await p.waitForSelector('dialog.fruitCinema[open]',{timeout:8000}).catch(()=>null);
  await p.waitForTimeout(2500);await p.screenshot({path:out+'/grants-fruit-cinema.png'});
  log('fruit cinematic:',!!cine,'| picture:',await p.$eval('dialog.fruitCinema .fcFruit img',e=>e.getAttribute('src')).catch(()=>'none'));
  await dismiss(p);
  await p.click('.medal[data-panel="seeds"]');await p.waitForTimeout(900);
  log('seed card:',await p.$eval('.seed[data-k="jeti-abyss|void"]',e=>e.innerText.replace(/\s+/g,' ')+' | img '+e.querySelector('img')?.getAttribute('src')).catch(()=>'MISSING'));
  await p.screenshot({path:out+'/grants-seeds.png'});await close(p);
  // plant it on plot 1
  await p.click('.plotBtn >> nth=0');await p.waitForSelector('#plotCard .seed');
  await p.click('#plotCard .seed[data-k="jeti-abyss|void"]');await p.waitForTimeout(1500);
  const [pl]=await q('select fruit_id, mutation from public.player_plots where user_id=$1 and plot=1',[me]);
  log('planted:',pl.fruit_id,pl.mutation);
  await close(p);await p.screenshot({path:out+'/grants-garden.png'});
  // pet
  await admin();await p.selectOption('#gPet','thunder-shark');await p.click('#gPetGo');
  const pc=await p.waitForSelector('dialog.fruitCinema[open]',{timeout:8000}).catch(()=>null);await p.waitForTimeout(2500);
  log('pet cinematic:',!!pc,'| picture:',await p.$eval('dialog.fruitCinema .fcFruit img',e=>e.getAttribute('src')).catch(()=>'none'));
  await p.screenshot({path:out+'/grants-pet-cinema.png'});await dismiss(p);
  await p.click('.medal[data-panel="pets"]');await p.waitForTimeout(700);await p.click('#sheetBody [data-egg="mine"]');await p.waitForTimeout(700);
  log('my pets:',await p.$$eval('.petStack',l=>l.map(e=>e.querySelector('b').textContent+' '+e.querySelector('img').getAttribute('src')).join(' ; ')));
  await p.click('.petStack:has-text("Thunder Shark")');await p.waitForTimeout(700);await p.screenshot({path:out+'/grants-pet-detail.png'});
  await p.click('#sheetBody [data-equip]');await p.waitForTimeout(1500);
  const [st]=await q('select c.id from public.player_state s join public.player_pets x on x.id=s.equipped_pet join public.cfg_pets c on c.id=x.pet_id where s.user_id=$1',[me]);
  log('equipped:',st?.id,'| garden pet img:',await p.$eval('#pal img',e=>e.getAttribute('src')).catch(()=>'none'));
  // gacha buttons: a Secret fruit really goes to Benih
  await close(p);await admin();await p.click('#sheetBody [data-fr="secret"]');
  const sc=await p.waitForSelector('dialog.fruitCinema[open]',{timeout:8000}).catch(()=>null);await p.waitForTimeout(1500);await dismiss(p);
  const [sf]=await q("select count(*)::int n from public.player_seeds s join public.cfg_fruits f on f.id=s.fruit_id where s.user_id=$1 and f.rarity='secret' and f.source='roll' and s.count>0",[me]);
  log('gacha Secret fruit: cinematic',!!sc,'| in Benih:',sf.n);
  // Jeti practice: catching the chosen Secret pet really gives it
  await close(p);
  await p.click('.jEnter',{force:true});await p.waitForSelector('dialog.jetty[open] #jPractice',{timeout:30000});
  await p.click('#jPractice');await p.waitForSelector('[data-item="29"]');await p.click('[data-item="29"]');await p.waitForSelector('.jTrain');
  log('practice banner:',await p.textContent('.jTrain'));
  {const bx=await (await p.$('#jCast')).boundingBox();await p.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);await p.mouse.down();await p.waitForTimeout(450);await p.mouse.up();}
  await p.waitForSelector('#jStrike.jNow',{timeout:20000});await p.$eval('#jStrike',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));
  await p.waitForSelector('footer .jMeter',{timeout:8000});
  log('fight picture (practice shows the item):',await p.$eval('.jBar i img',e=>e.getAttribute('src')+' '+e.className));
  await p.evaluate(()=>{let held=false;const key=t=>document.querySelector('#jPull')?.dispatchEvent(new KeyboardEvent(t,{key:' ',bubbles:true}));
   window.__bot=setInterval(()=>{const m=document.querySelector('.jBar b'),z=document.querySelector('.jBar i');if(!m||!z){clearInterval(window.__bot);return}
    const want=(e=>e(m)<e(z))(x=>{const r=x.getBoundingClientRect();return r.left+r.width/2});if(want&&!held){held=true;key('keydown')}else if(!want&&held){held=false;key('keyup')}},40)});
  await p.waitForSelector('.jReveal',{timeout:90000}).catch(()=>null);await p.waitForTimeout(1200);
  log('practice reveal:',await p.$eval('.jName',e=>e.innerText.replace(/\s+/g,' ')).catch(()=>'NO CATCH'));
  await p.screenshot({path:out+'/grants-practice.png'});
  const [lv]=await q("select count(*)::int n from public.player_pets where user_id=$1 and pet_id='eclipse-leviathan'",[me]);
  log('practice catch in Pet saya:',lv.n);
  // My pets: copies stack as one tile with ×N, rarity filter
  await p.evaluate(()=>import('./v1/src/online/backend.js').then(async m=>{for(let i=0;i<3;i++)await m.social.adminGrant('pet','banana-monkey')}));
  await p.reload();await ready(p);await close(p);
  await p.click('[data-panel="pets"]');await p.waitForSelector('#sheetBody [data-egg="mine"]');await p.click('#sheetBody [data-egg="mine"]');await p.waitForSelector('.petStack');
  log('pet stacks:',await p.$$eval('.petStack',l=>l.map(e=>e.querySelector('b').textContent+(e.querySelector('.petN')?.textContent||'')).join(' ; ')));
  await p.screenshot({path:out+'/grants-pet-stacks.png'});
  await p.click('.petFilter [data-pf="common"]');await p.waitForTimeout(300);log('filter common:',await p.$$eval('.petStack',l=>l.length));
  await p.click('.petStack:has-text("Banana Monkey")');await p.waitForSelector('.petCopies');log('detail copies:',await p.textContent('.petCopies'));
  await p.click('#sheetBody [data-back]');await p.waitForTimeout(300);log('back keeps filter:',await p.$eval('.petFilter [aria-pressed=true]',e=>e.textContent));
  const [pr]=await q('select is_test from public.player_profiles where user_id=$1',[me]);
  log('owner is test account:',pr.is_test);
  await close(p);await p.screenshot({path:out+'/grants-garden-pet.png'});
 }catch(e){console.log('TEST CRASH',e)}
 log('errors:',p.errors.join(' | ')||'none');
 await b.close();
})();
