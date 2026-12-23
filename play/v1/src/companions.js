import {petArt} from './ui/pets.js';
import {PETS,RARITY_ORDER} from './config/gameConfig.js';
import {sfx} from './audio/sfx.js';
import {haptics} from './haptics.js';
import {lang} from './i18n.js';

export function companions(g){
 const pal=document.getElementById('pal'),hero=document.getElementById('farmer');
 const mq=matchMedia('(prefers-reduced-motion: reduce)');
 const reduced={get matches(){return mq.matches||document.body.classList.contains('lowfx')}};
 const palette=['#ffd675','#90ff95','#6de7ff','#de8fff','#ffcf31','#ff4693','#fffcb0'];
 // Walk on the inner plaza. Keep the walker in front of the farmer when crossing.
 const stops=[[65,43],[64,48],[58,51],[50,53],[42,52],[34,49],[29,45]];
 let pos=1,action=0,idle,pose,level=0,sleeping=false,tagTimer=0,lastInput=Date.now();
 // Rarity effect layer around the pet: more particles and richer light for rarer pets.
 const fxCount=[0,3,3,4,5,6,6];
 const fxLayer=(tier,shiny)=>'<span class="palFx" aria-hidden="true">'+'<i></i>'.repeat(Math.max(fxCount[tier],shiny?4:0))+'</span>';
 function burst(colour,n=8,spread=1){
   if(reduced.matches||pal.hidden)return;
   for(let i=0;i<n;i++){
     const s=document.createElement('span');s.className='palSpark';s.style.setProperty('--c',colour);pal.append(s);
     const a=(i/n)*Math.PI*2+Math.random()*.4,r=pal.offsetWidth*(.45+Math.random()*.4)*spread;
     s.animate([{transform:'translate(-50%,-50%) scale(.3)',opacity:1},{transform:'translate(calc(-50% + '+(Math.cos(a)*r).toFixed(1)+'px),calc(-50% + '+(Math.sin(a)*r-r*.3).toFixed(1)+'px)) scale(1)',opacity:0}],
       {duration:700+Math.random()*300,easing:'cubic-bezier(.2,.8,.3,1)'}).finished.then(()=>s.remove(),()=>s.remove());
   }
 }
 function hop(frames,duration){if(!reduced.matches)pal.querySelector('.hop')?.animate(frames,{duration,easing:'ease-in-out'})}
 function wake(){
   if(!sleeping)return;
   sleeping=false;pal.classList.remove('sleeping');pal.querySelector('.palZ')?.remove();
   hop([{transform:'none'},{transform:'translateY(-30%)'},{transform:'none'}],420);rest();
 }
 function sleep(){
   if(sleeping||pal.hidden||reduced.matches)return;
   clear();sleeping=true;pal.classList.add('sleeping');
   pal.insertAdjacentHTML('beforeend','<span class="palZ" aria-hidden="true"><b>z</b><b>z</b><b>Z</b></span>');
 }
 function showTag(){
   const p=g.state.pet;if(!p)return;
   clearTimeout(tagTimer);pal.querySelector('.palTag')?.remove();
   const tag=document.createElement('span');tag.className='palTag';
   tag.innerHTML='<b></b><small>'+(lang==='en'?'View':'Lihat')+' ›</small>';tag.firstChild.textContent=p.nick||p.name;
   pal.append(tag);tagTimer=setTimeout(()=>tag.remove(),2800);
 }
 function interact(){
   lastInput=Date.now();
   if(sleeping){wake();sfx.petTap(level);haptics.buzz(12);showTag();return}
   clear();
   const moves=[
     [{transform:'none'},{transform:'translateY(-34%) scale(1.05,.95)'},{transform:'translateY(4%) scale(1.08,.9)'},{transform:'none'}],
     [{transform:'none'},{transform:'translateY(-22%) rotate(-12deg)'},{transform:'translateY(-22%) rotate(12deg)'},{transform:'none'}],
     [{transform:'none'},{transform:'scale(1.15,.85)'},{transform:'translateY(-28%) scale(.92,1.1)'},{transform:'none'}],
   ];
   hop(moves[Math.floor(Math.random()*moves.length)],560);
   heart();setTimeout(heart,180);
   if(level>=3)burst(getComputedStyle(pal).getPropertyValue('--aura')||'#fff',level+2,.8);
   sfx.petTap(level);haptics.buzz(12);showTag();rest();
 }
 // Reactions to the game: a rare roll, Collect All.
 g.petReact=(kind,colour)=>{
   if(pal.hidden)return;
   lastInput=Date.now();if(sleeping)wake();
   clear();
   g.checkAchievements?.();
   if(kind==='rare'){
     hop([{transform:'none'},{transform:'translateY(-45%) rotate(-8deg)'},{transform:'translateY(-55%) rotate(8deg)'},{transform:'translateY(-30%)'},{transform:'none'}],760);
     burst(colour||'#ffd65a',10,1.1);sfx.petCheer();
   }else if(kind==='dance'){
     hop([{transform:'none'},{transform:'translateY(-20%) rotate(-10deg)'},{transform:'none'},{transform:'translateY(-20%) rotate(10deg)'},{transform:'none'},{transform:'translateY(-26%)'},{transform:'none'}],1100);
     heart();setTimeout(heart,350);setTimeout(heart,700);
   }
   rest();
 };
 // Falls asleep after 45 s without a touch; any touch wakes it.
 addEventListener('pointerdown',e=>{lastInput=Date.now();if(sleeping&&!e.target.closest?.('#pal'))wake()},{capture:true,passive:true});
 // Power saver: after 40 s without a touch (and no Auto Roll, sheet or roll panel) the garden's
 // decorative loops pause, so a phone left open on the garden stays cool. Any touch resumes them.
 const calm=on=>document.body.classList.toggle('calm',on);
 addEventListener('pointerdown',()=>calm(false),{capture:true,passive:true});addEventListener('keydown',()=>calm(false),{capture:true});
 setInterval(()=>{calm(!document.hidden&&Date.now()-lastInput>40e3&&!g.hud.sheetOpen&&g.roll.state!=='expanded'&&!g.roll.auto&&!document.body.classList.contains('jettyOpen'))},5e3);
 setInterval(()=>{if(!document.hidden&&!sleeping&&Date.now()-lastInput>45e3&&!g.hud.sheetOpen&&g.roll.state!=='expanded'&&!g.roll.auto)sleep()},5e3);
 function clear(){
   action++;clearTimeout(idle);
   pal.getAnimations().forEach(a=>a.cancel());
   pal.querySelectorAll('*').forEach(e=>e.getAnimations().forEach(a=>a.cancel()));
 }
 function place(i){
   pos=i;pal.style.left=stops[i][0]+'%';pal.style.top=stops[i][1]+'%';
 }
 function heart(){
   const sparkle=document.createElement('span');sparkle.textContent='♥';sparkle.className='bond';pal.append(sparkle);
   setTimeout(()=>sparkle.remove(),1100);
 }
 function rest(){
   clearTimeout(idle);
   if(reduced.matches||pal.hidden)return;
   idle=setTimeout(()=>{
     if(sleeping)return;
     if(document.hidden||g.hud.sheetOpen||g.roll.state==='expanded'||document.body.classList.contains('jettyOpen'))return rest();
     const options=[0,1,5,6].filter(i=>i!==pos);
     walk(options[Math.floor(Math.random()*options.length)]);
   },4500+Math.random()*4500);
 }
 async function walk(dest,called=false){
   if(pal.hidden)return;
   if(sleeping)wake();
   clear();const token=action;
   const body=pal.querySelector('.hop'),face=pal.querySelector('img');
   const dir=Math.sign(dest-pos);
   if(reduced.matches)place(dest);
   else while(pos!==dest){
     const next=pos+dir;
     face.style.transform='scaleX('+dir+')';
     const duration=250;
     const path=pal.animate([pos,next].map(i=>({left:stops[i][0]+'%',top:stops[i][1]+'%'})),{duration});
     body.animate([{transform:'translateY(0)'},{transform:'translateY(-22%) rotate('+dir*7+'deg)',easing:'ease-in'},{transform:'translateY(0)'}],{duration});
     try{await path.finished}catch{return}
     if(token!==action)return;
     place(next);
   }
   face.style.transform='scaleX('+(dest<=3?-1:1)+')';
   if(called){heart();sfx.pop()}
   rest();
 }
 g.callPal=()=>walk(1,true);
 g.showPal=p=>{
   clear();sleeping=false;pal.classList.remove('sleeping');pal.hidden=!p;pal.replaceChildren();if(!p)return;
   const def=PETS.find(d=>d.id===p.id);level=RARITY_ORDER.indexOf(def.rarity);
   pal.dataset.tier=def.rarity;pal.dataset.shiny=String(!!p.shiny);
   pal.setAttribute('aria-label',(p.nick||p.name)+' · Companion');
   pal.style.setProperty('--aura',p.shiny?'#fff':palette[level]);
   pal.classList.toggle('radiant',p.shiny||level>=3);
   pal.innerHTML=fxLayer(level,p.shiny)+'<span class="hop">'+petArt(p)+'</span>';
   place(1);rest();
 };
 g.character={setColors(){},emote(type){
   const body=hero.firstElementChild;
   if(!body)return;
   pose?.cancel();
   const poses={
    wave:['rotate(0)','rotate(-6deg)','rotate(3deg)','rotate(-5deg)','rotate(0)'],
    jump:['translateY(0)','translateY(-23%)','translateY(-29%)','translateY(-23%)','translateY(0)'],
    spin:['rotateY(0)','rotateY(180deg)','rotateY(360deg)'],
    cheer:['none','translateY(-15%) rotate(6deg)','none','translateY(-11%) rotate(-6deg)','none']
   };
   if(!reduced.matches){
     pose=body.animate((poses[type]||poses.cheer).map(transform=>({transform})),{duration:820,easing:'ease-in-out'});
     if(type==='wave'||type==='cheer')body.querySelector('.hand')?.animate([0,-128,-102,-135,-98,0].map(a=>({transform:'rotate('+a+'deg)'})),{duration:850});
   }
   if(!pal.hidden){
     if(type==='wave')g.callPal();
     else if(type==='spin')walk(pos<3?6:0);
     else {heart();if(!reduced.matches)pal.querySelector('.hop').animate([{transform:'none'},{transform:'translateY(-36%)'},{transform:'none'}],{duration:480,delay:165})}
   }
 }};
 g.drawFarmer=()=>{
   const src=g.icons.portrait(),male=g.state.character.gender==='male';
   hero.innerHTML='<span class="doll"><img alt="" src="'+src+'">'+(male?'<img alt="" class="hand" src="'+src+'">':'')+'</span>';
   hero.classList.toggle('boy',male);
 };
 pal.onclick=e=>{sfx.unlock();if(e.target.closest('.palTag')){clearTimeout(tagTimer);e.target.closest('.palTag').remove();g.hud.openPet()}else interact()};
 hero.onclick=()=>{sfx.unlock();g.hud.openCharacter()};
 reduced.onchange=rest;
}
