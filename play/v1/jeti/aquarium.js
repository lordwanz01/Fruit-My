// Garden aquarium: up to 3 caught Jeti items swim in a glass tank (cosmetic).
// The same tank is drawn on the garden tile, in its sheet and on garden visits.
import {names,tiers,colors,tier,kg,isFish,artSrc} from './catalog.js';

const safe=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');

/** items: [{id,best}] in display order. size: 'mini' | 'big'. */
export function tank(items,size='big'){
 const fish=(items||[]).slice(0,3).map((it,k)=>
   '<span class="fmFish" style="--d:'+(8.5+k*2.7)+'s;--delay:-'+(k*3.1)+'s;--y:'+(18+k*24)+'%;--tone:'+colors[tier(it.id)]+'">'+
   '<img alt="" src="'+artSrc(it.id)+'"></span>').join('');
 const bubbles=Array.from({length:size==='mini'?3:7},(_,i)=>'<i style="--x:'+(12+i*13)+'%;--b:'+(2.6+(i%3)*1.1)+'s;--bd:-'+(i*.7)+'s"></i>').join('');
 return '<div class="fmTank '+size+'"><div class="fmWater"></div><div class="fmWeed l"></div><div class="fmWeed r"></div>'+
   '<div class="fmBubbles">'+bubbles+'</div>'+fish+'<div class="fmSand"></div><div class="fmGlass"></div></div>';
}

/** Names and weights under a big tank. */
export function tankList(items){
 if(!items?.length)return '';
 return '<div class="fmTankList">'+items.map(it=>'<span style="--tone:'+colors[tier(it.id)]+'"><b>'+safe(names[it.id])+'</b><small>'+
   tiers[tier(it.id)]+(isFish(it.id)&&it.best?' · '+kg(it.best):'')+'</small></span>').join('')+'</div>';
}
