// Kedai: hidden while closed, upgrades, daily items, limits, Baja, midnight, lost answer, ten stall customers, small screens.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[],bad=[];const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{for(const [k,v] of [['tutorial_off','{"on":true}'],['news_seen','{"off":true}'],['zoom_tip2','{"on":true}'],['push_ask','{"asked":1}']])localStorage.setItem('guest_play_'+k,v)});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400&&/webp|\.js|\.css/.test(r.url()))bad.push(r.url())});
const text=s=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ').trim()).catch(()=>'-');
const home=async()=>{await p.waitForSelector('#loading.done',{timeout:20000,state:'attached'});await p.waitForTimeout(2800);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}};
const coins=async()=>Number((await q('select coins from public.player_state'))[0].coins);
const mine=async()=>(await q('select up,feed,bought from private.shop_player'))[0];
const open=async()=>{await p.click('[data-panel="shop"]');await p.waitForSelector('#sheet.on #styleShop');await p.waitForTimeout(500)};
const tab=async t=>{await p.tap(`#shBox [data-tab=${t}]`);await p.waitForTimeout(200)};
const buy=async s=>{await p.tap(s);await p.waitForTimeout(150);await p.tap(s);await p.waitForTimeout(700)};
try{
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await home();
await open();console.log('closed: new shop shown',!!await p.$('#shBox'),'| style row',!!await p.$('#styleShop'));
await q('select private.shop_open()');await q('select private.stall_open()');await q('update public.player_state set coins=0');
await p.reload();await home();await open();console.log('no coins: buttons that can be pressed',await p.$$eval('#shBox [data-price]:not(:disabled)',e=>e.length));
await q('update public.player_state set coins=600000');await p.reload();await home();await open();
console.log('daily:',await p.$$eval('.shRow',e=>e.length),'items | clock',/^\d\d:\d\d:\d\d$/.test(await text('#shClock')),'| banner',await p.$eval('.shHero img',e=>e.naturalWidth),'| broken words',/undefined|null|NaN/.test(await text('#shBox')),'| pictures',await p.$$eval('.shPic img',e=>e.every(i=>i.naturalWidth>0)));
for(const [w,h] of [[320,568],[360,740],[390,844],[844,390]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(400);
 for(const t of ['up','daily']){await tab(t);console.log(`size ${w}x${h} ${t}:`,await p.evaluate(()=>{const B=document.querySelector('#sheetBody'),r=[...document.querySelectorAll('.shRow')];return (B.scrollWidth>B.clientWidth+1?'WIDER THAN SCREEN':'fits')+' | cut '+r.filter(x=>x.scrollWidth>x.clientWidth+1).length+' | text width '+Math.min(...r.map(x=>Math.round(x.querySelector('.grow').getBoundingClientRect().width)))+' | small buttons '+[...document.querySelectorAll('#shBox button')].filter(x=>x.getBoundingClientRect().height<43).length}));await p.screenshot({path:out+`/shop-${t}-${w}.png`})}}
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(400);
// one tap never buys
let c0=await coins();await tab('up');await p.tap('[data-up=gudang]');await p.waitForTimeout(3400);console.log('one tap: coins',await coins()-c0,'|',await text('[data-up=gudang]'));
await buy('[data-up=gudang]');await p.screenshot({path:out+'/shop-new.png'});console.log('Gudang 1:',await coins()-c0,'|',JSON.stringify((await mine()).up),'|',await text('.shRow .grow'));
// the answer is lost once: paid once
c0=await coins();let lost=0;await p.route('**/rpc/game_action',async x=>{if(!lost++){await x.fetch();return x.abort()}await x.continue()});await buy('[data-up=beliung]');await p.waitForTimeout(2500);await p.unroute('**/rpc/game_action');console.log('lost answer:',await coins()-c0,'|',JSON.stringify((await mine()).up),'| panel usable',await p.evaluate(()=>!document.querySelector('#shBox').inert),'|',await p.$$eval('.shDots',e=>e.map(x=>x.querySelectorAll('.on').length).join()));
c0=await coins();for(let i=0;i<3;i++)await buy('[data-up=kaunter]');console.log('pictures by level:',await p.$$eval('.shUp img',e=>e.map(x=>x.src.split('/').pop()).join()));console.log('Kaunter 1-3:',await coins()-c0,'| sold out',!await p.$('[data-up=kaunter]'));await p.screenshot({path:out+'/shop-up.png'});
// daily items until sold out
const items=(await q('select private.shop_items(private.my_day()) x'))[0].x;await tab('daily');
for(let i=0;i<4;i++){c0=await coins();for(let k=0;k<items[i].max;k++){await buy(`[data-item="${i}"]`);if(await p.$('.shBurst')){if(!k)await p.screenshot({path:out+'/shop-burst.png'});await p.waitForSelector('#shOk',{state:'visible'});await p.waitForTimeout(500);if(!k)await p.screenshot({path:out+'/shop-pack.png'});await p.tap('#shOk');await p.waitForTimeout(400)}}
 console.log('item '+i+' paid right',await coins()-c0===-items[i].max*items[i].price,'| sold out',!await p.$(`[data-item="${i}"]`),'| panel',await p.$$eval('.shRow',e=>e.length))}
await p.screenshot({path:out+'/shop-soldout.png'});
// Baja in the plot card
const f0=(await mine()).feed;await p.click('#sheetClose');await q("update public.player_plots set fruit_id='pisang',mutation='normal',planted_at=now(),grow_ms=7200000,mature_at=now()+interval '2 hours',collected_at=null where plot=1");await p.reload();await home();
await p.evaluate(()=>document.querySelectorAll('.plotBtn')[0].click());await p.waitForTimeout(600);await p.screenshot({path:out+'/shop-feed.png'});await p.tap('#shFeed');await p.waitForTimeout(800);
console.log('Baja: used',f0-(await mine()).feed,'| minutes left',Math.round((await q('select extract(epoch from mature_at-now())/60 m from public.player_plots where plot=1'))[0].m));
await p.click('#sheetClose');await p.waitForTimeout(400);
// midnight while the panel is open
await open();await tab('daily');await p.evaluate(()=>{const t=Date.now;Date.now=()=>t()+864e5});await p.waitForTimeout(1300);const n1=await p.$$eval('.shRow',e=>e.length);console.log('midnight: panel still there',n1,'| usable',await p.evaluate(()=>!document.querySelector('#shBox').inert));
await p.reload();await home();
// ten customers and 33 rocks
await p.tap('#fmStall');await p.waitForSelector('.stCard, .stall .stAll b');await p.waitForTimeout(700);
for(const [w,h] of [[320,568],[390,844],[844,390]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(400);console.log(`stall ${w}x${h}:`,await p.evaluate(()=>{const Q=document.querySelector('.stQueue'),B=[...Q.children];Q.scrollLeft=0;const a=B[0].getBoundingClientRect().left>=Q.getBoundingClientRect().left-1;Q.scrollLeft=9999;const r=B.at(-1).getBoundingClientRect();return B.length+' customers | first and last reachable '+(a&&r.right<=Q.getBoundingClientRect().right+1)+' | size '+Math.round(r.width)}));await p.screenshot({path:out+`/shop-stall-${w}.png`})}
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(300);await p.tap('.stQueue button:last-child');await p.waitForTimeout(500);console.log('last customer chosen',await p.$eval('.stQueue button:last-child',e=>e.classList.contains('on')));
await p.click('#stBack');await p.waitForTimeout(500);await p.tap('#fmCave');await p.waitForTimeout(1800);console.log('cave:',await text('.cvLeft'));
}catch(e){console.log('TEST ERROR',e.message)}
console.log('page errors',JSON.stringify(errs),'missing',JSON.stringify(bad));await c.end();await b.close()})();
