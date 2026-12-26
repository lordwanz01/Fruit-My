import {dress,dressAsync} from '../src/outfit.js';
// IDs are permanent save keys. Render complete transparent assets.
export const names = [
 'Puyu','Keli','Lampam','Sepat','Seluang','Belanak','Kerisi','Gelama',
 'Haruan','Baung','Patin','Siakap','Toman','Tenggiri','Sebarau','Kerapu',
 'Kelisa Emas','Kelah Diraja','Belida Bulan','Jelawat Suria',
 'Tapah Petir','Empurau Naga','Kelisa Eclipse','Pari Gerhana',
 'Ocean Pearl Fruit','Golden Turtle','Poseidon Fruit','Thunder Shark','Abyss Fruit','Eclipse Leviathan',
 // Pengembaraan Laut: 30-37 Laut Dalam, 38-45 Paya Bakau, 46-53 Kelong Malam
 'Kembung Biru','Selar Kuning','Jenahak Merah','Tuna Sirip Kuning','Ikan Tanglung','Layaran Emas','Naga Laut Merah','Paus Gerhana',
 'Udang Bakau','Siput Belitung','Ketam Bunga','Udang Galah','Ketam Nipah','Belangkas Emas','Ketam Api','Udang Kara Eclipse',
 'Sotong Torak','Ikan Selayang','Sotong Mengabang','Sotong Katak','Alu-alu Malam','Sotong Lampu Emas','Sotong Naga Api','Kraken Gerhana'
];
export const JETI=30; // items of the jetty itself; the sea places follow, 8 each
export const KELONG=46; // hidden in the collection until Kelong Malam is open for the player
export const isFish=i=>i<24||i>=JETI;
export const tiers=['Common','Uncommon','Rare','Epic','Legendary','Mythic','Secret'];
export const colors=['#d4f3ff','#77ff9b','#63baff','#d49aff','#ffd157','#ff4552','#ffffff'];
export const tier=i=>i<20?i>>2:i<24?5+((i-20)>>1):i<JETI?4+((i-24)>>1):[0,0,1,2,3,4,5,6][(i-JETI)%8];
export const kg=w=>(w/100).toFixed(2)+' kg';
// Pictures already in assets/laut (docs/laut/ARTWORK.md); what is not listed stays a simple drawing.
export const SEA_HAVE=new Set(['peta','dalam-1','dalam-2','dalam-3','paya','bot-2','jerung','mutiara',
 'karang','obor-1','obor-2','bayang','kuasa-perisai','kuasa-magnet',
 'kail','bot-1','bot-3','bubu','bubu-penuh','peti','ikon-peta','kuasa-turbo','lari','buntal']);
export const artSrc=i=>'./v1/jeti/art/'+i+'.webp';
export const art=i=>'<span class="ja"><img alt="" src="'+artSrc(i)+'"></span>';
export const icon=id=>'<img class="jIcon" alt="" src="./v1/jeti/art/'+id+'.webp">';
// Farmer poses at the jetty, in the player's outfit colour (see src/outfit.js).
// The jetty uses the garden farmer itself (owner request 2026-12-23): same art, outfit colour and size.
export const poseSrc=(g,id)=>'./v1/assets/art/hero'+(g.state.character.gender==='female'?1:0)+'.webp';
export const pose=(g,id)=>dress(poseSrc(g,id),g.state.character.colors?.main);
export const dressPoses=g=>Promise.all([0,1,2].map(i=>dressAsync(poseSrc(g,i),g.state.character.colors?.main)));
export const rare=[20,21,26,27,22,23,28,29];
// Integer weights per 200,000 casts. Demo draw and displayed rates share one source.
export const weights=[...Array(4).fill(25000),...Array(4).fill(13500),...Array(4).fill(7500),...Array(4).fill(3000),
 750,750,750,750,300,300,50,50,140,70,40,20,20,10];
