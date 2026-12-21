const {chromium}=require('playwright');
const out=process.argv[2]||'.',URL0='http://127.0.0.1:8080/play/?online=1';
const log=(...a)=>console.log(...a);
async function page(b,name){
 const ctx=await b.newContext({viewport:{width:412,height:870},isMobile:true,hasTouch:true});
 // Safety: a test must never reach a real Supabase project.
 await ctx.route(/supabase\.(co|com)/,r=>{console.error('BLOCKED real Supabase request',r.request().url());return r.abort()});
 const p=await ctx.newPage();p.errors=[];
 p.on('pageerror',e=>p.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errors.push(m.text())});
 p.on('dialog',d=>d.accept());return p;
}
// After loading, a brand-new garden is asked to choose a farmer once (male here).
const ready=async p=>{await p.waitForSelector('#loading.done',{timeout:20000});
 const go=await p.waitForSelector('#farmerGo',{timeout:1500}).catch(()=>null);
 if(go){console.log('  farmer chooser:',await p.$eval('#sheetBody h2',e=>e.textContent));await go.click();await p.waitForTimeout(400)}};
const toast=p=>p.waitForTimeout(500).then(()=>p.textContent('#toast'));
async function openProfile(p){await p.click('#btnProfile');await p.waitForSelector('#acct .btnrow',{timeout:5000})}
(async()=>{
 const b=await chromium.launch();
 // ---- device A: new guest
 const A=await page(b);
 // this browser already finished/hid the LOCAL playtest tutorial: a new online account must still get the farmer choice
 await A.context().addInitScript(()=>{if(!localStorage.getItem('guest_play_tutorial'))localStorage.setItem('guest_play_tutorial','{"done":["plant","grow"],"hidden":true,"farmer":true}')});
 await A.goto(URL0);
 await A.waitForSelector('.ld-account button');await A.screenshot({path:out+'/online-1-choose.png'});
 await A.click('[data-c="guest"]');await ready(A);
 log('A tag:',await A.textContent('#pTag'),'| name:',await A.textContent('#pName'),'| coins:',await A.textContent('#coinVal'));
 log('A tutorial:',(await A.$eval('.tutorial',e=>e.innerText)).replace(/\n/g,' '));
 // gameplay is refused by the server in Phase 2A
 await A.click('.plotBtn >> nth=0');await A.waitForSelector('#plotCard .seed');await A.click('#plotCard .seed');
 log('A plant toast:',await toast(A));
 // rename + gender saved online
 await A.click('#scrim').catch(()=>{});await A.waitForTimeout(600);
 await openProfile(A);await A.screenshot({path:out+'/online-2-profile-guest.png'});
 await A.fill('#farmerName','Kak Durian');await A.click('#rename');log('A rename toast:',await toast(A));
 await A.click('#farmer');await A.waitForSelector('[data-gender="female"]');await A.click('[data-gender="female"]');await A.waitForTimeout(500);
 await A.reload();await ready(A);
 log('A after reload:',await A.textContent('#pName'),'| gender saved:',await A.evaluate(()=>document.querySelector('#farmer').classList.contains('boy')?'male':'female'));
 // tampering from the console: direct RPC with a forged action
 log('A forged collect:',JSON.stringify(await A.evaluate(async()=>{
   const k=JSON.parse(localStorage.getItem('fruitmy.online.auth'));
   const call=(fn,body)=>fetch('http://127.0.0.1:54321/rest/v1/rpc/'+fn,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+k.access_token},body:JSON.stringify(body)}).then(r=>r.json());
   const rev=(await call('game_load',{})).revision;
   const r=await fetch('http://127.0.0.1:54321/rest/v1/rpc/game_action',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+k.access_token},body:JSON.stringify({p_type:'collect',p_revision:rev,p_args:{plot:0,coins:999999},p_request:crypto.randomUUID()})});
   const j=await r.json();return {code:j.code,error:j.error,coins:j.state?.coins};})));
 // link Google -> same garden
 await openProfile(A);await Promise.all([A.waitForURL(/code=/),A.click('[data-a="link"]')]);await ready(A);
 log('A after link:',await A.textContent('#pTag'),'|',await A.textContent('#pName'));
 await openProfile(A);await A.screenshot({path:out+'/online-3-profile-google.png'});
 log('A account text:',(await A.textContent('#acct')).trim().slice(0,90));
 // ---- device B: sign in with the same Google account -> same garden
 const B=await page(b);await B.goto(URL0);await B.waitForSelector('.ld-account button');
 await B.click('[data-c="google"]');await ready(B);
 log('B (2nd device) :',await B.textContent('#pTag'),'|',await B.textContent('#pName'));
 // ---- device C: another guest tries to link the SAME Google account
 const C=await page(b);await C.goto(URL0);await C.waitForSelector('.ld-account button');await C.click('[data-c="guest"]');await ready(C);
 const cName=await C.textContent('#pName');
 await openProfile(C);await Promise.all([C.waitForURL(/error_code=/),C.click('[data-a="link"]')]);await ready(C);
 log('C link conflict toast:',await toast(C),'| still own garden:',(await C.textContent('#pName'))===cName,await C.textContent('#pTag'));
 // logout -> back to the account choice
 await openProfile(B);await B.click('[data-a="out"]');await B.waitForSelector('.ld-account button');log('B logout -> choose screen shown');
 for(const [n,p] of [['A',A],['B',B],['C',C]])log(n,'errors:',p.errors.length?p.errors:'none');
 await b.close();
})().catch(e=>{console.error('TEST CRASH',e);process.exit(1)});
