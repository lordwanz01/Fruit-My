import {power} from './power.js';
import {CATALOG} from '../../../fruitmy/src/fruits/catalog.js';
import {JETI_FRUITS,CAVE_FRUITS,PETS} from '../config/gameConfig.js';
import {auraLayer} from '../ui/aura.js';
import {sfx} from '../audio/sfx.js';

const styles={
 legendary:[1500,280,'gold','#ffca47','#fff6b0'],
 mythic:[2400,670,'crimson','#ff102b','#ffcfca'],
 secret:[3400,1230,'eclipse','#ffffff','#ffffff']
};
export const CINEMATIC=new Set(Object.keys(styles));
export function sceneFor(r){
 const index=CATALOG.findIndex(f=>f.id===r.fruit && f.rarity===r.rarity);
 const jeti=index<0?[...JETI_FRUITS,...CAVE_FRUITS].find(f=>f.id===r.fruit&&f.rarity===r.rarity):null;
 if((index<0&&!jeti)||!Object.hasOwn(styles,r.rarity))return null;
 const [duration,charge,stage,tone,light]=styles[r.rarity];
 return {index,name:jeti?jeti.name:CATALOG[index].name,img:jeti?.art,duration,charge,stage,tone,light};
}

// One small drawing surface for all trails, arcs and sparks. No permanent game loop.
function sky(canvas,tier,{tone,light,charge,duration},still){
 const c=canvas.getContext('2d');
 if(!c)return ()=>{};
 const size=canvas.width=canvas.height=Math.min(860,Math.ceil(canvas.clientWidth*(devicePixelRatio||1)));
 c.setTransform(size/500,0,0,size/500,size/2,size/2);
 const tau=2*Math.PI, gold=tier==='legendary', secret=tier==='secret';
 const start=performance.now();
 let frame, last=-Infinity;
 function draw(now){
  const ms=still?charge+420:Math.max(0,now-start);
  if(!still)frame=requestAnimationFrame(draw);
  if(ms>duration && now-last<32)return;
  last=now;
  // The initial hit plays once. Keep orbiting gently while waiting for the tap.
  const t=(Math.min(ms,duration)+Math.max(0,ms-duration)*.42)/1000;
  const p=Math.min(1,ms/charge),age=Math.max(0,ms-charge);
  const drift=age/(1+age/1700);
  const bloom=1-Math.exp(-age/165),burst=age>0?Math.exp(-age/170):0;
  c.clearRect(-250,-250,500,500);
  c.save();
  if(gold)c.rotate(t*.17);
  if(gold){
   const sun=c.createRadialGradient(0,0,20,0,0,246);
   sun.addColorStop(0,'#ffffe9');sun.addColorStop(.5,'#ffcb4977');sun.addColorStop(1,'#ffba1300');
   c.fillStyle=sun;
   for(let i=0;i<30;i++){
    c.rotate(tau/30);c.beginPath();c.moveTo(0,0);c.lineTo(-3,245);c.lineTo(i%3?10:28,245);c.fill();
   }
  }else{
   power(c,secret,t,p,age,drift);
  }
  c.restore();
  c.globalCompositeOperation='lighter';
  for(let i=0;i<(gold?3:0);i++){
   const angle=t*(gold?2:4)*(i===1?-1:1)+i*2;
   const radius=39+(92+12*i)*(1-p+bloom);
   c.save();c.rotate((i-1)*.58);c.scale(1,i===1?.88:.46);
   c.strokeStyle=i===1?light:tone;
   for(let j=0;j<18;j++){
    c.globalAlpha=(j+1)/22;c.lineWidth=1+j/10;
    c.beginPath();c.arc(0,0,radius,angle-2.7+j*.15,angle-2.54+j*.15);c.stroke();
   }
   c.restore();
  }
  for(let i=0;i<(gold?72:40);i++){
   const a=i*2.4+t*(secret?-.24:.3),r=(60+i*53%186)*(1-.88*p+.94*bloom);
   const x=Math.cos(a)*r,y=Math.sin(a)*r-drift*.018,w=(i%7===0?4:1.4)*(1+.65*Math.sin(t*6+i));
   c.fillStyle=i%3?light:'#fff';c.beginPath();c.moveTo(x,y-2*w);c.lineTo(x+w*.32,y-w*.32);
   c.lineTo(x+w*1.4,y);c.lineTo(x+w*.32,y+w*.32);c.lineTo(x,y+2*w);c.lineTo(x-w*.32,y+w*.32);
   c.lineTo(x-w*1.4,y);c.lineTo(x-w*.32,y-w*.32);c.fill();
  }
  if(burst){
   const flash=c.createRadialGradient(0,0,0,0,0,230);
   flash.addColorStop(0,'white');flash.addColorStop(1,tone+'00');
   c.globalAlpha=burst;c.fillStyle=flash;c.fillRect(-230,-230,460,460);c.globalAlpha=1;
  }
  c.globalCompositeOperation='source-over';

 }
 draw(start);
 return ()=>cancelAnimationFrame(frame);
}

