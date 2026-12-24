// One active game per account: the same guest opened in two tabs. The older tab is
// stopped with "Akaun dibuka di tempat lain" and can take the account back.
const {chromium}=require('playwright');
const out=process.argv[2]||'.',URL0='http://127.0.0.1:'+(process.env.PORT||8080)+'/play/?online=1';
const log=(...a)=>console.log(...a);
(async()=>{
 const b=await chromium.launch(),errors=[];
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await ctx.route(/supabase\.(co|com)/,r=>r.abort());
 await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
 const open=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));return p};
 const closeSheets=async p=>{for(let i=0;i<3;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(300)}}};
 try{
  const A=await open();await A.goto(URL0);await A.click('[data-c="guest"]');await A.waitForSelector('#loading.done',{timeout:20000});
  await A.waitForTimeout(1200);await closeSheets(A);
  const act=async p=>{await p.click('#btnRoll');await p.waitForTimeout(400);await p.click('#rpRoll');await p.waitForTimeout(3500);
    const moved=!!await p.$('.sessionMoved');const name=moved?'':(await p.textContent('#rpName').catch(()=>'')).trim();
    if(!moved){await p.click('#rpClose').catch(()=>{});await p.waitForTimeout(300)}
    return moved?'stopped':(name?'rolled '+name:'no result')};
  log('A acts alone:',await act(A));
  const B=await open();await B.goto(URL0);await B.waitForSelector('#loading.done',{timeout:20000});await B.waitForTimeout(1200);await closeSheets(B);
  log('B opened the same account:',await B.textContent('#pName'));
  log('A acts after B opened:',await act(A));
  await A.waitForSelector('.sessionMoved',{timeout:5000});
  log('A screen:',(await A.textContent('.smCard h2')).trim());
  await A.screenshot({path:out+'/session-moved.png'});
  log('B still plays:',await act(B));
  await Promise.all([A.waitForNavigation(),A.click('#smHere')]);await A.waitForSelector('#loading.done',{timeout:20000});await A.waitForTimeout(1200);await closeSheets(A);
  log('A took it back:',await act(A),'| B now:',await act(B));
  await B.waitForSelector('.sessionMoved',{timeout:5000});log('B shows the screen:',!!await B.$('.sessionMoved'));
 }catch(e){log('TEST CRASH',e)}
 log('errors:',errors.join(' | ')||'none');await b.close();
})();
