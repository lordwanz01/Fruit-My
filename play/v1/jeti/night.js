// FRUIT MY · Kelong Malam (owner approved 2026-12-26): three lamps, squid that swim up in time with the
// music, and fruit bait. The rules are in kelong.js; the server judges the taps again and gives the catch.
import {KELONG,JETI} from './catalog.js';
import {nightState,rankOf,LEAD,VERSES,SONG,SQUID,GOLD,PUFF} from './kelong.js';
import {readPrefs,writePrefs} from '../src/preferences.js';
import {fruitImg} from '../src/ui/icons.js';
import {sfx} from '../src/audio/sfx.js';
import {haptics} from '../src/haptics.js';

const LANE=[190,500,810],LINE=.76,TOP=.2; // lamps: x in 1/1000 of the width, y in parts of the height
const SWIM=[1700,1450,1250]; // how long a squid is on its way, by verse
const VERSE=[['LAGU 1','Perlahan'],['LAGU 2','Rancak'],['LAGU 3','Pantas!']];
const STARTS=VERSES.reduce((a,[ms,n])=>[...a,a.at(-1)+ms*n],[LEAD]);
const verseOf=t=>t<STARTS[1]?0:t<STARTS[2]?1:2;
const BEATS=VERSES.flatMap(([ms,n],v)=>Array.from({length:n*2},(_,i)=>({t:STARTS[v]+i*ms/2,v,ms}))).map((b,n)=>({...b,n}));
for(let i=4;i>0;i--)BEATS.unshift({t:LEAD-600*i,v:0,ms:600,n:-1}); // four counts before the first squid
const pics={};
const load=(name,dir)=>pics[name]??=Object.assign(new Image(),{src:dir+name+'.webp'});
const good=name=>pics[name]?.naturalWidth?pics[name]:null;

let bait=''; // the chosen bait is remembered while the game is open
/** kit: what sea.js shares (screen, ask, results, pic, bg, num, lowfx, map, DIR). */
export function night(ui,kit){
 const {screen,ask,num,DIR}=kit,s=ui.state().sea,k=s.kelong;
 for(const n of ['sotong','sotong-emas','buntal','lampu'])load(n,DIR);
 const left=Array.from({length:KELONG+8-JETI},(_,i)=>JETI+i).filter(i=>!ui.state().bag[i]).length;
 const seeds=[...ui.g.state.seeds.values()].filter(x=>x.mutation==='normal'&&!x.locked&&k.bait[x.rarity]&&x.count>=k.bait[x.rarity])
  .sort((a,b)=>b.count/k.bait[b.rarity]-a.count/k.bait[a.rarity]).slice(0,12);
 if(!left||!seeds.some(x=>x.fruit===bait))bait='';
 let game=null;
 const id=screen(ui,'seaNight','Kelong Malam',()=>game?game.pause():kit.map(ui),`<div class="seaStage"${kit.bg('kelong')}></div><canvas></canvas>
  <div class="niHud" hidden><span class="niLamp"><img alt="" src="${DIR}lampu.webp"><i><u></u></i></span><b class="niRank"></b><button type="button" id="niPause" aria-label="Berhenti sebentar"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg></button></div>
  <div class="niSong" hidden><i></i></div><div class="niCombo"></div>
  <div class="seaIntro niIntro"><h3>Candat sotong!</h3><p>Tekan lampu tepat semasa sotong sampai. Ikut rentak lagu.</p>
   <div class="niBait"><b>Umpan</b><small>${left?`${left} hidupan laut belum anda ada. Dengan umpan, yang belum ada datang dahulu.`:'Semua hidupan laut sudah ada dalam koleksi anda. Umpan tidak diperlukan.'}</small>
    ${left?`<div class="niSeeds"><button type="button" data-bait="" class="${bait?'':'on'}"><i>&minus;</i><small>Tanpa umpan</small></button>${seeds.map(x=>`<button type="button" data-bait="${x.fruit}" class="${x.fruit===bait?'on':''}" aria-label="${x.name}, guna ${k.bait[x.rarity]} daripada ${x.count} benih">${fruitImg(x.fruit)}<small>${k.bait[x.rarity]} / ${num(x.count)}</small></button>`).join('')}</div>${seeds.length?'':'<small>Kumpul 10 benih Common, 5 Uncommon atau 2 Rare yang sama untuk dijadikan umpan.</small>'}`:''}</div>
   ${k.best?`<p class="seaBest">Rekod anda: ${rankOf(k.best)[0]} · ${k.best}%</p>`:''}${k.chest?`<p class="niPrize">Dapat S hari ini: +${num(k.chest)} coin</p>`:''}
   <button type="button" class="seaGold" id="niStart">CUCUH LAMPU</button></div>`,'kelong');
 const cv=ui.$('canvas'),cx=cv.getContext('2d');
 paint(cx,cv,null,0,kit.lowfx());
 pics.lampu.decode?.().then(()=>{if(ui.session()===id&&!game)paint(cx,cv,null,0,kit.lowfx())}).catch(()=>{});
 ui.d.querySelectorAll('[data-bait]').forEach(b=>b.onclick=()=>{bait=b.dataset.bait;sfx.ui?.('tap');ui.d.querySelectorAll('[data-bait]').forEach(x=>x.classList.toggle('on',x===b))});
 const go=ui.$('#niStart');
 go.onclick=async()=>{
  sfx.unlock?.();go.disabled=true;go.textContent='Bersedia…';
  const r=await ask(ui,'night',{bait});if(ui.session()!==id)return;
  if(!r){go.disabled=false;go.textContent='CUCUH LAMPU';return}
  ui.$('.niIntro').remove();sfx.ui?.('shine');haptics.buzz(30);
  game=play(ui,kit,id,r.token,cv,cx);
 };
}

