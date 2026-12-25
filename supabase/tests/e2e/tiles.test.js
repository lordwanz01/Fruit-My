// The round tiles (Gerai, Gua, Mancing, Harian, Akuarium) never cover the label of a free plot (1-4):
// that label is where a player reads how long to wait. Checked on many screen sizes with ripe fruit.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2];
async function q(sql){const c=new Client({database:process.env.TEST_DB});await c.connect();const r=await c.query(sql);await c.end();return r.rows}
(async()=>{await q('select private.stall_open()');const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:760},isMobile:true,hasTouch:true});await c.route(/supabase\.(co|com)/,r=>r.abort());await c.addInitScript(()=>localStorage.setItem('guest_play_tutorial_off','{"on":true}'));
const p=await c.newPage();await p.goto('http://127.0.0.1:'+process.env.PORT+'/play/?online=1');await p.waitForSelector('.ld-account button');await p.click('[data-c="guest"]');await p.waitForSelector('#loading.done');
await p.waitForSelector('#farmerGo',{timeout:4000}).then(()=>p.click('#farmerGo'),()=>{});await p.waitForSelector('#fmStall');
await q("insert into public.player_seeds(user_id,fruit_id,mutation,count) select user_id,'betik','normal',9 from public.player_state").catch(e=>console.log('seed',e.message));await p.reload();await p.waitForSelector('#loading.done');await p.waitForSelector('#fmStall');await p.waitForTimeout(1500);await p.evaluate(()=>document.querySelector('.gPlantAll').click());await p.waitForTimeout(7500);
await p.evaluate(()=>{document.querySelector('.jAqua')&&(document.querySelector('.jAqua').hidden=false)});await p.waitForTimeout(1200);
await p.waitForSelector('#sheet.on',{timeout:6000}).then(()=>p.click('#sheetClose'),()=>{});
let bad=0;
for(const [w,h] of [[320,568],[360,640],[375,667],[360,740],[390,760],[412,870],[430,932],[600,960],[820,1180],[1280,720],[844,390]]){
 await p.setViewportSize({width:w,height:h});await p.waitForTimeout(700);
 const r=await p.evaluate(()=>{const R=e=>e&&e.getBoundingClientRect().width>2&&e.getBoundingClientRect(),hit=(a,b)=>a&&b&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2;
  const T={gerai:'#fmStall',gua:'#fmCave',mancing:'.jEnter',harian:'.dlTile',akuarium:'.jAqua',tanam:'.gPlantAll',matlamat:'.goalCard',plus:'.gZoom',coin:'#coins'};const o=[];
  const t=Object.entries(T).map(([k,s])=>[k,R(document.querySelector(s))]).filter(x=>x[1]),L=[...document.querySelectorAll('.terrace .plotBtn b')].map((e,i)=>['P'+(i+1),R(e)]);
  t.forEach(([k,a],i)=>{L.forEach(([n,b])=>hit(a,b)&&o.push(k+'×'+n));t.slice(i+1).forEach(([n,b])=>hit(a,b)&&o.push(k+'×'+n))});return o.join(' ')||'clear'});
 if(/matlamat×(?!P)|(?:gerai|gua|mancing|harian|akuarium|tanam|plus|coin)×matlamat/.test(r)||/×P[1-4]\b/.test(r)&&r.split(' ').some(x=>/^(gerai|gua|mancing|harian|akuarium|matlamat)×P[1-4]$/.test(x)))bad++;console.log(w+'x'+h,r);await p.screenshot({path:`${out}/sz-${w}x${h}.png`})}
console.log('free plot labels covered on',bad,'sizes');if(bad)throw Error('a tile covers a free plot');await b.close()})().catch(e=>{console.log('TEST ERROR',e.message);process.exit(1)});
