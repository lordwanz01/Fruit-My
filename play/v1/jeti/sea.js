// FRUIT MY · Pengembaraan Laut, phase 1 (owner approved 2026-12-25): the sea map, Laut Dalam (dive) and
// Paya Bakau (traps). public.sea() decides every catch, trap and price; this file only plays and shows them.
import {helpButton} from '../src/ui/help.js';
import {sea as api} from '../src/online/backend.js';
import {names,tiers,colors,tier,kg,artSrc,icon,SEA_HAVE} from './catalog.js';
import {diveState,jellyX,twinX,sharkX,fishX,pearlX,pearlY,midY,zoneOf,STEP_MS,FLOOR,MAX_STEPS,ZONES,FLOW,JELLY,LEFT,RIGHT,GATE,TWIN,SHARK,SHIELD,MAGNET} from './dive.js';
import {night} from './night.js';
import {readPrefs,writePrefs} from '../src/preferences.js';
import {sfx} from '../src/audio/sfx.js';
import {haptics} from '../src/haptics.js';

const DIR='./v1/assets/laut/';
const num=n=>Number(n||0).toLocaleString('en-US');
const uuid=()=>crypto.randomUUID();
const css=()=>{if(!document.querySelector('link[href="./v1/jeti/sea.css"]')){const l=document.createElement('link');l.rel='stylesheet';l.href='./v1/jeti/sea.css';document.head.append(l)}};
const lowfx=()=>document.body.classList.contains('lowfx')||matchMedia('(prefers-reduced-motion:reduce)').matches;
// Simple drawings stand in until the artwork is in place (SEA_HAVE in catalog.js).
const G=(o,b)=>`<svg viewBox="0 0 64 64" class="seaDraw" style="${o}">${b}</svg>`;
const DRAW={
 bot:'<path d="M6 38h52l-8 14H14z" fill="#b5713a" stroke="#ffd98a" stroke-width="2"/><path d="M30 38V10l20 20H30" fill="#f4fbff" stroke="#2fa6a0" stroke-width="2"/>',
 bubu:'<ellipse cx="32" cy="40" rx="24" ry="14" fill="#a87436" stroke="#5c3a16" stroke-width="3"/><path d="M12 36c12 8 28 8 40 0M12 44c12 7 28 7 40 0M22 28v24M32 26v28M42 28v24" stroke="#5c3a16" stroke-width="2" fill="none"/><circle cx="50" cy="22" r="7" fill="#ff7a59" stroke="#fff" stroke-width="2"/>',
 'bubu-penuh':'<ellipse cx="32" cy="42" rx="25" ry="15" fill="#c48a44" stroke="#5c3a16" stroke-width="3"/><path d="M12 38c12 8 28 8 40 0M22 30v26M32 28v28M42 30v26" stroke="#5c3a16" stroke-width="2" fill="none"/><path d="M18 26c-8-4-8-14 0-16 0 5 3 6 6 4 1 7-1 11-6 12zM46 26c8-4 8-14 0-16 0 5-3 6-6 4-1 7 1 11 6 12z" fill="#ff6a4a" stroke="#6b1408" stroke-width="2"/>',
 peti:'<path d="M8 30h48v24H8z" fill="#8a4b1d" stroke="#ffd36b" stroke-width="3"/><path d="M8 30c2-16 46-16 48 0" fill="#a75f27" stroke="#ffd36b" stroke-width="3"/><circle cx="32" cy="34" r="6" fill="#ffd36b"/>',
 lari:'<ellipse cx="32" cy="38" rx="18" ry="13" fill="#ff7a4d" stroke="#5a1608" stroke-width="3"/><path d="M16 32C6 28 4 18 10 12c1 6 6 8 10 6 0 6-1 10-4 14zM48 32c10-4 12-14 6-20-1 6-6 8-10 6 0 6 1 10 4 14z" fill="#ff7a4d" stroke="#5a1608" stroke-width="3"/><path d="M17 46l-8 8M22 50l-5 9M47 46l8 8M42 50l5 9" stroke="#5a1608" stroke-width="3"/><circle cx="26" cy="33" r="3.500" fill="#fff"/><circle cx="38" cy="33" r="3.500" fill="#fff"/><circle cx="26" cy="33" r="1.600"/><circle cx="38" cy="33" r="1.600"/>',
 buntal:'<path d="M32 6l4 8 8-5 0 9 9-1-4 8 9 4-8 5 5 8-9 0 0 9-8-4-6 8-6-8-8 4 0-9-9 0 5-8-8-5 9-4-4-8 9 1 0-9 8 5z" fill="#8bdc5a" stroke="#20451a" stroke-width="3"/><circle cx="24" cy="29" r="4" fill="#fff"/><circle cx="40" cy="29" r="4" fill="#fff"/><circle cx="24" cy="29" r="2"/><circle cx="40" cy="29" r="2"/><path d="M25 42c4-4 10-4 14 0" stroke="#20451a" stroke-width="3" fill="none"/>',
 'ikon-peta':'<circle cx="32" cy="32" r="27" fill="#0d5a66" stroke="#ffd36b" stroke-width="4"/><path d="M32 10l7 22-7 22-7-22z" fill="#ffd36b"/><path d="M32 10l7 22H25z" fill="#ff6a5a"/><circle cx="32" cy="32" r="4" fill="#063039"/>'};
