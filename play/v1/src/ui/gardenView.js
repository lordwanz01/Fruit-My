// FRUIT MY · move the garden a little (owner request 2026-12-22): drag left / right (and a
// little up / down) and pinch or mouse-wheel to zoom 0.85x-1.4x, so the side buttons never hide
// a plot. A tap still opens the plot; a drag never does. Double-tap the ground to reset.
export function gardenView(terrace){
 let x=0,y=0,z=1,raf=0;
 const pts=new Map();let start=null,moved=false,lastTap=0;
 const clamp=()=>{
  z=Math.min(1.4,Math.max(.85,z));
  const w=terrace.offsetWidth*z,h=terrace.offsetHeight*z;
  const mx=Math.max(innerWidth*.22,(w-innerWidth)/2+innerWidth*.12),my=h*.1;
  x=Math.min(mx,Math.max(-mx,x));y=Math.min(my,Math.max(-my,y));
 };
 const apply=()=>{raf=0;terrace.style.setProperty('--gx',x.toFixed(1)+'px');terrace.style.setProperty('--gy',y.toFixed(1)+'px');terrace.style.setProperty('--gz',z.toFixed(3))};
 const draw=()=>{clamp();if(!raf)raf=requestAnimationFrame(apply)};
 const pair=()=>{const [a,b]=[...pts.values()];return{d:Math.hypot(a.x-b.x,a.y-b.y),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2}};
 terrace.addEventListener('pointerdown',e=>{
  pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  start=pts.size===2?{...pair(),x,y,z}:{px:e.clientX,py:e.clientY,x,y};
  if(pts.size===1)moved=false;
 },{passive:true});
 terrace.addEventListener('pointermove',e=>{
  if(!pts.has(e.pointerId)||!start)return;
  pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pts.size>=2&&start.d){
   const p=pair();z=start.z*p.d/start.d;x=start.x+(p.cx-start.cx);y=start.y+(p.cy-start.cy);moved=true;draw();
  }else if(pts.size===1&&start.px!==undefined){
   const dx=e.clientX-start.px,dy=e.clientY-start.py;
   if(!moved&&Math.hypot(dx,dy)<10)return;
   if(!moved){moved=true;try{terrace.setPointerCapture(e.pointerId)}catch{}}
   x=start.x+dx;y=start.y+dy;draw();
  }
 },{passive:true});
 const end=e=>{
  if(!pts.delete(e.pointerId))return;
  if(pts.size===1){const [p]=[...pts.values()];start={px:p.x,py:p.y,x,y}}else if(!pts.size)start=null;
  if(!pts.size&&!moved&&e.type==='pointerup'&&e.target===terrace){
   const now=Date.now();if(now-lastTap<320){x=0;y=0;z=1;draw();lastTap=0}else lastTap=now;
  }
 };
 terrace.addEventListener('pointerup',end);terrace.addEventListener('pointercancel',end);
 // A drag or pinch is not a tap: swallow the click that follows it.
 terrace.addEventListener('click',e=>{if(moved){e.stopPropagation();e.preventDefault();moved=false}},true);
 terrace.addEventListener('wheel',e=>{e.preventDefault();z*=e.deltaY<0?1.08:1/1.08;draw()},{passive:false});
 addEventListener('resize',draw);
 return{reset(){x=0;y=0;z=1;draw()}};
}
