// Auto Roll AFK check, daily garden missions and the seasonal event, in the browser
// against the real server functions.
const {chromium}=require('playwright');const {Client}=require('pg');
const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
const closeSheets=async()=>{for(let i=0;i<3;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
try{
 await q("update public.cfg_events set starts_at=now()-interval '1 day', ends_at=now()+interval '5 days' where id='tahunbaru'");
 await q("update public.cfg_events set starts_at=now()+interval '300 days', ends_at=now()+interval '301 days' where id<>'tahunbaru'");
 await p.goto('http://127.0.0.1:8080/play/');await p.click('[data-c="guest"]');await p.waitForSelector('#loading.done',{timeout:20000});
 const [{user_id:me}]=await q('select user_id from public.player_profiles order by public_id desc limit 1');
 await q("insert into public.player_tutorial(user_id,step) select $1,step from public.cfg_tutorial_steps on conflict do nothing",[me]);
 await q("update public.player_state set coins=200000 where user_id=$1",[me]);
 await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(2000);await closeSheets();await p.waitForTimeout(800);
 // ---- event theme
 console.log('event layer:',await p.$eval('.gEvent',e=>e.className+' / '+e.children.length+' particles'));
 await p.screenshot({path:out+'/extras-event.png'});
 await p.click('.medal[data-panel="shop"]');await p.waitForTimeout(800);
 console.log('shop event title:',await p.$eval('.gpEvH',e=>e.textContent).catch(()=>'none'),'| event items:',await p.$$eval('#sheetBody .gpDecorGrid',g=>g[0].querySelectorAll('.gpDecor').length));
 await p.screenshot({path:out+'/extras-shop.png'});
 const buy=await p.$('[data-buy="bungaapi"]');await buy.click();await buy.click();await p.waitForTimeout(1200);
 console.log('event decor bought:',(await q("select decor_id,slot from public.player_decor where user_id=$1",[me])).map(r=>r.decor_id+':'+r.slot).join());
 await closeSheets();
 // ---- daily missions: finish today's three on the server, then claim in the Harian panel
 const today=(await q("select private.gm_today() as t"))[0].t;
 console.log('today missions:',today.map(x=>x.id+' '+x.goal).join(', '));
 await q("insert into private.garden_mission(uid,day,counts) values ($1,private.my_day(),$2) on conflict (uid) do update set counts=excluded.counts, day=excluded.day, claimed=0",[me,JSON.stringify(Object.fromEntries(today.map(x=>[x.id,x.goal])))]);
 await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(2000);await closeSheets();await p.waitForTimeout(2500);
 console.log('Harian tile red dot:',await p.$eval('.dlTile',e=>e.classList.contains('ready')));
 await p.click('.dlTile',{force:true});await p.waitForSelector('.gm-list',{timeout:5000});
 await p.screenshot({path:out+'/extras-missions.png'});
 const c0=(await q('select coins from public.player_state where user_id=$1',[me]))[0].coins;
 for(const s of [0,1,2,3]){await p.click(`[data-gm="${s}"]`);await p.waitForTimeout(1200)}
 const c1=(await q('select coins from public.player_state where user_id=$1',[me]))[0].coins;
 console.log('missions claimed, coins gained:',c1-c0,'(expected',1000+today.reduce((t,x)=>t+x.reward,0)+')');
 console.log('all claimed shown:',await p.$$eval('.gm-row.taken',e=>e.length),'of 4');
 await closeSheets();
 // ---- AFK: the server asks after the limit; the game shows "Masih di sana?"
 await q("update public.player_state set afk_rolls=(select value::int from public.cfg_game where key='afk_roll_limit'), next_roll_at=now()-interval '1 minute' where user_id=$1",[me]);
 await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(2000);await closeSheets();
 await p.click('#btnRoll');await p.waitForTimeout(400);await p.click('#rpRoll');await p.waitForTimeout(1800);
 console.log('AFK question:',await p.$eval('.afkAsk h2',e=>e.textContent).catch(()=>'none'));
 await p.screenshot({path:out+'/extras-afk.png'});
 await p.click('[data-afk="yes"]');await p.waitForTimeout(1500);
 console.log('after "Ya": afk count',(await q('select afk_rolls from public.player_state where user_id=$1',[me]))[0].afk_rolls,'| Auto Roll on:',await p.$eval('#rmAuto',e=>e.classList.contains('on')));
}catch(e){console.log('TEST CRASH',e)}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close();
})();
