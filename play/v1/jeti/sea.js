// FRUIT MY · Pengembaraan Laut, phase 1 (owner approved 2026-12-25): the sea map, Laut Dalam (dive) and
// Paya Bakau (traps). public.sea() decides every catch, trap and price; this file only plays and shows them.
import {sea as api} from '../src/online/backend.js';
import {names,tiers,colors,tier,kg,artSrc,icon,SEA_ART} from './catalog.js';
import {diveState,jellyX,fishX,depthAt,STEP_MS,FLOOR,MAX_STEPS} from './dive.js';
import {readPrefs,writePrefs} from '../src/preferences.js';
import {sfx} from '../src/audio/sfx.js';
import {haptics} from '../src/haptics.js';

const DIR='./v1/assets/laut/';
const num=n=>Number(n||0).toLocaleString('en-US');
const uuid=()=>crypto.randomUUID();
const css=()=>{if(!document.querySelector('link[href="./v1/jeti/sea.css"]')){const l=document.createElement('link');l.rel='stylesheet';l.href='./v1/jeti/sea.css';document.head.append(l)}};
const lowfx=()=>document.body.classList.contains('lowfx')||matchMedia('(prefers-reduced-motion:reduce)').matches;
// Simple drawings stand in until the artwork is in place (SEA_ART in catalog.js).
const G=(o,b)=>`<svg viewBox="0 0 64 64" class="seaDraw" style="${o}">${b}</svg>`;
const DRAW={
 bot:'<path d="M6 38h52l-8 14H14z" fill="#b5713a" stroke="#ffd98a" stroke-width="2"/><path d="M30 38V10l20 20H30" fill="#f4fbff" stroke="#2fa6a0" stroke-width="2"/>',
 bubu:'<ellipse cx="32" cy="40" rx="24" ry="14" fill="#a87436" stroke="#5c3a16" stroke-width="3"/><path d="M12 36c12 8 28 8 40 0M12 44c12 7 28 7 40 0M22 28v24M32 26v28M42 28v24" stroke="#5c3a16" stroke-width="2" fill="none"/><circle cx="50" cy="22" r="7" fill="#ff7a59" stroke="#fff" stroke-width="2"/>',
 'bubu-penuh':'<ellipse cx="32" cy="42" rx="25" ry="15" fill="#c48a44" stroke="#5c3a16" stroke-width="3"/><path d="M12 38c12 8 28 8 40 0M22 30v26M32 28v28M42 30v26" stroke="#5c3a16" stroke-width="2" fill="none"/><path d="M18 26c-8-4-8-14 0-16 0 5 3 6 6 4 1 7-1 11-6 12zM46 26c8-4 8-14 0-16 0 5-3 6-6 4-1 7 1 11 6 12z" fill="#ff6a4a" stroke="#6b1408" stroke-width="2"/>',
 peti:'<path d="M8 30h48v24H8z" fill="#8a4b1d" stroke="#ffd36b" stroke-width="3"/><path d="M8 30c2-16 46-16 48 0" fill="#a75f27" stroke="#ffd36b" stroke-width="3"/><circle cx="32" cy="34" r="6" fill="#ffd36b"/>',
 'ikon-peta':'<circle cx="32" cy="32" r="27" fill="#0d5a66" stroke="#ffd36b" stroke-width="4"/><path d="M32 10l7 22-7 22-7-22z" fill="#ffd36b"/><path d="M32 10l7 22H25z" fill="#ff6a5a"/><circle cx="32" cy="32" r="4" fill="#063039"/>'};
const pic=(name,cls='')=>SEA_ART?`<img class="${cls}" alt="" draggable="false" src="${DIR+name}.webp">`:G('',DRAW[name.replace(/^bot-.*/,'bot')]);
const bg=name=>SEA_ART?` style="background-image:url(${DIR+name}.webp)"`:'';
const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?`${h}j ${m}m`:m?`${m}m ${String(s%60).padStart(2,'0')}s`:`${s}s`};

let skew=0; // server clock minus phone clock
const now=()=>Date.now()+skew;
const ready=s=>(s?.traps||[]).filter(t=>t.readyAt<=now()).length;
export const seaReady=state=>ready(state?.sea)>0;

