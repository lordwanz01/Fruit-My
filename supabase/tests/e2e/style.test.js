// Player style (name colours and profile frames): buy, wear, take off, and what others see.
const {chromium}=require('playwright');const {Client}=require('pg');
const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}');localStorage.setItem('guest_play_zoom_tip2','{"on":true}')});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
const closeSheets=async()=>{for(let i=0;i<3;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
try{
 await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await p.waitForSelector('#loading.done',{timeout:20000});
 const [{user_id:me}]=await q('select user_id from public.player_profiles order by public_id desc limit 1');
 await q("insert into public.player_tutorial(user_id,step) select $1,step from public.cfg_tutorial_steps on conflict do nothing",[me]);
 await q("update public.player_state set coins=12500000 where user_id=$1",[me]);
 await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(2000);await closeSheets();
 await p.click('.medal[data-panel="shop"]',{force:true});await p.waitForSelector('#styleShop');await p.click('#styleShop');await p.waitForSelector('.csRow');
 await p.screenshot({path:out+'/style-shop-name.png'});
 const buy=await p.$('[data-buy="n_emas"]');await buy.click();await buy.click();await p.waitForTimeout(1500);
 console.log('name colour bought:',(await q('select name_color from public.player_profiles where user_id=$1',[me]))[0].name_color,'| coins',(await q('select coins from public.player_state where user_id=$1',[me]))[0].coins,'| top bar class:',await p.getAttribute('#pName','class'));
 await p.click('[data-tab="frame"]');await p.waitForSelector('[data-buy="f_emas"]');
 const fb=await p.$('[data-buy="f_emas"]');await fb.click();await fb.click();await p.waitForTimeout(1500);
 console.log('frame bought:',(await q('select frame from public.player_profiles where user_id=$1',[me]))[0].frame,'| avatar class:',await p.getAttribute('#btnProfile .avatar','class'),'| too expensive disabled:',await p.$eval('[data-buy="f_gerhana"]',e=>e.disabled));
 await p.screenshot({path:out+'/style-shop-frame.png'});
 await p.click('[data-off]');await p.waitForTimeout(1200);
 console.log('frame taken off:',(await q('select frame from public.player_profiles where user_id=$1',[me]))[0].frame,'| wear button:',!!await p.$('[data-wear="f_emas"]'));
 await p.click('[data-wear="f_emas"]');await p.waitForTimeout(1200);
 console.log('worn again:',(await q('select frame from public.player_profiles where user_id=$1',[me]))[0].frame);
 await closeSheets();
 // chat and ranking as others see it
 await q("insert into public.chat_messages(user_id,body) values ($1,'Salam semua!')",[me]).catch(e=>console.log('chat insert:',e.message));
 await p.click('#btnProfile');await p.waitForTimeout(800);await p.screenshot({path:out+'/style-profile.png'});await closeSheets();
 // another player wears a style: top of the garden ranking, online now
 const other=(await q("insert into auth.users(id) values (gen_random_uuid()) returning id"))[0].id;
 await q("select private.ensure_player($1)",[other]);
 await q("update public.player_plots set fruit_id='pisang', mutation='normal', rate=1, grow_ms=5000, planted_at=now()-interval '10 minutes', mature_at=now()-interval '9 minutes', accrual_at=now()-interval '9 minutes' where user_id=$1 and plot=1",[other]);
 await q("insert into private.player_cosmetics(user_id,cosmetic_id) values ($1,'n_pelangi'),($1,'f_api') on conflict do nothing",[other]);
 await q("update public.player_profiles set name_color='n_pelangi', frame='f_api', last_online_at=now() where user_id=$1",[other]);
 await p.click('.medal[data-panel="leaderboard"]',{force:true});await p.waitForSelector('.rk-row',{timeout:8000}).catch(()=>{});
 console.log('ranking styled names:',await p.$$eval('.rk-row .nc',e=>e.length));await p.screenshot({path:out+'/style-ranking.png'});await closeSheets();
 await p.click('.medal[data-panel="visit"]',{force:true});await p.waitForTimeout(1500);
 console.log('player list framed faces:',await p.$$eval('.soc-fr.fr',e=>e.length),'| styled names:',await p.$$eval('.soc-player .nc',e=>e.length));
 await p.screenshot({path:out+'/style-visit.png'});await closeSheets();
}catch(e){console.log('TEST ERROR',e.message)}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