function play(ui,kit,id,token,cv,cx){
 const f=nightState(token),taps=[],world=ui.$('.jWorld'),help=ui.$('.seaTop .helpQ'),low=kit.lowfx();
 const lampBar=ui.$('.niLamp u'),rank=ui.$('.niRank'),song=ui.$('.niSong i'),combo=ui.$('.niCombo');
 const fx={jumps:[],texts:[],flash:[-1e9,-1e9,-1e9],press:[-1e9,-1e9,-1e9],glow:f.lamp,shake:0};
 let zero=performance.now(),paused=0,done=false,raf=0,beat=0,verse=-1,was=zero,lit=false,shown='',seen=0;
 help.hidden=true;ui.$('#seaBack').hidden=true;ui.$('.seaCoin').hidden=true;ui.$('.niHud').hidden=ui.$('.niSong').hidden=false;
 sfx.film(true); // the garden music makes room for the song
 const clock=()=>performance.now()-zero;
 const flash=cls=>{world.classList.remove(cls);void world.offsetWidth;world.classList.add(cls)};
 const say=(text,l,col,t)=>{fx.texts.push({text,l,col,t});if(fx.texts.length>6)fx.texts.shift()};
 function events(t){
  for(const {type,n,l} of f.events.splice(0)){
   const at=n?.l??l;if(n&&n.k!==PUFF)seen+=n.k===GOLD?6:2;
   if(type==='perfect'||type==='good'){
    fx.jumps.push({n,t,side:n.l===0?1:n.l===2?-1:taps.length%2?1:-1});if(fx.jumps.length>9)fx.jumps.shift();
    fx.flash[at]=t;say(type==='perfect'?'TEPAT!':'BAGUS',at,type==='perfect'?'#ffe08a':'#b9f6ff',t);
    sfx.night.hit(BEATS.find(b=>b.t>=n.t-1)?.n||0,at,type==='perfect',n.k===GOLD);haptics.buzz(type==='perfect'?18:10);
   }else if(type==='miss'){say('TERLEPAS',at,'#c3d0dc',t);sfx.night.miss()}
   else if(type==='puff'){say('ADUH!',at,'#ff7a6b',t);fx.shake=10;flash('hit');sfx.night.puff();haptics.buzz(150)}
   else if(type==='empty'){say('TERLALU AWAL',at,'#c3d0dc',t);sfx.night.miss()}
  }
  const c=f.combo>=5?f.combo:0,R=seen<12?'':rankOf(100*f.score/seen)[0],sig=c+'|'+R+'|'+f.lamp;
  if(sig===shown)return;shown=sig;
  lampBar.style.width=f.lamp+'%';world.classList.toggle('dim',f.lamp<30);
  combo.textContent=c?c+' berturut!':'';if(c&&c%10===0){combo.classList.remove('pop');void combo.offsetWidth;combo.classList.add('pop')}
  if((f.combo>=15)!==lit){lit=f.combo>=15;world.classList.toggle('lit',lit);if(lit){say('LAMPU TERANG!',1,'#ffe08a',t);sfx.ui?.('shine')}}
  // the rank of the song so far
  if(rank.textContent!==R){rank.textContent=R;rank.dataset.r=R;rank.classList.remove('pop');void rank.offsetWidth;rank.classList.add('pop')}
 }
 function tap(l,when){
  if(done||paused)return;
  const t=Math.round(Math.min(clock(),when-zero)),last=taps.length?taps.at(-1)>>2:0;
  if(t<LEAD-900||taps.length>=400)return;
  const x=Math.max(t,last);fx.press[l]=x;
  taps.push(x*4+l);f.tap(x,l);events(x);
  if(f.out)stop();
 }
 const press=e=>{e.preventDefault();const r=cv.getBoundingClientRect();tap(Math.max(0,Math.min(2,Math.floor((e.clientX-r.left)/r.width*3))),e.timeStamp||performance.now())};
 cv.addEventListener('pointerdown',press);
 const key=e=>{const l=['ArrowLeft','ArrowDown','ArrowRight'].indexOf(e.key);if(l<0||e.repeat||!world.isConnected)return;e.preventDefault();tap(l,e.timeStamp||performance.now())};
 const hide=()=>{if(document.hidden)pause()};
 addEventListener('keydown',key);document.addEventListener('visibilitychange',hide);ui.$('#niPause').onclick=()=>pause();
 function pause(){
  if(done||paused||ui.session()!==id)return;
  paused=performance.now();cancelAnimationFrame(raf);
  const gone=setInterval(()=>{if(!paused||done)clearInterval(gone);else if(ui.session()!==id){clearInterval(gone);tidy()}},1000); // closed while resting
  world.insertAdjacentHTML('beforeend',`<div class="niRest"><h3>Berhenti sebentar</h3><button type="button" class="seaGold" id="niGo">Sambung</button><button type="button" id="niQuit">Keluar (tiada tangkapan)</button></div>`);
  ui.$('#niQuit').onclick=()=>{done=true;tidy();sfx.ui?.('close');kit.map(ui)};
  ui.$('#niGo').onclick=e=>{
   e.target.disabled=true;const box=ui.$('.niRest');let n=3;box.classList.add('count');box.innerHTML='<b>3</b>';sfx.ui?.('tap');
   const iv=setInterval(()=>{
    if(ui.session()!==id)return clearInterval(iv);
    if(--n){box.innerHTML=`<b>${n}</b>`;sfx.ui?.('tap');return}
    clearInterval(iv);box.remove();zero+=performance.now()-paused;paused=0;was=performance.now();raf=requestAnimationFrame(loop);
   },600);
  };
 }
 function loop(now){
  if(ui.session()!==id)return tidy();
  if(done||paused)return;
  if(now-was>600)zero+=now-was; // the phone stalled: carry on from here instead of losing squid
  was=now;
  const t=clock(),c=sfx.night.clock();
  while(beat<BEATS.length&&BEATS[beat].t<t+160){
   const b=BEATS[beat++];if(!c||b.t<t-60)continue;
   const at=Math.max(c.now,c.now+(b.t-t)/1000-c.lag);
   if(b.n<0){if(b.t>=LEAD-2400)sfx.night.beat(at,0,0,600)}else sfx.night.beat(at,b.n,b.v,b.ms);
  }
  f.advance(Math.floor(t)-40);if(f.events.length)events(t); // a tap may reach the page a frame late
  const v=t<LEAD-1500?-1:verseOf(t);
  if(v!==verse){verse=v;if(v>=0){ui.$('.seaZone')?.remove();world.insertAdjacentHTML('beforeend',`<div class="seaZone"><b>${VERSE[v][0]}</b><span>${VERSE[v][1]}</span></div>`);const el=ui.$('.seaZone');setTimeout(()=>el.remove(),1900)}}
  song.style.width=Math.min(100,t/SONG*100)+'%';
  fx.glow+=(f.lamp-fx.glow)*.08;if(fx.shake>0)fx.shake-=.6;
  paint(cx,cv,f,t,low,fx);
  if(f.out||t>SONG+120)return stop();
  raf=requestAnimationFrame(loop);
 }
 function tidy(){cancelAnimationFrame(raf);cv.removeEventListener('pointerdown',press);removeEventListener('keydown',key);document.removeEventListener('visibilitychange',hide);sfx.film(false)}
 async function stop(){
  if(done)return;
  done=true;tidy();world.classList.remove('lit','dim');world.classList.add('ending',f.out?'dark':'floor');
  if(f.out){sfx.fishing('snap');haptics.buzz([80,40,120])}else{sfx.fishing('catch',2);haptics.buzz([40,40,80])}
  f.finish();
  const wait=new Promise(ok=>setTimeout(ok,low?200:1000)),r=await kit.ask(ui,'nightend',{token,taps});await wait;
  if(ui.session()!==id)return;
  if(!r)return kit.map(ui);
  if(r.chest||r.baited)ui.g.reloadJettyBalance?.();
  const R=rankOf(r.pct)[0],n=r.catches.length;
  kit.results(ui,r.catches,{title:'Kelong Malam',big:r.out?'Lampu padam!':`${{S:'Hebat!',A:'Bagus!',B:'Boleh tahan!'}[R]||'Cuba lagi!'}${r.record?' · REKOD BAHARU!':''}`,
   text:n?`${n} tangkapan${r.baited?` dengan umpan (${r.baited} benih digunakan)`:''}.`:'Tiada tangkapan kali ini. Umpan anda selamat.',
   extra:`<div class="niScore" data-r="${R}"><b>${R}</b><span>${r.pct}%</span></div>${r.chest?`<div class="seaChest">${kit.pic('peti')}<b>+${num(r.chest)} coin</b><small>Hadiah S · sekali sehari</small></div>`:''}<div class="seaSum"><span><b>${r.perfect}</b>tepat</span><span><b>${r.good}</b>bagus</span><span><b>${r.combo}</b>berturut</span></div>`},
   [['Main lagi',()=>night(ui,kit)],['Peta',()=>kit.map(ui)]]);
 }
 const num=kit.num;
 was=zero=performance.now();raf=requestAnimationFrame(loop);
 return {pause};
}