const has=name=>SEA_HAVE.has(name);
const pic=(name,cls='')=>has(name)?`<img class="${cls}" alt="" draggable="false" src="${DIR+name}.webp">`:G('',DRAW[name.replace(/^bot-.*/,'bot')]);
const bg=name=>has(name)?` style="background-image:url(${DIR+name}.webp)"`:'';
const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?`${h}j ${m}m`:m?`${m}m ${String(s%60).padStart(2,'0')}s`:`${s}s`};

let skew=0; // server clock minus phone clock
const now=()=>Date.now()+skew;
const ready=s=>(s?.traps||[]).filter(t=>t.readyAt<=now()).length;
export const seaReady=state=>ready(state?.sea)>0;

const PLACES=[
 {id:'jeti',name:'Jeti Rimba',x:54,y:82,b:[76,100]},
 {id:'paya',name:'Paya Bakau',x:23,y:68,b:[52,71]},
 {id:'dalam',name:'Laut Dalam',x:76,y:62,b:[75,59]},
 {id:'kelong',name:'Kelong Malam',x:23,y:44,b:[37,47]},
 {id:'',name:'Sungai Jeram',x:77,y:41},
 {id:'',name:'Palung Eclipse',x:50,y:25}]; // x, y: name plate; b: where the boat waits
const SPOTS=[[50,34],[28,46],[73,46],[50,56],[25,68],[75,68]];

