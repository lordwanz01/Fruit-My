// Weekly boss fish: closed screen, open banner, a real fight judged by the server, snap, shared health, ranking, reward, owner practice.
const {chromium}=require('playwright');const {Client}=require('pg');
const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}');localStorage.setItem('guest_play_zoom_tip2','{"on":true}');localStorage.setItem('guest_play_push_ask','{"asked":1}')});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
const closeSheets=async()=>{for(let i=0;i<4;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
const enter=async()=>{await closeSheets();await p.waitForSelector('#hud .jEnter',{timeout:15000});await p.$eval('#hud .jEnter',e=>e.click());await p.waitForSelector('dialog.jetty #jCast',{timeout:20000});await p.waitForTimeout(900)};
const text=s=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ')).catch(()=>'-');
// play the fight like a careful player (or hold until the line snaps)
const play=async hold=>{await p.waitForSelector('#jPull',{timeout:9000});return p.evaluate(hold=>new Promise(done=>{const t0=performance.now();let held=false;const key=t=>document.querySelector('#jPull')?.dispatchEvent(new KeyboardEvent(t,{key:' ',bubbles:true}));
 const f=()=>{const z=document.querySelector('.jBar i'),m=document.querySelector('.jBar b');if(!z||!m||performance.now()-t0>45000)return done(Math.round((performance.now()-t0)/100)/10);
 const want=hold||((e=>e(m)<e(z))(x=>{const r=x.getBoundingClientRect();return r.left+r.width/2})&&parseFloat(document.querySelector('.jStrain').style.width)<70);if(want!==held){held=want;key(want?'keydown':'keyup')}requestAnimationFrame(f)};f()}),hold)};
try{
 await q("update public.cfg_game set value=value||'{\"open\":false}' where key='boss'");
 await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(3000);
 const [{user_id:me}]=await q('select user_id from public.player_profiles order by public_id desc limit 1');
 await enter();console.log('switched off: banner',!!await p.$('.jBossBar'),'(expected false)');await p.click('#jBack');await p.waitForTimeout(700);
 const [ev]=await q("insert into private.boss_event(starts_at,ends_at,item,hp) values (now()-interval '1 hour',now()+interval '30 hours',29,400) returning id");
 await q("update public.cfg_game set value=value||'{\"open\":true}' where key='boss'");
 const other=(await q("insert into auth.users(id) values (gen_random_uuid()) returning id"))[0].id;await q("select private.ensure_player($1)",[other]);
 await q("update public.player_profiles set username='Kak Durian',name_color='n_pelangi' where user_id=$1",[other]);
 await q("insert into private.boss_player(event_id,uid,tries,total,best,last_hit) values ($1,$2,5,230,80,now())",[ev.id,other]);await q("update private.boss_event set damage=230 where id=$1",[ev.id]);
 await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(5000);
 console.log('garden tile ribbon:',await text('.jBossTag:not([hidden])'));await closeSheets();await p.screenshot({path:out+'/boss-garden.png'});
 await enter();console.log('banner:',await text('.jBossBar'));await p.screenshot({path:out+'/boss-home.png'});
 await p.click('.jBossBar');await p.waitForSelector('#jBossGo');await p.waitForTimeout(800);console.log('panel:',await text('.jBossGo'),'|',await text('.jBossWhen'),'| owner button shown:',await p.$eval('#jBossTry',e=>!e.hidden));await p.screenshot({path:out+'/boss-panel.png'});
 await p.click('#jBossGo');await p.waitForTimeout(1500);await p.screenshot({path:out+'/boss-rise.png'});
 const run=play(false);await p.waitForTimeout(4200);await p.screenshot({path:out+'/boss-fight.png'});const secs=await run;
 await p.waitForSelector('.jHit',{timeout:8000});await p.waitForTimeout(350);const shown=await text('.jHit');await p.screenshot({path:out+'/boss-hit.png'});
 let [row]=await q('select tries,total from private.boss_player where uid=$1',[me]);console.log('fight',secs+'s | shown',shown,'| server',JSON.stringify(row));
 await p.waitForSelector('#jBossGo',{timeout:8000});await p.waitForTimeout(700);console.log('after:',await text('.jBossNote'),'| health',await text('.jHp.big'));
 await p.click('#jBossGo');await play(true);await p.waitForSelector('.jHit',{timeout:8000});console.log('line snapped:',await text('.jHit'));
 await q("update private.boss_event set damage=hp-1 where id=$1",[ev.id]);
 await p.waitForSelector('#jBossGo',{timeout:8000});await p.waitForTimeout(700);await p.click('#jBossGo');await play(false);await p.waitForSelector('.jHit',{timeout:8000});console.log('last blow:',await text('.jHit'));
 await p.waitForSelector('#jBossGo',{timeout:8000});await p.waitForTimeout(700);console.log('beaten panel:',await text('.jHp.big'),'|',await text('#jBossGo'));
 await q("update private.boss_event set starts_at=now()-interval '3 days',ends_at=now()-interval '5 minutes' where id=$1",[ev.id]);await q("update public.cfg_game set value=value||'{\"hours\":1,\"day\":0,\"hour\":0}' where key='boss'");
 await p.click('#jReturn');await p.waitForTimeout(400);await p.click('.jBossBar');await p.waitForSelector('#jBossClaim',{timeout:8000});await p.waitForTimeout(500);
 const [{coins:c0}]=await q('select coins from public.player_state where user_id=$1',[me]);await p.click('#jBossClaim');await p.waitForTimeout(1500);const [{coins:c1}]=await q('select coins from public.player_state where user_id=$1',[me]);
 console.log('claim:',await text('.jBossNote'),'| coins +'+(c1-c0),'| button gone:',!await p.$('#jBossClaim'),'|',await text('.jBossWhen'));await p.screenshot({path:out+'/boss-claimed.png'});
 await p.click('#jReturn');await p.waitForTimeout(500);await p.click('#jBack');await p.waitForTimeout(1500);
 console.log('back in the garden:',!await p.$('dialog.jetty[open]'),'| ribbon hidden:',await p.$eval('.jBossTag',e=>e.hidden));
 // owner practice
 await q("insert into private.admins(user_id) values ($1) on conflict do nothing",[me]).catch(e=>console.log('admin table:',e.message));
 await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});await p.waitForTimeout(4500);await enter();await p.click('.jBossBar');await p.waitForSelector('#jBossTry:not([hidden])',{timeout:8000});await p.click('#jBossTry');await play(false);await p.waitForSelector('.jHit',{timeout:8000});await p.waitForSelector('.jBossNote',{timeout:8000});
 const [{total}]=await q('select total from private.boss_player where uid=$1',[me]);console.log('owner practice:',await text('.jBossNote'),'| saved total unchanged:',total);
}catch(e){console.log('TEST ERROR',e.message);await p.screenshot({path:out+'/boss-error.png'})}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
