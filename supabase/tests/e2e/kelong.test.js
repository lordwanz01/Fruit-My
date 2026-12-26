// Kelong Malam: hidden while closed, bait, a whole song played with real taps, pause, result, a lost song, small screens.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
(async()=>{const c=new Client({database:process.env.TEST_DB});await c.connect();const q=(s,a)=>c.query(s,a).then(r=>r.rows);
const b=await chromium.launch();const errs=[],bad=[];const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await ctx.route(/supabase\.(co|com)/,r=>r.abort());
await ctx.addInitScript(()=>{for(const [k,v] of [['tutorial_off','{"on":true}'],['news_seen','{"off":true}'],['zoom_tip2','{"on":true}'],['push_ask','{"asked":1}']])localStorage.setItem('guest_play_'+k,v)});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400&&/webp|\.js|\.css/.test(r.url()))bad.push(r.url())});
const text=s=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ').trim()).catch(()=>'-');const wait=ms=>p.waitForTimeout(ms);const shot=n=>p.screenshot({path:out+'/kelong-'+n+'.png'});
const must=(ok,m)=>{console.log(ok?'ok -':'TEST ERROR',m)};
const home=async()=>{await p.waitForSelector('#loading.done',{timeout:20000,state:'attached'});await wait(2500);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await wait(400)}};
const jetty=async()=>{await p.waitForSelector('#hud .jEnter',{timeout:15000});await p.$eval('#hud .jEnter',e=>e.click());await p.waitForSelector('dialog.jetty #jCast',{timeout:20000});await wait(700)};
const fits=async n=>{const r=await p.evaluate(()=>{const d=document.querySelector('dialog.jetty').getBoundingClientRect(),B=[...document.querySelectorAll('dialog.jetty button')].filter(b=>b.offsetParent&&!b.closest('.niSeeds'));
 const cut=B.filter(b=>{const r=b.getBoundingClientRect();return r.left<d.left-3||r.right>d.right+3||r.top<d.top-3||r.bottom>d.bottom+3}).map(b=>b.id||b.innerText);
 const hit=B.filter(b=>{const r=b.getBoundingClientRect(),e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !(e&&(b===e||b.contains(e)))}).map(b=>b.id||b.innerText);return [...cut.map(x=>'cut '+x),...hit.map(x=>'covered '+x)]});must(!r.length,n+' fits'+(r.length?': '+r:''))};
// plays the song from its token: err = how far off each tap is (ms)
const play=async(err,until=1e9)=>{const tok=(await q('select night_token from private.sea_player'))[0].night_token;
 await p.evaluate(([tok,err,until])=>import('./v1/jeti/kelong.js').then(K=>{
  const cv=document.querySelector('.seaNight canvas'),notes=K.chart(tok).filter(n=>n.k!==K.PUFF);window.botDone=0;
  // the song clock is read from its progress line, so a pause does not confuse the bot
  const bar=document.querySelector('.niSong i');let i=0,seen=0,at=0;
  const tick=()=>{if(!cv.isConnected||!document.querySelector('.niSong'))return;const t=parseFloat(bar.style.width||0)/100*K.SONG;if(t!==seen){seen=t;at=performance.now()}
   const now=seen+(document.querySelector('.niRest')?0:performance.now()-at);
   while(i<notes.length&&notes[i].t+err<=now&&notes[i].t<until){const n=notes[i++],r=cv.getBoundingClientRect();cv.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:i,clientX:r.left+r.width*(n.l*2+1)/6,clientY:r.top+r.height*.76}));window.botDone=i}
   setTimeout(tick,4)};tick()}),[tok,err,until])};
