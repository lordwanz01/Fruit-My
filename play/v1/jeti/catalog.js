// IDs are permanent save keys. Pixel bounds are inside the two original collection illustrations.
export const names = [
 'Puyu','Keli','Lampam','Sepat','Seluang','Belanak','Kerisi','Gelama',
 'Haruan','Baung','Patin','Siakap','Toman','Tenggiri','Sebarau','Kerapu',
 'Kelisa Emas','Kelah Diraja','Belida Bulan','Jelawat Suria',
 'Tapah Petir','Empurau Naga','Kelisa Eclipse','Pari Gerhana',
 'Ocean Pearl Fruit','Golden Turtle','Poseidon Fruit','Thunder Shark','Abyss Fruit','Eclipse Leviathan'
];
export const tiers=['Common','Uncommon','Rare','Epic','Legendary','Mythic','Secret'];
export const colors=['#d4f3ff','#77ff9b','#63baff','#d49aff','#ffd157','#ff4552','#fff'];
export const tier=i=>i<20?i>>2:i<24?5+((i-20)>>1):4+((i-24)>>1);
export const kg=w=>(w/100).toFixed(2)+' kg';
export function art(i){
 const prize=i>=24, r=prize?(i-24)>>1:i>>2;
 const [y,h]=prize?[[299,254],[670,268],[1069,303]][r]:
 [[218,110],[426,102],[621,102],[821,102],[1021,101],[1225,165]][r];
 const x=prize?[96,521][i%2]:[32,277,521,762][i%4], w=prize?406:226;
 return '<span class="ja"><i style="aspect-ratio:'+w+'/'+h+';background-image:url(./v1/jeti/'+(prize?'prizes':'fish')+'.webp);background-size:'+102400/w+'% auto;background-position:'+100*x/(1024-w)+'% '+100*y/(1536-h)+'%"></i></span>';
}
// Every 100 ms, holding reels in, releasing gives line. Server replays the same samples.
export function step(position, held, difficulty){
 return Math.max(0,Math.min(100,position+(held?1:-1)*(4+difficulty)));
}