// ---------------------------------------------------------------- picture
// Glows are drawn once and reused, so a frame costs only a few drawImage calls.
const glows={};
function glow(col){
 if(glows[col])return glows[col];
 const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);
 g.addColorStop(0,col+'cc');g.addColorStop(.4,col+'55');g.addColorStop(1,col+'00');x.fillStyle=g;x.fillRect(0,0,128,128);return glows[col]=c;
}
const place=(l,p)=>{const e=p<=0?0:Math.pow(p,1.5);return [500+(LANE[l]-500)*(.42+.58*e),TOP+(LINE-TOP)*e,.4+.6*Math.min(1.15,e)]};
function paint(cx,cv,f,t,low,fx={jumps:[],texts:[],flash:[-1e9,-1e9,-1e9],press:[-1e9,-1e9,-1e9],glow:80,shake:0}){
 const dpr=Math.min(low?1.25:2,devicePixelRatio||1),w=Math.round(cv.clientWidth*dpr),h=Math.round(cv.clientHeight*dpr);
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
 const W=Math.min(w,h*.7),x0=(w-W)/2,u=W/1000,X=x=>x0+x*u,shake=Math.max(0,fx.shake); // never wider than a phone
 cx.setTransform(1,0,0,1,shake?Math.sin(t*.09)*shake*u*3:0,0);cx.clearRect(-60,0,w+120,h);
 // the night closes in as the lamp fades
 cx.fillStyle=`rgba(2,6,24,${(.12+.6*(1-fx.glow/100)).toFixed(3)})`;cx.fillRect(-60,0,w+120,h);
 const G=glow('#ffc65c'),power=.35+.65*fx.glow/100,lit=f?.combo>=15;
 // light on the water: the way the squid swim
 for(let l=0;l<3;l++){
  const [a,ya]=place(l,0),[b,yb]=place(l,1),g=cx.createLinearGradient(0,ya*h,0,yb*h);
  g.addColorStop(0,'#ffd98a00');g.addColorStop(.82,lit?'#ffe08a66':'#ffd98a33');g.addColorStop(1,'#ffd98a00');cx.fillStyle=g;cx.globalAlpha=power;
  cx.beginPath();cx.moveTo(X(a-32),ya*h);cx.lineTo(X(a+32),ya*h);cx.lineTo(X(b+118),yb*h);cx.lineTo(X(b-118),yb*h);cx.fill();
  cx.globalAlpha=1;
 }
 for(let l=0;l<3;l++){
  const x=X(LANE[l]),y=LINE*h,on=Math.max(0,1-(t-fx.flash[l])/260),down=Math.max(0,1-(t-fx.press[l])/140),R=(270+90*on+(lit?40:0))*u*power;
  cx.globalAlpha=Math.min(1,power+on*.4);cx.drawImage(G,x-R,y-R,R*2,R*2);cx.globalAlpha=1;
  const r=(112-10*down)*u;cx.lineWidth=(on?16:9)*u;cx.strokeStyle=on?'#fff6d0':'#ffe08acc';cx.beginPath();cx.ellipse(x,y,r,r*.8,0,0,7);cx.stroke();
  if(on){cx.globalAlpha=on;cx.lineWidth=7*u;const q=r*(1.15+.6*(1-on));cx.beginPath();cx.ellipse(x,y,q,q*.8,0,0,7);cx.stroke();cx.globalAlpha=1}
  const im=good('lampu');if(im){const s=170*u;cx.drawImage(im,x-s/2,y+r*.72,s,s)}
 }
 if(!f)return;
 const draw=(img,x,y,s,turn=0,a=1)=>{cx.save();cx.globalAlpha=a;cx.translate(x,y);if(turn)cx.rotate(turn);const k=s/Math.max(img.width,img.height);cx.drawImage(img,-img.width*k/2,-img.height*k/2,img.width*k,img.height*k);cx.restore()};
 // far ones first
 for(let i=f.notes.length-1;i>=0;i--){
  const n=f.notes[i],way=SWIM[verseOf(n.t)],p=1-(n.t-t)/way;
  if(p<=0||p>1.14||n.done==='perfect'||n.done==='good')continue;
  const [x,y,s]=place(n.l,p),im=good(n.k===PUFF?'buntal':n.k===GOLD?'sotong-emas':'sotong'),fade=p>1?Math.max(0,1-(p-1)/.14):Math.min(1,p*5);
  const S=(n.k===PUFF?175:n.k===GOLD?255:232)*s*u;
  if(n.k!==SQUID){const R=S*.8;cx.globalAlpha=fade*.9;cx.drawImage(glow(n.k===PUFF?'#ff5a4d':'#ffe45c'),X(x)-R,y*h-R,R*2,R*2);cx.globalAlpha=1}
  if(im)draw(im,X(x),y*h,S*(n.done==='puff'?1.25:1),n.k===PUFF?0:Math.sin(t*.012+n.t)*.09,fade);
 }
 // caught: thrown down onto the platform, away from the ones still coming
 fx.jumps=fx.jumps.filter(j=>t-j.t<380);
 for(const j of fx.jumps){
  const a=(t-j.t)/380,im=good(j.n.k===GOLD?'sotong-emas':'sotong');if(!im)continue;
  draw(im,X(LANE[j.n.l]+j.side*120*a),(LINE-.05*Math.sin(a*3)+.19*a*a)*h,232*u*(1-.45*a),j.side*a*5,1-a*a);
 }
 fx.texts=fx.texts.filter(x=>t-x.t<620);cx.textAlign='center';cx.lineJoin='round';
 for(const x of fx.texts){
  const a=(t-x.t)/620;cx.globalAlpha=1-a*a;cx.font=`700 ${(x.text.length>9?46:60)*u}px JetiDisplay,Impact,sans-serif`;cx.lineWidth=11*u;cx.strokeStyle='#03121fdd';
  const X1=X(Math.max(180,Math.min(820,LANE[x.l]))),Y1=(LINE-.115)*h-a*70*u;cx.strokeText(x.text,X1,Y1);cx.fillStyle=x.col;cx.fillText(x.text,X1,Y1);cx.globalAlpha=1;
 }
}
