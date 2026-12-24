// Multi-select selling (seeds, pets, fish) and player feedback, played in the browser
// against the real server functions. The owner then reads the feedback in the admin panel.
const {chromium}=require('playwright');
const {Client}=require('pg');
const out=process.argv[2]||'.',URL0='http://127.0.0.1:'+(process.env.PORT||8080)+'/play/';
const log=(...a)=>console.log(...a);
async function q(sql,v){const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const r=await c.query(sql,v);await c.end();return r.rows}
const ready=async p=>{await p.waitForSelector('#loading.done',{timeout:20000});
 const go=await p.waitForSelector('#farmerGo',{timeout:1500}).catch(()=>null);if(go){await go.click();await p.waitForTimeout(400)}
 for(let i=0;i<3;i++){if(await p.waitForSelector('#sheet.on',{timeout:2500}).catch(()=>null)){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
const close=async p=>{if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(350)}};
(async()=>{
 const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await ctx.route(/supabase\.(co|com)/,r=>r.abort());
 await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
 const p=await ctx.newPage();p.errors=[];
 p.on('pageerror',e=>p.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errors.push(m.text())});
 try{
  await p.goto(URL0);await p.click('[data-c="guest"]');await ready(p);
  const [{user_id:me,public_id:pid}]=await q('select user_id,public_id from public.player_profiles order by public_id desc limit 1');
  // Stock: seeds of 4 kinds (one locked), 4 pets (first equipped), fish of 3 kinds.
  await q(`insert into public.player_seeds (user_id,fruit_id,mutation,count,locked) values
    ($1,'pisang','normal',25,false),($1,'betik','gold',7,false),($1,'rambutan','normal',4,false),($1,'nanas','normal',30,true)
    on conflict (user_id,fruit_id,mutation) do update set count=excluded.count,locked=excluded.locked`,[me]);
  await q(`insert into public.player_pets (user_id,pet_id,shiny) select $1,x,false from unnest(array['banana-monkey','banana-monkey','coconut-bunny','lychee-cat']) x`,[me]);
  await q(`update public.player_state set equipped_pet=(select min(id) from public.player_pets where user_id=$1), revision=revision+1 where user_id=$1`,[me]);
  await q(`insert into private.jetty_bag (uid,item,qty,best,worth) values ($1,0,3,50,60),($1,1,2,90,80),($1,2,1,200,80) on conflict (uid,item) do update set qty=excluded.qty,worth=excluded.worth`,[me]);
  await p.reload();await ready(p);
  const coins=()=>q('select coins from public.player_state where user_id=$1',[me]).then(r=>+r[0].coins);
  const c0=await coins();

  // ---- seeds
  await p.click('.medal[data-panel="seeds"]');await p.waitForSelector('#fMulti');
  await p.click('#fMulti');await p.waitForTimeout(400);
  log('seeds: disabled cards in select mode:',await p.$$eval('#invGrid .seed:disabled',e=>e.map(x=>x.dataset.k).join(',')));
  await p.click('#mAll');await p.waitForTimeout(300);
  log('seeds: summary:',await p.textContent('.multiSum'));
  await p.screenshot({path:out+'/multisell-seeds.png'});
  await p.click('#mSell');await p.waitForTimeout(300);log('seeds: armed label:',(await p.textContent('#mSell')).trim());
  await p.click('#mSell');await p.waitForTimeout(1500);
  log('seeds after:',JSON.stringify(await q('select fruit_id,mutation,count,locked from public.player_seeds where user_id=$1 and count>0 order by 1',[me])),'| coins +'+((await coins())-c0));
  await close(p);

  // ---- pets
  const c1=await coins();
  await p.click('.medal[data-panel="pets"]');await p.waitForTimeout(700);
  await p.click('#sheetBody [data-egg="mine"]');await p.waitForTimeout(500);
  await p.click('#sheetBody [data-multi]');await p.waitForTimeout(400);
  log('pets: equipped tile disabled:',await p.$eval('.petStack.on',e=>e.disabled));
  await p.click('#sheetBody [data-pmall]');await p.waitForTimeout(400);
  log('pets: summary:',await p.textContent('.petMultiBar .multiSum'));
  await p.screenshot({path:out+'/multisell-pets.png'});
  await p.click('#pmSell');await p.waitForTimeout(300);await p.click('#pmSell');await p.waitForTimeout(1500);
  log('pets after:',JSON.stringify(await q('select pet_id from public.player_pets where user_id=$1 order by id',[me])),'| coins +'+((await coins())-c1));
  await close(p);

  // ---- fish (Jeti)
  const c2=await coins();
  await p.$eval('.jEnter',e=>e.click());await p.waitForSelector('dialog.jetty[open] #jSell',{timeout:20000});await p.waitForTimeout(800);
  await p.click('#jSell');await p.waitForSelector('.jGrid article');
  await p.click('.jGrid article[data-id="0"]');await p.waitForTimeout(300);await p.click('.jGrid article[data-id="2"]');await p.waitForTimeout(300);
  log('fish: buttons:',await p.$$eval('.jSellRow button',e=>e.map(x=>x.textContent).join(' / ')));
  await p.screenshot({path:out+'/multisell-fish.png'});
  await p.click('#jSellPick');await p.waitForTimeout(1500);
  log('fish after:',JSON.stringify(await q('select item,qty,worth from private.jetty_bag where uid=$1 order by item',[me])),'| coins +'+((await coins())-c2));
  await p.click('#jBack').catch(()=>{});await p.waitForTimeout(1200);

  // ---- feedback
  await p.click('#btnSettings');await p.waitForSelector('#fbOpen');await p.click('#fbOpen');await p.waitForSelector('#fbBody');
  log('feedback: send disabled before choosing:',await p.$eval('#fbSend',e=>e.disabled));
  await p.click('.fbKind[data-k="lag"]');await p.fill('#fbBody','Telefon panas lepas 10 minit di Jeti');
  await p.screenshot({path:out+'/feedback-form.png'});
  await p.click('#fbSend');await p.waitForTimeout(2500);
  log('feedback saved:',JSON.stringify(await q('select kind,body,screen,device->>\'fps\' is not null fps,device->>\'screen\' scr from private.feedback where user_id=$1',[me])));
  // owner reads it
  await q('insert into private.admins(user_id) values ($1) on conflict do nothing',[me]);
  await p.reload();await ready(p);
  await p.click('#btnProfile');await p.waitForTimeout(700);await p.click('#adminBtn');await p.waitForTimeout(1500);
  log('admin overview banner:',await p.$eval('#adFbNew',e=>e.hidden?'hidden':e.innerText.replace(/\s+/g,' ')).catch(()=>'none'));
  await p.click('#sheetBody [data-t="feedback"]');await p.waitForSelector('.ad-fb');
  await p.screenshot({path:out+'/feedback-admin.png'});
  log('admin feedback item:',(await p.textContent('.ad-fb')).replace(/\s+/g,' ').slice(0,160));
  await p.click('.ad-fb [data-set="done"]');await p.waitForTimeout(1200);
  log('after Selesai, status:',(await q('select status from private.feedback where user_id=$1',[me]))[0].status,'| open list:',await p.$$eval('.ad-fb',e=>e.length));
  await q('delete from private.admins where user_id=$1',[me]);
 }finally{
  log('errors:',p.errors.length?p.errors:'none');
  await b.close();
 }
})();
