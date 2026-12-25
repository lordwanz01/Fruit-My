// Owner trial of all seven HD films at 9:16, 9:19.5 and 9:20: the right file in 1080 x 1920, its length,
// a picture from the top edge to the bottom edge (no empty band) and words that never overlap.
const {chromium}=require('playwright');const {Client}=require('pg');const out=process.argv[2]||'.';
const NAMES={4:'kristal-legendary',5:'buah-legendary',8:'pet-legendary',6:'buah-mythic',9:'pet-mythic',7:'buah-secret',10:'pet-secret'};
(async()=>{const c=new Client({database:process.env.TEST_DB});await c.connect();const b=await chromium.launch();const errs=[];
const one=async([name,W,H])=>{const ctx=await b.newContext({viewport:{width:W,height:H},isMobile:true,hasTouch:true});await ctx.route(/supabase\.(co|com)/,r=>r.abort());
 await ctx.addInitScript(()=>{for(const [k,v] of [['tutorial_off','{"on":true}'],['news_seen','{"off":true}'],['zoom_tip2','{"on":true}'],['push_ask','{"asked":1}']])localStorage.setItem('guest_play_'+k,v)});
 const p=await ctx.newPage(),lab=await b.newPage();p.on('pageerror',e=>errs.push(name+' '+e.message));
 const home=async()=>{await p.waitForSelector('#loading.done',{timeout:30000,state:'attached'});await p.waitForTimeout(2500);for(let i=0;i<3;i++)if(await p.$('#sheet.on')){await p.click('#sheetClose');await p.waitForTimeout(400)}};
 // colour of the edges of the screen: mean brightness, and how much picture (spread) is in each band
 const bands=async file=>{const png=(await p.screenshot(file?{path:file}:{})).toString('base64');return lab.evaluate(async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);
  const band=(a,z)=>{const y0=Math.round(i.height*a),d=x.getImageData(0,y0,i.width,Math.max(1,Math.round(i.height*(z-a)))).data;let n=0,s=0,q=0,dark=0;for(let k=0;k<d.length;k+=4){const v=Math.max(d[k],d[k+1],d[k+2]);n++;s+=v;q+=v*v;if(v<16)dark++}return{mean:Math.round(s/n),spread:Math.round(Math.sqrt(q/n-(s/n)**2)),dark:Math.round(100*dark/n)}};
  return {top:band(0,.03),mid:band(.62,.8),low:band(.92,1)}},png)};
 await p.goto('http://127.0.0.1:'+process.env.PORT+'/play/');await p.click('[data-c="guest"]');await home();
 await c.query('insert into private.admins(user_id) select user_id from public.player_state on conflict do nothing');await p.reload();await home();
 await p.tap('#fmCave');await p.waitForFunction(()=>/KETUK/.test(document.querySelector('#cvHit')?.textContent));await p.waitForTimeout(600);
 console.log(name,'before a find',JSON.stringify(await bands(`${out}/hd-${W}-idle.png`)));
 for(const i of [4,5,8,6,9,7,10]){await p.tap('#cvBag');await p.waitForTimeout(250);await p.$eval('[data-how="0"]',e=>e.click());await p.$$eval('.cave figure img',(e,i)=>e[i].click(),i);
  for(let k=0;k<3;k++){await p.waitForTimeout(600);await p.tap('#cvHit')}
  await p.waitForFunction(()=>document.querySelector('.cvCinema'),null,{timeout:12000});const t0=Date.now();await p.waitForTimeout(250);const spoil=await p.$eval('.cvStone',e=>e.src.split('/').pop());
  await p.waitForFunction(()=>document.querySelector('.cvHeld'),null,{timeout:14000});const long=(Date.now()-t0)/1000;await p.waitForTimeout(900);const px=await bands(`${out}/hd-${W}-${i}.png`);
  const r=await p.evaluate(()=>{const R=s=>document.querySelector(s)?.getBoundingClientRect(),f=document.querySelector('.cvFilm'),b=R('.cvFilm'),st=R('.cvStage'),hit=(a,b)=>!!(a&&b&&a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom),o=R('.cave output'),l=R('.fdrCine'),h=R('#cvHit'),pz={left:b.left,right:b.right,top:b.top+b.height*.13,bottom:b.top+b.height*.63};
   return{file:f.src.split('/').pop(),size:f.videoWidth+'x'+f.videoHeight,sec:f.duration,ratio:+(b.height/b.width).toFixed(3),lost:f.getVideoPlaybackQuality().droppedVideoFrames,words:document.querySelector('.cave output').innerText.replace(/\s+/g,' '),overlap:[hit(o,h),hit(l,o),hit(l,h),hit(l,pz),hit(o,pz),hit(R('.cave header h2'),R('#cvBag'))].some(Boolean),scene:[st.top,innerHeight-st.bottom].join()}});
  const empty=[px.top,px.mid,px.low].some(z=>z.spread<4||z.dark>70);
  const ok=r.file===NAMES[i]+'.mp4?v=hd1'&&r.size==='1080x1920'&&r.ratio===1.778&&!r.overlap&&!empty&&spoil==='batu-3.webp';
  console.log(ok?'OK':'TEST ERROR',name,NAMES[i],r.size,r.sec+' s (shown '+long.toFixed(1)+')','lost',r.lost,'|',r.words,'| overlap',r.overlap,'| bands top/mid/low',[px.top,px.mid,px.low].map(z=>z.mean+'~'+z.spread+' dark '+z.dark+'%').join(', '))}
 await ctx.close()};
try{await Promise.all([['9:16',360,640],['9:19.5',390,845],['9:20',412,916]].map(one))}catch(e){console.log('TEST ERROR',e.message)}
console.log('errors:',errs.join(' | ')||'none');await c.end();await b.close()})();
