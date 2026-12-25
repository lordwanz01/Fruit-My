// Catch card: a 1080x1350 picture of a catch to share (WhatsApp, social media),
// drawn on a canvas from the game's own art. No upload: the file stays on the phone.
// prepareCard() starts drawing as soon as the catch is shown, so "Kongsi" opens the
// share sheet at once (a slow share loses the tap and falls back to a download).
import {names,tiers,colors,tier,kg,isFish,artSrc} from './catalog.js';

const load=src=>new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=src});
const font=(size,weight=800,family='system-ui,-apple-system,Segoe UI,Roboto,sans-serif')=>weight+' '+size+'px '+family;
function panel(x,a,b,w,h,r){x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()}

export async function catchCard({id,weight,player,record,first}){
 const W=1080,H=1350,t=tier(id),tone=colors[t],cx=W/2,fy=640;
 const c=document.createElement('canvas');c.width=W;c.height=H;
 const x=c.getContext('2d');
 const [lake,fish]=await Promise.all([load('./v1/jeti/lake.webp'),load(artSrc(id))]);
 // Lake backdrop, darkened at the edges.
 if(lake){const s=Math.max(W/lake.width,H/lake.height);x.drawImage(lake,(W-lake.width*s)/2,(H-lake.height*s)/2,lake.width*s,lake.height*s)}
 else{x.fillStyle='#0b4a5a';x.fillRect(0,0,W,H)}
 const shade=x.createLinearGradient(0,0,0,H);
 shade.addColorStop(0,t===6?'rgba(0,0,6,.86)':t===5?'rgba(40,0,8,.72)':'rgba(2,18,30,.62)');
 shade.addColorStop(.5,t===6?'rgba(4,6,14,.6)':'rgba(3,23,34,.35)');shade.addColorStop(1,'rgba(1,10,18,.9)');
 x.fillStyle=shade;x.fillRect(0,0,W,H);
 // Light rays and glow of the tier colour behind the catch.
 x.save();x.translate(cx,fy);x.globalCompositeOperation='lighter';
 for(let i=0;i<28;i++){x.rotate(Math.PI*2/28);x.globalAlpha=i%2?.06:.12;x.fillStyle=tone;
   x.beginPath();x.moveTo(0,0);x.lineTo(-38,760);x.lineTo(38,760);x.closePath();x.fill()}
 x.restore();x.globalAlpha=1;
 const glow=x.createRadialGradient(cx,fy,30,cx,fy,520);glow.addColorStop(0,tone+'aa');glow.addColorStop(.55,tone+'33');glow.addColorStop(1,'transparent');
 x.fillStyle=glow;x.fillRect(0,0,W,H);
 if(t===6){  // Secret: a black eclipse with a white corona behind the catch
   x.save();x.shadowColor='#fff';x.shadowBlur=70;x.fillStyle='#02030a';x.beginPath();x.arc(cx,fy,300,0,Math.PI*2);x.fill();
   x.lineWidth=7;x.strokeStyle='#fff';x.stroke();x.restore();
   x.save();x.translate(cx,fy);x.strokeStyle='rgba(255,255,255,.55)';
   for(let i=0;i<72;i++){x.rotate(Math.PI*2/72);x.lineWidth=1+(i%3);x.beginPath();x.moveTo(310,0);x.lineTo(330+60*Math.sin(i*7.3)**2,0);x.stroke()}
   x.restore();
 }
 // Sparkles
 for(let i=0;i<46;i++){const a=i*2.399,r=180+(i*53)%380,px=cx+Math.cos(a)*r,py=fy+Math.sin(a)*r*.9,s=2+(i%4)*2;
   x.fillStyle=i%3?tone:'#fff';x.globalAlpha=.5+.5*((i*7)%10)/10;x.fillRect(px-s,py-1,s*2,2);x.fillRect(px-1,py-s,2,s*2)}
 x.globalAlpha=1;
 // The catch, large, with a soft glow and a shadow on the water.
 const shadow=x.createRadialGradient(cx,fy+250,10,cx,fy+250,330);shadow.addColorStop(0,'rgba(0,0,0,.45)');shadow.addColorStop(1,'transparent');
 x.fillStyle=shadow;x.fillRect(cx-360,fy+190,720,130);
 if(fish){const w=Math.min(920,620*fish.width/fish.height),h=w*fish.height/fish.width;
   x.shadowColor=tone;x.shadowBlur=70;x.drawImage(fish,cx-w/2,fy-h/2,w,h);x.shadowBlur=0}
 // Gold frame with corner gems
 x.strokeStyle='#f8cc68';x.lineWidth=16;panel(x,28,28,W-56,H-56,46);x.stroke();
 x.strokeStyle='#7a5418';x.lineWidth=4;panel(x,50,50,W-100,H-100,32);x.stroke();
 for(const [a,b] of [[50,50],[W-50,50],[50,H-50],[W-50,H-50]]){x.save();x.translate(a,b);x.rotate(Math.PI/4);x.fillStyle='#fff1b8';x.fillRect(-15,-15,30,30);x.fillStyle=tone;x.fillRect(-9,-9,18,18);x.restore()}
 x.textAlign='center';x.textBaseline='middle';
 const text=(s,y,size,color,weight=800,family)=>{x.font=font(size,weight,family);
   x.lineJoin='round';x.lineWidth=size/6;x.strokeStyle='rgba(0,0,0,.6)';x.strokeText(s,cx,y);x.fillStyle=color;x.fillText(s,cx,y)};
 // Title
 const gold=x.createLinearGradient(0,92,0,160);gold.addColorStop(0,'#fff6d0');gold.addColorStop(.5,'#ffd067');gold.addColorStop(1,'#c4841a');
 text('FRUIT MY',128,78,gold,900);
 text('J E T I   R I M B A',190,30,'#bff4ee',800);
 // Tier plaque and stars
 x.font=font(64,900,'Georgia,serif');const tw=x.measureText(tiers[t].toUpperCase()).width+120;
 const pg=x.createLinearGradient(0,232,0,330);pg.addColorStop(0,'#1d4656');pg.addColorStop(1,'#030f1b');
 panel(x,cx-tw/2,236,tw,92,46);x.fillStyle=pg;x.fill();x.lineWidth=6;x.strokeStyle=tone;x.shadowColor=tone;x.shadowBlur=30;x.stroke();x.shadowBlur=0;
 text(tiers[t].toUpperCase(),284,62,tone,900,'Georgia,serif');
 x.fillStyle=tone;for(let i=0;i<=t;i++){const sx=cx+(i-t/2)*44,sy=362;x.save();x.translate(sx,sy);x.rotate(Math.PI/4);x.fillRect(-9,-9,18,18);x.restore()}
 // Name panel
 const ng=x.createLinearGradient(0,930,0,1180);ng.addColorStop(0,'rgba(18,58,72,.95)');ng.addColorStop(1,'rgba(2,14,24,.95)');
 panel(x,110,930,W-220,record||first?250:210,38);x.fillStyle=ng;x.fill();x.lineWidth=5;x.strokeStyle='#f8cc68';x.stroke();
 text(names[id],1000,86,'#ffffff',900);
 text(isFish(id)&&weight?kg(weight):'Eksklusif Jeti Rimba · '+(id%2?'Pet':'Buah'),1080,isFish(id)&&weight?58:40,isFish(id)&&weight?'#ffd166':tone,900);
 if(record||first){
   const label=record?'REKOD BAHARU!':'BAHARU DALAM KOLEKSI';
   x.font=font(34,900);const rw=x.measureText(label).width+70;
   const rg=x.createLinearGradient(0,1124,0,1180);
   if(record){rg.addColorStop(0,'#fff1b8');rg.addColorStop(1,'#d8901c')}else{rg.addColorStop(0,'#d8fff0');rg.addColorStop(1,'#20b874')}
   panel(x,cx-rw/2,1126,rw,54,27);x.fillStyle=rg;x.fill();
   x.fillStyle=record?'#3a2200':'#03321d';x.fillText(label,cx,1154);
 }
 text('Ditangkap oleh '+(player||'Petani'),1238,40,'#e7fbf8',800);
 text('lordwanz01.github.io/Fruit-My',1290,28,'#ffe3a1',700);
 return new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.9));
}

/** Start drawing the card in the background; returns what shareCard() needs. */
export function prepareCard(data){
 const job={data,ready:null};
 job.ready=new Promise(resolve=>setTimeout(resolve,450)).then(()=>catchCard(data)).catch(e=>{console.warn(e);return null});
 return job;
}

/** Share the card, or save it when this browser cannot share files. */
export async function shareCard(job){
 if(!job?.ready)job=prepareCard(job);
 const data=job.data,blob=await job.ready;if(!blob)return false;
 const file=new File([blob],'fruitmy-'+names[data.id].toLowerCase().replace(/\s+/g,'-')+'.jpg',{type:'image/jpeg'});
 const text='Saya dapat '+tiers[tier(data.id)]+' '+names[data.id]+(isFish(data.id)&&data.weight?' ('+kg(data.weight)+')':'')+' di Jeti Rimba, FRUIT MY! https://lordwanz01.github.io/Fruit-My/play/';
 if(navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file],text});return true}catch(e){if(e?.name==='AbortError')return true;console.warn(e)}
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;document.body.append(a);a.click();
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
 return true;
}