try{
await p.goto('http://127.0.0.1:'+(process.env.PORT||8080)+'/play/');await p.click('[data-c="guest"]');await home();
const u=(await q('select user_id from public.player_state'))[0].user_id;await q('select private.sea_open()');
await q('insert into private.jetty_player(uid) values ($1) on conflict do nothing',[u]);await q('insert into private.jetty_bag select $1,x,1,10,20 from generate_series(0,8) x on conflict do nothing',[u]);
await q("insert into public.player_seeds(user_id,fruit_id,mutation,count) values ($1,'betik','normal',25),($1,'nanas','normal',30) on conflict (user_id,fruit_id,mutation) do update set count=excluded.count",[u]);
await p.reload();await home();await jetty();await p.tap('#seaGo');await wait(500);
must(/Akan datang/.test(await text('.seaPin:nth-of-type(4)')),'closed: Kelong Malam says coming soon');
await p.tap('#seaBack');await wait(400);await p.tap('#jIndex');await wait(400);must(/\/46/.test(await text('.jWorld h2')),'closed: '+await text('.jWorld h2'));
await q('select private.kelong_open()');await p.reload();await home();await jetty();await p.tap('#seaGo');await wait(500);await shot('map');
must(/9 \/ 10/.test(await text('.seaPin:nth-of-type(4)')),'needs 10 kinds: '+await text('.seaPin:nth-of-type(4)'));
await p.tap('.seaPin:nth-of-type(4)');await wait(500);must(/Tangkap 10 jenis ikan/.test(await text('.jNews')),'told what is missing');
await q('insert into private.jetty_bag values ($1,9,1,10,20)',[u]);await p.reload();await home();await jetty();await p.tap('#seaGo');await wait(500);
await p.tap('.seaPin:nth-of-type(4)');await wait(700);await shot('sail');await p.waitForSelector('#niStart');await wait(500);await shot('intro');await fits('intro 390x844');
for(const [w,h] of [[320,568],[844,390]]){await p.setViewportSize({width:w,height:h});await wait(300);await shot('intro-'+w);await fits(`intro ${w}x${h}`)}
await p.setViewportSize({width:390,height:844});await wait(300);
await p.tap('.seaTop .helpQ');await p.waitForSelector('.helpDlg[open]');await wait(300);await shot('help');must(await p.evaluate(()=>[...document.querySelectorAll('.helpPic img')].filter(i=>i.naturalWidth).length)===3,'help card');await p.tap('.helpDlg [data-ok]');await wait(200);
// one good song with bait, and a rest in the middle
await p.tap('[data-bait="betik"]');await p.tap('#niStart');await p.waitForSelector('.niIntro',{state:'detached'});await play(8);
await wait(3500);await fits('song');await shot('song1');
await p.setViewportSize({width:320,height:568});await wait(300);await fits('song 320x568');await shot('song-320');await p.setViewportSize({width:390,height:844});
await p.tap('#niPause');await wait(300);await shot('rest');const held=await p.evaluate(()=>window.botDone);await wait(1200);must(held===await p.evaluate(()=>window.botDone),'the song waits while resting');
await p.tap('#niGo');await wait(700);await shot('count');
await wait(14000);await shot('song2');await wait(5000);await shot('song2b');await wait(8000);await shot('song3');await wait(3000);await shot('song3b');
await p.waitForSelector('.seaGot, .jReveal',{timeout:30000});for(let i=0;i<4&&await p.$('.jReveal');i++){await wait(1700);await p.tap('.jGo');await wait(500)}await wait(900);await shot('result');
console.log('result:',await text('.seaGot'));await fits('result');
const row=(await q('select night_best,night_day is not null d from private.sea_player'))[0];must(row.night_best>=90&&row.d,'rank S on the server: '+row.night_best+'%');
must((await q("select count from public.player_seeds where fruit_id='betik'"))[0].count===15,'10 seeds were the bait');
must((await q('select count(*)::int n from private.jetty_bag where item>=30'))[0].n>=1&&Number((await q('select coins from public.player_state'))[0].coins)>=500,'catches in the bag, S prize paid');
await p.setViewportSize({width:320,height:568});await wait(300);await fits('result 320x568');await shot('result-320');await p.setViewportSize({width:390,height:844});
// nobody taps: the lamp goes out
await p.tap('[data-b="0"]');await p.waitForSelector('#niStart');await p.tap('#niStart');await p.waitForSelector('.niIntro',{state:'detached'});await play(0,5000);await wait(9500);await shot('dim');
await p.waitForSelector('.seaGot',{timeout:30000});await wait(500);await shot('lost');must(/Lampu padam/.test(await text('.seaGot')),'lost: '+await text('.seaGot'));
// leaving in the middle
await p.tap('[data-b="0"]');await p.waitForSelector('#niStart');await p.tap('#niStart');await p.waitForSelector('.niIntro',{state:'detached'});await wait(1500);await p.tap('#niPause');await p.tap('#niQuit');await wait(500);must(!!await p.$('.seaMap'),'left the song: back on the map');
await p.tap('.seaPin:nth-of-type(2)');await wait(1800);must(!!await p.$('.seaSwamp'),'sailing on to Paya Bakau');await p.tap('#seaBack');await wait(400);await p.tap('#seaBack');await wait(500);
await p.tap('#jIndex');await wait(500);must(/\/54/.test(await text('.jWorld h2')),'collection: '+await text('.jWorld h2'));
}catch(e){console.log('TEST ERROR',e.message.slice(0,300));await shot('error')}
must(!errs.length&&!bad.length,'no page errors, no missing files '+errs+bad);await b.close();await c.end()})();