/** The map button on the jetty, with a red mark while a trap is full. */
export function seaTile(ui){
 css();if(ui.state().sea?.now&&!skew)skew=ui.state().sea.now-Date.now();
 const n=ready(ui.state().sea);
 ui.$('.jWorld').insertAdjacentHTML('beforeend',`<button id="seaGo" type="button" class="seaTile${has('ikon-peta')?' art':''}">${pic('ikon-peta')}<small>Peta Laut</small>${n?`<i class="jDot">${n}</i>`:''}</button>`);
 ui.$('.jWorld').classList.add('hasSea');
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
function screen(ui,cls,title,back,html,help=''){
 clearInterval(timer);const id=ui.clear(),w=ui.$('.jWorld');
 w.className='jWorld seaWorld '+cls;
 w.innerHTML=`${html}<div class="seaTop"><button id="seaBack" type="button" aria-label="Kembali"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${title}</h2>${help?helpButton(help):''}<b class="seaCoin">${icon('coin')}<span>${num(ui.state().coins)}</span></b></div>`;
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
const KIT={screen,ask,results,pic,bg,num,lowfx,DIR,map:ui=>map(ui)}; // for Kelong Malam (night.js)
export function map(ui){
 const s=ui.state().sea,need={...s.need,kelong:s.kelong?.need},soon=p=>!p.id||p.id==='kelong'&&!s.kelong,open=p=>p.id==='jeti'||!soon(p)&&s.kinds>=need[p.id],n=ready(s);
 const here=()=>PLACES.find(p=>p.id===at);
 const id=screen(ui,'seaMap','Peta Laut',()=>{at='jeti';ui.home()},`<div class="seaStage"${bg('peta')}>
  ${PLACES.map((p,i)=>`<button type="button" class="seaPin${open(p)?'':' off'}" data-p="${i}" style="left:${p.x}%;top:${p.y}%"><i></i><b>${p.name}</b><small>${soon(p)?'Akan datang':open(p)?p.id==='kelong'&&s.kelong.best?'Rekod '+s.kelong.best+'%':p.id==='dalam'&&s.best?'Rekod '+Math.floor(s.best/100)+' m':p.id==='paya'&&s.traps.length?s.traps.length+' bubu dipasang':'Pergi':`${s.kinds} / ${need[p.id]} jenis ikan`}</small>${p.id==='paya'&&n?`<em class="jDot">${n}</em>`:''}</button>`).join('')}
  <span class="seaBoat" style="left:${here().b[0]}%;top:${here().b[1]}%">${pic('bot-'+s.boat)}</span></div>
  <button type="button" id="seaShip" aria-label="Bot">${pic('bot-'+s.boat)}<span><b>Bot tahap ${s.boat}</b><small>${s.slots[s.boat-1]} bubu${s.boats[s.boat]?' · Naik taraf':''}</small></span></button>`,'sea');
 ui.$('#seaShip').onclick=()=>{sfx.ui?.('tap');ship(ui)};
 ui.d.querySelectorAll('.seaPin').forEach(b=>b.onclick=()=>{
  const p=PLACES[+b.dataset.p];
  if(b.classList.contains('off')){sfx.ui?.('tap');ui.note(!soon(p)?`Tangkap ${need[p.id]} jenis ikan untuk ke ${p.name}. Anda ada ${s.kinds}.`:p.name+' akan dibuka dalam kemas kini akan datang.');return}
  if(ui.$('.seaMap').classList.contains('go'))return;
  const go=()=>{if(ui.session()!==id)return;at=p.id;p.id==='jeti'?ui.home():p.id==='paya'?swamp(ui):p.id==='kelong'?night(ui,KIT):dive(ui)};
  if(at===p.id)return go();
  const boat=ui.$('.seaBoat');ui.$('.seaMap').classList.add('go');sfx.fishing('cast');haptics.buzz(20);
  const from=here(),ends=[from.b,p.b],near=from.id==='jeti',way=near||p.id==='jeti'?[[94,98],[93,84],[84,76],[57,70]]:[]; // around the island, not over it
  if(!near)way.reverse();
  const path=[ends[0],...way,ends[1]],calm=lowfx(),legs=path.slice(1).map((q,i)=>Math.hypot(q[0]-path[i][0],(q[1]-path[i][1])*1.78)),all=legs.reduce((a,b)=>a+b,0)||1;
  let run=0;const at2=[0,...legs.map(l=>(run+=l)/all)],ms=calm?120:way.length?1500:900;
  if(!calm){boat.animate(path.map((q,i)=>({left:q[0]+'%',top:q[1]+'%',offset:Math.min(1,at2[i])})),{duration:ms,easing:'ease-in-out',fill:'forwards'});
   path.slice(1).forEach((q,i)=>setTimeout(()=>boat.classList.toggle('left',q[0]<path[i][0]),at2[i]*ms))}
  setTimeout(go,ms);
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
   <div class="seaList">${list.map((c,i)=>{const t=tier(c.id);return `<div class="seaFish" style="--tone:${colors[t]};--i:${i}">${c.record?'<em>REKOD</em>':c.first?'<em>BAHARU</em>':''}<img alt="" src="${artSrc(c.id)}"><b>${names[c.id]}</b><small>${tiers[t]}<br>${kg(c.weight)}</small></div>`}).join('')}</div>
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
  ${ui.g.isAdmin&&s.traps.some(t=>t.readyAt>now())?'<button type="button" id="seaNow">Penuhkan sekarang (owner)</button>':''}`,'paya');
 const nowBtn=ui.$('#seaNow');if(nowBtn)nowBtn.onclick=async()=>{if(await ask(ui,'ready'))swamp(ui)};
 timer=setInterval(()=>{
  if(ui.session()!==id)return clearInterval(timer);
  for(const t of s.traps){const el=ui.$(`[data-s="${t.spot}"]`);if(!el?.classList.contains('set'))continue;
   if(t.readyAt<=now()){if(!busy&&!ui.$('.seaCard,.seaRun,.lift'))swamp(ui);return}
   el.querySelector('small').textContent=clock(t.readyAt-now())}
 },1000);
 ui.d.querySelectorAll('.seaSpot').forEach(b=>b.onclick=async()=>{
  const spot=+b.dataset.s,t=s.traps.find(t=>t.spot===spot);if(busy||ui.$('.lift,.seaRun'))return;
  if(t&&t.readyAt<=now()){
   ui.$('.seaCard')?.remove();b.classList.add('lift');sfx.fishing('bite');haptics.buzz([30,60,30,60,30]);
   const total=s.hours[t.hours]+(t.hot?1:0);let kept=total;
   await new Promise(ok=>setTimeout(ok,lowfx()?100:650));if(ui.session()!==id)return;
   if(!lowfx())kept=await scramble(ui,id,total);
   if(ui.session()!==id)return;
   const r=await ask(ui,'lift',{spot,kept});
   if(!r){if(ui.session()===id)swamp(ui);return}
   results(ui,r.catches,{title:'Paya Bakau',big:kept>=total&&total>1?'Semua dapat!':`${r.catches.length} tangkapan!`,text:kept<total?`${r.catches.length} daripada ${total} sempat ditangkap. Lebih pantas lain kali!`:'Semua sudah masuk ke Beg Ikan anda.'},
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

// The trap opens and the catches run for it: tap them before they are gone. Puffer fish cost time.
// The server never gives more than the trap held, so this can only be played, not cheated.
function scramble(ui,id,total){
 return new Promise(done=>{
  const all=[...Array(total).fill('lari'),...Array(total>1?2:1).fill('buntal')];
  ui.$('.jWorld').insertAdjacentHTML('beforeend',`<div class="seaRun"><h3>Tangkap sebelum lari!</h3><p>Jangan sentuh ikan buntal.</p><div class="seaClock"><i></i></div>${all.map((k,i)=>`<button type="button" class="${k}" data-i="${i}" aria-label="${k==='lari'?'Tangkap':'Ikan buntal'}">${pic(k)}</button>`).join('')}</div>`);
  const box=ui.$('.seaRun'),bar=box.querySelector('.seaClock i'),W=box.clientWidth,H=box.clientHeight,size=Math.max(60,W*.18),low=H*.2,TIME=5200+total*700;
  const speed=W*(.62+total*.1)/1000;
  const run=[...box.querySelectorAll('button')].map((el,i)=>{const a=Math.PI*2*(i/all.length)+Math.random();el.style.width=el.style.height=size+'px';return {el,x:W/2,y:H*.55,vx:Math.cos(a)*speed*(.8+Math.random()*.5),vy:Math.sin(a)*speed*(.8+Math.random()*.5),turn:400+Math.random()*700,on:true,bad:all[i]==='buntal'}});
  let kept=0,left=TIME,last=performance.now(),over=false;
  const end=()=>{if(over)return;over=true;box.classList.add('out');for(const c of run)if(c.on&&!c.bad)c.el.classList.add('gone');setTimeout(()=>{box.remove();done(kept)},kept===total?450:700)};
  for(const c of run)c.el.onpointerdown=e=>{e.preventDefault();if(over||!c.on)return;
   if(c.bad){left-=1500;c.el.classList.remove('no');void c.el.offsetWidth;c.el.classList.add('no');sfx.fishing('miss');haptics.buzz(120);return}
   c.on=false;kept++;c.el.classList.add('got');sfx.fishing('bar',Math.min(5,kept+1));haptics.buzz(35);if(kept===total)end()};
  (function move(t){
   if(over)return;if(ui.session()!==id){over=true;return done(0)}
   const dt=Math.min(50,Math.max(0,t-last));last=t;left-=dt;bar.style.width=Math.max(0,left/TIME*100)+'%';
   for(const c of run){if(!c.on)continue;c.turn-=dt;
    if(c.turn<0){const a=Math.atan2(c.vy,c.vx)+(Math.random()-.5)*2.6,v=Math.hypot(c.vx,c.vy);c.vx=Math.cos(a)*v;c.vy=Math.sin(a)*v;c.turn=300+Math.random()*700}
    c.x+=c.vx*dt;c.y+=c.vy*dt;
    if(c.x<size/2||c.x>W-size/2){c.vx=-c.vx;c.x=Math.max(size/2,Math.min(W-size/2,c.x))}
    if(c.y<low||c.y>H-size*.7){c.vy=-c.vy;c.y=Math.max(low,Math.min(H-size*.7,c.y))}
    c.el.style.transform=`translate(${c.x-size/2}px,${c.y-size/2}px)`}
   if(left<=0)return end();requestAnimationFrame(move)
  })(last);
 });
}

// ---------------------------------------------------------------- Laut Dalam
const sprites={};
function sprite(name){
 if(!has(name))return null;
 if(!sprites[name]){sprites[name]=new Image();sprites[name].src=DIR+name+'.webp'}
 return sprites[name].complete&&sprites[name].naturalWidth?sprites[name]:null;
}
const POWER=[{pic:'kuasa-perisai',name:'PERISAI',col:'#7df3ff'},{pic:'kuasa-magnet',name:'MAGNET MUTIARA',col:'#ff8ad8'},{pic:'kuasa-turbo',name:'TURBO',col:'#ffd23f'}];
const DRIFT=[[0,11500],[8000,21000],[17500,FLOOR]];
const ZONE=[['ZON 1','Laut Cerah'],['ZON 2','Jerung dan arus'],['ZON 3','Laut Gelap']];
export async function dive(ui){
 ['kail','obor-1','obor-2','karang','bayang','jerung','mutiara',...POWER.map(p=>p.pic)].forEach(sprite);
 const s=ui.state().sea;
 const id=screen(ui,'seaDive','Laut Dalam',()=>map(ui),`<div class="seaBg"><i${bg('dalam-1')}></i><i${bg('dalam-2')}></i><i${bg('dalam-3')}></i></div><canvas></canvas>
  <div class="seaHud"><span class="seaLives"><i></i><i></i><i></i></span><b id="seaDepth">0 m</b><span class="seaCaught"><i class="f"></i><em>0</em><i class="p"></i><em>0</em></span></div>
  <div class="seaRule"><i></i>${ZONES.map(z=>`<s style="top:${z/FLOOR*100}%"></s>`).join('')}</div>
  <div class="seaIntro"><h3>Berani sampai 300 m?</h3><p>Seret jari ke kiri dan kanan.</p><ul><li><b>Bayang ikan</b>: sentuh untuk tangkap, sampai 5 ekor.</li><li><b>Mutiara</b>: 1 mutiara = ${s.pearl} coin (baki hari ini ${num(s.pearlLeft)}).</li><li><b>Kuasa</b>: perisai, magnet dan turbo.</li><li><b>Kena 3 kali</b>: separuh ikan dan mutiara terlepas. Tarik naik sebelum terlambat!</li></ul>${s.best?`<p class="seaBest">Rekod anda: ${Math.floor(s.best/100)} m</p>`:''}<button type="button" class="seaGold" id="seaStart">SELAM</button></div>
  <button type="button" id="seaUpNow" hidden>TARIK NAIK</button>`,'dalam');
 const cv=ui.$('canvas'),cx=cv.getContext('2d'),seen=readPrefs('sea_dive2',{}).n||0;
 const start=ui.$('#seaStart');if(seen>=3)ui.$('.seaIntro').classList.add('short');
 paint(cx,cv,null,0,0);
 start.onclick=async()=>{
  start.disabled=true;start.textContent='Bersedia…';
  const r=await ask(ui,'dive');if(ui.session()!==id)return;
  if(!r){start.disabled=false;start.textContent='SELAM';return}
  writePrefs('sea_dive2',{n:seen+1});ui.$('.seaIntro').remove();sfx.fishing('cast');haptics.buzz(30);
  play(ui,id,r.token,cv,cx,s.best);
 };
}
function play(ui,id,token,cv,cx,best){
 const f=diveState(token),world=ui.$('.jWorld'),up=ui.$('#seaUpNow'),back=ui.$('#seaBack'),layers=[...ui.d.querySelectorAll('.seaBg i')];
 const lives=[...ui.d.querySelectorAll('.seaLives i')],depth=ui.$('#seaDepth'),[nFish,nPearl]=ui.d.querySelectorAll('.seaCaught em'),caught=ui.$('.seaCaught'),rule=ui.$('.seaRule i');
 const fx={shake:0,pops:[],best,low:lowfx()};
 let trace='',aim=500,px=500,py=0,next=performance.now()+STEP_MS,done=false,raf=0,keys=0,zone=-1,chain=0,chainAt=0;
 ui.$('.seaRule').insertAdjacentHTML('beforeend',f.gaps.map((g,k)=>g?.type==='fish'?`<u data-f="${g.i}" style="top:${midY(k)/FLOOR*100}%"></u>`:'').join(''));
 back.hidden=true;up.hidden=false;ui.$('.seaTop .helpQ').hidden=true;
 // A finger swipes from anywhere: the hook moves by the distance swiped (a little more), not to the finger. A mouse is followed.
 let hold=null;const GAIN=1.6;
 const clip=v=>Math.max(0,Math.min(1000,v));
 cv.onpointerdown=e=>{e.preventDefault();try{cv.setPointerCapture(e.pointerId)}catch{}hold={id:e.pointerId,x:e.clientX,from:f.x};aim=f.x};
 cv.onpointermove=e=>{const r=cv.getBoundingClientRect();if(e.pointerType==='mouse'){aim=clip((e.clientX-r.left)/r.width*1000);return}
  if(hold?.id!==e.pointerId)return;const want=hold.from+(e.clientX-hold.x)/r.width*1000*GAIN;aim=clip(want);if(aim!==want){hold.x=e.clientX;hold.from=aim}};
 cv.onpointerup=cv.onpointercancel=e=>{if(hold?.id===e.pointerId)hold=null};
 const key=e=>{const k=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;if(!k||!world.isConnected)return;e.preventDefault();keys=e.type==='keydown'?k:keys===k?0:keys};
 const hide=()=>{if(document.hidden)stop('up')};
 addEventListener('keydown',key);addEventListener('keyup',key);document.addEventListener('visibilitychange',hide);
 up.onclick=()=>stop('up');
 const pop=(text,col,big)=>{fx.pops.push({text,col,big,x:f.x,y:f.y-60,n:f.n});if(fx.pops.length>6)fx.pops.shift()};
 const flash=cls=>{world.classList.remove(cls);void world.offsetWidth;world.classList.add(cls)};
 function banner(z){
  ui.$('.seaZone')?.remove();world.insertAdjacentHTML('beforeend',`<div class="seaZone z${z}"><b>${ZONE[z][0]}</b><span>${ZONE[z][1]}</span></div>`);const el=ui.$('.seaZone');setTimeout(()=>el.remove(),1900);
  if(z){sfx.fishing('strain');haptics.buzz([40,40,40])}
 }
 function step(){
  if(keys)aim=keys<0?0:1000;
  const c=keys<0?'1':keys>0?'2':aim<f.x-26?'1':aim>f.x+26?'2':'0';
  if(keys===0&&(aim===0||aim===1000))aim=f.x;
  px=f.x;py=f.y;trace+=c;const end=f.advance(c);
  for(const e of f.events){
   if(e==='hit'){fx.shake=9;flash('hit');sfx.fishing('miss');haptics.buzz(150);lives.forEach((l,i)=>l.classList.toggle('off',i>=f.lives));world.classList.toggle('last',f.lives===1)}
   else if(e==='block'){fx.shake=5;pop('PERISAI PECAH','#7df3ff');sfx.fishing('strain');haptics.buzz(60)}
   else if(e==='near'){pop('NYARIS! +2','#ffe08a');sfx.fishing('reel',90);haptics.buzz(20)}
   else if(e==='fish'){pop('IKAN!','#8ff4ff',1);sfx.fishing('bar',5);haptics.buzz([30,30,60]);caught.classList.remove('pop');void caught.offsetWidth;caught.classList.add('pop')}
   else if(e==='power'){pop(POWER[f.power].name+'!',POWER[f.power].col,1);sfx.ui?.('shine');haptics.buzz([20,20,40]);if(f.power>MAGNET)flash('turbo')}
   else if(e==='pearl'){const t=performance.now();chain=t-chainAt<700?Math.min(5,chain+1):0;chainAt=t;sfx.fishing('bar',chain);haptics.buzz(8);pop('+1','#fff')}
  }
  if(f.events.length){nFish.textContent=f.fish.length;nPearl.textContent=f.pearls;f.fish.forEach(i=>ui.$(`[data-f="${i}"]`)?.classList.add('on'))}
  const z=zoneOf(f.y);if(z!==zone){zone=z;banner(z)}
  if(end||trace.length>=MAX_STEPS)stop(end||'up');
 }
 function loop(t){
  if(ui.session()!==id)return tidy();
  if(done)return;
  if(t-next>600)next=t; // the phone stalled: carry on from here instead of jumping ahead
  while(t>=next&&!done){next+=STEP_MS;step()}
  const k=Math.max(0,Math.min(1,1-(next-t)/STEP_MS)),x=px+(f.x-px)*k,y=py+(f.y-py)*k;
  if(fx.shake>0)fx.shake-=.5;
  paint(cx,cv,f,x,y,f.n-1+k,fx);
  const m=Math.floor(y/100)+' m';if(depth.textContent!==m)depth.textContent=m;
  rule.style.height=y/FLOOR*100+'%';
  layers[1].style.opacity=Math.max(0,Math.min(1,(y-8000)/3500));layers[2].style.opacity=Math.max(0,Math.min(1,(y-17500)/3500));
  // each zone's picture drifts up slowly while the hook sinks through it
  layers.forEach((l,i)=>{const [from,to]=DRIFT[i];if(y>=from&&y<=to+400)l.style.transform=`translate3d(-50%,${(-18*Math.min(1,(y-from)/(to-from))).toFixed(2)}%,0)`});
  raf=requestAnimationFrame(loop);
 }
 function tidy(){cancelAnimationFrame(raf);removeEventListener('keydown',key);removeEventListener('keyup',key);document.removeEventListener('visibilitychange',hide)}
 async function stop(how){
  if(done||!trace)return;
  done=true;tidy();up.hidden=true;world.classList.remove('last');world.classList.add('ending',how);
  if(how==='floor'){sfx.fishing('bar',5);haptics.buzz([40,40,80])}
  const wait=new Promise(ok=>setTimeout(ok,lowfx()?150:900));
  const r=await ask(ui,'finish',{token,trace});await wait;
  if(ui.session()!==id)return;
  if(!r)return map(ui);
  if(r.chest||r.pearlCoins)ui.g.reloadJettyBalance?.();
  const m=Math.floor(r.depth/100),n=r.catches.length;
  results(ui,r.catches,{title:'Laut Dalam',big:r.outcome==='floor'?'300 m! Sampai ke dasar!':m+' m'+(r.record?' · REKOD BAHARU!':''),
   text:r.outcome==='snap'?(f.lostFish?`Kena 3 kali! ${f.lostFish} ikan dan separuh mutiara terlepas.`:'Kena 3 kali! Separuh mutiara terlepas.'):n?`Selamat naik dengan ${n} ikan.`:'Tiada ikan kali ini. Sentuh bayang ikan semasa turun.',
   extra:`${r.chest?`<div class="seaChest">${pic('peti')}<b>+${num(r.chest)} coin</b><small>Peti dasar laut · sekali sehari</small></div>`:''}<div class="seaSum"><span><b>${r.pearls}</b>mutiara</span><span><b>+${num(r.pearlCoins)}</b>coin</span><span><b>${f.near}</b>nyaris</span></div>${r.pearls&&!r.sea.pearlLeft?'<p>Coin mutiara hari ini sudah penuh. Datang lagi esok!</p>':''}`},
   [['Selam lagi',()=>dive(ui)],['Peta',()=>map(ui)]]);
 }
 raf=requestAnimationFrame(loop);
}
// Everything in the water on one canvas. The hook stays at 24% from the top; 1000 units fill the width.
const bubbles=Array.from({length:30},(_,i)=>({x:(i*383)%1000,y:(i*617)%2400,r:3+i%5}));
function paint(cx,cv,f,x,y,n=0,fx={shake:0,pops:[]}){
 const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(cv.clientWidth*dpr),h=Math.round(cv.clientHeight*dpr);
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
 const u=w/1000,top=h*.24,Y=d=>top+(d-y)*u,seen=(h-top)/u,shake=Math.max(0,fx.shake);
 cx.setTransform(1,0,0,1,shake?Math.sin(n*9)*shake*u*3:0,0);cx.clearRect(-60,0,w+120,h);
 const boost=f?.boost>0;
 cx.fillStyle=cx.strokeStyle='#d8fbff';cx.lineWidth=3*u;
 for(const b of bubbles){const by=((b.y-y*.75-n*6)%2400+2400)%2400;cx.globalAlpha=.1+b.r*.03;cx.beginPath();if(boost){cx.moveTo(b.x*u,by*u);cx.lineTo(b.x*u,(by-150)*u);cx.stroke()}else{cx.arc(b.x*u,by*u,b.r*u,0,7);cx.fill()}}
 cx.globalAlpha=1;
 if(!f)return;
 const put=(img,X,D,W,H,flip)=>{cx.save();cx.translate(X*u,Y(D));if(flip)cx.scale(-1,1);cx.drawImage(img,-W/2*u,-H/2*u,W*u,H*u);cx.restore()};
 const near=d=>d>y-top/u-200&&d<y+seen+200;
 const glow=(X,D)=>{const R=165*u,a=X*u,b=Y(D),G=cx.createRadialGradient(a,b,0,a,b,R);G.addColorStop(0,'#ff8ad83d');G.addColorStop(.5,'#ff69c424');G.addColorStop(1,'#ff69c400');cx.fillStyle=G;cx.fillRect(a-R,b-R,R*2,R*2)};
 const dot=(X,D,R,col)=>{cx.fillStyle=col;cx.beginPath();cx.arc(X*u,Y(D),R*u,0,7);cx.fill()};
 // currents
 for(const c of f.flows){
  if(c.y>y+seen+100||c.y+FLOW<y-top/u-100)continue;
  const G=cx.createLinearGradient(0,Y(c.y),0,Y(c.y+FLOW));G.addColorStop(0,'#7be8ff00');G.addColorStop(.2,'#7be8ff2b');G.addColorStop(.8,'#7be8ff2b');G.addColorStop(1,'#7be8ff00');cx.fillStyle=G;cx.fillRect(-60,Y(c.y),w+120,FLOW*u);cx.strokeStyle='#d5fbff88';cx.lineWidth=7*u;cx.lineCap='round';cx.lineJoin='round';
  const dir=Math.sign(c.push);
  for(let i=0;i<14;i++){const X=(((i*271+dir*n*22)%1200)+1200)%1200-100,D=c.y+70+i*91;cx.beginPath();cx.moveTo((X-dir*70)*u,Y(D));cx.lineTo(X*u,Y(D));cx.moveTo((X-dir*26)*u,Y(D-22));cx.lineTo(X*u,Y(D));cx.lineTo((X-dir*26)*u,Y(D+22));cx.stroke()}
 }
 // own record
 if(fx.best>1500&&near(fx.best)&&y<fx.best+600){cx.setLineDash([24*u,16*u]);cx.strokeStyle='#ffe08a';cx.lineWidth=5*u;cx.beginPath();cx.moveTo(0,Y(fx.best));cx.lineTo(w,Y(fx.best));cx.stroke();cx.setLineDash([]);cx.fillStyle='#ffe08a';cx.font=`700 ${40*u}px JetiUI,sans-serif`;cx.textAlign='left';cx.fillText('Rekod anda',30*u,Y(fx.best)-16*u)}
 const coral=(left,W,D,i)=>{
  if(W<=0)return;const img=sprite('karang');if(img){put(img,left?W-320:1320-W,D,640,200,!left);return}
  cx.fillStyle=['#d8577c','#a44fc0','#4b5fd0'][zoneOf(D)];cx.strokeStyle='#ffc2d4';cx.lineWidth=5*u;cx.beginPath();const s=left?-60:1060,q=left?1:-1,L=W+60;
  cx.moveTo(s*u,Y(D-85));for(let j=1;j<=5;j++)cx.lineTo((s+q*L*j/5.2)*u,Y(D+(j%2?-72:-46)*(1-j/9)));
  cx.quadraticCurveTo((s+q*(L+14))*u,Y(D),(s+q*L*5/5.2)*u,Y(D+34));for(let j=4;j>=1;j--)cx.lineTo((s+q*L*j/5.2)*u,Y(D+(j%2?72:48)*(1-j/9)));cx.lineTo(s*u,Y(D+85));cx.closePath();cx.fill();cx.stroke();
 };
 const jelly=(jx,D,i)=>{
  const wild=i%3===2,img=sprite(wild?'obor-2':'obor-1'),p=1+Math.sin(n/6+i)*.05;
  if(img){wild?put(img,jx,D+32,184*p,169/p):put(img,jx,D+41,152*p,190/p);return} // the bell sits on the spot that stings; tentacles hang below
  const X=jx*u,E=Y(D);cx.strokeStyle='#ff9ae0';cx.lineWidth=6*u;for(let j=-2;j<=2;j++){cx.beginPath();cx.moveTo(X+j*22*u,E);cx.quadraticCurveTo(X+(j*22+Math.sin(n/5+j)*16)*u,E+42*u,X+j*18*u,E+76*u);cx.stroke()}
  cx.fillStyle=i%3===2?'#8d5cf0':'#ff69c4';cx.beginPath();cx.ellipse(X,E-8*u,66*u*p,56*u/p,0,Math.PI,0);cx.closePath();cx.fill();cx.fillStyle='#fff8';cx.beginPath();cx.ellipse(X-22*u,E-36*u,14*u,8*u,-.5,0,7);cx.fill();
 };
 const shark=(X,D,d)=>{
  const img=sprite('jerung');if(img){put(img,X,D,330,190,d<0);return}
  cx.save();cx.translate(X*u,Y(D));cx.scale(d*u,u);cx.fillStyle='#5b7894';cx.strokeStyle='#dbeeff';cx.lineWidth=5;cx.beginPath();cx.moveTo(150,0);cx.quadraticCurveTo(70,-62,-10,-46);cx.lineTo(-24,-92);cx.lineTo(-64,-36);cx.lineTo(-112,-14);cx.lineTo(-158,-64);cx.lineTo(-142,0);cx.lineTo(-158,44);cx.lineTo(-112,14);cx.quadraticCurveTo(0,62,60,42);cx.quadraticCurveTo(120,28,150,0);cx.closePath();cx.fill();cx.stroke();
  cx.fillStyle='#eaf6ff';cx.beginPath();cx.moveTo(142,6);cx.quadraticCurveTo(70,52,-40,30);cx.quadraticCurveTo(60,26,142,6);cx.fill();cx.fillStyle='#ff3b3b';cx.beginPath();cx.arc(92,-14,8,0,7);cx.fill();cx.restore();
 };
 const shadow=(X,D,k)=>{const img=sprite('bayang');if(img){put(img,X,D,210*k,210*k);return}
  cx.fillStyle='#06263fe6';cx.strokeStyle='#8ff4ff';cx.lineWidth=5*u;cx.beginPath();cx.ellipse(X*u,Y(D),72*k*u,34*k*u,0,0,7);cx.moveTo((X-64*k)*u,Y(D));cx.lineTo((X-104*k)*u,Y(D-34*k));cx.lineTo((X-104*k)*u,Y(D+34*k));cx.closePath();cx.fill();cx.stroke()};
 const gem=(X,D)=>{const img=sprite('mutiara');if(img){put(img,X,D,66,66);return}dot(X,D,25,'#fff6e0');dot(X,D,20,'#ffe3ef');dot(X-7,D-8,7,'#fff')};
 const orb=(g,D)=>{const P=POWER[g.power],img=sprite(P.pic),r=1+Math.sin(n/4)*.07;if(img){put(img,g.x,D,150*r,150*r);return}
  dot(g.x,D,66*r,P.col+'55');dot(g.x,D,52,'#04202f');cx.strokeStyle=P.col;cx.fillStyle=P.col;cx.lineWidth=8*u;cx.beginPath();cx.arc(g.x*u,Y(D),52*u,0,7);cx.stroke();
  cx.save();cx.translate(g.x*u,Y(D));cx.scale(u,u);cx.beginPath();if(g.power===SHIELD){cx.moveTo(0,-30);cx.lineTo(26,-18);cx.quadraticCurveTo(24,18,0,32);cx.quadraticCurveTo(-24,18,-26,-18);cx.fill()}else if(g.power===MAGNET){cx.lineWidth=14;cx.moveTo(-20,-26);cx.lineTo(-20,4);cx.arc(0,4,20,Math.PI,0,true);cx.lineTo(20,-26);cx.stroke()}else{cx.moveTo(8,-32);cx.lineTo(-20,6);cx.lineTo(-2,6);cx.lineTo(-8,32);cx.lineTo(20,-6);cx.lineTo(2,-6);cx.fill()}cx.restore()};
 const k0=Math.max(0,Math.floor((y-top/u-1700)/540)),k1=Math.min(f.rows.length-1,Math.ceil((y+seen-1200)/540));
 for(let k=k0;k<=k1;k++){
  const g=f.gaps[k];if(!g)continue;
  if(g.type==='pearl')for(let j=0;j<5;j++){if(f.taken.has(k*5+j))continue;let X=pearlX(g,j),D=pearlY(k,j);if(f.magnet>0&&Math.abs(D-y)<220){const q=1-Math.abs(D-y)/220;X+=(x-X)*q*.8}gem(X,D+Math.sin(n/6+j)*5)}
  else if(!f.taken.has(k*5)){if(g.type==='fish')shadow(fishX(g,n),midY(k)+Math.sin(n/9)*8,1);else orb(g,midY(k))}
 }
 for(let k=k0;k<=k1;k++){
  const r=f.rows[k];
  if(r.kind===LEFT)coral(true,r.w,r.y,k);else if(r.kind===RIGHT)coral(false,r.w,r.y,k);
  else if(r.kind===GATE){coral(true,r.g-r.h,r.y,k);coral(false,1000-r.g-r.h,r.y,k)}
  else if(r.kind===SHARK)shark(sharkX(r,y),r.y,r.d);
  else{jelly(jellyX(r,n),r.y,k);if(r.kind===TWIN)jelly(twinX(r,n),r.y,k+1)}
 }
 // the dark: only the lamp on the hook lights the way, but eyes and jellyfish glow
 const dark=Math.max(0,Math.min(1,(y-19000)/2600));
 if(dark){
  const gx=x*u,gy=top+260*u,R=1150*u,G=cx.createRadialGradient(gx,gy,150*u,gx,gy,R);G.addColorStop(0,'rgba(2,6,24,0)');G.addColorStop(.45,`rgba(2,6,24,${.35*dark})`);G.addColorStop(1,`rgba(2,6,24,${.9*dark})`);cx.fillStyle=G;cx.fillRect(-60,0,w+120,h);
  cx.globalAlpha=dark;for(let k=k0;k<=k1;k++){const r=f.rows[k];if(r.kind===SHARK){const p=has('jerung');dot(sharkX(r,y)+r.d*(p?114:92),r.y+(p?7:-14),p?8:11,'#ff3b3b')}else if(r.kind===JELLY||r.kind===TWIN){glow(jellyX(r,n),r.y);if(r.kind===TWIN)glow(twinX(r,n),r.y)}}cx.globalAlpha=1;
 }
 // a shark still outside the picture: warn on the side it comes from
 for(let k=k0;k<=Math.min(f.rows.length-1,k1+1);k++){const r=f.rows[k];if(r.kind!==SHARK||r.y<y)continue;const X=sharkX(r,y);if((X<-60||X>1060)&&r.y-y<seen+500&&Math.floor(n/3)%2){const D=Math.min(Y(r.y),h-190*u),E=(r.d>0?70:930)*u;cx.fillStyle='#ff3b3b';cx.beginPath();cx.arc(E,D,46*u,0,7);cx.fill();cx.fillStyle='#fff';cx.font=`700 ${64*u}px JetiUI,sans-serif`;cx.textAlign='center';cx.fillText('!',E,D+22*u)}}
 // line, caught fish and hook
 cx.strokeStyle='#fff8dc';cx.lineWidth=4*u;cx.beginPath();cx.moveTo(500*u,0);cx.quadraticCurveTo(x*u,top*.4,x*u,top-(has('kail')?66:40)*u);cx.stroke();
 f.fish.forEach((_,i)=>shadow(x+(i%2?70:-70),y-84-i*42,.46));
 if(boost){cx.globalAlpha=.55;const G=cx.createLinearGradient(0,top-300*u,0,top);G.addColorStop(0,'rgba(255,210,63,0)');G.addColorStop(1,'#ffd23f');cx.fillStyle=G;cx.beginPath();cx.moveTo((x-20)*u,top-300*u);cx.lineTo((x+20)*u,top-300*u);cx.lineTo((x+58)*u,top+20*u);cx.lineTo((x-58)*u,top+20*u);cx.fill();cx.globalAlpha=1}
 if(f.magnet>0){cx.strokeStyle='#ff8ad8';cx.lineWidth=5*u;for(let i=0;i<3;i++){const q=(n/14+i/3)%1;cx.globalAlpha=(1-q)*.7;cx.beginPath();cx.arc(x*u,top,(1-q)*330*u,0,7);cx.stroke()}cx.globalAlpha=1}
 if(f.n<f.safe&&!boost&&Math.floor(n)%4<2)cx.globalAlpha=.35;
 const img=sprite('kail');
 if(img)put(img,x+4,y,160,160); // its ring sits where the line ends
 else{cx.strokeStyle='#ffd36b';cx.lineWidth=11*u;cx.lineCap='round';cx.beginPath();cx.moveTo(x*u,Y(y-45));cx.lineTo(x*u,Y(y+12));cx.arc((x-20)*u,Y(y+12),20*u,0,Math.PI);cx.stroke();cx.fillStyle='#fff3b0';cx.beginPath();cx.arc(x*u,Y(y-48),12*u,0,7);cx.fill()}
 cx.globalAlpha=1;
 if(f.shield){cx.strokeStyle='#7df3ff';cx.fillStyle='#7df3ff2b';cx.lineWidth=7*u;cx.beginPath();cx.arc(x*u,top,92*u,0,7);cx.fill();cx.stroke()}
 cx.textAlign='center';
 for(const p of fx.pops){const a=(n-p.n)/18;if(a<0||a>1)continue;cx.globalAlpha=1-a*a;cx.font=`700 ${(p.big?66:46)*u}px JetiDisplay,Impact,sans-serif`;const X=Math.max(190,Math.min(810,x))*u,D=top-(70+a*150)*u;cx.lineWidth=9*u;cx.strokeStyle='#00182acc';cx.strokeText(p.text,X,D);cx.fillStyle=p.col;cx.fillText(p.text,X,D)}
 cx.globalAlpha=1;
}
