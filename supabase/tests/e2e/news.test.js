// "Apa Yang Baharu": shown once to existing players, never to brand-new ones, buttons open the feature.
const {chromium}=require('playwright');const {Client}=require('pg');
const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{localStorage.setItem('guest_play_tutorial_off','{"on":true}');localStorage.setItem('guest_play_zoom_tip2','{"on":true}');localStorage.setItem('guest_play_push_ask','{"asked":1}')});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
const closeSheets=async()=>{for(let i=0;i<3;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
try{
 await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await p.waitForSelector('#loading.done',{timeout:20000});
 await p.waitForTimeout(6000);await closeSheets();await p.waitForTimeout(5000);
 console.log('brand-new player sees it:',!!await p.$('.wnList'),'(expected false) | marked seen:',await p.evaluate(()=>localStorage.getItem('guest_play_news_seen')));
 const [{user_id:me}]=await q('select user_id from public.player_profiles order by public_id desc limit 1');
 await q("insert into public.player_tutorial(user_id,step) select $1,step from public.cfg_tutorial_steps on conflict do nothing",[me]);
 await q("update public.player_state set rolls=40 where user_id=$1",[me]);
 await p.evaluate(()=>localStorage.removeItem('guest_play_news_seen'));
 await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});
 for(let i=0;i<12&&!await p.$('.wnList');i++){await p.waitForTimeout(1500);if(await p.$('#sheet.on')&&!await p.$('.wnList'))await p.click('#sheetClose')}
 console.log('existing player sees it:',!!await p.$('.wnList'),'| items:',await p.$$eval('.wnRow',e=>e.length),'| buttons:',await p.$$eval('.wnGo',e=>e.length));
 await p.screenshot({path:out+'/news.png'});
 await closeSheets();await p.reload();await p.waitForSelector('#loading.done');await p.waitForTimeout(9000);
 console.log('shown again after reload:',!!await p.$('.wnList'),'(expected false)');await closeSheets();
 await p.click('#btnSettings');await p.waitForSelector('#newsBtn');await p.click('#newsBtn');await p.waitForTimeout(600);
 console.log('reopened from Settings:',!!await p.$('.wnList'),'| no Gerai button while it is closed:',!await p.$('.wnRow:has-text("Gerai") .wnGo'));
 // the Stall opens: someone who saw the last news gets the 5 newest updates, and each button opens its place
 await q('select private.stall_open()');await q('select private.shop_open()');await p.evaluate(()=>localStorage.setItem('guest_play_news_seen','{"id":"2026-12-25"}'));
 await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});
 for(let i=0;i<12&&!await p.$('.wnList');i++){await p.waitForTimeout(1500);if(await p.$('#sheet.on')&&!await p.$('.wnList'))await p.click('#sheetClose')}
 const rows=await p.$$eval('.wnRow b',e=>e.map(x=>x.textContent));console.log(rows.length===5&&/Laut/.test(rows[0])&&/mudah faham/.test(rows[1])&&/Kedai/.test(rows[2])&&/Gerai/.test(rows[3])?'OK':'TEST ERROR','five updates:',rows.join(' / '));
 await p.waitForTimeout(400);await p.screenshot({path:out+'/news-stall.png'});
 await p.click('.wnRow:has-text("Gerai") .wnGo');await p.waitForSelector('.stCard',{timeout:8000});await p.waitForTimeout(900);console.log('Gerai button opens the stall:',await p.$eval('.stall',e=>e.open));await p.screenshot({path:out+'/news-stall-open.png'});
 const again=async()=>{await p.click('#btnSettings');await p.waitForSelector('#newsBtn');await p.click('#newsBtn');await p.waitForSelector('.wnList');await p.waitForTimeout(400)};
 await p.$eval('.stall',e=>e.close());await p.waitForTimeout(400);
 await again();await p.click('.wnRow:has-text("Kedai") .wnGo');await p.waitForTimeout(900);console.log(await p.$('#shBox')?'OK':'TEST ERROR','shop button');await p.screenshot({path:out+'/news-shop.png'});await closeSheets();
 await again();await p.click('.wnRow:has-text("Animasi Gua") .wnGo');await p.waitForTimeout(900);console.log(await p.$eval('.cave',e=>e.open)?'OK':'TEST ERROR','cave button');await p.$eval('.cave',e=>e.close());await p.waitForTimeout(400);
 await again();await p.screenshot({path:out+'/news-sea.png'});await p.click('.wnRow:has-text("Laut") .wnGo');console.log(await p.waitForSelector('dialog.jetty[open] #jCast',{timeout:9000}).then(()=>1,()=>0)?'OK':'TEST ERROR','sea button');
}catch(e){console.log('TEST ERROR',e.message)}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
