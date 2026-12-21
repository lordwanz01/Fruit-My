// IDs are permanent save keys. Render complete transparent assets.
export const names = [
 'Puyu','Keli','Lampam','Sepat','Seluang','Belanak','Kerisi','Gelama',
 'Haruan','Baung','Patin','Siakap','Toman','Tenggiri','Sebarau','Kerapu',
 'Kelisa Emas','Kelah Diraja','Belida Bulan','Jelawat Suria',
 'Tapah Petir','Empurau Naga','Kelisa Eclipse','Pari Gerhana',
 'Ocean Pearl Fruit','Golden Turtle','Poseidon Fruit','Thunder Shark','Abyss Fruit','Eclipse Leviathan'
];
export const tiers=['Common','Uncommon','Rare','Epic','Legendary','Mythic','Secret'];
export const colors=['#d4f3ff','#77ff9b','#63baff','#d49aff','#ffd157','#ff4552','#ffffff'];
export const tier=i=>i<20?i>>2:i<24?5+((i-20)>>1):4+((i-24)>>1);
export const kg=w=>(w/100).toFixed(2)+' kg';
export const art=i=>'<span class="ja"><img alt="" src="./v1/jeti/art/'+i+'.webp"></span>';
export const icon=id=>'<img class="jIcon" alt="" src="./v1/jeti/art/'+id+'.webp">';
export const pose=(g,id)=>'./v1/jeti/art/'+(g.icons.portrait().includes('hero1')?'girl':'boy')+id+'.webp';
export const rare=[20,21,26,27,22,23,28,29];
// Integer weights per 200,000 casts. Demo draw and displayed rates share one source.
export const weights=[...Array(4).fill(25000),...Array(4).fill(13500),...Array(4).fill(7500),...Array(4).fill(3000),
 750,750,750,750,300,300,50,50,140,70,40,20,20,10];
export const pct=w=>Number((w/2000).toFixed(4))+'%';
export function draw(value){
 for(let i=0;i<weights.length;i++)if((value-=weights[i])<0)return i;
 throw new RangeError('cast');
}
// 100 ms replay steps shared with the SQL function. A moving shoal pulls the target.
// Legendary and above: a wider zone and a lower share to score, over a longer 8 s fight.
export const halfWidth=l=>l<4?16-1.5*l:15-l;
export const centre=(l,n)=>50+Math.round((4+2*l)*Math.sin(n*(.09+.018*l)));
export const step=(p,held,l)=>Math.max(0,Math.min(100,p+(held?1:-1)*(3+.5*l)));
// Fish surges (Rare and above): the target jumps for 0.5 s. Fixed by the cast token,
// so the server replays exactly the same fight. Rare 1, Epic 2, Legendary+ 3 surges.
const HEX='0123456789abcdef';
export function surges(l,token){
 const count=l<2?0:Math.min(l-1,3),h=String(token||'').toLowerCase().replace(/-/g,''),out=[];
 const slot=Math.floor((base(l)-12)/Math.max(1,count));
 const digit=i=>Math.max(0,HEX.indexOf(h[i]||'0'));
 for(let k=0;k<count;k++)out.push({start:6+k*slot+digit(k)%Math.max(1,slot-5),dir:digit(k+8)%2?-1:1});
 return out;
}
const SHAPE=[1,2,2,2,1];
export const surging=(list,n)=>list.find(s=>n>=s.start&&n<s.start+5);
export function target(l,n,list=[]){
 const s=surging(list,n),off=s?s.dir*Math.floor((8+l)*SHAPE[n-s.start]/2):0;
 return Math.max(16,Math.min(84,centre(l,n)+off));
}
export const inside=(p,l,n,list=[])=>Math.abs(p-target(l,n,list))<=halfWidth(l);
// Line tension 0-100: holding raises it (faster in a surge), letting go lowers it. 100 snaps the line.
// Holding strains the line by 4 + half the tier per step (+3 in a surge); letting go eases it.
export const tense=(v,held,l,surge)=>Math.max(0,Math.min(100,v+(held?4+(l>>1)+(surge?3:0):-(9+l))));
export const SNAP=100;
// Each surge adds 0.5 s to the fight (50 steps = 5 s, 80 for Legendary and above).
export const ticks=(l,list)=>base(l)+5*list.length;
export const need=l=>l<4?26+Math.round(1.5*l):46+2*(l-4);
export const base=l=>l<4?50:80;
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
