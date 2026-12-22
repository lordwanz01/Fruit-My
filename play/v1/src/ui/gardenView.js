// FRUIT MY · garden view (owner request 2026-12-22): pinch, mouse wheel or double-tap the ground
// to zoom in (up to 1.6x), then drag to look around, so the side buttons never hide a plot.
// A tap still opens the plot; a drag never does. Double-tap again to go back to normal.
export function gardenView(terrace){
 let x=0,y=0,z=1,raf=0;
 const pts=new Map();let start=null,moved=false,lastTap=0;
 // The picture always covers the screen: zoom 1x (normal) to 1.6x, and moving stops at the
 // picture's edges, so the blurred background behind the garden never shows.
 const clamp=()=>{
  z=Math.min(1.6,Math.max(1,z));
  const w0=terrace.offsetWidth,h0=terrace.offsetHeight,w=w0*z,h=h0*z;
  const mx=Math.max(0,(w-innerWidth)/2);
  x=Math.min(mx,Math.max(-mx,x));
  y=Math.min(.45*(h-h0),Math.max(-.55*(h-h0),y));  // transform-origin 50% 45%
 };
 // Zoom to k around a point of the screen (that point stays under the finger).
 const zoomAt=(k,px,py)=>{
  const ox=innerWidth/2+x,oy=terrace.offsetTop+.45*terrace.offsetHeight+y,r=k/z;
  x=px-(px-ox)*r-innerWidth/2;y=py-(py-oy)*r-terrace.offsetTop-.45*terrace.offsetHeight;z=k;draw();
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
   const p=pair();x=start.x;y=start.y;z=start.z;zoomAt(start.z*p.d/start.d,start.cx,start.cy);x+=p.cx-start.cx;y+=p.cy-start.cy;moved=true;draw();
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
   // double-tap the ground: zoom in there, or back to the normal view
   const now=Date.now();if(now-lastTap<320){if(z>1.05){x=0;y=0;z=1;draw()}else zoomAt(1.5,e.clientX,e.clientY);lastTap=0}else lastTap=now;
  }
 };
 terrace.addEventListener('pointerup',end);terrace.addEventListener('pointercancel',end);
 // A drag or pinch is not a tap: swallow the click that follows it.
 terrace.addEventListener('click',e=>{if(moved){e.stopPropagation();e.preventDefault();moved=false}},true);
 terrace.addEventListener('wheel',e=>{e.preventDefault();zoomAt(z*(e.deltaY<0?1.08:1/1.08),e.clientX,e.clientY)},{passive:false});
 addEventListener('resize',draw);
 return{reset(){x=0;y=0;z=1;draw()}};
}
