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
export const halfWidth=l=>16-1.5*l;
export const centre=(l,n)=>50+Math.round((4+2*l)*Math.sin(n*(.09+.018*l)));
export const step=(p,held,l)=>Math.max(0,Math.min(100,p+(held?1:-1)*(3+.5*l)));
export const inside=(p,l,n)=>Math.abs(p-centre(l,n))<=halfWidth(l);
export const need=l=>26+Math.round(1.5*l);
