// Garden drag / pinch / double-tap reset, a drag never opens a plot; the roll bar sits above a
// readable chat line at the bottom.
const {chromium}=require('playwright');
const out=process.argv[2]||'.',URL0='http://127.0.0.1:'+(process.env.PORT||8080)+'/play/';
const log=(...a)=>console.log(...a);
const ready=async p=>{await p.waitForSelector('#loading.done',{timeout:20000});
 const go=await p.waitForSelector('#farmerGo',{timeout:1500}).catch(()=>null);if(go){await go.click();await p.waitForTimeout(400)}
 for(let i=0;i<3;i++){if(await p.waitForSelector('#sheet.on',{timeout:2500}).catch(()=>null)){await p.click('#sheetClose');await p.waitForTimeout(400)}}};
(async()=>{
 const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await ctx.route(/supabase\.(co|com)/,r=>r.abort());
 await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
 const p=await ctx.newPage();p.errors=[];
 p.on('pageerror',e=>p.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errors.push(m.text())});
 try{
  await p.goto(URL0);await p.click('[data-c="guest"]');await ready(p);
  const box=async()=>p.$eval('.terrace',e=>{const r=e.getBoundingClientRect();return Math.round(r.left)+','+Math.round(r.top)+' w'+Math.round(r.width)});
  log('start:',await box());
  const cdp=await ctx.newCDPSession(p);
  const touch=async(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
  const covers=()=>p.$eval('.terrace',e=>{const r=e.getBoundingClientRect();return r.left<=0.5&&r.right>=innerWidth-0.5&&r.top<=0.5});
  // at normal size a drag does not move the picture off the screen
  await touch('touchStart',[{x:200,y:400}]);for(let i=1;i<=8;i++){await touch('touchMove',[{x:200+i*15,y:400+i*10}]);await p.waitForTimeout(16)}await touch('touchEnd',[]);
  await p.waitForTimeout(300);log('drag at 1x:',await box(),'| covers screen',await covers());
  // + zooms (in steps), − is off at normal size
  log('buttons at 1x: + on',!await p.$eval('.gZoom [data-z="1"]',e=>e.disabled),'| − off',await p.$eval('.gZoom [data-z="-1"]',e=>e.disabled));
  for(let i=0;i<3;i++){await p.click('.gZoom [data-z="1"]');await p.waitForTimeout(350)}
  log('after + x3:',await box(),'| covers',await covers(),'| + off at max',await p.$eval('.gZoom [data-z="1"]',e=>e.disabled));
  const sx=150,sy=300;
  await touch('touchStart',[{x:sx,y:sy}]);for(let i=1;i<=10;i++){await touch('touchMove',[{x:sx+i*40,y:sy+i*30}]);await p.waitForTimeout(16)}await touch('touchEnd',[]);
  await p.waitForTimeout(400);log('after big drag:',await box(),'| covers',await covers(),'| sheet opened',!!await p.$('#sheet.on'));
  await p.screenshot({path:out+'/view-zoom.png'});
  // a two-finger pinch does nothing now
  await touch('touchStart',[{x:155,y:400,id:1},{x:235,y:400,id:2}]);for(let i=1;i<=6;i++){await touch('touchMove',[{x:155-i*10,y:400,id:1},{x:235+i*10,y:400,id:2}]);await p.waitForTimeout(16)}await touch('touchEnd',[]);
  await p.waitForTimeout(300);log('after pinch (no change):',await box());
  for(let i=0;i<3;i++){await p.click('.gZoom [data-z="-1"]');await p.waitForTimeout(350)}
  log('after − x3:',await box());
  // tap still opens a plot
  await p.click('.plotBtn >> nth=0');await p.waitForTimeout(500);log('tap opens plot:',!!await p.$('#sheet.on'));
  if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}
  await p.screenshot({path:out+'/view-normal.png'});
  // auto roll on: roll bar above a full chat line
  await p.click('#btnAuto');await p.waitForTimeout(2500);
  if(await p.$('#rollMini[data-state=minimized]')===null){await p.click('#rpMin').catch(()=>{});await p.waitForTimeout(800)}
  const r=await p.evaluate(()=>{const a=document.getElementById('rollMini').getBoundingClientRect(),c=document.getElementById('chat').getBoundingClientRect(),l=document.getElementById('chatLast');return{mini:Math.round(a.top)+'-'+Math.round(a.bottom)+' w'+Math.round(a.width),chat:Math.round(c.top)+'-'+Math.round(c.bottom)+' w'+Math.round(c.width),last:getComputedStyle(l).display,text:l.textContent.slice(0,40)}});
  log('roll bar / chat:',JSON.stringify(r));
  await p.screenshot({path:out+'/view-bottom.png'});
 }catch(e){log('TEST CRASH',e)}
 log('errors:',p.errors.join(' | ')||'none');
 await b.close();
})();