const PLACES=[
 {id:'jeti',name:'Jeti Rimba',x:50,y:84},
 {id:'paya',name:'Paya Bakau',x:22,y:64},
 {id:'dalam',name:'Laut Dalam',x:76,y:55},
 {id:'',name:'Kelong Malam',x:24,y:40},
 {id:'',name:'Sungai Jeram',x:78,y:28},
 {id:'',name:'Palung Eclipse',x:48,y:13}];
const SPOTS=[[25,38],[73,36],[49,48],[21,60],[78,59],[50,71]];

/** The map button on the jetty, with a red mark while a trap is full. */
export function seaTile(ui){
 css();if(ui.state().sea?.now&&!skew)skew=ui.state().sea.now-Date.now();
 const n=ready(ui.state().sea);
 ui.$('.jWorld').insertAdjacentHTML('beforeend',`<button id="seaGo" type="button" class="seaTile">${pic('ikon-peta')}<small>Peta Laut</small>${n?`<i class="jDot">${n}</i>`:''}</button>`);
 ui.$('#seaGo').onclick=()=>{sfx.ui?.('open');map(ui)};
}

// One request at a time. A lost answer is asked again with the same id, so nothing is done twice.
let busy=false;
async function ask(ui,action,args={}){
 if(busy)return null;
 busy=true;const a={...args,request:uuid()};
 try{
  let r;
  for(let i=0;;i++)try{r=await api(action,a);break}catch(e){if(i>=2)throw e;await new Promise(ok=>setTimeout(ok,700*(i+1)))}
  if(r.sea){skew=r.sea.now-Date.now();if(r.bag)ui.merge(r)}
  if(r.error)ui.note(r.error);
  return r.error?null:r;
 }catch(e){console.warn(e);ui.note('Laut tidak dapat dihubungi. Cuba lagi.');return null}
 finally{busy=false}
}
let timer=0;
function screen(ui,cls,title,back,html){
 clearInterval(timer);const id=ui.clear(),w=ui.$('.jWorld');
 w.className='jWorld seaWorld '+cls;
 w.innerHTML=`${html}<div class="seaTop"><button id="seaBack" type="button" aria-label="Kembali"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${title}</h2><b class="seaCoin">${icon('coin')}<span>${num(ui.state().coins)}</span></b></div>`;
 ui.$('#seaBack').onclick=()=>{if(busy)return;clearInterval(timer);sfx.ui?.('tap');back()};
 return id;
}
function card(ui,html){
 ui.$('.seaCard')?.remove();
 ui.$('.jWorld').insertAdjacentHTML('beforeend',`<div class="seaCard"><button type="button" class="seaX" aria-label="Tutup"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${html}</div>`);
 ui.$('.seaX').onclick=()=>ui.$('.seaCard').remove();
 return ui.$('.seaCard');
}

