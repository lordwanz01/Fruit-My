// Light trails are drawn behind the actual reward, in stage coordinates.
const tau=2*Math.PI;
function beam(c,color,alpha,width=1){
 for(const [w,a,col] of [[14,.09,color],[6,.28,color],[2,.75,color],[.8,.96,'white']]){
  c.strokeStyle=col;c.lineWidth=w*width;c.globalAlpha=alpha*a;c.stroke();
 }
 c.globalAlpha=1;
}
function bolt(c,x,y,ex,ey,seed,tint,alpha){
 const n=24,dx=ex-x,dy=ey-y;
 c.beginPath();c.moveTo(x,y);
 for(let i=1;i<=n;i++){
  const u=i/n, offset=Math.sin(u*Math.PI)*(Math.sin(i*41+seed)*.062+Math.sin(i*1.3+seed)*.043);
  const a=x+u*dx+offset*dy,b=y+u*dy-offset*dx;
  c.lineTo(a,b);
  if(i===8||i===14){
   const side=i===8?1:-1;
   c.lineTo(a+side*13,b+13);c.lineTo(a+side*10,b+18);c.lineTo(a+side*29,b+33);c.moveTo(a,b);
  }
 }
 beam(c,tint,alpha,.84);
}
function eclipse(c,p){
 const r=8+69*(1-(1-p)**3),y=-42*p;
 c.save();c.translate(0,y);
 const halo=c.createRadialGradient(0,0,r*.94,0,0,r+45);
 halo.addColorStop(0,'#ffffff');halo.addColorStop(.14,'#ffffff88');halo.addColorStop(1,'#ffffff00');
 c.fillStyle=halo;c.fillRect(-130,-130,260,260);
 c.fillStyle='#000';c.beginPath();c.arc(0,0,r,0,tau);c.fill();
 beam(c,'white',.94);
 c.rotate(p*tau*.16);
 for(let i=0;i<108;i++){
  c.rotate(tau/108);c.beginPath();c.moveTo(r,0);c.lineTo(r+3+(i*19%31)*p,-2);
  c.globalAlpha=.12+.18*Math.sin(i)**2;c.lineWidth=1;c.stroke();
 }
 c.restore();
}
function orbit(c,a,r,y,slope,tint,alpha){
 c.save();c.translate(0,y);c.rotate(slope);
 for(let i=0;i<10;i++){
  c.beginPath();c.ellipse(0,0,r,r*.25,0,a+i*.2,a+(i+1)*.2+.018);
  beam(c,tint,alpha*(i+1)/10,.85);
 }
 c.restore();
}
export function power(c,secret,t,p,age,drift){
 const tint=secret?'#ffffff':'#ff0028',expand=1-Math.exp(-age/150);
 c.save();c.lineCap='round';c.lineJoin='round';
 if(secret && !age)eclipse(c,p);
 c.globalCompositeOperation='lighter';
 const charge=1-p;
 if(!age||age<700){
  for(let side of [-1,1]){
   const alpha=age?Math.exp(-age/235):p*.65;
   bolt(c,side*200,-156,side*(age?112:15),age?60:0,Math.floor(t*14)+side,tint,alpha);
  }
 }
 if(!secret||age){
  for(let i=0;i<3;i++){
   const r=26+charge*142+expand*(102+i*14);
   orbit(c,i*tau/3+t*(i===1?-4:4),r,16*(i-1),(i-1)*.5,tint,secret?.58:.92);
  }
 }
 // The second strike arrives with the second chord.
 if(age>0){
  for(const delay of secret?[0,210,750]:[0,370]){
   const u=(age-delay)/650;if(u<0||u>1)continue;
   c.beginPath();c.ellipse(0,114,8+192*(2*u-u*u),4+23*u,0,0,tau);beam(c,tint,1-u,1.2);
  }
  for(let i=0;i<6;i++){
   const life=(age-i*(secret?150:95))/420;
   if(life<=0||life>=1)continue;
   const side=i%2?1:-1;
   bolt(c,side*(140+i*11),-138+(i%3)*52,side*57,80,i*7+Math.floor(t*8),tint,(1-life)*.78);
  }
 }
 // Fly small embers or rotating faceted obsidian shards out from the impact.
 c.globalCompositeOperation='source-over';
 for(let i=0;i<(secret?21:48);i++){
  const a=i*2.4+t*.23,r=(95+i*41%122)*(charge+.12+expand);
  const x=r*Math.cos(a),y=r*Math.sin(a)*.71-drift*.012;
  c.save();c.translate(x,y);c.rotate(a+t*1.4);
  if(secret){
   c.scale(.4+(i%4)*.22,.4+(i%4)*.22);
   c.fillStyle='#090909';c.strokeStyle='#fff';c.lineWidth=.85;
   c.beginPath();c.moveTo(-6,3);c.lineTo(3,-17);c.lineTo(8,2);c.lineTo(-2,12);c.closePath();c.fill();c.stroke();
   c.beginPath();c.moveTo(-6,3);c.lineTo(3,-17);c.lineTo(0,0);c.fillStyle='#ddd';c.fill();
  }else{
   c.fillStyle=i%3?'#ff0c23':'#ffddd4';c.fillRect(-1,-1,1.7,2+i%6);
  }
  c.restore();
 }
 c.restore();
}