// Pets use the same stages, colours and timing as fruit of their rarity.
function petScene(r){
 if(!Object.hasOwn(styles,r.rarity))return null;
 const [duration,charge,stage,tone,light]=styles[r.rarity];
 return {name:r.name,img:PETS.find(p=>p.id===r.pet)?.art||'./v1/assets/pets/'+r.pet+'.webp',sub:(r.shiny?'✦ Shiny · ':'')+r.egg,duration,charge,stage,tone,light};
}
export function playReveal(r,label,colour,done){
 const scene=r.pet?petScene(r):sceneFor(r);
 if(!scene||document.hidden)return null;
 const {charge,index,name,stage,tone,light}=scene,img=scene.img||'./v1/assets/art/f'+index+'.webp';
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const box=document.createElement('dialog');
 box.className='fruitCinema'+(r.pet?' petCinema':'');box.dataset.tier=r.rarity;
 box.style.cssText='--tone:'+tone+';--light:'+light+';--mut:'+colour+';--delay:'+charge+'ms';
 box.setAttribute('aria-label',label+' · '+name+' · '+r.rarity+' · '+(r.pet?scene.sub:r.mutation));
 box.innerHTML=`<div class="fcStage"><div class="fcScene" style="background-image:url(./v1/assets/aura/${stage}-stage.webp)"></div><canvas aria-hidden="true"></canvas>
 <div class="fcTitle"><small>✦ &nbsp; ${label} &nbsp; ✦</small><strong>${r.rarity}</strong></div>
 <div class="fcFruit">${r.pet?'':auraLayer(r.mutation)}<img fetchpriority="high" src="${img}" alt=""></div>
 <div class="fcName"><b>${name}</b><span></span></div></div><button type="button">Tap to skip</button>`;
 box.querySelector('.fcName span').textContent=r.pet?scene.sub:r.mutation;
 // A dark hush first: light of the rarity leaks through, then the scene opens.
 const hush=still?0:r.rarity==='secret'?1100:r.rarity==='mythic'?900:700;
 if(hush){box.classList.add('hush');box.insertAdjacentHTML('afterbegin','<div class="fcHush" style="--hush:'+hush+'ms"><i></i><i></i><i></i></div>')}
 document.body.append(box);box.showModal();
 r.fdr?.then(n=>{if(n&&box.isConnected)import('../ui/finders.js').then(f=>f.showOn(box.querySelector('.fcStage'),n))});
 let stop,silence,wait;
 function close(){
  if(!box.isConnected)return;
  clearTimeout(wait);stop?.();silence?.();box.close();box.remove();done();
 }
 box.onclick=close;box.oncancel=e=>{e.preventDefault();close()};
 const start=()=>{
  box.classList.remove('hush');box.querySelector('.fcHush')?.remove();
  stop=sky(box.querySelector('canvas'),r.rarity,scene,still);
  silence=sfx.reveal(r.rarity,still?0:charge/1000,true);
 };
 if(hush)wait=setTimeout(start,hush);else start();
 return close;
}
