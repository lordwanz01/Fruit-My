// FRUIT MY · garden view (owner request 2026-12-22): the + and − buttons zoom the garden
// (1x to 1.6x, from the middle of the screen); once zoomed in, drag with one finger to look
// around. A tap still opens a plot; a drag never does. The picture always covers the screen,
// so the blurred background behind the garden never shows.
import {sfx} from '../audio/sfx.js';
const STEPS=[1,1.2,1.4,1.6];
export function gardenView(terrace){
 let x=0,y=0,z=1,raf=0,start=null,moved=false;
 const clamp=()=>{
  z=Math.min(STEPS.at(-1),Math.max(1,z));
  const w0=terrace.offsetWidth,h0=terrace.offsetHeight,w=w0*z,h=h0*z;
  const mx=Math.max(0,(w-innerWidth)/2);
  x=Math.min(mx,Math.max(-mx,x));
  y=Math.min(.45*(h-h0),Math.max(-.55*(h-h0),y));  // transform-origin 50% 45%
 };
 const apply=()=>{raf=0;terrace.style.setProperty('--gx',x.toFixed(1)+'px');terrace.style.setProperty('--gy',y.toFixed(1)+'px');terrace.style.setProperty('--gz',z.toFixed(3));buttons()};
 const draw=()=>{clamp();if(!raf)raf=requestAnimationFrame(apply)};
 // Zoom to k keeping the point (px, py) of the screen in place.
 const zoomAt=(k,px,py)=>{
  const top=terrace.offsetTop+.45*terrace.offsetHeight,ox=innerWidth/2+x,oy=top+y,r=k/z;
  x=px-(px-ox)*r-innerWidth/2;y=py-(py-oy)*r-top;z=k;draw();
 };
 // + / − buttons, just above the Mancing tile
 const box=document.createElement('div');box.className='gZoom';
 box.innerHTML='<button type="button" data-z="1" aria-label="Zoom in">+</button><button type="button" data-z="-1" aria-label="Zoom out">−</button>';
 (document.querySelector('#hud .bottom')||document.body).append(box);
 const [plus,minus]=box.querySelectorAll('button');
 function buttons(){plus.disabled=z>=STEPS.at(-1)-.01;minus.disabled=z<=1.01}
 box.onclick=e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const up=b.dataset.z==='1',k=up?STEPS.find(s=>s>z+.01)??STEPS.at(-1):[...STEPS].reverse().find(s=>s<z-.01)??1;
  sfx.ui?.('tap');
  terrace.classList.add('glide');clearTimeout(box.t);box.t=setTimeout(()=>terrace.classList.remove('glide'),300);
  zoomAt(k,innerWidth/2,innerHeight*.42);
 };
 buttons();
 // One-finger drag, only useful once zoomed in (at 1x the picture fits and cannot move).
 terrace.addEventListener('pointerdown',e=>{if(!e.isPrimary)return;start={px:e.clientX,py:e.clientY,x,y};moved=false},{passive:true});
 terrace.addEventListener('pointermove',e=>{
  if(!start||!e.isPrimary||z<=1.01)return;
  const dx=e.clientX-start.px,dy=e.clientY-start.py;
  if(!moved&&Math.hypot(dx,dy)<10)return;
  if(!moved){moved=true;try{terrace.setPointerCapture(e.pointerId)}catch{}}
  x=start.x+dx;y=start.y+dy;draw();
 },{passive:true});
 const end=()=>{start=null};
 terrace.addEventListener('pointerup',end);terrace.addEventListener('pointercancel',end);
 // A drag is not a tap: swallow the click that follows it.
 terrace.addEventListener('click',e=>{if(moved){e.stopPropagation();e.preventDefault();moved=false}},true);
 addEventListener('resize',draw);
 return{reset(){x=0;y=0;z=1;draw()}};
}
