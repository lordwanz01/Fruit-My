// Jeti Rimba loading screen: a full screen lake with moving water, drifting
// light motes, a 0-100% bar driven by real image decoding, and a random tip.
// It sits in its own modal dialog so it covers the whole screen on every size.
const ROOT='./v1/jeti/';
const TIPS=[
 'Tekan dan tahan BALING. Lepaskan bila kuasa hampir penuh untuk balingan jauh.',
 'Semasa TARIK, tahan dan lepas supaya penanda kekal dalam zon hijau.',
 'Ikan yang lebih jarang bergerak lebih laju. Bersabar dan ikut rentaknya.',
 'Jual ikan di Beg Ikan. Coin terus masuk ke baki coin kebun anda.',
 'Kebun anda terus tumbuh semasa anda memancing.',
 'Ocean Pearl Fruit, Poseidon Fruit dan Abyss Fruit hanya boleh didapati melalui memancing.',
 'Golden Turtle, Thunder Shark dan Eclipse Leviathan ialah pet eksklusif Jeti Rimba.',
 'Lihat Koleksi untuk semak ikan yang belum pernah anda tangkap.',
 'Ranking Jeti menyusun pemain mengikut ikan paling berat.',
 'Tangkapan Legendary ke atas diumumkan dalam chat global.',
 'Semak Peluang untuk melihat kadar setiap ikan.'
];
export function assets(female){
 const art=[...Array(30).keys(),'basket','book','coin','cup','gem','purse',
  ].map(n=>ROOT+'art/'+n+'.webp').concat('./v1/assets/art/hero'+(female?1:0)+'.webp');
 return [ROOT+'lake.webp',...art];
}
const decoded=new Set();
function fetchImage(src){
 if(decoded.has(src))return Promise.resolve();
 return new Promise(done=>{
  const img=new Image();
  img.onload=()=>{decoded.add(src);(img.decode?img.decode().catch(()=>{}):Promise.resolve()).then(done)};
  img.onerror=done; // A missing picture must never trap the player on this screen.
  img.src=src;
 });
}
function stylesheet(){
 if(document.querySelector('link[href="'+ROOT+'style.css"]'))return Promise.resolve();
 return new Promise(done=>{
  const link=document.createElement('link');
  link.rel='stylesheet';link.href=ROOT+'style.css';link.onload=link.onerror=done;
  document.head.append(link);
 });
}
export function loading(female){
 const d=document.createElement('dialog');
 d.className='jLoad raw';
 d.innerHTML='<div class="jlBg"></div><canvas></canvas><div class="jlBody">'+
  '<small>FRUIT MY</small><h1>JETI RIMBA</h1><p class="jlTip"></p>'+
  '<div class="jlBar"><i></i></div><b class="jlPct">0%</b></div>';
 d.oncancel=e=>e.preventDefault();
 document.body.append(d);d.showModal();
 const tip=d.querySelector('.jlTip'),bar=d.querySelector('.jlBar i'),pct=d.querySelector('.jlPct');
 let tipAt=Math.floor(Math.random()*TIPS.length);
 tip.textContent=TIPS[tipAt];
 const rotate=setInterval(()=>{
  tip.classList.add('swap');
  setTimeout(()=>{tipAt=(tipAt+1+Math.floor(Math.random()*(TIPS.length-1)))%TIPS.length;tip.textContent=TIPS[tipAt];tip.classList.remove('swap')},260);
 },3200);
 // Water bands and motes on one small canvas; capped at device pixel ratio 2 for Android.
 const cv=d.querySelector('canvas'),cx=cv.getContext('2d');
 const motes=Array.from({length:34},()=>({x:Math.random(),y:Math.random(),r:.6+Math.random()*2.2,s:.02+Math.random()*.05,p:Math.random()*6.3}));
 let raf=0,shown=0,target=0;
 function frame(now){
  const w=cv.clientWidth,h=cv.clientHeight,k=Math.min(2,devicePixelRatio||1);
  if(cv.width!==Math.round(w*k)){cv.width=Math.round(w*k);cv.height=Math.round(h*k)}
  cx.setTransform(k,0,0,k,0,0);cx.clearRect(0,0,w,h);
  const t=now/1000;
  for(let band=0;band<4;band++){
   const base=h*(.7+band*.085),amp=4+band*2.5,len=120+band*50;
   cx.beginPath();cx.moveTo(0,h);
   for(let x=0;x<=w+10;x+=10)cx.lineTo(x,base+Math.sin(x/len*6.28+t*(1.1-band*.18)+band)*amp);
   cx.lineTo(w,h);cx.closePath();
   cx.fillStyle='rgba('+(8+band*6)+','+(90-band*14)+','+(112-band*16)+','+(.28+band*.12)+')';cx.fill();
   cx.strokeStyle='rgba(160,255,240,'+(.22-band*.04)+')';cx.lineWidth=1.4;cx.stroke();
  }
  for(const m of motes){
   m.y-=m.s/60;if(m.y<-.05){m.y=1.02;m.x=Math.random()}
   const a=.35+.35*Math.sin(t*2+m.p),x=(m.x+Math.sin(t*.5+m.p)*.015)*w,y=m.y*h;
   const glow=cx.createRadialGradient(x,y,0,x,y,m.r*4);
   glow.addColorStop(0,'rgba(255,230,150,'+a+')');glow.addColorStop(1,'rgba(255,214,120,0)');
   cx.fillStyle=glow;cx.beginPath();cx.arc(x,y,m.r*4,0,6.29);cx.fill();
  }
  shown+=(target-shown)*.12;if(target-shown<.4)shown=target;
  bar.style.width=shown.toFixed(1)+'%';pct.textContent=Math.floor(shown)+'%';
  raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
 return {
  // Resolves once the bar has visibly reached 100%.
  async run(jobs=[]){
   const list=assets(female);
   const total=list.length+1+jobs.length;
   let done=0;const tick=()=>{done++;target=Math.min(100,done/total*100)};
   await Promise.all([stylesheet().then(tick),...list.map(src=>fetchImage(src).then(tick)),...jobs.map(j=>Promise.resolve(j).then(tick,tick))]);
   target=100;
   const started=performance.now();
   // Keep the screen up long enough to read, even when everything is cached.
   while(shown<100||performance.now()-started<450)await new Promise(r=>setTimeout(r,50));
  },
  close(){
   clearInterval(rotate);
   d.classList.add('jlOut');
   setTimeout(()=>{cancelAnimationFrame(raf);d.close();d.remove()},420);
  }
 };
}
