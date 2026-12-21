// Local guest playtest (default /play/): must still work exactly as before, plus the tutorial.
const {chromium}=require('playwright');
const out=process.argv[2]||'.';
(async()=>{
 const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:412,height:870},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const p=await ctx.newPage();const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const reqs=[];p.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:8080'))reqs.push(r.url())});
 await p.goto('http://127.0.0.1:8080/play/');
 await p.waitForSelector('#loading.done',{timeout:20000});
 const t=async()=>p.$eval('.tutorial',e=>e.innerText).catch(()=>'(none)');
 console.log('tag:',await p.textContent('#pTag'),'| tutorial:',(await t()).replace(/\n/g,' '));
 await p.screenshot({path:out+'/local-1-start.png'});
 // plant the free seed in plot 1
 await p.click('.plotBtn >> nth=0');await p.waitForSelector('#plotCard .seed');await p.click('#plotCard .seed');
 await p.waitForTimeout(600);console.log('after plant:',(await t()).replace(/\n/g,' '));
 // fast-forward: wait for maturity is 30s; instead check the bubble then check grow via clock? just wait
 await p.waitForTimeout(31000);console.log('after 31s:',(await t()).replace(/\n/g,' '));
 await p.waitForTimeout(10500);
 await p.click('#btnCollect');await p.waitForTimeout(800);
 console.log('after collect:',(await t()).replace(/\n/g,' '),'coins',await p.textContent('#coinVal'));
 // finish the tutorial: roll -> seeds -> pets; the 10-coin reward is paid once
 await p.click('#btnRoll');await p.waitForTimeout(400);await p.click('#rpRoll');await p.waitForTimeout(1500);await p.click('#rpClose');await p.waitForTimeout(400);
 console.log('after roll:',(await t()).replace(/\n/g,' '));
 await p.click('[data-panel="seeds"]');await p.waitForTimeout(500);await p.click('#sheetClose');await p.waitForTimeout(400);
 console.log('after seeds:',(await t()).replace(/\n/g,' '));
 await p.click('[data-panel="pets"]');await p.waitForTimeout(900);
 console.log('after pets:',(await t()).replace(/\n/g,' '),'| toast:',await p.textContent('#toast'),'| coins',await p.textContent('#coinVal'));
 await p.click('#sheetClose');await p.waitForTimeout(400);
 console.log('second reward attempt:',JSON.stringify(await p.evaluate(async()=>{const m=await import('/play/v1/src/guest.js');const s=JSON.parse(localStorage.getItem('fruitmy.play.guest.v1'));return m.guestAction({type:'tutorialReward',revision:s.revision})})).slice(0,80));
 await p.click('#btnProfile');await p.waitForTimeout(500);
 console.log('profile level line:',await p.$eval('#sheetBody .lead',e=>e.textContent));
 await p.click('#sheetClose');await p.waitForTimeout(400);
 // character: gender + colour persist locally
 await p.click('#farmer');await p.waitForSelector('[data-gender="female"]');await p.click('[data-gender="female"]');await p.waitForTimeout(400);
 const save=await p.evaluate(()=>JSON.parse(localStorage.getItem('fruitmy.play.guest.v1')));
 console.log('local save gender:',save.state.gender,'revision',save.revision,'coins',save.state.coins);
 await p.screenshot({path:out+'/local-2-character.png'});
 await p.reload();await p.waitForSelector('#loading.done');
 console.log('after reload tutorial:',(await t()).replace(/\n/g,' '));
 console.log('external requests:',reqs.filter(u=>!u.startsWith('data:')).length?reqs:'none');
 console.log('errors:',errors.length?errors:'none');
 await b.close();
})().catch(e=>{console.error('TEST CRASH',e);process.exit(1)});
