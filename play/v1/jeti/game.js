import {sideTiles} from '../src/ui/sideTiles.js';
import {jetty} from '../src/online/backend.js';
import {poseSrc,names,tiers,colors,tier,kg,art,step,speed,pose,dressPoses,icon,weights,pct,rare,JETI,KELONG,isFish,artSrc,target,halfWidth,surges,surging,fightState,FULL,START,badges,badgeSet,medal,missionText} from './catalog.js';
import {fishing,cinematic} from './effects.js';
import {sfx} from '../src/audio/sfx.js';
import {t} from '../src/i18n.js';
import {loading} from './loader.js';
import {haptics} from '../src/haptics.js';
import {tank,tankList} from './aquarium.js';
import {prepareCard,shareCard} from './card.js';
import {bossUi} from './boss.js';
import {seaTile,seaReady} from './sea.js';
import {petArt} from '../src/ui/pets.js';
import * as finders from '../src/ui/finders.js';
import {helpButton,helpData} from '../src/ui/help.js';
const buzz=p=>haptics.buzz(p);
// Window to strike after the bite mark appears (generous for touch latency).
const STRIKE_MS=850;

export function install(g,api=jetty){
 // The garden tiles stay hidden until the jetty stylesheet has loaded: without it
 // their pictures (a leaping fish) would flash at full size on a slow connection.
 let css=document.querySelector('link[href="./v1/jeti/style.css"]');
 if(!css){css=document.createElement('link');css.rel='stylesheet';css.href='./v1/jeti/style.css';document.head.append(css)}
 const styled=new Promise(ok=>{if(css.sheet)return ok();css.addEventListener('load',ok,{once:true});css.addEventListener('error',ok,{once:true})});
 // A floating world-map style tile above the bottom bar: the six-tile dock stays as it is.
 const bar=document.querySelector('#hud .bottom')||document.querySelector('#hud .dock')||document.body;
 const trigger=document.createElement('button');
 trigger.className='jEnter';trigger.type='button';
 trigger.innerHTML='<i class="jRing"></i><i class="jTile"></i><i class="jGleam"></i><i class="jSplash"></i><img class="jJump" alt="" src="./v1/jeti/art/16.webp"><span>'+t('Fishing')+'</span><b class="jAlert" hidden>!</b>';
 trigger.setAttribute('aria-label',t('Fishing'));
 trigger.style.visibility='hidden';styled.then(()=>trigger.style.visibility='');
 bar.append(trigger);
 const d=document.createElement('dialog');d.className='jetty raw';document.body.append(d);
 // Toasts sit under the open jetty dialog, so jetty messages show inside it.
 const jNote=msg=>{if(!d.open)return g.hud.toast(msg,3500);const n=document.createElement('div');n.className='jNews';n.textContent=msg;d.append(n);setTimeout(()=>n.remove(),3500)};
 d.addEventListener('close',()=>document.body.classList.remove('jettyOpen'));
 const $=selector=>d.querySelector(selector);
 let animator,release=0,poses,state,frame,session=0,busy=false,phase,holding=false,fx={},strikeTimer=0;
 let locked=false,practice=null,practiceItem=null,biteTimer=0,wary=0;
 const warm=new Map();
 function prepare(i){
   if(!warm.has(i)){
     const image=new Image();
     image.src=artSrc(i);
     image.decode?.().catch(()=>warm.delete(i));
     warm.set(i,image);
   }
   return warm.get(i);
 }
 const button=(id,label)=>'<button id="j'+id+'">'+label+'</button>';
 const bind=(id,fn)=>$('#j'+id).onclick=fn;
 let leaving=false;
 function close(){
   if(busy||locked||leaving||!d.open)return;
   leaving=true;session++;cancelAnimationFrame(frame);practice=null;practiceItem=null;
   // Fade back to the garden; the garden kept growing on the server meanwhile.
   d.classList.add('jOut');
   setTimeout(()=>{cancelAnimationFrame(animator);d.close();d.classList.remove('jOut','jIn');d.replaceChildren();leaving=false;alertDot();showTank();
     if(g.online)g.reloadJettyBalance?.()},380);
 }
 d.oncancel=e=>{e.preventDefault();const b=$('#jBack,#seaBack');if($('.seaWorld')&&b)b.click();else close()};
 async function request(action,args,done){
   if(busy)return;
   busy=true;
   try{
     const data=await api(action,args);
     busy=false;
     if(data.error){if(state)home(data.error);else{close();g.hud.toast(data.error)}return}
     if(data.bag)state=data;
     done(data);
   }catch(e){
     busy=false;if(d.open)d.close();d.replaceChildren();g.hud.toast('Jeti tidak dapat dihubungi. Cuba lagi.',4000);console.warn(e);
   }
 }
 let entering=false;
 trigger.onclick=()=>enter();
 // Open the jetty; then() runs once it is shown (e.g. go straight to the aquarium).
 async function enter(then){
   if(d.open||busy||entering)return;
   entering=true;
   if(g.roll.auto)g.roll.setAuto(false);
   g.roll.setState('closed');
   sfx.ui?.('open');
   const female=g.state.character.gender==='female';
   // Load the jetty data while every image the lake needs is decoded.
   let data=null,failed=null;
   const job=api('load',{}).then(r=>{if(r?.error)failed=r.error;else data=r}).catch(e=>{failed='Jeti tidak dapat dihubungi. Cuba lagi.';console.warn(e)});
   const screen=loading(female);
   await screen.run([job,dressPoses(g)]);
   if(failed||!data){screen.close();entering=false;g.hud.toast(failed||'Jeti tidak dapat dihubungi. Cuba lagi.',4000);return}
   state=data;try{localStorage.setItem(SEEN,mytDay())}catch{}
   d.classList.add('jIn');d.showModal();document.body.classList.add('jettyOpen');home();
   screen.close();entering=false;then?.();
 }
 // Garden aquarium tile (left, mirroring the Mancing tile). Shown once something has been caught.
 const aqua=document.createElement('button');aqua.className='jAqua';aqua.type='button';aqua.hidden=true;
 aqua.setAttribute('aria-label','Akuarium');aqua.style.visibility='hidden';styled.then(()=>aqua.style.visibility='');sideTiles().append(aqua);
 function showTank(){
   const items=state?.aquarium||[],caught=state&&Object.keys(state.bag||{}).length>0;
   aqua.hidden=!caught;if(!caught)return;
   aqua.innerHTML=tank(items,'mini')+'<span>Akuarium</span>'+(items.length?'':'<b class="jAlert">+</b>');
 }
 aqua.onclick=()=>{
   const items=state?.aquarium||[];sfx.ui?.('open');
   g.hud.openSheet('<h2 class="raw">Akuarium</h2><p class="lead raw">'+(items.length?'Ikan pilihan anda. Pelawat kebun juga nampak akuarium ini.':'Akuarium masih kosong. Pilih sehingga 3 tangkapan untuk dipamer.')+'</p>'+
     tank(items,'big')+tankList(items)+'<div class="btnrow"><button class="pbtn gold raw" id="aquaEdit">'+(items.length?'Tukar ikan':'Pilih ikan')+'</button></div>',el=>{
     el.querySelector('#aquaEdit').onclick=()=>{g.hud.closeSheet();enter(()=>aquariumPanel())};
   });
 };

 function animate(draw){
   cancelAnimationFrame(animator);
   // Full frame rate only while it matters (charge, bite, fight); about 30 fps otherwise, to keep phones cool.
   let last=0;
   function next(now){if(phase==='charge'||phase==='bite'||phase==='fight'||now-last>=30){last=now;draw(now)}animator=requestAnimationFrame(next)}
   animator=requestAnimationFrame(next);
 }
 // The equipped pet comes along: it sits on the jetty, jumps at a bite and cheers a catch.
 function palHtml(cls){
   const p=g.state?.pet;if(!p)return '';
   return '<span class="'+cls+'" data-tier="'+p.rarity+'" data-shiny="'+!!p.shiny+'" aria-hidden="true">'+petArt(p)+'</span>';
 }
 function palDo(kind){
   const el=d.querySelector('.jPal');if(!el)return;
   el.classList.remove('alert','cheer','sad');void el.offsetWidth;el.classList.add(kind);
 }
 function scene(){
   cancelAnimationFrame(animator);cancelAnimationFrame(frame);clearTimeout(strikeTimer);holding=false;session++;
   poses=[0,1,2].map(i=>pose(g,i));
   poses.forEach(src=>{const img=new Image();img.src=src});
   d.innerHTML='<div class="jWorld"><header>'+button('Back','<svg viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></svg>')+'<strong><small>FRUIT MY</small>Jeti Rimba</strong><b>'+icon('coin')+Number(state.coins).toLocaleString('en-US')+'</b></header>'+
     '<div class="jShade"></div><img class="jHero" src="'+poses[0]+'" alt="">'+palHtml('jPal')+'<canvas></canvas><main></main><footer></footer></div>';
   $('#jBack').ariaLabel='Kembali';
   // A tinted pose that fails to load falls back to the artwork as drawn (never an empty jetty).
   $('.jHero').onerror=e=>{for(let i=0;i<3;i++)poses[i]=poseSrc(g,i);e.target.onerror=null;e.target.src=poses[0]};
   bind('Back',close);
 }
 const hook='<svg viewBox="0 0 42 44"><circle cx="31" cy="6" r="3"/><path d="M31 10v15a12 12 0 1 1-24 0v-8l6 6M28 14h6M28 18h6"/></svg>';
 function shortcut(id,img,text){return button(id,icon(img)+'<small>'+text+'</small>')}
 const progressOf=(m,d)=>m.id==='catch'?d.catch:m.id==='rare'?d.rare:m.id==='combo'?d.combo:0;
 const claimable=()=>{const d=state?.daily;if(!d)return 0;return (d.missions||[]).filter((m,i)=>!((d.claimed>>i)&1)&&progressOf(m,d)>=m.goal).length};
 let pendingNote='';
 // A rare fish got away: the Kedai sells a better rod.
 const rodTip=l=>l>=3&&(state?.rod??3)<3?' Joran lebih kuat ada di Kedai › Naik Taraf.':'';
 // The combo says what it is for: how many more fish until the next coin bonus. A tap explains it.
 function comboPill(){
   const d=state.daily||{},steps=Object.entries(d.comboBonus||{}).map(([k,v])=>[+k,v]).sort((a,b)=>a[0]-b[0]);
   Object.assign(helpData,{combo:state.combo,steps,left:d.comboLeft});
   const next=d.comboLeft===0?null:steps.find(([k])=>k>state.combo);
   return '<button type="button" class="jCombo" data-help="combo"><b>Combo ×'+state.combo+'</b>'+(next?'<small>'+(next[0]-state.combo)+' lagi: +'+Math.min(next[1],d.comboLeft??next[1])+' coin</small>':'')+'</button>';
 }
 // Red "!" on the Mancing tile: a reward waits, or today's missions are new and unseen.
 const SEEN='guest_play_jeti_seen',mytDay=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kuala_Lumpur'});
 function alertDot(){
   const dd=state?.daily;let on=false;
   if(dd){let seen=null;try{seen=localStorage.getItem(SEEN)}catch{}
     on=claimable()>0||((dd.missions||[]).some((m,i)=>!((dd.claimed>>i)&1))&&seen!==mytDay())||seaReady(state)}
   trigger.querySelector('.jAlert').hidden=!on;
 }
 // The lake with the farmer, ready to draw (also used by the boss fight).
 function stage(next){
   scene();phase=next;
   power=0;
   const render=fishing($('canvas'),$('.jHero'),poses);
   fx={rod:state?.rod||0};
   animate(now=>render(now,phase,power,holding,release,fx));
 }
 // Weekly boss fish (boss.js). begin() casts at the boss, then the normal fight follows.
 const boss=bossUi({g,d,trigger,$,home:n=>home(n),button,bind,note:jNote,tierUp:()=>palDo('cheer'),
   panel(html){scene();phase='panel';$('.jWorld').innerHTML='<section class="jBossSec">'+button('Return','← Jeti')+html+'</section>';bind('Return',()=>home());return session},
   begin(){stage('waiting');power=85;release=performance.now();sfx.fishing('cast');return session},
   gear:()=>1+(state?.rod||0),fight:data=>{sfx.fishing('bite');fight(data)},session:()=>d.open?session:-1,setCoins(n){if(state)state.coins=n}});
 // Sea map, Laut Dalam and Paya Bakau (sea.js) draw inside this same dialog.
 const ui={g,d,$,note:jNote,home:n=>home(n),state:()=>state,reveal:(c,after)=>reveal(c,false,after),
   clear(){scene();phase='panel';return session},session:()=>d.open?session:-1,
   merge(r){Object.assign(state,{bag:r.bag,value:r.value,version:r.version,coins:r.coins,sea:r.sea});
     if(state.daily)Object.assign(state.daily,{catch:r.caught,rare:r.rare})}};
 function home(note='Tekan dan tahan untuk baling'){
   if(pendingNote){note=pendingNote;pendingNote=''}
   stage('idle');
   // The left column stacks by itself: practice label, boss, combo, sea map and "?" never cover each other.
   $('.jWorld').insertAdjacentHTML('beforeend','<div class="jSide"></div>');
   const side=$('.jSide'),add=html=>side.insertAdjacentHTML('beforeend',html);
   if(practice!==null)add('<div class="jTrain">LATIHAN · '+(practiceItem!==null?names[practiceItem]:tiers[practice].toUpperCase())+' · <span>masuk ke akaun anda</span></div>');
   else boss.banner();
   if(state.combo>=2&&practice===null)add(comboPill());
   if(practice===null&&state.sea?.kinds)seaTile(ui);
   add(helpButton('jetty'));
   $('main').innerHTML=shortcut('Missions','coin','Misi')+shortcut('Index','book','Koleksi')+shortcut('Rank','cup','Ranking')+shortcut('Odds','gem','Peluang');
   if(claimable())$('#jMissions').insertAdjacentHTML('beforeend','<i class="jDot">'+claimable()+'</i>');
   bind('Missions',()=>panel('Misi'));
   bind('Odds',()=>panel('Peluang'));
   $('main').insertAdjacentHTML('beforeend',shortcut('Aqua',16,'Akuarium'));bind('Aqua',()=>aquariumPanel());
   // Owner only (the server says who is an admin): practise Legendary, Mythic and Secret fights.
   if(g.online&&g.social)(g.isAdmin??=g.social.admin('whoami').then(r=>!!r?.admin,()=>false)).then(ok=>{
     if(!ok||phase!=='idle'||!$('main')||$('#jPractice'))return;
     $('main').insertAdjacentHTML('beforeend',shortcut('Practice','cup',practice===null?'Latihan':'Tamat'));
     bind('Practice',()=>{if(practice!==null){practice=null;practiceItem=null;home('Latihan tamat. Kembali memancing biasa.')}else practicePick()});
   });
   $('footer').innerHTML='<output></output><div>'+shortcut('Bag','basket','Beg Ikan')+button('Cast',hook+'BALING')+shortcut('Sell','purse','Jual')+'</div>';
   $('output').textContent=note;
   bind('Index',()=>panel('Koleksi'));bind('Bag',()=>panel('Beg Ikan'));bind('Sell',()=>panel('Jual'));
   bind('Rank',()=>request('rank',{},data=>panel('Ranking',data.rank)));
   $('header b').insertAdjacentHTML('beforeend','<button type="button" id="jMoreCoins" aria-label="Jual ikan untuk tambah coin"></button>');
   bind('MoreCoins',()=>{if(phase==='idle')panel('Jual')});
   controls($('#jCast'),charge,cast);
 }
 // area: where a finger may press (the button itself unless given). down/up get the time of the touch.
 function controls(el,down,up,area=el){
   let key=null;
   area.onpointerdown=e=>{if(key!==null||e.button!==0||area!==el&&e.target.closest('#jBack,.helpQ'))return;key=e.pointerId;area.setPointerCapture(key);down(e.timeStamp)};
   area.onlostpointercapture=area.onpointerup=area.onpointercancel=e=>{if(key===e.pointerId){key=null;up(e.timeStamp)}};
   el.onkeydown=e=>{if(!e.repeat&&[' ','Enter'].includes(e.key)&&key===null){e.preventDefault();key='key';down(e.timeStamp)}};
   el.onkeyup=e=>{if(key==='key'){key=null;up(e.timeStamp)}};
   el.onblur=()=>{if(key==='key'){key=null;up()}};
   area.oncontextmenu=e=>e.preventDefault();
   area.onselectstart=e=>e.preventDefault();
 }
 let t0,power;
 function charge(){
   if(busy||phase!=='idle')return;
   sfx.fishing('arm');phase='charge';t0=performance.now();
   $('#jMoreCoins').remove();
   function draw(){
     power=Math.round(100-Math.abs(100-((performance.now()-t0)/9)%200));
     $('output').textContent='Lepas untuk baling · '+power+'%';
     $('#jCast').style.setProperty('--power',power+'%');
     frame=requestAnimationFrame(draw);
   }draw();
 }
 function cast(){
   if(phase!=='charge'||busy)return;
   sfx.fishing('cast');phase='waiting';release=performance.now();cancelAnimationFrame(frame);
   $('main').replaceChildren();
   // SENTAP is there from the start: striking at a peck makes the fish wary (the bite comes later).
   $('footer').innerHTML='<output>Tunggu ikan makan umpan…</output>'+button('Strike',hook+'SENTAP!');
   const early=$('#jStrike');early.classList.add('jWait');
   early.onpointerdown=e=>{e.preventDefault();if(phase==='waiting')tooEarly()};
   early.onkeydown=e=>{if([' ','Enter'].includes(e.key)&&phase==='waiting'){e.preventDefault();tooEarly()}};
   early.oncontextmenu=e=>e.preventDefault();
   // Owner practice: a local fight of the chosen tier, judged here, no server call and no reward.
   wary=0;
   if(practice!==null){
     const hex=Array.from({length:32},()=>'0123456789abcdef'[Math.floor(Math.random()*16)]).join('');
     return landed({token:hex,level:practice,gear:1+(state?.rod||0),wait:4000+Math.floor(Math.random()*5000)});
   }
   request('cast',{v:2},landed);
 }
 function landed(data){
     const id=session;
     // Pre-decode only the possible rewards, never expose the server's winning ID.
     names.forEach((_,i)=>{if(tier(i)===data.level)prepare(i)});
     // A shadow of the right size circles in and closes on the float as the bite nears.
     fx.level=data.level;fx.wait=data.wait;fx.biteAt=performance.now()+data.wait;
     if(phase!=='waiting')return;
     // Pecks before the real bite: small taps on the float and short buzzes.
     fx.nibbles=nibbles(data.wait).map(ms=>performance.now()+ms);
     fx.nibbles.forEach(at=>setTimeout(()=>{
       if(id!==session||phase!=='waiting')return;
       sfx.fishing('nibble');buzz([22,80,22]);
       $('output').textContent='Ikan sedang mematuk umpan…';
     },at-performance.now()));
     fx.data=data;clearTimeout(biteTimer);biteTimer=setTimeout(()=>{if(id===session)bite(data)},data.wait);
 }
 // Choose up to 3 caught items for the garden aquarium; the server checks they were caught.
 function aquariumPanel(){
   scene();phase='panel';
   const ids=Object.keys(state.bag||{}).map(Number).sort((a,b)=>tier(b)-tier(a)||a-b);
   let pick=(state.aquarium||[]).map(x=>x.id).filter(i=>ids.includes(i));
   const items=()=>pick.map(id=>({id,best:state.bag[id]?.best||0}));
   $('.jWorld').innerHTML='<section>'+button('Return','← Jeti')+'<h2>Akuarium Kebun</h2><p class="jInfo">Pilih sehingga 3 tangkapan untuk dipamer di kebun anda. Pelawat kebun juga nampak.</p>'+
     '<div class="jAquaPreview"></div><div class="jAquaGrid">'+(ids.length?ids.map(i=>'<button data-a="'+i+'" style="--tone:'+colors[tier(i)]+'">'+art(i)+'<b>'+names[i]+'</b><small>'+tiers[tier(i)]+(isFish(i)&&state.bag[i].best?' · '+kg(state.bag[i].best):'')+'</small></button>').join(''):'<p class="jInfo">Belum ada tangkapan. Pergi memancing dahulu!</p>')+
     '</div><button id="jConfirm">Simpan akuarium</button></section>';
   bind('Return',()=>home());
   const draw=()=>{
     $('.jAquaPreview').innerHTML=tank(items(),'big');
     d.querySelectorAll('[data-a]').forEach(b=>b.classList.toggle('on',pick.includes(+b.dataset.a)));
     $('#jConfirm').textContent='Simpan akuarium ('+pick.length+'/3)';
   };
   d.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{
     const id=+b.dataset.a;
     if(pick.includes(id))pick=pick.filter(x=>x!==id);
     else if(pick.length>=3){jNote('Akuarium muat 3 sahaja. Buang satu dahulu.');return}
     else pick.push(id);
     sfx.ui?.('tap');draw();
   });
   bind('Confirm',()=>request('aquarium',{items:pick},()=>{sfx.ui('saved');showTank();home('Akuarium dikemas kini. Lihat di kebun anda!')}));
   draw();
 }
 function practicePick(){
   scene();phase='panel';
   let html='<h2>Latihan (owner)</h2><p class="jInfo">Pilih hadiah, baling dan tangkap. Bila berjaya, hadiah itu betul-betul masuk ke akaun anda: ikan ke Beg Ikan, buah ke Benih, pet ke Pet saya. Combo anda tidak terjejas. Akaun anda dikira akaun ujian (tiada ranking, pengumuman atau nombor #).</p><div class="jPick">';
   for(const t of [2,3,4])html+='<button data-t="'+t+'" style="--tone:'+colors[t]+'">'+tiers[t]+'</button>';
   html+='</div>';
   // Mythic and Secret: choose the exact prize (fish, exclusive fruit or exclusive pet).
   for(const t of [5,6]){
     const group=rare.filter(i=>tier(i)===t);
     html+='<div class="jGroup" style="--tone:'+colors[t]+'"><h3>'+tiers[t]+'</h3>';
     for(const i of group)html+='<article data-item="'+i+'">'+art(i)+'<div>'+names[i]+'<small>'+(i<24?'Ikan':i%2?'Pet eksklusif':'Buah eksklusif')+'</small></div><b>Cuba</b></article>';
     html+='</div>';
   }
   $('.jWorld').innerHTML='<section>'+button('Return','← Jeti')+html+'</section>';
   bind('Return',()=>home());
   d.querySelectorAll('.jPick button').forEach(b=>b.onclick=()=>{practice=+b.dataset.t;practiceItem=null;home('Latihan '+tiers[practice]+': baling seperti biasa.')});
   d.querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>{practiceItem=+b.dataset.item;practice=tier(practiceItem);home('Latihan '+names[practiceItem]+': baling seperti biasa.')});
 }
 // Struck before the real bite: no rest and no lost cast, but the fish grows wary and bites
 // 2 s later (at most 8 s in all), so tapping SENTAP all the time does not help.
 function tooEarly(){
   sfx.fishing('miss');buzz(120);
   $('output').textContent='Terlalu awal! Ikan curiga… tunggu tanda ! dahulu.';
   if(!fx.data||wary>=4)return;
   wary++;const id=session,data=fx.data;
   fx.biteAt+=2000;clearTimeout(biteTimer);
   biteTimer=setTimeout(()=>{if(id===session&&phase==='waiting')bite(data)},Math.max(0,fx.biteAt-performance.now()));
 }
 // 2 to 4 pecks, spread over the wait, none in the last 0.7 s.
 function nibbles(wait){
   const out=[],count=2+Math.floor(Math.random()*3);
   for(let tries=0;out.length<count&&tries<40;tries++){
     const ms=1200+Math.random()*Math.max(0,wait-1900);
     if(ms<wait-700&&out.every(o=>Math.abs(o-ms)>650))out.push(ms);
   }
   return out.sort((a,b)=>a-b);
 }
 // The float dunks and a "!" appears: strike (SENTAP) in time or the fish swims off.
 function bite(data){
   phase='bite';sfx.fishing('bite');palDo('alert');
   // One long vibration: the fish has taken the bait, until SENTAP or the fish escapes.
   buzz(STRIKE_MS+250);
   const id=session,world=$('.jWorld');
   const mark=document.createElement('div');mark.className='jBang';mark.textContent='!';
   const [bx,by]=fx.float||[300,420];
   mark.style.left=(bx/4)+'%';mark.style.top=(by/7.4)+'%';world.append(mark);
   $('footer').innerHTML='<output>Sentap sekarang!</output>'+button('Strike',hook+'SENTAP!');
   const strike=$('#jStrike');strike.classList.add('jNow');strike.style.setProperty('--strike',STRIKE_MS+'ms');
   let done=false;
   const hit=e=>{
     // The lake itself is TARIK once the fight starts: this tap must not count as a pull.
     e?.preventDefault?.();e?.stopPropagation?.();
     if(done||id!==session)return;done=true;clearTimeout(strikeTimer);
     mark.remove();haptics.stop();buzz(35);fight(data);
   };
   strike.onpointerdown=hit;
   strike.onkeydown=e=>{if([' ','Enter'].includes(e.key))hit(e)};
   strike.oncontextmenu=e=>e.preventDefault();
   strikeTimer=setTimeout(()=>{
     if(done||id!==session)return;done=true;
     haptics.stop();sfx.fishing('miss');buzz(160);if(state&&practice===null)state.combo=0;
     home('Terlalu lambat! Ikan lari. Sentap sebaik nampak tanda !');
   },STRIKE_MS);
 }
 function fight({token,level,item,onEnd,gear=0}){
   phase='fight';
   const world=$('.jWorld');world.classList.add('jPull','jL'+level);
   world.style.setProperty('--tone',colors[level]);
   const list=surges(level,token),f=fightState(level,list,gear);
   // No time limit: keep the golden float in the fish zone to fill the catch meter.
   // Outside the zone the meter drains, and an empty meter lets the fish escape.
   // The real prize stays secret until it is landed (the server decides it at the cast), so
   // a real fight shows a dark shape; practice of a chosen item shows that item itself.
   const known=onEnd||practiceItem!==null,sample=onEnd?item:known?practiceItem:level<5?level*4:20+(level-5)*2,sil=known?'':' class="jSil"';
   $('footer').innerHTML='<div class="jMeter"><div class="jCaption"><b>'+(onEnd?'BOS':tiers[level].toUpperCase())+'</b><span>Ikut ikan!</span><strong class="jPct">'+Math.floor(START/10)+'%</strong></div>'+
     '<div class="jBar"><i><img alt=""'+sil+' src="./v1/jeti/art/'+sample+'.webp"></i><b></b><u class="jArrow"></u></div>'+
     '<div class="jCatch"><div class="jScore"><em></em><i></i></div><img alt=""'+sil+' src="./v1/jeti/art/'+sample+'.webp"></div>'+
     '<small>Tahan di mana-mana: ke kanan. Lepas: ke kiri. '+(onEnd?'Penuhkan meter untuk 100 kerosakan.':'Penuhkan meter untuk tangkap.')+'</small></div>'+
     // The line's strain lives on the button you hold: a separate gauge leaves the label visible.
     button('Pull','<span class="jPullTxt">'+hook+'TARIK</span><small class="jLineTxt">Tali selamat</small><span class="jTensionTrack"><i class="jStrain"></i></span>');
   const meter=$('.jMeter'),bar=$('.jBar'),marker=$('.jBar b'),zone=$('.jBar i'),score=$('.jScore em'),
     label=$('.jCaption span'),arrow=$('.jArrow'),pct=$('.jPct'),catchRow=$('.jCatch'),pull=$('#jPull'),strain=$('.jStrain'),lineTxt=$('.jLineTxt');
   const leapImg=prepare(sample);
   zone.style.width=2*halfWidth(level,gear)+'%';
   let nextClick=0,lastNote=Math.floor(6*START/FULL),nextBuzz=0,nextJolt=performance.now()+600,nextStrain=0,nextWarn=0;
   // Every touch is noted with its own time, so a step counts what the finger really did in those
   // 0.1 s even when the phone draws late (a short tap is never lost).
   const touch=[[0,false]];
   const press=(on,at=performance.now())=>{holding=on;touch.push([Math.max(at,touch.at(-1)[0]),on]);pull.classList.toggle('jHeld',on)};
   const heldIn=(from,to)=>{
     let ms=0;
     for(let i=0;i<touch.length;i++){const a=Math.max(from,touch[i][0]),b=Math.min(to,touch[i+1]?.[0]??to);if(touch[i][1]&&b>a)ms+=b-a}
     while(touch.length>1&&touch[1][0]<=to)touch.shift();
     return ms>=(to-from)/2;
   };
   // The whole lake is the TARIK button: the thumb never has to look for it.
   controls(pull,at=>{press(true,at);nextClick=0},at=>press(false,at),world);
   let trace='',next=performance.now()+100,drawn=next,shown=f.pos,width=0,seen=-1;
   marker.style.left=zone.style.left='0';
   const letGo=()=>{holding=false;world.onpointerdown=null};
   function tick(now){
     // The phone stopped drawing (a call, another app): the fight waits instead of running on.
     if(now-drawn>400)next+=now-drawn-50;
     const dt=Math.min(100,Math.max(0,now-drawn));drawn=now;
     while(now>=next&&!f.end){
       const held=heldIn(next-100,next);
       trace+=held?'1':'0';next+=100;
       f.advance(held);
       const n=f.n,s=surging(list,n);
       // The fish surges: a hard jolt, the meter shakes, the fish leaps and the target jumps away.
       if(s&&n===s.start){fx.jump={at:performance.now(),dir:s.dir,img:leapImg,sil:!known,tone:colors[level]};buzz([90,40,140]);sfx.fishing('surge');meter.classList.remove('jJolt');void meter.offsetWidth;meter.classList.add('jJolt')}
       // Half a second of warning before each surge: an arrow shows which way the fish will run.
       const soon=list.find(x=>n>=x.start-5&&n<x.start+5);
       const low=f.meter<FULL/4;
       const call=s?'Ikan meronta!':soon?'Awas! Ikan nak lari':low?'Ikan nak terlepas!':'Ikut ikan!';
       if(label.textContent!==call)label.textContent=call;
       bar.classList.toggle('surge',!!s);
       arrow.className='jArrow'+(soon?(soon.dir>0?' right':' left'):'');
       if(f.inside&&now>=nextBuzz){buzz(7);nextBuzz=now+320}
     }
     if(f.end==='snap'){
       letGo();cancelAnimationFrame(frame);
       phase='settle';world.classList.remove('jL'+level,'jPull');
       haptics.stop();sfx.fishing('snap');buzz([200,60,60]);
       if(onEnd){onEnd(trace,f);return}
       if(state&&practice===null)state.combo=0;
       home('Tali putus! Lepaskan bila amaran “Tali hampir putus!” muncul.'+rodTip(level));
       return;
     }
     // Legendary and above: the fish jolts the rod now and then.
     if(level>=4&&now>=nextJolt){buzz(level>=5?45:25);nextJolt=now+(level>=6?900:1300)}
     const n=f.n,k=Math.max(0,1-(next-now)/100);
     // The float glides to where it is going, at most a little faster than it can swim: no jumps
     // when the finger goes down or up between two steps.
     const goal=f.pos+(step(f.pos,holding,level,gear)-f.pos)*k,reach=speed(level,gear)*2.2*dt/100;
     shown+=Math.max(-reach,Math.min(reach,goal-shown));
     if(!width||n%10===0&&n!==seen)width=bar.clientWidth;
     marker.style.transform='translateX('+shown*width/100+'px)';
     const aim=target(level,n,list)*(1-k)+target(level,n+1,list)*k;
     zone.style.transform='translateX('+aim*width/100+'px)';
     const safe=Math.abs(shown-aim)<=halfWidth(level,gear);
     bar.classList.toggle('safe',safe);
     if(n!==seen){seen=n;score.style.width=f.meter/10+'%';strain.style.width=f.tension+'%'}
     const low=f.meter<FULL/4;
     catchRow.classList.toggle('jLow',low);catchRow.classList.toggle('jUp',safe);
     fx.tension=f.tension;
     pull.classList.toggle('jTaut',f.tension>=40&&f.tension<70);pull.classList.toggle('jDanger',f.tension>=70);
     const p=Math.floor(f.meter/10)+'%';if(pct.textContent!==p)pct.textContent=p;
     const r=f.tension>=70?'Tali hampir putus! Lepas!':f.tension>=40?'Tali tegang':'Tali selamat';
     if(lineTxt.textContent!==r)lineTxt.textContent=r;
     // Near breaking point: the line creaks and the phone buzzes in warning.
     if(f.tension>=70&&holding&&now>=nextStrain){buzz(25);sfx.fishing('strain');nextStrain=now+260}
     // The fish is getting away: a soft double buzz.
     if(low&&!safe&&now>=nextWarn){buzz([20,60,20]);nextWarn=now+700}
     if(!f.end){
       if(holding&&now>=nextClick){
         sfx.fishing('reel',f.pos);nextClick=now+112-.47*f.pos;
       }
       const note=Math.floor(6*f.meter/FULL);
       if(note>lastNote){lastNote=note;sfx.fishing('bar',note);buzz(18)}
       frame=requestAnimationFrame(tick);return;
     }
     letGo();
     phase='settle';world.classList.remove('jL'+level);
     const won=f.end==='catch';
     if(onEnd){onEnd(trace,f);return}
     if(practice!==null){
       if(!won){sfx.fishing('miss');buzz(160);home('Latihan '+tiers[level]+': ikan terlepas. Cuba lagi.');return}
       // Caught: the owner really gets the item (public.admin_grant): a fish goes to the bag,
       // an exclusive fruit to Benih, an exclusive pet to Pet saya. Then the real prize screen.
       const pool=names.map((_,i)=>i).filter(i=>i<JETI&&tier(i)===level);
       const id=practiceItem??pool[Math.floor(Math.random()*pool.length)];
       const secs=(f.n/10).toFixed(1),weight=isFish(id)?1+Math.floor(Math.random()*5000):0;
       $('footer').innerHTML='<output>Menyimpan ke akaun anda…</output>';
       Promise.resolve(g.social?.adminGrant?.('jetty',id)).catch(e=>({error:e.message})).then(r=>{
         const ok=r&&!r.error,c={id,weight,...(ok?r.catch:{})};
         if(ok){g.reloadJettyBalance?.();if(state?.bag){const b=state.bag[id]||{qty:0,best:0};state.bag={...state.bag,[id]:{...b,qty:b.qty+1}}}}
         reveal(c,{practice:true,secs,saved:ok,error:r?.error});
       });
       return;
     }
     $('footer').innerHTML='<output>'+(won?'Menarik hasil…':'Ikan terlepas…')+'</output>';
     const before=state?.bag||{};
     request('finish',{token,trace},result=>{
       // Heavier than this fish's best so far: a record. First of its kind: new in the collection.
       if(result.catch){const c=result.catch,old=before[c.id];
         if(!old)c.first=true;else if(isFish(c.id)&&old.best>0&&c.weight>old.best)c.record=old.best}
       if(result.catch&&result.bonus>0)pendingNote='Combo ×'+result.combo+'! Bonus +'+result.bonus+' coin';
       else if(result.catch&&result.combo>=2)pendingNote='Combo ×'+result.combo+' · teruskan!';
       if(result.catch)reveal(result.catch);else{sfx.fishing('miss');buzz(160);home('Ikan terlepas! Kekalkan pelampung dalam zon ikan.'+rodTip(level));palDo('sad')}});
   }frame=requestAnimationFrame(tick);
 }
 function reveal(c,preview=false,after=null){
   if(!preview)g.checkAchievements?.();
   if(!preview&&practice===null)document.dispatchEvent(new CustomEvent('fm:catch'));
   const i=c.id,t=tier(i);cancelAnimationFrame(animator);
   phase='result';locked=!preview;
   const tag=preview?'':c.record?'<span class="jTag jRec"><b>REKOD BAHARU!</b><em>sebelum ini '+kg(c.record)+'</em></span>':c.first?'<span class="jTag jNew"><b>BAHARU</b><em>Masuk koleksi</em></span>':'';
   const got=c.seed?(c.seed.full?' · Stok benih penuh (999)':' · '+(c.seed.mutation&&c.seed.mutation!=='normal'?c.seed.mutation[0].toUpperCase()+c.seed.mutation.slice(1)+' · ':'')+'Masuk ke Benih')
     :c.pet?(c.pet.full?' · Senarai pet penuh':(c.pet.shiny?' · ✦ Shiny':'')+' · Masuk ke Pet saya'):'';
   const sub=preview?.practice?'Latihan · '+preview.secs+'s'+(preview.saved?(got?'':' · masuk ke Beg Ikan'):' · tidak disimpan'+(preview.error?' ('+preview.error+')':''))+got:isFish(i)?(preview?'Pratonton':kg(c.weight)):(preview?'Pratonton · ':'Eksklusif Jeti Rimba · ')+(i%2?'Pet':'Buah')+got;
   if((c.seed||c.pet)&&g.online)g.reloadJettyBalance?.();
   d.innerHTML='<button class="jReveal" data-tier="'+t+'" style="--tone:'+colors[t]+'"><canvas></canvas><i class="jFlash"></i>'+
     '<div class="jCrown"><small class="jStars">'+'<i></i>'.repeat(t+1)+'</small><strong><span>'+tiers[t].toUpperCase()+'</span></strong>'+tag+'</div>'+
     '<i class="jPedestal"></i>'+art(i)+'<img class="jCheer" src="'+poses[2]+'" alt="">'+(preview?'':palHtml('jPalCheer'))+
     '<div class="jName"><strong>'+names[i]+'</strong><span>'+sub+'</span></div></button>'+
     '<div class="jActs">'+(preview?'':'<button class="jShare" disabled>'+icon('gem')+'<span>Kongsi</span></button>')+'<button class="jGo" disabled><span class="jHint"></span></button></div>';
   animate(cinematic($('canvas'),t,colors[t]));
   // Mythic/Secret catch: finder number (#1 = first in the server) once the server has it.
   if(!preview&&t>=5&&g.online)import('../src/ui/finders.js').then(f=>f.fresh(f.key('jetty',i)).then(n=>{const el=$('.jReveal');if(n&&el)f.showOn(el,n)})).catch(()=>{});
   const screen=$('.jReveal'),hint=$('.jHint'),go=$('.jGo');
   const img=prepare(i);
   $('.ja img').replaceWith(img);
   const share=d.querySelector('.jShare');
   // The card is drawn in the background now, so Kongsi opens the share sheet at once.
   const player=document.getElementById('pName')?.textContent||'';
   const card=preview?null:prepareCard({id:i,weight:c.weight,player,record:c.record||0,first:!!c.first});
   function proceed(){if(locked)return;if(preview?.practice)home('Latihan: baling lagi, atau tekan Tamat.');else if(preview){panel(preview.title);$('section').scrollTop=preview.top}else if(after)after();else home()}
   function unlock(){
     locked=false;screen.disabled=false;go.disabled=false;hint.textContent='Teruskan';
     if(share)share.disabled=false;
   }
   if(share)share.onclick=async e=>{
     e.stopPropagation();share.classList.add('jBusy');
     try{if(!await shareCard(card))jNote('Kad tidak dapat dibuat.')}catch(err){console.warn(err);jNote('Kad tidak dapat dibuat.')}
     share.classList.remove('jBusy');
   };
   go.onclick=e=>{e.stopPropagation();proceed()};
   if(preview){
     unlock();sfx.fishing('catch',t);
   }else{
     screen.disabled=true;
     hint.textContent='Tunggu 1s';
     const shown=()=>{
       if(!screen.isConnected)return;
       sfx.fishing('catch',t);
       buzz([[40],[40],[40,40,60],[50,40,50,40,90],[70,40,70,40,160],[100,50,100,50,220],[120,60,120,60,120,60,300]][t]);
       // Start after a painted image, not at the API response or at pointer release.
       requestAnimationFrame(()=>requestAnimationFrame(()=>{
         const until=performance.now()+1000;
         function countdown(now){
           if(!screen.isConnected)return;
           if(now>=until){unlock();return}
           const msg='Tunggu '+Math.ceil((until-now)/1000)+'s';
           if(hint.textContent!==msg)hint.textContent=msg;
           frame=requestAnimationFrame(countdown);
         }
         frame=requestAnimationFrame(countdown);
       }));
     };
     if(img.complete)shown();
     else{img.onload=img.onerror=()=>{img.onload=img.onerror=null;shown()}}
   }
   let armed=false;
   screen.onpointerdown=()=>{armed=!locked};
   screen.onclick=e=>{if(locked||(!preview&&e.detail&&!armed))return;proceed()};
 }
 function badgeRow(){
   const got=new Set(state.badges||[]);
   let html='<div class="jBadges"><h3>Lencana '+got.size+'/'+badges.length+'</h3><div>';
   badges.forEach((b,i)=>html+='<div class="jBadge'+(got.has(i)?'':' off')+'">'+medal(i,got.has(i))+'<b>'+b.name+'</b><small>'+(got.has(i)?'Diperoleh':'Kumpul '+badgeSet[i])+'</small></div>');
   return html+'</div></div>';
 }
 function missions(){
   const d=state.daily||{missions:[],claimed:0};
   let html='<p class="jInfo">Misi baharu setiap hari pada 12 tengah malam. Combo '+(state.combo||0)+' sekarang.</p>';
   d.missions.forEach((m,i)=>{
     const p=Math.min(progressOf(m,d),m.goal),done=p>=m.goal,taken=(d.claimed>>i)&1;
     html+='<div class="jMission'+(taken?' taken':done?' ready':'')+'"><div><b>'+missionText(m)+'</b><small>'+p+' / '+m.goal+' · Ganjaran '+m.reward+' coin</small><i><em style="width:'+(p*100/m.goal)+'%"></em></i></div>'+
       (taken?'<span>Selesai</span>':done?'<button data-claim="'+m.id+'">Tuntut</button>':'<span>'+Math.round(p*100/m.goal)+'%</span>')+'</div>';
   });
   const bonus=Object.entries(d.comboBonus||{}).sort((x,y)=>x[0]-y[0]).map(([k,v])=>k+' → +'+v).join(' · ');
   if(bonus)html+='<p class="jInfo">Bonus combo: '+bonus+' coin (ada had harian). Combo putus jika ikan terlepas.</p>';
   return html;
 }
 function odds(){
   let html='<p class="jInfo">Peluang setiap balingan sebelum cabaran tarik. Hadiah misteri (???) terdedah bila anda menangkapnya.</p>';
   for(const t of [5,6]){
     const group=rare.filter(i=>tier(i)===t);
     html+='<div class="jGroup" style="--tone:'+colors[t]+'"><h3>'+tiers[t]+' <b>'+pct(group.reduce((sum,i)=>sum+weights[i],0))+'</b></h3>';
     for(const i of group){
       const own=!!state?.bag?.[i];
       html+='<article data-id="'+i+'"'+(own?'':' class="jMyst"')+'>'+art(i)+'<div>'+(own?names[i]:'???')+'<small>'+(i<24?'Ikan':i%2?'Pet eksklusif':'Buah eksklusif')+'</small></div><b>'+pct(weights[i])+'</b></article>';
     }
     html+='</div>';
   }
   return html;
 }
 const fishPicks=new Set();
 function panel(title,rank){
   scene();phase='panel';
   const all=title==='Koleksi',sell=title==='Jual';
   if(!sell)fishPicks.clear();
   const ids=names.map((_,i)=>i).filter(i=>all?i<JETI||state.sea&&(i<KELONG||state.sea.kelong):isFish(i)&&state.bag[i]?.qty);
   let html='<h2>'+title+(all?' · '+Object.keys(state.bag).length+'/'+ids.length:'')+'</h2>';
   if(all)html+=badgeRow();
   if(title==='Misi')html+=missions();
   else if(title==='Peluang')html+=odds();
   else if(rank){
     html+='<p>Ikan paling berat · Sepanjang masa</p>';
     rank.forEach((r,n)=>html+='<div class="jRank">'+(n+1)+'. '+String(r.name).replace(/[^A-Za-z0-9 _-]/g,'')+' · '+names[r.id]+'<b>'+kg(r.weight)+'</b></div>');
     if(!rank.length)html+='<p>Belum ada rekod.</p>';
   }else{
     if(!ids.length)html+='<p>Beg ikan kosong.</p>';
     if(sell&&ids.length){
       // Choose fish kinds to sell, or sell everything.
       for(const k of [...fishPicks])if(!ids.includes(k))fishPicks.delete(k);
       const picked=[...fishPicks].reduce((n,i)=>n+(state.bag[i]?.worth||0),0);
       html+='<small>Tekan ikan untuk memilih, atau jual semua.</small>';
       html+='<div class="jSellRow">'+(fishPicks.size?button('SellPick','Jual '+fishPicks.size+' jenis · '+picked+' coin'):'')+button('Confirm',(fishPicks.size?'Semua · ':'Jual semua ikan · ')+state.value+' coin')+'</div>';
     }
     if(all)html+='<small>Ketik kad untuk pratonton · ??? = belum ditangkap</small>';
     html+='<div class="jGrid">';
     for(const i of ids){
       const item=state.bag[i],t=tier(i);
       html+='<article data-id="'+i+'"'+(item?(sell&&fishPicks.has(i)?' class="jPicked"':''):' class="jMyst"')+' style="--tone:'+colors[t]+'"><small>'+tiers[t]+'</small>'+(item?finders.badgeFor('jetty:'+i):'')+art(i)+(item?names[i]:'???')+'<small>'+(item?(isFish(i)?'Rekod '+kg(item.best)+' · ':'')+'×'+item.qty:'Misteri')+'</small></article>';
     }html+='</div>';
   }
   $('.jWorld').innerHTML='<section>'+button('Return','← Jeti')+html+'</section>';
   bind('Return',()=>home());
   d.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>request('claim',{mission:b.dataset.claim},r=>{
     sfx.ui('sell');haptics.buzz([30,30,60]);
     if(g.online)g.reloadJettyBalance();
     panel('Misi');
     const msg=document.createElement('div');msg.className='jNews';msg.textContent='Ganjaran misi +'+r.reward+' coin';d.append(msg);setTimeout(()=>msg.remove(),2500);
   }));
   if(all||title==='Peluang')d.querySelectorAll('article').forEach(card=>{
     card.tabIndex=0;card.setAttribute('role','button');
     card.onclick=()=>{
       // A prize never caught stays a mystery: no preview of it.
       if(card.classList.contains('jMyst')){sfx.ui('tap');const msg=document.createElement('div');msg.className='jNews';msg.textContent='Hadiah misteri '+tiers[tier(+card.dataset.id)]+'. Tangkap untuk mendedahkannya!';d.append(msg);setTimeout(()=>msg.remove(),2200);return}
       reveal({id:+card.dataset.id},{title,top:$('section').scrollTop});
     };
     card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click()}};
   });
   if(sell)d.querySelectorAll('.jGrid article').forEach(card=>{
     card.tabIndex=0;card.setAttribute('role','button');
     card.onclick=()=>{const i=+card.dataset.id;fishPicks.has(i)?fishPicks.delete(i):fishPicks.add(i);sfx.ui('tap');const y=$('section').scrollTop;panel('Jual');$('section').scrollTop=y};
   });
   if($('#jSellPick'))bind('SellPick',()=>request('sell',{version:state.version,items:[...fishPicks]},r=>{
     fishPicks.clear();
     if(g.online)g.reloadJettyBalance();
     home('Ikan pilihan dijual · +'+r.gain+' coin');
   }));
   if($('#jConfirm'))bind('Confirm',()=>request('sell',{version:state.version},r=>{
     fishPicks.clear();
     if(g.online)g.reloadJettyBalance();
     home('Ikan dijual · +'+r.gain+' coin');
   }));
 }
 return {boss,prime(data){if(!d.open&&data&&!data.error&&data.daily){state=data;alertDot();showTank()}}};
}

