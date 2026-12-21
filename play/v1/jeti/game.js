import {jetty} from '../src/online/backend.js';
import {names,tiers,colors,tier,kg,art,step,pose,icon,weights,pct,rare,target,inside,halfWidth,need,surges,surging,tense,SNAP,ticks,badges,badgeSet,medal,missionText} from './catalog.js';
import {fishing,cinematic} from './effects.js';
import {sfx} from '../src/audio/sfx.js';
import {t} from '../src/i18n.js';
import {loading} from './loader.js';
import {haptics} from '../src/haptics.js';
const buzz=p=>haptics.buzz(p);
// Window to strike after the bite mark appears (generous for touch latency).
const STRIKE_MS=850;

export function install(g,api=jetty){
 if(!document.querySelector('link[href="./v1/jeti/style.css"]')){const style=document.createElement('link');
 style.rel='stylesheet';style.href='./v1/jeti/style.css';document.head.append(style);}
 // A floating world-map style tile above the bottom bar: the six-tile dock stays as it is.
 const bar=document.querySelector('#hud .bottom')||document.querySelector('#hud .dock')||document.body;
 const trigger=document.createElement('button');
 trigger.className='jEnter';trigger.type='button';
 trigger.innerHTML='<i class="jRing"></i><i class="jTile"></i><i class="jGleam"></i><i class="jSplash"></i><img class="jJump" alt="" src="./v1/jeti/art/16.webp"><span>'+t('Fishing')+'</span><b class="jAlert" hidden>!</b>';
 trigger.setAttribute('aria-label',t('Fishing'));
 bar.append(trigger);
 const d=document.createElement('dialog');d.className='jetty raw';document.body.append(d);
 const $=selector=>d.querySelector(selector);
 let animator,release=0,poses,state,frame,session=0,busy=false,phase,holding=false,fx={},strikeTimer=0;
 let locked=false,castReadyAt=0,practice=null;
 const warm=new Map();
 function prepare(i){
   if(!warm.has(i)){
     const image=new Image();
     image.src='./v1/jeti/art/'+i+'.webp';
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
   leaving=true;session++;cancelAnimationFrame(frame);practice=null;
   // Fade back to the garden; the garden kept growing on the server meanwhile.
   d.classList.add('jOut');
   setTimeout(()=>{cancelAnimationFrame(animator);d.close();d.classList.remove('jOut','jIn');d.replaceChildren();leaving=false;alertDot();
     if(g.online)g.reloadJettyBalance?.()},380);
 }
 d.oncancel=e=>{e.preventDefault();close()};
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
 trigger.onclick=async()=>{
   if(d.open||busy||entering)return;
   entering=true;
   if(g.roll.auto)g.roll.setAuto(false);
   g.roll.setState('closed');
   sfx.ui?.('open');
   const female=g.icons.portrait().includes('hero1');
   // Load the jetty data while every image the lake needs is decoded.
   let data=null,failed=null;
   const job=api('load',{}).then(r=>{if(r?.error)failed=r.error;else data=r}).catch(e=>{failed='Jeti tidak dapat dihubungi. Cuba lagi.';console.warn(e)});
   const screen=loading(female);
   await screen.run([job]);
   if(failed||!data){screen.close();entering=false;g.hud.toast(failed||'Jeti tidak dapat dihubungi. Cuba lagi.',4000);return}
   state=data;try{localStorage.setItem(SEEN,mytDay())}catch{}
   d.classList.add('jIn');d.showModal();home();
   screen.close();entering=false;
 };

 function animate(draw){
   cancelAnimationFrame(animator);
   function next(now){draw(now);animator=requestAnimationFrame(next)}
   animator=requestAnimationFrame(next);
 }
 function scene(){
   cancelAnimationFrame(animator);cancelAnimationFrame(frame);clearTimeout(strikeTimer);holding=false;session++;
   poses=[0,1,2].map(i=>pose(g,i));
   poses.forEach(src=>{const img=new Image();img.src=src});
   d.innerHTML='<div class="jWorld"><header>'+button('Back','<svg viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></svg>')+'<strong><small>FRUIT MY</small>Jeti Rimba</strong><b>'+icon('coin')+Number(state.coins).toLocaleString('en-US')+'</b></header>'+
     '<div class="jShade"></div><img class="jHero" src="'+poses[0]+'" alt=""><canvas></canvas><main></main><footer></footer></div>';
   $('#jBack').ariaLabel='Kembali';
   bind('Back',close);
 }
 const hook='<svg viewBox="0 0 42 44"><circle cx="31" cy="6" r="3"/><path d="M31 10v15a12 12 0 1 1-24 0v-8l6 6M28 14h6M28 18h6"/></svg>';
 function shortcut(id,img,text){return button(id,icon(img)+'<small>'+text+'</small>')}
 const progressOf=(m,d)=>m.id==='catch'?d.catch:m.id==='rare'?d.rare:m.id==='combo'?d.combo:0;
 const claimable=()=>{const d=state?.daily;if(!d)return 0;return (d.missions||[]).filter((m,i)=>!((d.claimed>>i)&1)&&progressOf(m,d)>=m.goal).length};
 let pendingNote='';
 // Red "!" on the Mancing tile: a reward waits, or today's missions are new and unseen.
 const SEEN='guest_play_jeti_seen',mytDay=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kuala_Lumpur'});
 function alertDot(){
   const dd=state?.daily;let on=false;
   if(dd){let seen=null;try{seen=localStorage.getItem(SEEN)}catch{}
     on=claimable()>0||((dd.missions||[]).some((m,i)=>!((dd.claimed>>i)&1))&&seen!==mytDay())}
   trigger.querySelector('.jAlert').hidden=!on;
 }
 function home(note='Tekan dan tahan untuk baling'){
   if(pendingNote){note=pendingNote;pendingNote=''}
   scene();phase='idle';
   power=0;
   const render=fishing($('canvas'),$('.jHero'),poses);
   fx={};
   animate(now=>render(now,phase,power,holding,release,fx));
   $('main').innerHTML=shortcut('Missions','coin','Misi')+shortcut('Index','book','Koleksi')+shortcut('Rank','cup','Ranking')+shortcut('Odds','gem','Peluang');
   if(claimable())$('#jMissions').insertAdjacentHTML('beforeend','<i class="jDot">'+claimable()+'</i>');
   bind('Missions',()=>panel('Misi'));
   if(state.combo>=2)$('.jWorld').insertAdjacentHTML('beforeend','<div class="jCombo">Combo ×'+state.combo+'</div>');
   bind('Odds',()=>panel('Peluang'));
   // Owner only (the server says who is an admin): practise Legendary, Mythic and Secret fights.
   if(g.online&&g.social)(g.isAdmin??=g.social.admin('whoami').then(r=>!!r?.admin,()=>false)).then(ok=>{
     if(!ok||phase!=='idle'||!$('main')||$('#jPractice'))return;
     $('main').insertAdjacentHTML('beforeend',shortcut('Practice','cup',practice===null?'Latihan':'Tamat'));
     bind('Practice',()=>{if(practice!==null){practice=null;home('Latihan tamat. Kembali memancing biasa.')}else practicePick()});
   });
   if(practice!==null)$('.jWorld').insertAdjacentHTML('beforeend','<div class="jTrain">LATIHAN · '+tiers[practice].toUpperCase()+' · tiada ganjaran</div>');
   $('footer').innerHTML='<output></output><div>'+shortcut('Bag','basket','Beg Ikan')+button('Cast',hook+'BALING')+shortcut('Sell','purse','Jual')+'</div>';
   $('output').textContent=note;
   bind('Index',()=>panel('Koleksi'));bind('Bag',()=>panel('Beg Ikan'));bind('Sell',()=>panel('Jual'));
   bind('Rank',()=>request('rank',{},data=>panel('Ranking',data.rank)));
   controls($('#jCast'),charge,cast);
 }
 function controls(el,down,up){
   let key=null;
   el.onpointerdown=e=>{if(key!==null||e.button!==0)return;key=e.pointerId;el.setPointerCapture(key);down()};
   el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{if(key===e.pointerId){key=null;up()}};
   el.onkeydown=e=>{if(!e.repeat&&[' ','Enter'].includes(e.key)&&key===null){e.preventDefault();key='key';down()}};
   el.onkeyup=()=>{if(key==='key'){key=null;up()}};
   el.onblur=()=>{if(key!==null){key=null;up()}};
   el.oncontextmenu=e=>e.preventDefault();
   el.onselectstart=e=>e.preventDefault();
 }
 let t0,power;
 function charge(){
   if(busy||phase!=='idle')return;
   // After a scared or lost fish the server needs a short pause before the next cast.
   const left=castReadyAt-performance.now();
   if(left>0){$('output').textContent='Ikan masih takut… tunggu '+Math.ceil(left/1000)+'s';return}
   sfx.fishing('arm');phase='charge';t0=performance.now();
   function draw(){
     power=Math.round(100-Math.abs(100-((performance.now()-t0)/9)%200));
     $('output').textContent='Lepas untuk baling · '+power+'%';
     $('#jCast').style.background='linear-gradient(90deg,#04ac64 '+power+'%,#154451 0)';
     frame=requestAnimationFrame(draw);
   }draw();
 }
 function cast(){
   if(phase!=='charge'||busy)return;
   sfx.fishing('cast');phase='waiting';release=performance.now();cancelAnimationFrame(frame);
   $('main').replaceChildren();
   // SENTAP is there from the start: striking at a peck scares the fish away.
   $('footer').innerHTML='<output>Tunggu ikan makan umpan…</output>'+button('Strike',hook+'SENTAP!');
   const early=$('#jStrike');early.classList.add('jWait');
   early.onpointerdown=e=>{e.preventDefault();if(phase==='waiting')scared()};
   early.onkeydown=e=>{if([' ','Enter'].includes(e.key)&&phase==='waiting'){e.preventDefault();scared()}};
   early.oncontextmenu=e=>e.preventDefault();
   // Owner practice: a local fight of the chosen tier, judged here, no server call and no reward.
   if(practice!==null){
     const hex=Array.from({length:32},()=>'0123456789abcdef'[Math.floor(Math.random()*16)]).join('');
     return landed({token:hex,level:practice,wait:4000+Math.floor(Math.random()*5000)});
   }
   request('cast',{},landed);
 }
 function landed(data){
     const id=session;
     // Pre-decode only the possible rewards, never expose the server's winning ID.
     names.forEach((_,i)=>{if(tier(i)===data.level)prepare(i)});
     // A shadow of the right size circles in and closes on the float as the bite nears.
     fx.level=data.level;fx.wait=data.wait;fx.biteAt=performance.now()+data.wait;
     if(practice===null)castReadyAt=fx.biteAt+5000;
     if(phase!=='waiting'){if(phase==='scared')scared();return}
     // Pecks before the real bite: small taps on the float and short buzzes.
     fx.nibbles=nibbles(data.wait).map(ms=>performance.now()+ms);
     fx.nibbles.forEach(at=>setTimeout(()=>{
       if(id!==session||phase!=='waiting')return;
       sfx.fishing('nibble');buzz([22,80,22]);
       $('output').textContent='Ikan sedang mematuk umpan…';
     },at-performance.now()));
     setTimeout(()=>{if(id===session)bite(data)},data.wait);
 }
 function practicePick(){
   scene();phase='panel';
   let html='<h2>Latihan (owner)</h2><p class="jInfo">Cuba pergaduhan ikan jarang tanpa ganjaran. Tiada apa-apa disimpan di server, dan combo anda tidak terjejas.</p><div class="jPick">';
   for(const t of [2,3,4,5,6])html+='<button data-t="'+t+'" style="--tone:'+colors[t]+'">'+tiers[t]+'</button>';
   $('.jWorld').innerHTML='<section>'+button('Return','← Jeti')+html+'</div></section>';
   bind('Return',()=>home());
   d.querySelectorAll('.jPick button').forEach(b=>b.onclick=()=>{practice=+b.dataset.t;home('Latihan '+tiers[practice]+': baling seperti biasa.')});
 }
 // Struck before the real bite: the fish takes fright and the combo is lost.
 function scared(){
   if(busy){phase='scared';return}  // the cast is still on its way; finish once it lands
   session++;phase='idle';haptics.stop();sfx.fishing('miss');buzz(160);
   if(state&&practice===null)state.combo=0;
   home('Terlalu awal! Ikan terkejut dan lari. Tunggu getaran panjang dan tanda ! dahulu.');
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
   phase='bite';sfx.fishing('bite');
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
     e?.preventDefault?.();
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
 function fight({token,level}){
   phase='fight';
   const world=$('.jWorld');world.classList.add('jPull','jL'+level);
   world.style.setProperty('--tone',colors[level]);
   const list=surges(level,token),total=ticks(level,list);
   // The fish's zone (with a fish of this tier in it) moves; the golden float is yours:
   // hold TARIK to move it right, let go to drift left. Two labelled gauges below.
   const sample=level<5?level*4:20+(level-5)*2;
   $('footer').innerHTML='<div class="jMeter"><div class="jCaption"><b>'+tiers[level].toUpperCase()+'</b><span>Ikut ikan!</span><strong>'+(total/10).toFixed(1)+'s</strong></div>'+
     '<div class="jBar"><i><img alt="" src="./v1/jeti/art/'+sample+'.webp"></i><b></b><u class="jArrow"></u></div>'+
     '<div class="jRow"><label>Tangkap</label><div class="jScore"><em></em></div><output class="jPct">0%</output></div>'+
     '<div class="jRow"><label>Tali</label><div class="jTense"><em></em></div><output class="jRisk">Selamat</output></div>'+
     '<small>Tahan TARIK, pelampung ke kanan. Lepas, ke kiri. Kekalkan pelampung dalam zon ikan.</small></div>'+button('Pull',hook+'TARIK');
   const meter=$('.jMeter'),bar=$('.jBar'),marker=$('.jBar b'),zone=$('.jBar i'),score=$('.jScore em'),timer=$('.jCaption strong'),
     line=$('.jTense em'),label=$('.jCaption span'),arrow=$('.jArrow'),pct=$('.jPct'),risk=$('.jRisk');
   zone.style.width=2*halfWidth(level)+'%';
   let nextClick=0,lastNote=-1,nextBuzz=0,nextJolt=performance.now()+600,nextStrain=0;
   controls($('#jPull'),()=>{holding=true;nextClick=0},()=>holding=false);
   let pos=50,trace='',good=0,tension=0,snapped=false,next=performance.now()+100;
   function tick(now){
     while(now>=next&&trace.length<total&&good<need(level)&&!snapped){
       trace+=holding?'1':'0';pos=step(pos,holding,level);next+=100;
       const n=trace.length,s=surging(list,n);
       // The fish surges: a hard jolt, the meter shakes and the target jumps away.
       if(s&&n===s.start){buzz([90,40,140]);sfx.fishing('surge');meter.classList.remove('jJolt');void meter.offsetWidth;meter.classList.add('jJolt')}
       // Half a second of warning before each surge: an arrow shows which way the fish will run.
       const soon=list.find(x=>n>=x.start-5&&n<x.start+5);
       const call=s?'Ikan meronta!':soon?'Awas! Ikan nak lari':'Ikut ikan!';
       if(label.textContent!==call)label.textContent=call;
       bar.classList.toggle('surge',!!s);
       arrow.className='jArrow'+(soon?(soon.dir>0?' right':' left'):'');
       tension=tense(tension,holding,level,!!s);
       if(tension>=SNAP){snapped=true;break}
       if(inside(pos,level,n,list)){good++;if(now>=nextBuzz){buzz(7);nextBuzz=now+320}}
     }
     if(snapped){
       holding=false;cancelAnimationFrame(frame);
       phase='settle';world.classList.remove('jL'+level,'jPull');
       haptics.stop();sfx.fishing('snap');buzz([200,60,60]);
       if(state&&practice===null)state.combo=0;
       home('Tali putus! Jangan tahan TARIK terlalu lama. Lepaskan bila tali jadi merah.');
       return;
     }
     // Legendary and above: the fish jolts the rod now and then.
     if(level>=4&&now>=nextJolt){buzz(level>=5?45:25);nextJolt=now+(level>=6?900:1300)}
     const n=trace.length,k=Math.max(0,1-(next-now)/100);
     const shown=pos+(step(pos,holding,level)-pos)*k;
     marker.style.left=shown+'%';
     const aim=target(level,n,list)*(1-k)+target(level,n+1,list)*k;
     zone.style.left=aim+'%';
     bar.classList.toggle('safe',Math.abs(shown-aim)<=halfWidth(level));
     score.style.width=Math.min(100,good*100/need(level))+'%';
     line.style.width=tension+'%';
     line.parentNode.classList.toggle('hot',tension>=70);
     const p=Math.min(100,Math.round(good*100/need(level)))+'%';if(pct.textContent!==p)pct.textContent=p;
     const r=tension>=70?'Bahaya!':tension>=40?'Tegang':'Selamat';
     if(risk.textContent!==r){risk.textContent=r;risk.dataset.r=r==='Bahaya!'?'2':r==='Tegang'?'1':'0'}
     // Near breaking point: the line creaks and the phone buzzes in warning.
     if(tension>=70&&holding&&now>=nextStrain){buzz(25);sfx.fishing('strain');nextStrain=now+260}
     timer.textContent=Math.max(0,(total-n-k)/10).toFixed(1)+'s';
     if(n<total&&good<need(level)){
       if(holding&&now>=nextClick){
         sfx.fishing('reel',pos);nextClick=now+112-.47*pos;
       }
       const note=Math.floor(6*good/need(level));
       if(good>0&&note>lastNote){lastNote=note;sfx.fishing('bar',note);buzz(18)}
       frame=requestAnimationFrame(tick);return;
     }
     holding=false;
     phase='settle';world.classList.remove('jL'+level);
     if(practice!==null){
       const won=good>=need(level);
       if(won){sfx.fishing('catch',level);buzz([60,40,120])}else{sfx.fishing('miss');buzz(160)}
       home('Latihan '+tiers[level]+': '+(won?'BERJAYA ditangkap!':'terlepas ('+Math.round(good*100/need(level))+'%).')+' Tiada ganjaran.');
       return;
     }
     $('footer').innerHTML='<output>Menarik hasil…</output>';
     request('finish',{token,trace},result=>{
       if(result.catch&&result.bonus>0)pendingNote='Combo ×'+result.combo+'! Bonus +'+result.bonus+' coin';
       else if(result.catch&&result.combo>=2)pendingNote='Combo ×'+result.combo+' · teruskan!';
       if(result.catch)reveal(result.catch);else{sfx.fishing('miss');buzz(160);home('Ikan terlepas! Cuba lagi.')}});
   }frame=requestAnimationFrame(tick);
 }
 function reveal(c,preview=false){
   const i=c.id,t=tier(i);cancelAnimationFrame(animator);
   phase='result';locked=!preview;
   d.innerHTML='<button class="jReveal" data-tier="'+t+'" style="--tone:'+colors[t]+'"><canvas></canvas><div class="jCrown"><small>✦ ★ ✦</small><strong>'+tiers[t].toUpperCase()+'</strong></div>'+art(i)+'<img class="jCheer" src="'+poses[2]+'" alt=""><b>'+names[i]+'<small>'+(i<24?(preview?'Pratonton':kg(c.weight)):(preview?'Pratonton · ':'Eksklusif Jeti Rimba · ')+(i%2?'Pet':'Buah'))+'</small></b><span class="jHint"></span></button>';
   animate(cinematic($('canvas'),t,colors[t]));
   const screen=$('.jReveal'),hint=$('.jHint');
   const img=prepare(i);
   $('.ja img').replaceWith(img);
   function unlock(){
     locked=false;screen.disabled=false;hint.textContent='Ketik untuk teruskan';
   }
   if(preview){
     unlock();sfx.fishing('catch',t);
   }else{
     screen.disabled=true;
     hint.textContent='Tunggu 3s';
     const shown=()=>{
       if(!screen.isConnected)return;
       sfx.fishing('catch',t);
       buzz([[40],[40],[40,40,60],[50,40,50,40,90],[70,40,70,40,160],[100,50,100,50,220],[120,60,120,60,120,60,300]][t]);
       // Start after a painted image, not at the API response or at pointer release.
       requestAnimationFrame(()=>requestAnimationFrame(()=>{
         const until=performance.now()+3000;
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
   screen.onclick=e=>{if(locked||(!preview&&e.detail&&!armed))return;if(preview){panel(preview.title);$('section').scrollTop=preview.top}else home()};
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
   let html='<p class="jInfo">Peluang setiap balingan sebelum cabaran tarik. Ketik hadiah untuk pratonton.</p>';
   for(const t of [5,6]){
     const group=rare.filter(i=>tier(i)===t);
     html+='<div class="jGroup" style="--tone:'+colors[t]+'"><h3>'+tiers[t]+' <b>'+pct(group.reduce((sum,i)=>sum+weights[i],0))+'</b></h3>';
     for(const i of group){
       html+='<article data-id="'+i+'">'+art(i)+'<div>'+names[i]+'<small>'+(i<24?'Ikan':i%2?'Pet eksklusif':'Buah eksklusif')+'</small></div><b>'+pct(weights[i])+'</b></article>';
     }
     html+='</div>';
   }
   return html;
 }
 function panel(title,rank){
   scene();phase='panel';
   const all=title==='Koleksi',sell=title==='Jual';
   const ids=names.map((_,i)=>i).filter(i=>all||(i<24&&state.bag[i]?.qty));
   let html='<h2>'+title+(all?' · '+Object.keys(state.bag).length+'/30':'')+'</h2>';
   if(all)html+=badgeRow();
   if(title==='Misi')html+=missions();
   else if(title==='Peluang')html+=odds();
   else if(rank){
     html+='<p>Ikan paling berat · Sepanjang masa</p>';
     rank.forEach((r,n)=>html+='<div class="jRank">'+(n+1)+'. '+String(r.name).replace(/[^A-Za-z0-9 _-]/g,'')+' · '+names[r.id]+'<b>'+kg(r.weight)+'</b></div>');
     if(!rank.length)html+='<p>Belum ada rekod.</p>';
   }else{
     if(!ids.length)html+='<p>Beg ikan kosong.</p>';
     if(sell&&ids.length)html+=button('Confirm','Jual semua ikan · '+state.value+' coin');
     if(all)html+='<small>Ketik kad untuk pratonton</small>';
     html+='<div class="jGrid">';
     for(const i of ids){
       const item=state.bag[i],t=tier(i);
       html+='<article data-id="'+i+'" style="--tone:'+colors[t]+'"><small>'+tiers[t]+'</small>'+art(i)+names[i]+'<small>'+(item?(i<24?'Rekod '+kg(item.best)+' · ':'')+'×'+item.qty:'Belum dapat')+'</small></article>';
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
     card.onclick=()=>reveal({id:+card.dataset.id},{title,top:$('section').scrollTop});
     card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click()}};
   });
   if($('#jConfirm'))bind('Confirm',()=>request('sell',{version:state.version},r=>{
     if(g.online)g.reloadJettyBalance();
     home('Ikan dijual · +'+r.gain+' coin');
   }));
 }
 return {prime(data){if(!d.open&&data&&!data.error&&data.daily){state=data;alertDot()}}};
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