// ---------------------------------------------------------------- map
let at='jeti';
export function map(ui){
 const s=ui.state().sea,open=p=>p.id==='jeti'||p.id&&s.kinds>=s.need[p.id],n=ready(s);
 const here=()=>PLACES.find(p=>p.id===at);
 const id=screen(ui,'seaMap','Peta Laut',()=>{at='jeti';ui.home()},`<div class="seaStage"${bg('peta')}>
  ${PLACES.map((p,i)=>`<button type="button" class="seaPin${open(p)?'':' off'}" data-p="${i}" style="left:${p.x}%;top:${p.y}%"><i></i><b>${p.name}</b><small>${!p.id?'Akan datang':open(p)?p.id==='dalam'&&s.best?'Rekod '+Math.floor(s.best/100)+' m':p.id==='paya'&&s.traps.length?s.traps.length+' bubu dipasang':'Pergi':`${s.kinds} / ${s.need[p.id]} jenis ikan`}</small>${p.id==='paya'&&n?`<em class="jDot">${n}</em>`:''}</button>`).join('')}
  <span class="seaBoat" style="left:${here().x}%;top:${here().y}%">${pic('bot-'+s.boat)}</span></div>
  <button type="button" id="seaShip" aria-label="Bot">${pic('bot-'+s.boat)}<span><b>Bot tahap ${s.boat}</b><small>${s.slots[s.boat-1]} bubu${s.boats[s.boat]?' · Naik taraf':''}</small></span></button>`);
 ui.$('#seaShip').onclick=()=>{sfx.ui?.('tap');ship(ui)};
 ui.d.querySelectorAll('.seaPin').forEach(b=>b.onclick=()=>{
  const p=PLACES[+b.dataset.p];
  if(b.classList.contains('off')){sfx.ui?.('tap');ui.note(p.id?`Tangkap ${s.need[p.id]} jenis ikan untuk ke ${p.name}. Anda ada ${s.kinds}.`:p.name+' akan dibuka dalam kemas kini akan datang.');return}
  if(ui.$('.seaMap').classList.contains('go'))return;
  const go=()=>{if(ui.session()!==id)return;at=p.id;p.id==='jeti'?ui.home():p.id==='paya'?swamp(ui):dive(ui)};
  if(at===p.id)return go();
  const boat=ui.$('.seaBoat');ui.$('.seaMap').classList.add('go');sfx.fishing('cast');haptics.buzz(20);
  boat.classList.toggle('left',p.x<here().x);boat.style.left=p.x+'%';boat.style.top=p.y+'%';
  setTimeout(go,lowfx()?120:900);
 });
}
function ship(ui){
 const s=ui.state().sea,next=s.boats[s.boat],el=card(ui,`<div class="seaShips">${s.boats.map((p,i)=>`<figure class="${i+1===s.boat?'on':i+1<s.boat?'had':''}">${pic('bot-'+(i+1))}<figcaption>Tahap ${i+1}<small>${s.slots[i]} bubu</small></figcaption></figure>`).join('')}</div>
  <p>${next?'Bot yang lebih baik boleh memasang lebih banyak bubu di Paya Bakau.':'Bot anda sudah tahap tertinggi.'}</p>${next?`<button type="button" class="seaGold" id="seaUp"${ui.state().coins<next?' disabled':''}>${icon('coin')} ${num(next)} · Naik ke tahap ${s.boat+1}</button>`:''}`);
 let sure=0;
 el.querySelector('#seaUp')?.addEventListener('click',async e=>{
  if(Date.now()-sure>3000){sure=Date.now();e.target.closest('button').textContent='Tekan sekali lagi untuk beli';return}
  if(await ask(ui,'boat',{level:s.boat+1,price:next})){sfx.ui?.('sell');haptics.buzz([30,30,60]);map(ui);ui.note(`Bot tahap ${s.boat+1}! Kini boleh pasang ${s.slots[s.boat]} bubu.`)}
 });
}

// ---------------------------------------------------------------- what was caught
/** Legendary and rarer play the full prize film first; then every catch on one card. */
function results(ui,list,head,buttons){
 const big=list.filter(c=>tier(c.id)>=4),film=()=>{
  const c=big.shift();if(c){ui.reveal({...c},film);return}
  screen(ui,'seaEnd',head.title,()=>map(ui),`<div class="seaGot"><h3>${head.big}</h3><p>${head.text}</p>${head.extra||''}
   <div class="seaList">${list.map((c,i)=>{const t=tier(c.id);return `<div class="seaFish" style="--tone:${colors[t]};--i:${i}">${c.record?'<em>REKOD</em>':c.first?'<em>BAHARU</em>':''}<img alt="" src="${artSrc(c.id)}"><b>${names[c.id]}</b><small>${tiers[t]} · ${kg(c.weight)}</small></div>`}).join('')}</div>
   <div class="seaBtns">${buttons.map((b,i)=>`<button type="button" class="${i?'':'seaGold'}" data-b="${i}">${b[0]}</button>`).join('')}</div></div>`);
  buttons.forEach((b,i)=>ui.$(`[data-b="${i}"]`).onclick=()=>{sfx.ui?.('tap');b[1]()});
  if(list.length){sfx.fishing('catch',Math.min(3,Math.max(...list.map(c=>tier(c.id)))));haptics.buzz([40,40,60])}
 };film();
 if(list.length){ui.g.checkAchievements?.();document.dispatchEvent(new CustomEvent('fm:catch'))}
}

