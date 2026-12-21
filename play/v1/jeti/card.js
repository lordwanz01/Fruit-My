// Catch card: a 1080x1350 picture of a catch to share (WhatsApp, social media),
// drawn on a canvas from the game's own art. No upload: the file stays on the phone.
import {names,tiers,colors,tier,kg} from './catalog.js';

const load=src=>new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=src});

export async function catchCard({id,weight,player,record}){
 const W=1080,H=1350,t=tier(id),tone=colors[t];
 const c=document.createElement('canvas');c.width=W;c.height=H;
 const x=c.getContext('2d');
 const [lake,fish]=await Promise.all([load('./v1/jeti/lake.webp'),load('./v1/jeti/art/'+id+'.webp')]);
 // Lake backdrop, darkened, with a glow of the tier colour.
 if(lake){const s=Math.max(W/lake.width,H/lake.height);x.drawImage(lake,(W-lake.width*s)/2,(H-lake.height*s)/2,lake.width*s,lake.height*s)}
 else{x.fillStyle='#0b4a5a';x.fillRect(0,0,W,H)}
 x.fillStyle='rgba(3,23,34,.55)';x.fillRect(0,0,W,H);
 const glow=x.createRadialGradient(W/2,600,40,W/2,600,560);glow.addColorStop(0,tone+'cc');glow.addColorStop(1,'transparent');
 x.fillStyle=glow;x.fillRect(0,0,W,H);
 // Gold frame
 x.strokeStyle='#f8cc68';x.lineWidth=14;x.strokeRect(34,34,W-68,H-68);
 x.strokeStyle='#6b4a16';x.lineWidth=4;x.strokeRect(52,52,W-104,H-104);
 x.textAlign='center';x.textBaseline='middle';
 const text=(s,y,size,color,weight=800)=>{x.font=weight+' '+size+'px system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
   x.lineWidth=size/7;x.strokeStyle='rgba(0,0,0,.55)';x.strokeText(s,W/2,y);x.fillStyle=color;x.fillText(s,W/2,y)};
 text('FRUIT MY · JETI RIMBA',130,44,'#ffe3a1');
 text(tiers[t].toUpperCase(),220,86,tone,900);
 if(fish){const w=760,h=w*fish.height/fish.width,top=620-h/2;x.shadowColor=tone;x.shadowBlur=60;x.drawImage(fish,(W-w)/2,top,w,h);x.shadowBlur=0}
 text(names[id],1000,92,'#ffffff',900);
 if(id<24&&weight)text(kg(weight),1095,64,'#ffd166');
 if(record)text('REKOD BAHARU!',1175,50,'#7dffc4',900);
 text('Ditangkap oleh '+(player||'Petani'),record?1245:1180,42,'#d9f4f2',700);
 return new Promise(resolve=>c.toBlob(resolve,'image/png'));
}

/** Share the card, or save it when this browser cannot share files. */
export async function shareCard(data){
 const blob=await catchCard(data);if(!blob)return false;
 const file=new File([blob],'fruitmy-'+names[data.id].toLowerCase().replace(/\s+/g,'-')+'.png',{type:'image/png'});
 const text='Saya dapat '+tiers[tier(data.id)]+' '+names[data.id]+(data.id<24&&data.weight?' ('+kg(data.weight)+')':'')+' di Jeti Rimba, FRUIT MY!';
 if(navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file],text});return true}catch(e){if(e?.name==='AbortError')return true}
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;document.body.append(a);a.click();
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
 return true;
}
