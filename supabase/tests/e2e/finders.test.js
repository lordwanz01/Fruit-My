// Finder numbers: a Mythic/Secret find shows a #1 banner on every screen, and the
// player's #1 badge on the seed, the Index card and a garden visit.
const {chromium}=require('playwright');
const {Client}=require('pg');
const out=process.argv[2]||'.',URL0='http://127.0.0.1:'+(process.env.PORT||8080)+'/play/';
const log=(...a)=>console.log(...a);
async function q(sql,v){const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const r=await c.query(sql,v);await c.end();return r.rows}
async function page(b){
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await ctx.route(/supabase\.(co|com)/,r=>r.abort());
 await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
 const p=await ctx.newPage();p.errors=[];
 p.on('pageerror',e=>p.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errors.push(m.text())});
 return p;
}
const ready=async p=>{await p.waitForSelector('#loading.done',{timeout:20000});
 const go=await p.waitForSelector('#farmerGo',{timeout:1500}).catch(()=>null);if(go){await go.click();await p.waitForTimeout(400)}
 for(let i=0;i<3;i++){if(await p.waitForSelector('#sheet.on',{timeout:2500}).catch(()=>null)){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
(async()=>{
 const b=await chromium.launch();
 const A=await page(b);await A.goto(URL0);await A.click('[data-c="guest"]');await ready(A);
 const a=(await q('select user_id id from public.player_profiles order by public_id desc limit 1'))[0].id;
 const B=await page(b);await B.goto(URL0);await B.click('[data-c="guest"]');await ready(B);
 const [f]=await q("select id,name from public.cfg_fruits where rarity='secret' order by idx limit 1");
 await q("delete from public.finder_ranks where kind='fruit' and item=$1",[f.id]);
 // A finds the Secret fruit (as the server does after a roll)
 await q("insert into public.player_seeds(user_id,fruit_id,mutation,count) values($1,$2,'normal',1) on conflict do nothing",[a,f.id]);
 await q("insert into public.rare_finds(user_id,kind,fruit_id,mutation,rarity) values($1,'fruit',$2,'normal','secret')",[a,f.id]);
 const ban=await B.waitForSelector('.fdrBanner',{timeout:30000}).catch(()=>null);
 await B.waitForTimeout(700);await B.screenshot({path:out+'/finders-banner.png'});
 log('Banner on another screen:',ban?await ban.textContent():'NONE');
 await A.reload();await ready(A);await A.waitForTimeout(1500);
 await A.click('.medal[data-panel="seeds"]');await A.waitForTimeout(900);
 log('Seed badge:',await A.$eval('.seed .fdr',e=>e.className+' '+e.textContent).catch(()=>'NONE'));
 await A.screenshot({path:out+'/finders-seeds.png'});await A.click('#sheetClose');await A.waitForTimeout(400);
 await A.click('.medal[data-panel="index"]');await A.waitForTimeout(900);
 log('Index badge:',await A.$eval('#fruitTiles .fdr',e=>e.textContent).catch(()=>'NONE'));
 await A.click('#fruitTiles .entry:has(.fdr)');await A.waitForTimeout(700);
 log('Index line:',await A.$eval('.fdrLine',e=>e.textContent).catch(()=>'NONE'));
 await A.screenshot({path:out+'/finders-index.png'});await A.click('#sheetClose');await A.waitForTimeout(400);
 // B opens the Index: the same fruit is still a mystery for B, with how many found it
 await B.click('.medal[data-panel="index"]');await B.waitForTimeout(900);
 const idx=(await q('select idx from public.cfg_fruits where id=$1',[f.id]))[0].idx;
 await B.click(`#fruitTiles [data-fruit="${idx}"]`).catch(()=>{});await B.waitForTimeout(700);
 log('Mystery line for others:',await B.$eval('.fdrLine',e=>e.textContent).catch(()=>'NONE'));
 log('A errors:',A.errors.join(' | ')||'none');log('B errors:',B.errors.join(' | ')||'none');
 await b.close();
})().catch(e=>{console.error('TEST CRASH',e);process.exit(1)});