// ---------------------------------------------------------------- Paya Bakau
export function swamp(ui){
 const s=ui.state().sea,slots=s.slots[s.boat-1];
 const id=screen(ui,'seaSwamp','Paya Bakau',()=>map(ui),`<div class="seaStage"${bg('paya')}>${SPOTS.map(([x,y],i)=>{
   const t=s.traps.find(t=>t.spot===i),full=t&&t.readyAt<=now(),hot=t?t.hot:s.hot.includes(i);
   return `<button type="button" class="seaSpot${t?full?' full':' set':''}${hot?' hot':''}" data-s="${i}" style="left:${x}%;top:${y}%" aria-label="Tempat ${i+1}">${hot?'<u></u><u></u><u></u>':''}${t?pic(full?'bubu-penuh':'bubu'):'<i>+</i>'}<small>${t?full?'Angkat!':clock(t.readyAt-now()):hot?'Berbuih':''}</small></button>`}).join('')}</div>
  <p class="seaHint">${ready(s)?'Bubu sudah penuh. Tekan untuk angkat!':s.traps.length<slots?`Tekan tempat kosong untuk pasang bubu <span>(${s.traps.length} / ${slots})</span>. Tempat berbuih beri 1 tangkapan lebih.`:'Semua bubu sudah dipasang. Main dahulu dan balik kemudian.'}</p>
  ${ui.g.isAdmin&&s.traps.some(t=>t.readyAt>now())?'<button type="button" id="seaNow">Penuhkan sekarang (owner)</button>':''}`);
 const nowBtn=ui.$('#seaNow');if(nowBtn)nowBtn.onclick=async()=>{if(await ask(ui,'ready'))swamp(ui)};
 timer=setInterval(()=>{
  if(ui.session()!==id)return clearInterval(timer);
  for(const t of s.traps){const el=ui.$(`[data-s="${t.spot}"]`);if(!el?.classList.contains('set'))continue;
   if(t.readyAt<=now()){if(!busy&&!ui.$('.seaCard'))swamp(ui);return}
   el.querySelector('small').textContent=clock(t.readyAt-now())}
 },1000);
 ui.d.querySelectorAll('.seaSpot').forEach(b=>b.onclick=async()=>{
  const spot=+b.dataset.s,t=s.traps.find(t=>t.spot===spot);if(busy)return;
  if(t&&t.readyAt<=now()){
   ui.$('.seaCard')?.remove();b.classList.add('lift');sfx.fishing('bite');haptics.buzz([30,60,30,60,30]);
   const [r]=await Promise.all([ask(ui,'lift',{spot}),new Promise(ok=>setTimeout(ok,lowfx()?100:750))]);
   if(!r){if(ui.session()===id)swamp(ui);return}
   results(ui,r.catches,{title:'Paya Bakau',big:`${r.catches.length} tangkapan!`,text:'Semua sudah masuk ke Beg Ikan anda.'},
    [[ready(ui.state().sea)?'Angkat bubu lain':'Pasang bubu lagi',()=>swamp(ui)],['Peta',()=>map(ui)]]);
   return;
  }
  sfx.ui?.('tap');
  if(t){
   const el=card(ui,`<h3>Bubu ${t.hours} jam</h3><p>Penuh dalam <b>${clock(t.readyAt-now())}</b>. Anda boleh keluar dari game, bubu tetap berjalan.</p><button type="button" id="seaPull">Batalkan bubu (tiada tangkapan)</button>`);
   let sure=0;el.querySelector('#seaPull').onclick=async e=>{if(Date.now()-sure>3000){sure=Date.now();e.target.textContent='Tekan sekali lagi untuk batal';return}if(await ask(ui,'cancel',{spot}))swamp(ui)};
   return;
  }
  if(s.traps.length>=slots){ui.note(s.boats[s.boat]?'Semua bubu sudah dipasang. Naik taraf bot untuk lebih banyak bubu.':'Semua bubu sudah dipasang.');return}
  const hot=s.hot.includes(spot),el=card(ui,`<h3>Pasang bubu</h3><p>Pilih berapa lama. ${hot?'Tempat berbuih: <b>+1 tangkapan</b>.':''}</p><div class="seaHours">${Object.entries(s.hours).map(([h,n])=>`<button type="button" data-h="${h}"><b>${h} jam</b><small>${n+hot} tangkapan</small></button>`).join('')}</div>`);
  el.querySelectorAll('[data-h]').forEach(x=>x.onclick=async()=>{if(await ask(ui,'set',{spot,hours:+x.dataset.h})){sfx.fishing('cast');haptics.buzz(30);swamp(ui)}});
 });
}

