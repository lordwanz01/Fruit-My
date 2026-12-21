import {names,tiers,colors,tier,kg,art,step} from './catalog.js';
import {jetty} from '../src/online/backend.js';
import {sfx} from '../src/audio/sfx.js';

export function install(g,api=jetty){
 const style=document.createElement('link');
 style.rel='stylesheet';style.href='./v1/jeti/style.css';document.head.append(style);
 const dock=document.querySelector('#hud .dock');
 const trigger=document.createElement('button');
 trigger.className='jEnter raw';trigger.innerHTML='🎣<span>Jeti</span>';
 dock.append(trigger);dock.classList.add('hasJetty');
 const d=document.createElement('dialog');d.className='jetty raw';document.body.append(d);
 const $=selector=>d.querySelector(selector);
 let state,frame,session=0,busy=false,phase,holding=false;
 const button=(id,label)=>'<button id="j'+id+'">'+label+'</button>';
 const bind=(id,fn)=>$('#j'+id).onclick=fn;
 function close(){
   if(busy)return;
   session++;cancelAnimationFrame(frame);d.close();d.replaceChildren();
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
     busy=false;close();g.hud.toast('Jeti tidak dapat dihubungi. Cuba lagi.',4000);console.warn(e);
   }
 }
 trigger.onclick=()=>{
   if(d.open||busy)return;
   if(g.roll.auto)g.roll.setAuto(false);
   g.roll.setState('closed');
   d.innerHTML='<div class="jNote">Menuju ke Jeti Rimba…</div>';d.showModal();
   request('load',{},()=>home());
 };

 function scene(){
   cancelAnimationFrame(frame);holding=false;session++;
   d.innerHTML='<div class="jWorld"><header>'+button('Back','←')+'<strong><small>'+ (g.online?'FRUIT MY':'DEMO') +'</small>Jeti Rimba</strong><b>🪙 '+Number(state.coins).toLocaleString('en-US')+'</b></header>'+
   '<img class="jHero" src="'+g.icons.portrait()+'" alt="">'+
   '<svg class="jRod" viewBox="0 0 400 740" preserveAspectRatio="none"><path d="M170 490 Q252 182 298 242" stroke="#713710" stroke-width="7"/><path d="M170 490 Q252 182 298 242" stroke="#ffcc69" stroke-width="3"/><path d="M298 242 L310 330" stroke="white" stroke-width="1.4"/></svg><i class="jFloat"></i>'+
   '<main></main><footer></footer></div>';
   bind('Back',close);
 }
 function home(note='Tekan dan tahan untuk baling'){
   scene();phase='idle';
   $('main').innerHTML=button('Index','📖<small>Koleksi</small>')+button('Rank','🏆<small>Ranking</small>');
   $('footer').innerHTML='<output></output><div>'+button('Bag','🧺<small>Beg Ikan</small>')+button('Cast','BALING')+button('Sell','🪙<small>Jual</small>')+'</div>';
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
 }
 let t0,power;
 function charge(){
   if(busy||phase!=='idle')return;
   phase='charge';t0=performance.now();
   function draw(){
     power=Math.round(100-Math.abs(100-((performance.now()-t0)/9)%200));
     $('output').textContent='Lepas untuk baling · '+power+'%';
     $('#jCast').style.background='linear-gradient(90deg,#04ac64 '+power+'%,#154451 0)';
     frame=requestAnimationFrame(draw);
   }draw();
 }
 function cast(){
   if(phase!=='charge'||busy)return;
   scene();phase='waiting';
   const y=392-Math.round(power*.99);
   $('.jFloat').style.top=y/7.4+'%';
   $('.jRod path:last-child').setAttribute('d','M298 242 L310 '+y);
   $('.jFloat').animate([{transform:'translate(-90px,-90px)'},{transform:'translateY(-110px)'},{transform:'none'}],{duration:550});
   $('footer').innerHTML='<output>Tunggu ikan makan umpan…</output>';
   request('cast',{},data=>{
     const id=session;
     setTimeout(()=>{if(id===session)fight(data)},data.wait);
   });
 }
 function fight({token,level}){
   phase='fight';sfx.ui('saved');
   const gap=25-level*2;
   $('.jWorld').classList.add('jPull');
   $('footer').innerHTML='<output>Ketegangan Tali</output><div class="jBar" style="--gap:'+gap+'%"><b></b></div><small>Tahan dan lepas untuk kekal dalam zon hijau</small><progress max="50"></progress>'+button('Pull','TARIK');
   controls($('#jPull'),()=>holding=true,()=>holding=false);
   let pos=50,trace='',next=performance.now()+100;
   function tick(now){
     while(now>=next&&trace.length<50){
       trace+=holding?'1':'0';pos=step(pos,holding,level);next+=100;
     }
     $('.jBar b').style.left=pos+'%';$('progress').value=trace.length;
     if(trace.length<50){frame=requestAnimationFrame(tick);return}
     $('footer').innerHTML='<output>Memeriksa tangkapan…</output>';
     request('finish',{token,trace},result=>result.catch?reveal(result.catch):home('Ikan terlepas! Cuba lagi.'));
   }frame=requestAnimationFrame(tick);
 }
 function reveal(c,preview=false){
   const i=c.id,t=tier(i);
   sfx.ui('saved');
   d.innerHTML='<button class="jReveal" data-tier="'+t+'" style="--tone:'+colors[t]+'"><strong>✦ '+tiers[t].toUpperCase()+' ✦</strong><i class="jSky"></i>'+art(i)+'<img src="'+g.icons.portrait()+'" alt=""><b>'+names[i]+'<small>'+(i<24?(preview?'Pratonton':kg(c.weight)):(preview?'Pratonton · ':'Eksklusif Jeti Rimba · ')+(i%2?'Pet':'Buah'))+'</small></b><span>Ketik untuk teruskan</span></button>';
   $('.jReveal').onclick=()=>{if(preview){panel('Koleksi');$('section').scrollTop=preview.top}else home()};
 }
 function panel(title,rank){
   scene();phase='panel';
   const all=title==='Koleksi',sell=title==='Jual';
   const ids=names.map((_,i)=>i).filter(i=>all||(i<24&&state.bag[i]?.qty));
   let html='<h2>'+title+(all?' · '+Object.keys(state.bag).length+'/30':'')+'</h2>';
   if(rank){
     html+='<p>Ikan paling berat · Sepanjang masa</p>';
     rank.forEach((r,n)=>html+='<div class="jRank">'+(n+1)+'. '+String(r.name).replace(/[^A-Za-z0-9 _-]/g,'')+' · '+names[r.id]+'<b>'+kg(r.weight)+'</b></div>');
     if(!rank.length)html+='<p>Belum ada rekod.</p>';
   }else{
     if(!ids.length)html+='<p>Beg ikan kosong.</p>';
     if(sell&&ids.length)html+=button('Confirm','Jual semua ikan · 🪙 '+state.value);
     if(all)html+='<small>Ketik kad untuk pratonton</small>';
     html+='<div class="jGrid">';
     for(const i of ids){
       const item=state.bag[i],t=tier(i);
       html+='<article data-id="'+i+'" style="--tone:'+colors[t]+'"><small>'+tiers[t]+'</small>'+art(i)+names[i]+'<small>'+(item?(i<24?'Rekod '+kg(item.best)+' · ':'')+'×'+item.qty:'Belum dapat')+'</small></article>';
     }html+='</div>';
   }
   $('.jWorld').innerHTML='<section>'+button('Return','← Jeti')+html+'</section>';
   bind('Return',()=>home());
   if(all)d.querySelectorAll('article').forEach(card=>{
     card.tabIndex=0;card.setAttribute('role','button');
     card.onclick=()=>reveal({id:+card.dataset.id},{top:$('section').scrollTop});
     card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click()}};
   });
   if($('#jConfirm'))bind('Confirm',()=>request('sell',{version:state.version},r=>{
     if(g.online)g.reloadJettyBalance();
     home('Ikan dijual · +'+r.gain+' coin');
   }));
 }
}

// On older servers keep the garden unchanged until the fishing migration is installed.
export async function start(g){
 const ready=await jetty('ready');
 if(!ready?.ok)return;
 install(g);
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
       queue.push('🎣 '+row.name+' mendapat '+tiers[tier(row.id)]+' '+names[row.id]+'!');
     }
   }catch{/* Try again on the next poll. */}
 },20000);
}
