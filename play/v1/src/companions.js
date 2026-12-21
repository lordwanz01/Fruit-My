import {petArt} from './ui/pets.js';
import {PETS,RARITY_ORDER} from './config/gameConfig.js';
import {sfx} from './audio/sfx.js';

export function companions(g){
 const pal=document.getElementById('pal'),hero=document.getElementById('farmer');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const palette=['#ffd675','#90ff95','#6de7ff','#de8fff','#ffcf31','#ff4693','#fffcb0'];
 // Walk on the inner plaza. Keep the walker in front of the farmer when crossing.
 const stops=[[65,43],[64,48],[58,51],[50,53],[42,52],[34,49],[29,45]];
 let pos=1,action=0,idle,pose;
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
     if(document.hidden||g.hud.sheetOpen||g.roll.state==='expanded')return rest();
     const options=[0,1,5,6].filter(i=>i!==pos);
     walk(options[Math.floor(Math.random()*options.length)]);
   },4500+Math.random()*4500);
 }
 async function walk(dest,called=false){
   if(pal.hidden)return;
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
   clear();pal.hidden=!p;pal.replaceChildren();if(!p)return;
   const def=PETS.find(d=>d.id===p.id),level=RARITY_ORDER.indexOf(def.rarity);
   pal.setAttribute('aria-label',p.name+' · Companion');
   pal.style.setProperty('--aura',p.shiny?'#fff':palette[level]);
   pal.classList.toggle('radiant',p.shiny||level>=3);
   pal.innerHTML='<span class="hop">'+petArt(p)+'</span>';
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
 pal.onclick=()=>{sfx.unlock();g.hud.openPet()};
 hero.onclick=()=>{sfx.unlock();g.hud.openCharacter()};
 reduced.onchange=rest;
}