// ---------------------------------------------------------------- Laut Dalam
const sprites={};
function sprite(name){
 if(!SEA_ART)return null;
 if(!sprites[name]){sprites[name]=new Image();sprites[name].src=DIR+name+'.webp'}
 return sprites[name].complete&&sprites[name].naturalWidth?sprites[name]:null;
}
export async function dive(ui){
 ['kail','obor-1','obor-2','karang','bayang'].forEach(sprite);
 const id=screen(ui,'seaDive','Laut Dalam',()=>map(ui),`<div class="seaBg"><i${bg('dalam-1')}></i><i${bg('dalam-2')}></i><i${bg('dalam-3')}></i></div><canvas></canvas>
  <div class="seaHud"><span class="seaLives"><i></i><i></i><i></i></span><b id="seaDepth">0 m</b><span class="seaCaught">0 / 3</span></div><div class="seaRule"><i></i></div>
  <div class="seaIntro"><h3>Selam ke 100 m</h3><p>Seret jari ke kiri dan kanan.</p><ul><li>Elak obor-obor dan batu karang.</li><li>Sentuh bayang ikan untuk tangkap.</li><li>3 kali kena: ikan terakhir terlepas.</li><li>Makin dalam, makin berat ikannya.</li></ul><button type="button" class="seaGold" id="seaStart">SELAM</button></div>
  <button type="button" id="seaUpNow" hidden>TARIK NAIK</button>`);
 const cv=ui.$('canvas'),cx=cv.getContext('2d'),seen=readPrefs('sea_dive',{}).n||0;
 const start=ui.$('#seaStart');if(seen>=3)ui.$('.seaIntro').classList.add('short');
 paint(cx,cv,null,0,0);
 start.onclick=async()=>{
  start.disabled=true;start.textContent='Bersedia…';
  const r=await ask(ui,'dive');if(ui.session()!==id)return;
  if(!r){start.disabled=false;start.textContent='SELAM';return}
  writePrefs('sea_dive',{n:seen+1});ui.$('.seaIntro').remove();sfx.fishing('cast');haptics.buzz(30);
  play(ui,id,r.token,cv,cx);
 };
}
function play(ui,id,token,cv,cx){
 const f=diveState(token),world=ui.$('.jWorld'),up=ui.$('#seaUpNow'),back=ui.$('#seaBack'),layers=[...ui.d.querySelectorAll('.seaBg i')];
 const lives=[...ui.d.querySelectorAll('.seaLives i')],depth=ui.$('#seaDepth'),caught=ui.$('.seaCaught'),rule=ui.$('.seaRule i');
 let trace='',aim=500,px=500,py=0,next=performance.now()+STEP_MS,done=false,raf=0,shake=0,keys=0;
 ui.$('.seaRule').insertAdjacentHTML('beforeend',f.fish.map((x,i)=>`<u data-f="${i+1}" style="top:${x.y/FLOOR*100}%"></u>`).join(''));
 back.hidden=true;up.hidden=false;
 const point=e=>{const r=cv.getBoundingClientRect();aim=Math.max(0,Math.min(1000,(e.clientX-r.left)/r.width*1000))};
 cv.onpointerdown=e=>{cv.setPointerCapture?.(e.pointerId);point(e)};cv.onpointermove=e=>{if(e.buttons||e.pointerType==='mouse')point(e)};
 const key=e=>{const k=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;if(!k||!world.isConnected)return;e.preventDefault();keys=e.type==='keydown'?k:keys===k?0:keys};
 const hide=()=>{if(document.hidden)stop('up')};
 addEventListener('keydown',key);addEventListener('keyup',key);document.addEventListener('visibilitychange',hide);
 up.onclick=()=>stop('up');
 function step(){
  if(keys)aim=keys<0?0:1000;
  const c=keys<0?'1':keys>0?'2':aim<f.x-20?'1':aim>f.x+20?'2':'0';
  if(keys===0&&(aim===0||aim===1000))aim=f.x;
  px=f.x;py=f.y;trace+=c;const end=f.advance(c);
  if(f.event==='hit'){shake=8;world.classList.remove('hit');void world.offsetWidth;world.classList.add('hit');sfx.fishing('miss');haptics.buzz(140);lives.forEach((l,i)=>l.classList.toggle('off',i>=f.lives))}
  if(f.event==='fish'){sfx.fishing('bar',Math.min(5,2+f.got.length));haptics.buzz([30,30,50]);caught.textContent=f.got.length+' / 3';caught.classList.remove('pop');void caught.offsetWidth;caught.classList.add('pop')}
  f.fish.forEach((x,i)=>ui.$(`[data-f="${i+1}"]`)?.classList.toggle('on',f.got.includes(i+1)));
  if(end||trace.length>=MAX_STEPS)stop(end||'up');
 }
 function loop(t){
  if(ui.session()!==id)return tidy();
  if(done)return;
  if(t-next>600)next=t; // the phone stalled: carry on from here instead of jumping ahead
  while(t>=next&&!done){next+=STEP_MS;step()}
  const k=Math.max(0,Math.min(1,1-(next-t)/STEP_MS)),x=px+(f.x-px)*k,y=py+(f.y-py)*k;
  if(shake>0)shake--;
  paint(cx,cv,f,x,y,f.n-1+k,shake);
  const m=Math.floor(y/100)+' m';if(depth.textContent!==m)depth.textContent=m;
  rule.style.height=y/FLOOR*100+'%';
  layers[1].style.opacity=Math.max(0,Math.min(1,(y-2200)/2200));layers[2].style.opacity=Math.max(0,Math.min(1,(y-6000)/2400));
  raf=requestAnimationFrame(loop);
 }
 function tidy(){cancelAnimationFrame(raf);removeEventListener('keydown',key);removeEventListener('keyup',key);document.removeEventListener('visibilitychange',hide)}
 async function stop(how){
  if(done||!trace)return;
  done=true;tidy();up.hidden=true;world.classList.add('ending',how);
  if(how==='floor'){sfx.fishing('bar',5);haptics.buzz([40,40,80])}
  const wait=new Promise(ok=>setTimeout(ok,lowfx()?150:900));
  const r=await ask(ui,'finish',{token,trace});await wait;
  if(ui.session()!==id)return;
  if(!r)return map(ui);
  if(r.chest)ui.g.reloadJettyBalance?.();
  const m=Math.floor(r.depth/100),n=r.catches.length;
  results(ui,r.catches,{title:'Laut Dalam',big:r.outcome==='floor'?'Sampai ke dasar!':m+' meter'+(r.record?' · rekod baharu!':''),
   text:r.outcome==='snap'?(f.lost?'Tiga kali kena. Ikan terakhir terlepas.':'Tiga kali kena. Cuba elak lebih awal.'):n?`${n} ikan masuk ke Beg Ikan anda.`:'Tiada ikan kali ini. Sentuh bayang ikan semasa turun.',
   extra:r.chest?`<div class="seaChest">${pic('peti')}<b>+${num(r.chest)} coin</b><small>Peti dasar laut · sekali sehari</small></div>`:''},
   [['Selam lagi',()=>dive(ui)],['Peta',()=>map(ui)]]);
 }
 raf=requestAnimationFrame(loop);
}
// Everything in the water on one canvas. The hook stays at 26% from the top; 1000 units fill the width.
const bubbles=Array.from({length:26},(_,i)=>({x:(i*383)%1000,y:(i*617)%2400,r:3+i%5}));
function paint(cx,cv,f,x,y,n=0,shake=0){
 const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(cv.clientWidth*dpr),h=Math.round(cv.clientHeight*dpr);
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
 const u=w/1000,top=h*.26,Y=d=>top+(d-y)*u;
 cx.setTransform(1,0,0,1,shake?(shake%2?1:-1)*shake*u*2:0,0);cx.clearRect(-50,0,w+100,h);
 cx.fillStyle='#d8fbff';
 for(const b of bubbles){const by=((b.y-y*.7-n*6)%2400+2400)%2400;cx.globalAlpha=.1+b.r*.03;cx.beginPath();cx.arc(b.x*u,by*u,b.r*u,0,7);cx.fill()}
 cx.globalAlpha=1;
 if(!f)return;
 const put=(img,X,D,W,H,flip)=>{cx.save();cx.translate(X*u,Y(D));if(flip)cx.scale(-1,1);cx.drawImage(img,-W/2*u,-H/2*u,W*u,H*u);cx.restore()};
 const near=d=>Y(d)>-160*u&&Y(d)<h+160*u;
 f.rows.forEach((r,i)=>{
  if(!near(r.y))return;
  if(r.kind){
   const img=sprite('karang'),left=r.kind===1;
   if(img){put(img,left?r.w/2:1000-r.w/2,r.y,r.w,190,!left);return}
   cx.fillStyle='#d8577c';cx.strokeStyle='#ffc2a8';cx.lineWidth=5*u;cx.beginPath();const s=left?0:1000,q=left?1:-1;
   cx.moveTo(s*u,Y(r.y-85));for(let j=1;j<=5;j++)cx.lineTo((s+q*r.w*j/5.2)*u,Y(r.y+(j%2?-70:-45)*(1-j/7)));
   cx.lineTo((s+q*r.w)*u,Y(r.y));for(let j=5;j>=1;j--)cx.lineTo((s+q*r.w*j/5.2)*u,Y(r.y+(j%2?70:48)*(1-j/7)));cx.lineTo(s*u,Y(r.y+85));cx.closePath();cx.fill();cx.stroke();
  }else{
   const jx=jellyX(r,n),img=sprite(i%3===2?'obor-2':'obor-1'),p=1+Math.sin(n/6+i)*.05;
   if(img){put(img,jx,r.y,190*p,190/p);return}
   const X=jx*u,D=Y(r.y);cx.strokeStyle='#ff9ae0';cx.lineWidth=6*u;for(let j=-2;j<=2;j++){cx.beginPath();cx.moveTo(X+j*22*u,D);cx.quadraticCurveTo(X+(j*22+Math.sin(n/5+j)*16)*u,D+45*u,X+j*18*u,D+85*u);cx.stroke()}
   cx.fillStyle=i%3===2?'#8d5cf0':'#ff69c4';cx.beginPath();cx.ellipse(X,D-10*u,68*u*p,58*u/p,0,Math.PI,0);cx.closePath();cx.fill();cx.fillStyle='#fff8';cx.beginPath();cx.ellipse(X-22*u,D-38*u,14*u,8*u,-.5,0,7);cx.fill();
  }
 });
 const shadow=(X,D,k)=>{const img=sprite('bayang');if(img){put(img,X,D,210*k,210*k);return}
  cx.fillStyle='#06263fe6';cx.strokeStyle='#8ff4ff';cx.lineWidth=5*u;cx.beginPath();cx.ellipse(X*u,Y(D),72*k*u,34*k*u,0,0,7);cx.moveTo((X-64*k)*u,Y(D));cx.lineTo((X-104*k)*u,Y(D-34*k));cx.lineTo((X-104*k)*u,Y(D+34*k));cx.closePath();cx.fill();cx.stroke()};
 f.fish.forEach((s,i)=>{if(near(s.y)&&!f.got.includes(i+1)&&f.lost!==i+1)shadow(fishX(s,n),s.y+Math.sin(n/9)*8,1)});
 // line, caught fish and hook
 cx.strokeStyle='#fff8dc';cx.lineWidth=4*u;cx.beginPath();cx.moveTo(500*u,0);cx.quadraticCurveTo(x*u,top*.4,x*u,top-40*u);cx.stroke();
 f.got.forEach((_,i)=>shadow(x+(i%2?70:-70),y-90-i*46,.5));
 if(f.n<f.safe&&Math.floor(n)%4<2)cx.globalAlpha=.35;
 const img=sprite('kail');
 if(img)put(img,x,y,130,130);
 else{cx.strokeStyle='#ffd36b';cx.lineWidth=11*u;cx.lineCap='round';cx.beginPath();cx.moveTo(x*u,Y(y-45));cx.lineTo(x*u,Y(y+12));cx.arc((x-20)*u,Y(y+12),20*u,0,Math.PI);cx.stroke();cx.fillStyle='#fff3b0';cx.beginPath();cx.arc(x*u,Y(y-48),12*u,0,7);cx.fill()}
 cx.globalAlpha=1;
}
