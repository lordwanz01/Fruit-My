// Top-left Harian + Akuarium tiles (under FRUIT MY BETA) and the small +/− under settings
// never cover a plot, at three phone sizes.
const {chromium}=require('playwright');
const {Client}=require('pg');
const out=process.argv[2]||'.',URL0='http://127.0.0.1:'+(process.env.PORT||8080)+'/play/';
const log=(...a)=>console.log(...a);
async function q(sql,v){const c=new Client({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'});await c.connect();const r=await c.query(sql,v);await c.end();return r.rows}
(async()=>{
 const b=await chromium.launch();const errors=[];
 for(const vp of [{width:360,height:740},{width:390,height:844},{width:412,height:915}]){
  const ctx=await b.newContext({viewport:vp,isMobile:true,hasTouch:true});
  await ctx.route(/supabase\.(co|com)/,r=>r.abort());
  await ctx.addInitScript(()=>(localStorage.setItem('guest_play_tutorial_off','{"on":true}'),localStorage.setItem('guest_play_news_seen','{"off":true}'),localStorage.setItem('guest_play_zoom_tip2','{"on":true}')));
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  try{
   await p.goto(URL0);await p.click('[data-c="guest"]');await p.waitForSelector('#loading.done',{timeout:20000});
   const [{user_id:me}]=await q('select user_id from public.player_profiles order by public_id desc limit 1');
   await q('insert into private.jetty_player(uid) values ($1) on conflict do nothing',[me]);
   await q('insert into private.jetty_bag(uid,item,qty,best,worth) values ($1,3,1,100,10) on conflict do nothing',[me]);
   await p.reload();await p.waitForSelector('#loading.done',{timeout:20000});
   await p.waitForSelector('.sideTiles .jAqua:not([hidden])',{timeout:15000}).catch(()=>{});await p.waitForTimeout(1500);
   for(let i=0;i<3;i++){if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}}
   await p.evaluate(()=>document.querySelector('.svn button')?.click());await p.waitForTimeout(300);
   const r=await p.evaluate(()=>{
    const R=e=>e.getBoundingClientRect(),hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
    // the pedestal of a plot is the lower part of its button
    const plots=[...document.querySelectorAll('.plotBtn')].map(e=>{const r=R(e);return{left:r.left+r.width*.1,right:r.right-r.width*.1,top:r.top+r.height*.35,bottom:r.bottom}});
    const items=['.dlTile','.jAqua','.gZoom','#testflag','#btnSettings'].map(s=>[s,document.querySelector(s)]).filter(([,e])=>e&&!e.hidden);
    return items.map(([s,e])=>{const r=R(e);return s+' '+Math.round(r.left)+','+Math.round(r.top)+'-'+Math.round(r.right)+','+Math.round(r.bottom)+(plots.some(p=>hit(r,p))?' COVERS A PLOT':'')}).join(' | ');
   });
   log(vp.width+'x'+vp.height+':',r);
   await p.screenshot({path:out+'/layout-'+vp.width+'.png'});
  }catch(e){log('TEST CRASH',e)}
  await ctx.close();
 }
 log('errors:',errors.join(' | ')||'none');await b.close();
})();