// On older servers keep the garden unchanged until the fishing migration is installed.
export async function start(g){
 const ready=await jetty('ready');
 if(!ready?.ok)return;
 const ui=install(g);
 // Keep the tile's "!" current (new day, rewards) without opening the jetty.
 const refresh=()=>{
   if(document.hidden||document.querySelector('dialog.jetty[open],dialog.jLoad[open]'))return;
   jetty('load').then(r=>ui.prime(r)).catch(()=>{});
   ui.boss.load().catch(()=>{});
 };
 refresh();setInterval(refresh,10*60*1000);
 let after=ready.after;
 const queue=[];
 setInterval(()=>{
   if(document.hidden||!queue.length)return;
   const msg=queue.shift(),d=document.querySelector('dialog.jetty[open]');
   if(!d)return g.hud.toast(msg,4000);
   const note=document.createElement('div');note.className='jNews';note.textContent=msg;d.append(note);
   setTimeout(()=>note.remove(),4000);
 },4500);
 setInterval(async()=>{
   if(document.hidden)return;
   try{
     const data=await jetty('news',{after});
     for(const row of data.news){
       after=Math.max(after,row.seq);
       queue.push(row.name+' mendapat '+tiers[tier(row.id)]+' '+names[row.id]+'!');
     }
   }catch{/* Try again on the next poll. */}
 },20000);
}