export const pct=w=>Number((w/2000).toFixed(4))+'%';
export function draw(value){
 for(let i=0;i<weights.length;i++)if((value-=weights[i])<0)return i;
 throw new RangeError('cast');
}
// 100 ms replay steps shared with the SQL function (public.jetty 'finish'). A moving shoal pulls the target.
// No time limit: the catch meter fills while the float is inside the fish zone and drains outside it.
// Full meter: caught. Empty meter: the fish escapes. Holding TARIK too long snaps the line.
// gear is fixed by the server at the cast: 1 = plain rod, 2-4 = Joran level 1-3 (0 = rules before 2026-12-26).
// A better rod widens the fish zone and, from level 2, eases the line. It never changes the odds.
export const halfWidth=(l,gear=0)=>(l<4?16-1.5*l:15-l)+(gear?(l<4?1:2)+[0,1,2,3.5][gear-1]:0);
export const centre=(l,n)=>50+Math.round((4+2*l)*Math.sin(n*(.09+.018*l)));
export const speed=(l,gear=0)=>gear&&l>3?4.5:3+.5*l;
export const step=(p,held,l,gear=0)=>Math.max(0,Math.min(100,p+(held?1:-1)*speed(l,gear)));
export const FULL=1000,START=300,MAX_STEPS=600;
// Meter per step: gain inside the zone, loss outside. Rarer fish fill slower (longer fights).
export const gain=l=>l<4?24-3*l:15-l;
export const loss=l=>l<4?8+l:6;
export const GRACE=10; // the first second never drains the meter: time to move the thumb to TARIK
// Fish surges (Rare and above): the target jumps for 0.5 s, again and again through the fight.
// Fixed by the cast token, so the server replays exactly the same fight.
const HEX='0123456789abcdef';
export const period=l=>l<2?0:l===2?36:l===3?30:26;
export function surges(l,token){
 const seg=period(l),h=String(token||'').toLowerCase().replace(/-/g,''),out=[];
 if(!seg)return out;
 const digit=i=>Math.max(0,HEX.indexOf(h[i]||'0'));
 for(let k=0;6+k*seg<=MAX_STEPS;k++)out.push({start:6+k*seg+digit(k%8)%(seg-5),dir:digit(8+k%8)%2?-1:1});
 return out;
}
const SHAPE=[1,2,2,2,1];
export const surging=(list,n)=>list.find(s=>n>=s.start&&n<s.start+5);
export function target(l,n,list=[]){
 const s=surging(list,n),off=s?s.dir*Math.floor((8+l)*SHAPE[n-s.start]/2):0;
 return Math.max(16,Math.min(84,centre(l,n)+off));
}
export const inside=(p,l,n,list=[],gear=0)=>Math.abs(p-target(l,n,list))<=halfWidth(l,gear);
// Line tension 0-100: holding strains it by 4 + half the tier per step (+3 in a surge), letting go eases it.
export const tense=(v,held,l,surge,gear=0)=>Math.max(0,Math.min(100,v+(held?4+(l>>1)-(gear>2?1:0)+(surge?3:0):-(9+l))));
export const SNAP=100;
/** One fight, step by step. advance(held) returns 'catch', 'escape', 'snap' or '' (still fighting). */
export function fightState(l,list,gear=0){
 const f={pos:50,tension:0,meter:START,peak:START,n:0,end:'',inside:false};
 f.advance=held=>{
   if(f.end)return f.end;
   f.n++;f.pos=step(f.pos,held,l,gear);
   f.tension=tense(f.tension,held,l,!!surging(list,f.n),gear);
   if(f.tension>=SNAP)return f.end='snap';
   f.inside=inside(f.pos,l,f.n,list,gear);
   f.meter=Math.max(0,Math.min(FULL,f.meter+(f.inside?gain(l):gear&&f.n<=GRACE?0:-loss(l))));
   f.peak=Math.max(f.peak,f.meter);
   if(f.meter>=FULL)return f.end='catch';
   if(f.meter<=0||f.n>=MAX_STEPS)return f.end='escape';
   return '';
 };
 return f;
}
/** Judge a whole trace of '0'/'1' steps, as the server does. */
export function judge(l,token,trace,gear=0){
 const f=fightState(l,surges(l,token),gear);
 for(const c of trace){if(f.advance(c==='1'))break}
 return f.end||'escape';
}
/** Boss fish damage, 5 to 100, from the highest point of the catch meter (private.boss_damage). */
export const damageOf=f=>Math.max(5,Math.floor((f.peak-START)/7));
export function bossDamage(l,token,trace,gear=0){
 const f=fightState(l,surges(l,token),gear);
 for(const c of trace){if(f.advance(c==='1'))break}
 return damageOf(f);
}
// Collection badges (cosmetic), computed by the server from the collection.
// id = set: 0 Common ... 6 Secret, 7 all six Jeti exclusives, 8 weekly champion. pic = shown fish.
export const badges=[
 {name:'Pemancing Muda',pic:0,tier:0},{name:'Kaki Pancing',pic:6,tier:1},{name:'Tekong Sungai',pic:10,tier:2},
 {name:'Pawang Ikan',pic:15,tier:3},{name:'Legenda Jeti',pic:16,tier:4},{name:'Penjinak Mitos',pic:21,tier:5},
 {name:'Penjaga Gerhana',pic:23,tier:6},{name:'Raja Jeti Rimba',pic:29,tier:6},{name:'Juara Mingguan',pic:17,tier:4}
];
export const badgeSet=['semua ikan Common','semua ikan Uncommon','semua ikan Rare','semua ikan Epic','semua ikan Legendary','semua ikan Mythic','semua ikan Secret','semua 6 hadiah eksklusif','ikan paling berat dalam satu minggu'];
const safe=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export function medal(id,earned=true){
 const b=badges[id];
 return '<span class="jMedal'+(earned?'':' off')+'" style="--tone:'+colors[b.tier]+'" title="'+safe(b.name)+'"><img alt="" src="./v1/jeti/art/'+b.pic+'.webp"></span>';
}
export const missionText=m=>m.id==='catch'?'Tangkap '+m.goal+' ikan':m.id==='rare'?'Tangkap '+m.goal+' ikan Rare atau lebih jarang':m.id==='combo'?'Capai combo '+m.goal:safe(m.id);
