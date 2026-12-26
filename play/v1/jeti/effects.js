// Draw rod, guides, mono line, reel and water in one coordinate system, every frame.
const tau=Math.PI*2, sin=Math.sin, cos=Math.cos;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
// Canvas sharpness adapts to the phone: it starts at the screen's own density
// (at most 2x) and steps down while frames take too long, so slower Android
// phones keep a smooth lake. The level found is reused for the next visit.
let quality=Math.min(devicePixelRatio||1,2);
function surface(el){
 const ctx=el.getContext('2d');
 const resize=()=>{
   el.width=Math.round(el.clientWidth*quality);el.height=Math.round(el.clientHeight*quality);
   ctx.setTransform(el.width/400,0,0,el.height/740,0,0);
 };
 resize();
 let slow=0,frames=0,last=0;
 // Called once per frame with the frame time; lowers the density when the
 // average frame is slower than ~45 fps for about a second.
 ctx.pace=now=>{
   const dt=last?now-last:16;last=now;
   if(dt>200||document.hidden)return; // tab switch or a one-off stall
   frames++;slow+=dt>22?1:0;
   if(frames<60)return;
   if(slow>30&&quality>1){quality=Math.max(1,+(quality-.35).toFixed(2));resize()}
   frames=slow=0;
 };
 return ctx;
}
function ellipse(c,x,y,w,h,color,stroke=0){
 c.beginPath();c.ellipse(x,y,w,h,0,0,tau);
 if(stroke){c.lineWidth=stroke;c.strokeStyle=color;c.stroke()}
 else{c.fillStyle=color;c.fill()}
}
function line(c,points,color,w){
 c.beginPath();c.moveTo(...points[0]);
 for(const p of points.slice(1))c.lineTo(...p);
 c.lineWidth=w;c.strokeStyle=color;c.stroke();
}
function foam(c,x,y,t,intensity){
 for(let i=0;i<3;i++){
   const p=(t*.8+i/3)%1;
   ellipse(c,x,y,7+p*46,2+p*10,'rgba(202,255,255,'+(1-p)*.88+')',1.35-p);
 }
 for(let i=0;i<24;i++){
   const p=(t*1.6+i*.71)%1;
   ellipse(c,x+cos(i*432)*p*40,y-(10+25*sin(i*75)**2)*4*p*(1-p),1.6,2.8,'rgba(204,254,255,'+intensity*(1-p)+')');
 }
}
// Dark fish silhouette under the surface, pointing along its heading.
function shadow(c,x,y,len,heading,alpha,t){
 if(alpha<=0)return;
 c.save();c.translate(x,y);c.scale(1,.42);c.rotate(heading);c.globalAlpha=alpha;
 c.fillStyle='#02222c';
 c.beginPath();c.ellipse(0,0,len*.5,len*.19,0,0,tau);c.fill();
 const wag=sin(t*11)*len*.09;
 c.beginPath();c.moveTo(-len*.42,0);c.lineTo(-len*.72,-len*.2+wag);c.lineTo(-len*.66,wag*.3);c.lineTo(-len*.72,len*.2+wag);c.closePath();c.fill();
 c.restore();c.globalAlpha=1;
}
// A surge: the fish leaps out of the water in an arc and splashes back (0.75 s).
// Mythic and Secret leave a glowing trail of sparks in their tier colour.
// The hooked fish stays a mystery until it is landed: a dark shape of its kind.
const shades=new WeakMap();
function shade(img){
 if(!img?.complete||!img.naturalWidth)return null;
 let s=shades.get(img);if(s)return s;
 s=document.createElement('canvas');s.width=img.naturalWidth;s.height=img.naturalHeight;
 const x=s.getContext('2d');x.drawImage(img,0,0);x.globalCompositeOperation='source-in';x.fillStyle='#06141c';x.fillRect(0,0,s.width,s.height);
 shades.set(img,s);return s;
}
function leap(c,jump,now,bx,by,lvl){
 const u=(now-jump.at)/750;if(u<0||u>1.25)return;
 const splash=(x,y,k)=>{if(k<0||k>1)return;c.globalAlpha=1-k;
   for(let i=0;i<9;i++){const a=-Math.PI*(.1+.8*i/8),r=6+k*30;ellipse(c,x+cos(a)*r,y+sin(a)*r*.9+k*k*18,2.6*(1-k)+.6,3.2*(1-k)+.6,'#e9fdff')}
   c.strokeStyle='#ffffffaa';c.lineWidth=2;c.beginPath();c.ellipse(x,y+3,10+k*34,3+k*9,0,0,tau);c.stroke();c.globalAlpha=1};
 const x0=bx-jump.dir*8,x1=bx+jump.dir*78,y0=by+4;
 splash(x0,y0,u*1.6);splash(x1,y0,(u-.8)*2.2);
 if(u>1)return;
 const x=x0+(x1-x0)*u,y=y0-sin(u*Math.PI)*(92+lvl*10),tilt=Math.atan2(-cos(u*Math.PI)*(92+lvl*10)*Math.PI,(x1-x0))*.9;
 if(lvl>=5){for(let i=1;i<7;i++){const v=Math.max(0,u-i*.035);c.globalAlpha=.55*(1-i/7);
   ellipse(c,x0+(x1-x0)*v,y0-sin(v*Math.PI)*(92+lvl*10),4-i*.4,4-i*.4,jump.tone||'#fff')}c.globalAlpha=1}
 c.save();c.translate(x,y);c.rotate(tilt);if(jump.dir<0)c.scale(-1,1);
 if(lvl>=4){c.shadowBlur=18;c.shadowColor=jump.tone||'#fff'}
 const img=jump.sil?shade(jump.img):jump.img,w=46+lvl*6;
 if(img&&(img.width||img.naturalWidth)&&(jump.sil||img.complete)){const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,h=w*ih/iw;c.drawImage(img,-w/2,-h/2,w,h)}
 else{c.fillStyle='#1d5a6a';c.beginPath();c.ellipse(0,0,w*.45,w*.17,0,0,tau);c.fill()}
 c.restore();c.shadowBlur=0;
}
function bolt(c,x,y,x2,y2,seed,alpha,core,edge){
 const path=[[x,y]];
 for(let i=1;i<=12;i++){const u=i/12;path.push([x+(x2-x)*u+sin(u*Math.PI)*sin(i*2.7+seed)*24,y+(y2-y)*u])}
 c.globalAlpha=alpha;c.shadowBlur=12;c.shadowColor=edge;
 line(c,path,edge,4.5);line(c,path,core,1.6);c.shadowBlur=0;c.globalAlpha=1;
}
// Scene mood for rare fights: tint, sparkles, lightning, eclipse. Visual only.
function mood(c,lvl,t,bx,by){
 if(lvl<3)return;
 const pulse=.5+.5*sin(t*4);
 const edge=c.createRadialGradient(200,400,120,200,400,470);
 const tone=['','','','#7a2fd0','#ffb000','#d0001c','#000000'][lvl];
 edge.addColorStop(0,'rgba(0,0,0,0)');edge.addColorStop(1,tone);
 c.globalAlpha=lvl===3?.3+.1*pulse:lvl===4?.4+.12*pulse:lvl===5?.6+.12*pulse:.62;
 c.fillStyle=edge;c.fillRect(0,0,400,740);c.globalAlpha=1;
 if(lvl>=4){
   c.save();c.globalCompositeOperation='lighter';
   for(let i=0;i<26;i++){
     const p=(t*.55+i*.137)%1,x=bx+sin(i*12.9)*70+sin(t+i)*6,y=by-p*170;
     c.globalAlpha=(1-p)*.9;c.fillStyle=lvl===6?'#ffffff':lvl===5?'#ff6b6b':'#ffe27a';
     c.fillRect(x-1.2,y-3,2.4,6);c.fillRect(x-3,y-1.2,6,2.4);
   }
   c.restore();c.globalAlpha=1;
 }
 if(lvl===5){
   const k=Math.floor(t/1.0),a=Math.max(0,1-((t/1.0)-k)*3.5);
   if(a>0){bolt(c,120+(k*53)%160,0,bx-10,by-6,k,a,'#ffe8e3','#ff113a');bolt(c,40+(k*97)%300,0,60+(k*31)%280,330,k+5,a*.6,'#ffe8e3','#ff113a');c.globalAlpha=a*.22;c.fillStyle='#ff4060';c.fillRect(0,0,400,740);c.globalAlpha=1}
 }
 if(lvl===6){
   c.globalAlpha=.32;c.fillStyle='#000';c.fillRect(0,0,400,740);c.globalAlpha=1;
   const r=26+sin(t*2)*2;
   c.shadowColor='white';c.shadowBlur=18;ellipse(c,318,92,r,r,'#02010a');ellipse(c,318,92,r,r,'#ffffff',2.2);c.shadowBlur=0;
   for(let i=0;i<3;i++){const p=(t*.7+i/3)%1;ellipse(c,bx,by+2,12+p*60,3+p*15,'rgba(255,255,255,'+(1-p)*.8+')',1.6)}
   const k=Math.floor(t/1.1),a=Math.max(0,1-((t/1.1)-k)*5);
   if(a>0){c.globalAlpha=a*.3;c.fillStyle='#fff';c.fillRect(0,0,400,740);c.globalAlpha=1}
 }
}
const ROD=[['#a04e17','#ffbf55','#ffc660','#fff5be'],['#0d6b5e','#63e0c0','#ffc660','#fff5be'],['#3d6fb0','#c9e6ff','#ffffff','#e7f6ff'],['#c77a08','#ffe27a','#1fd6a4','#c8fff0']];
export function fishing(canvas,hero,poses){
 const c=surface(canvas),start=performance.now();
 let pull=0,previous=start,lastPose=0;
 return (now,phase,power,held,release,fx={})=>{
   c.pace(now);
   const lvl=fx.level||0,bite=phase==='bite';
   const dt=Math.min(.05,(now-previous)/1000);previous=now;
   const t=(now-start)*.001, fight=phase==='fight',flight=phase==='waiting'||bite;
   const aim=phase==='charge'?power/100:0;
   const f=flight?Math.min(1,(now-release)/650):1;
   pull+=((fight&&held?1:0)-pull)*(1-Math.exp(-dt*13));
   const pose=fight&&pull>.42?1:0;
   if(pose!==lastPose){hero.src=poses[pose];lastPose=pose}
   const breathe=reduced?0:sin(t*3)*1.3, bob=sin(t*4);
   const lift=fight?8:0;
   hero.style.transform='translateY('+((breathe-lift-pull*5)/7.4)+'cqh) rotate('+(-pull*5-aim*4)+'deg)';
   // Rod in the farmer's hand: the garden farmer is 38.8% of the screen width tall (as in
   // the garden), feet on the jetty; the hand sits 35% of that height above the feet.
   const ar=canvas.width/Math.max(1,canvas.height);
   const x=160-9*pull-aim*7,y=546-100.5*ar+breathe-lift-5*pull;
   const bend=fight?25+pull*12+sin(8*t)*(5+lvl*2.2):bite?14:3;
   const backswing=aim*67;
   const tx=282-backswing-15*pull+sin(t*2.4)*2+sin(Math.PI*f)*32;
   const ty=296-backswing*.6+bend-47*pull+3*bob;
   const farX=313+power*.26+(fight?sin(t*4)*(21+lvl*5)+(lvl>=4?sin(t*17)*lvl*.8:0):0);
   const farY=425-power*.99+(fight?sin(t*6)*(4+lvl*1.4):0);
   const atWater=fight||flight;
   const bx=atWater?tx+(farX-tx)*f:tx+9+sin(t*3)*6;
   // Before the bite: little nibbles in the last moment; at the bite the float dunks.
   const left=fx.biteAt?(fx.biteAt-now):1e9;
   let nibble=flight&&!bite&&f>=1&&left<900?Math.max(0,sin(t*24))*3.5:0;
   if(flight&&!bite&&f>=1&&fx.nibbles)for(const at of fx.nibbles){
     const d=now-at;if(d>=0&&d<320)nibble=Math.max(nibble,Math.abs(sin(d/320*Math.PI*2))*5.5*(1-d/320));
   }
   const by=(atWater?ty+72+(farY-ty-72)*f-125*sin(f*Math.PI):ty+73+sin(t*2)*2)+nibble+(bite?9+sin(t*34)*2.5:0);
   fx.float=[bx,by];
   c.clearRect(0,0,400,740);
   if(atWater&&f>=1&&fx.biteAt){
     const len=34+lvl*8;
     if(fight){shadow(c,bx+sin(t*5)*12,by+14,len,sin(t*5)>0?0:Math.PI,.42,t)}
     else{
       const span=Math.max(1,fx.wait||2000),near=bite?1:Math.max(0,Math.min(1,1-left/span));
       const ang=t*1.25,r=(1-near)*72+4;
       const heading=Math.atan2(cos(ang)*.42,-sin(ang));
       shadow(c,bx+cos(ang)*r,by+16+sin(ang)*r*.42,len,heading,.18+near*.34,t);
     }
   }
   c.lineCap='round';c.lineJoin='round';
   if(atWater&&f>=1)foam(c,bx,by,t,fight?Math.min(1,.95+lvl*.02):bite?.8:.18);
   const cx=x+(tx-x)*.40,cy=ty-bend-14;
   const point=p=>[(1-p)**2*x+2*p*(1-p)*cx+p*p*tx,(1-p)**2*y+2*p*(1-p)*cy+p*p*ty];
   // Joran level (fx.rod): bamboo, teal, silver blue, gold
   const [body,shine,gold,glint]=ROD[fx.rod||0];
   for(let i=0;i<30;i++){
     const a=point(i/30),b=point((i+1)/30),w=6.8-i*.18;
     line(c,[a,b],'#1c1516',w+1.5);
     line(c,[a,b],i%6===0?gold:body,w);
     line(c,[a,b],i%6===0?glint:shine,w*.42);
   }
   for(const n of [.2,.4,.6,.8,.96]){const [a,b]=point(n);ellipse(c,a+2,b+2,2.4,2.6,'#251808',1.6);ellipse(c,a+2,b+2,2,2,'#ffe6b5',.9)}
   c.save();c.translate(x,y);c.rotate(Math.atan2(cy-y,cx-x));
   line(c,[[-29,0],[18,0]],'#371b0d',9);
   line(c,[[-27,-1],[17,-1]],'#cc8343',5);
   for(let i=-26;i<=18;i+=6)line(c,[[i,-3],[i,3]],gold,1.7);
   ellipse(c,-5,10,10,10,'#332321');ellipse(c,-5,10,8,8,gold);ellipse(c,-5,10,6,6,'#073c52');
   const angle=fight?t*(held?12:3):0;
   line(c,[[-5,10],[-5+cos(angle)*9,10+sin(angle)*9]],'#ffdb88',2.4);
   ellipse(c,-5+cos(angle)*9,10+sin(angle)*9,2.5,2.5,'#fff1af');c.restore();
   c.beginPath();c.moveTo(tx,ty);c.quadraticCurveTo((tx+bx)*.5+(fight?2:8),(ty+by)*.5+(fight?3:14),bx,by);
   // The line itself shows the strain: white, then cyan, then gold and trembling.
   const strain=fight?(fx.tension||0)/100:0;
   if(strain>.7&&!reduced){c.beginPath();c.moveTo(tx,ty);c.quadraticCurveTo((tx+bx)*.5+2+sin(t*60)*3*strain,(ty+by)*.5+3,bx,by)}
   c.strokeStyle='#13384988';c.lineWidth=2+strain*2;c.stroke();
   c.strokeStyle=strain<.4?'#fffeef':strain<.7?'#65eeff':'#ffdb38';c.lineWidth=1+strain*1.6;
   if(strain>=.7){c.shadowBlur=8;c.shadowColor='#ffbc17'}c.stroke();c.shadowBlur=0;
   c.save();c.translate(bx,by);c.rotate(.14*bob);
   line(c,[[0,-15],[0,5]],'#152932',2);ellipse(c,0,-4,6.5,9,'#711e16');ellipse(c,0,-4,5.7,8,'#ff3f16');
   line(c,[[-5,-2],[5,-2]],'#fffeeb',3);ellipse(c,-2,-8,1.5,2,'#ffecaa');c.restore();
   if(fight&&!reduced)mood(c,lvl,t,bx,by);
   if(fight&&fx.jump&&!reduced)leap(c,fx.jump,now,bx,by,lvl);
 };
}
export function cinematic(canvas,l,tone){
 const c=surface(canvas),start=performance.now();
 const particles=Array.from({length:95},(_,i)=>[i*17.41,Math.random(),Math.random()]);
 const glow=(x,y,r,col)=>{
   const grad=c.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,col);grad.addColorStop(1,'transparent');
   c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2);
 };
 function flash(x,y,x2,y2,seed,strength){
   const path=[[x,y]];
   for(let i=1;i<=14;i++){
     const u=i/14;
     path.push([x+(x2-x)*u+sin(u*Math.PI)*sin(i*2.54+seed)*29,y+(y2-y)*u]);
   }
   c.globalAlpha=strength;c.shadowBlur=14;c.shadowColor='#ff002a';
   line(c,path,'#ff113a',5);line(c,path,'#ffe8e3',1.8);
   c.shadowBlur=0;c.globalAlpha=1;
 }
 return now=>{
 c.pace(now);
   const t=reduced?1.3:(now-start)/1000;
   c.clearRect(0,0,400,740);
   c.save();c.translate(200,306);c.rotate(t*.19);
   for(let i=0;i<34;i++){
     c.rotate(tau/34);c.globalAlpha=.05+.08*(1+sin(i+t));
     c.fillStyle=tone;c.beginPath();c.moveTo(0,0);c.lineTo(-7,240);c.lineTo(11,260);c.fill();
   }c.restore();
   glow(200,310,215,tone+'80');
   if(l===6){
     // Secret: a starfield, a black sun behind the catch with a flaring white corona,
     // shock rings every 1.6 s, two comets orbiting, and the black-and-white whirlpool below.
     for(let i=0;i<80;i++){
       const sx=(i*97.31)%400,sy=(i*61.7+i*i*.37)%740,tw=sin(t*2.3+i*1.7);
       c.globalAlpha=.25+.6*tw*tw;ellipse(c,sx,sy,.6+(i%3)*.45,.6+(i%3)*.45,'white');
     }
     c.globalAlpha=1;
     const R=112+sin(t*1.3)*4,ex=200,ey=340;
     c.save();c.translate(ex,ey);c.rotate(-t*.22);c.globalCompositeOperation='lighter';
     for(let i=0;i<60;i++){
       c.rotate(tau/60);const len=R+26+52*sin(i*7.31+t*2.1)**2;
       c.globalAlpha=.18+.4*sin(i*3.1+t*3)**2;line(c,[[R*.96,0],[len,0]],'#ffffff',.8+(i%3)*.9);
     }c.restore();
     c.globalAlpha=1;glow(ex,ey,R*1.9,'#ffffff66');
     for(let k=0;k<3;k++){
       const p=((t+k*.53)/1.6)%1;
       c.globalAlpha=(1-p)*.55;ellipse(c,ex,ey,R+p*190,R+p*190,'white',2.5*(1-p)+.5);
     }
     c.globalAlpha=1;c.shadowColor='white';c.shadowBlur=30;
     ellipse(c,ex,ey,R,R,'#02010a');ellipse(c,ex,ey,R,R,'white',3);c.shadowBlur=0;
     // The diamond ring: a bright bead running round the rim.
     glow(ex+R*cos(t*1.1),ey+R*sin(t*1.1),30,'#ffffff');
     for(let k=0;k<2;k++){
       const a=t*(k?-1.25:.95)+k*Math.PI,rx=R+62,ry=R*.5+18,tilt=k?.5:-.4;
       c.save();c.translate(ex,ey);c.rotate(tilt);
       for(let j=0;j<16;j++){
         const u=a-j*.06;c.globalAlpha=(1-j/16)*.9;
         ellipse(c,rx*cos(u),ry*sin(u),3.2-j*.17,3.2-j*.17,k?'#ffffff':'#c9d4ff');
       }
       c.restore();
     }
     c.globalAlpha=1;
     c.save();c.translate(200,473);c.scale(1,.24);
     for(let i=0;i<16;i++){
       c.rotate(t*.05+1.9);c.beginPath();
       for(let j=0;j<58;j++){const u=j/58,r=20+145*u;c.lineTo(r*cos(u*4),r*sin(u*4))}
       c.strokeStyle=i%2?'#fbffffb8':'#02030f';c.lineWidth=i%2?2:9;c.stroke();
     }c.restore();
   }else if(l===5){
     const k=Math.floor(t*2),a=.45+.5*Math.exp(-6*(t*2-k));
     flash(210,120,44,425,k,a);flash(188,128,367,437,k+8,a);
     flash(280,252,322,392,k+71,.7);flash(217,160,200,480,k+91,.7);
   }
   if(l>=4){
     for(let i=0;i<6;i++){
       c.beginPath();c.ellipse(200,335,151+i*3,142+i*4,-.45,t*1.5+i*1.2,t*1.5+i*1.2+.96);
       c.strokeStyle=i%2?tone:'#fffbe9';c.lineWidth=1.6;c.stroke();
     }
     foam(c,222,464,t,.9);
     // Tangential spray and a pair of ballistic water fans converging on the impact.
     c.save();c.globalCompositeOperation='lighter';
     glow(213,469,64,tone);
     for(let k=0;k<90;k++){
       const p=(t*.71+k*.618)%1,d=k%2===0?1:-1;
       const rise=50+105*(sin(k*17.27)**2);
       const x=213+d*(78+94*cos(k*42)**2)*p,y=471-4*p*(1-p)*rise;
       c.globalAlpha=.95*(1-p);
       line(c,[[x,y],[x-d*2,y+(.5-p)*11]],k%4?tone:'#ffffff',.8+2*p);
       ellipse(c,x,y,.9+sin(k*22)**2,1.6,'white');
       const a=k*2.39+t*.85,rad=151+10*sin(k*11+t);
       ellipse(c,200+cos(a)*rad,332+sin(a)*rad,1.4,1.4,tone);
     }
     c.restore();
   }
   c.globalCompositeOperation='lighter';
   for(const [a,v,z] of particles){
     const u=(v+t*(.13+.19*z))%1;
     const x=200+(99+90*z)*cos(a+t*.6),y=490-335*u;
     const rad=(1+z*3)*sin(Math.PI*u);
     c.globalAlpha=.5+.5*sin(a+5*t);
     c.fillStyle=tone;c.fillRect(x-rad,y-1,rad*2,2);c.fillRect(x-.7,y-rad*1.6,1.4,3.2*rad);
   }
   c.globalAlpha=1;c.globalCompositeOperation='source-over';
 };
}
