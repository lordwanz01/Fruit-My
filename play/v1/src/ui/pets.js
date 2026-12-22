import {PETS,EGGS,PET_RARITY_ODDS,SHINY,petSellPrice,firstEggFree,eggName} from '../config/gameConfig.js';
import * as finders from './finders.js';
import {fmtPct} from './format.js';
import {sfx} from '../audio/sfx.js';
import {CINEMATIC} from '../roll/SpecialReveal.js';
import {t} from '../i18n.js';
import {haptics} from '../haptics.js';
import {HATCH_COOLDOWN_MS} from '../guest.js';
const base='./v1/assets/pets/';
const amount=n=>n.toLocaleString('en-US');
const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ability=({type,value})=>({growth:'Growth time −',coin:'Coins +',mutationLuck:'Mutation luck +',fruitLuck:'Fruit luck +'})[type]+value+'%';
export const petArt=p=>`<span class="petArt" data-tier-pet="${p.rarity}" data-shiny="${!!p.shiny}"><i aria-hidden="true"></i><img alt="" src="${PETS.find(d=>d.id===p.id)?.art||base+p.id+'.webp'}"></span>`;
const scope={coin:'Mature fruit income. Fractional coins carry over.',growth:'Speeds up remaining growth while equipped.',mutationLuck:'Boosts Diamond, Toxic, Galaxy and Void on seed rolls.',fruitLuck:'Boosts Epic through Secret on seed rolls.'};
const eggImg=k=>`<img alt="" src="${base+k}.webp">`;
// A pet never hatched stays a mystery: a glowing silhouette, "???", its rarity and odds.
function card(p,i){
 if(!i)return `<button class="petTile dexMystery" data-mystery="${p.id}" data-tier-pet="${p.rarity}">
 <small>${p.rarity}</small><b>???</b><span class="dexSil">${petArt(p)}<i>?</i></span><em>${fmtPct(PET_RARITY_ODDS[p.rarity])}</em></button>`;
 return `<button class="petTile" data-pet="${p.id}" data-tier-pet="${p.rarity}">
 <small>${p.rarity}</small><b>${p.name}</b>${petArt(p)}<em>${fmtPct(PET_RARITY_ODDS[p.rarity])}</em>
 <span class="found">✓</span>${finders.badgeFor('pet:'+p.id)}</button>`;
}
function mystery(h,p,tab,scroll){
 h.openSheet(`<h2>???</h2>
 <div class="petFocus dexSpecimen" data-tier-pet="${p.rarity}"><small>${p.rarity} · ${fmtPct(PET_RARITY_ODDS[p.rarity])}</small><span class="dexRays"></span><span class="dexSil">${petArt(p)}</span><i class="dexBig">?</i><b>${eggName(p.egg)}</b></div>
 <p class="dexHint">${t('A mystery '+p.rarity[0].toUpperCase()+p.rarity.slice(1)+' pet hides in the '+eggName(p.egg)+'.')} ${t('Its ability is revealed when it hatches.')}</p>
 ${finders.RANKED(p.rarity)&&h.game.online?`<p class="fdrLine">${finders.line('pet:'+p.id,false)}</p>`:''}
 <div class="btnrow"><button class="pbtn alt" data-back>Back</button></div>`,el=>{
  el.querySelector('[data-back]').onclick=()=>nursery(h,tab,scroll);
 },'pet-preview');
}
export function nursery(h,tab='nature',scroll=0){
 const g=h.game,st=g.state,own=tab==='mine',egg=EGGS[tab];
 if(tab==='album')return album(h,scroll);
 const pets=own?st.pals:PETS.filter(p=>p.egg===tab);
 const found=new Set(st.petsFound.map(p=>p.id));
 const tabs=Object.keys(EGGS).map(k=>`<button data-egg="${k}" aria-pressed="${tab===k}">${eggImg(k)}${EGGS[k].name}</button>`).join('');
 const owned=own?st.pals.map((p,i)=>`<button class="petOwned" data-index="${i}" data-tier-pet="${p.rarity}">${petArt(p)}${finders.badgeFor('pet:'+p.id)}<span>${p.nick?esc(p.nick)+' <em>'+p.name+'</em>':p.name}<small>${p.shiny?'✦ Shiny · ':''}${p.rarity}</small></span><strong>${i===st.equipped?'Equipped':'View'}</strong></button>`).join(''):'';
 h.openSheet(`<h2>Pet Nursery</h2><p class="lead">${amount(st.coins)} coins · ${found.size} / 14 discovered</p>
 ${st.pet?`<div class="activePet">✦ ${st.pet.name} · ${ability(st.pet.ability)}</div>`:''}
 <div class="nestTabs">${tabs}<button data-egg="mine" aria-pressed="${own}">My pets (${st.pals.length})</button></div>
 <button class="albumLink" data-egg="album">${t('Pet album')} · ${st.petsFound.length} / 28 ›</button>
 ${own?owned||'<p class="lead">Hatch your first companion from either egg. Your first pet equips automatically.</p>':`
 <div class="nestInfo"><span>${t(found.size+' / 14 discovered')}</span><span>✦ Shiny ${SHINY.shiny}%</span></div>
 <div class="petGrid">${pets.map(p=>card(p,found.has(p.id))).join('')}</div>
 <div class="hatchBar"><button class="pbtn" data-hatch>${firstEggFree(st)?t('Hatch '+egg.name+' · FREE'):`Hatch ${egg.name} · ${amount(egg.price)} coins`}</button></div>`}
 `,el=>{
 el.scrollTop=scroll;
 el.querySelectorAll('[data-egg]').forEach(b=>b.onclick=()=>nursery(h,b.dataset.egg));
 el.querySelectorAll('[data-pet]').forEach(b=>b.onclick=()=>detail(h,PETS.find(p=>p.id===b.dataset.pet),tab,el.scrollTop));
 el.querySelectorAll('[data-mystery]').forEach(b=>b.onclick=()=>{sfx.ui('tap');mystery(h,PETS.find(p=>p.id===b.dataset.mystery),tab,el.scrollTop)});
 el.querySelectorAll('[data-index]').forEach(b=>b.onclick=()=>detail(h,st.pals[+b.dataset.index],tab,el.scrollTop,+b.dataset.index));
 const hatch=el.querySelector('[data-hatch]');
 if(hatch){hatch.onclick=()=>hatchEgg(h,tab,hatch,el.scrollTop);holdHatch(hatch)}
 },'pets');
}
// Eggs can be hatched once every 3 s (the server refuses faster hatches);
// the buttons count down so nobody taps into a refusal.
let hatchReadyAt=0;
function holdHatch(btn){
 if(!btn)return;
 const label=btn.dataset.label||(btn.dataset.label=btn.textContent);
 const tick=()=>{
  if(!btn.isConnected)return;
  const left=Math.ceil((hatchReadyAt-Date.now())/1000);
  if(left>0){btn.disabled=true;btn.textContent=t('Wait '+left+'s');setTimeout(tick,250)}
  else{btn.disabled=false;btn.textContent=t(label)}
 };
 tick();
}
// Buys one egg on the server, then shows the new pet. Legendary, Mythic and
// Secret pets get the same cinematic and sound as fruit rolls (tap to close).
async function hatchEgg(h,tab,btn,scroll){
 const g=h.game,egg=EGGS[tab];
 if(h.hatching)return;
 if(!firstEggFree(g.state)&&g.state.coins<egg.price)return sfx.error(),h.toast('Need '+amount(egg.price-g.state.coins)+' more coins');
 if(Date.now()<hatchReadyAt)return holdHatch(btn);
 h.hatching=true;btn.disabled=true;
 try{
  const result=await g.act('hatch',{egg:tab});
  if(!result)return;
  hatchReadyAt=Date.now()+HATCH_COOLDOWN_MS;
  const index=result.state.pals.length-1,pet=result.state.pals[index];
  const cine=CINEMATIC.has(pet.rarity)&&g.roll?.present;
  const fdr=g.online&&(pet.rarity==='mythic'||pet.rarity==='secret')?import('./finders.js').then(f=>f.fresh(f.key('pet',pet.id))).catch(()=>0):null;
  if(cine)g.roll.present({pet:pet.id,name:pet.name,rarity:pet.rarity,shiny:!!pet.shiny,egg:eggName(pet.egg),fdr},t('New companion'));
  else sfx.hatch(pet.shiny,matchMedia('(prefers-reduced-motion: reduce)').matches);
  if(!h.sheetOpen||!btn.isConnected)return h.toast('Hatched '+result.hatched+'!');
  g.checkAchievements?.();
  detail(h,pet,tab,scroll,index,true);
 }finally{h.hatching=false;btn.disabled=false;holdHatch(btn)}
}
// Pet album: 7 pets per egg, normal and Shiny (28 slots). Pets never hatched show
// as dark silhouettes. The record is kept by the server; selling keeps the slot.
function album(h,scroll=0){
 const g=h.game,st=g.state,has=(id,shiny)=>st.petsFound.some(f=>f.id===id&&!!f.shiny===shiny);
 const slot=(p,shiny)=>{
  const on=has(p.id,shiny);
  return `<button class="albumSlot" data-on="${on}" data-tier-pet="${p.rarity}" ${on?`data-album="${p.id}" data-shiny="${shiny}"`:'disabled'}>
  ${petArt({...p,shiny})}<b>${on?p.name:'???'}</b><small>${shiny?'✦ Shiny':p.rarity}</small></button>`;
 };
 const egg=k=>{
  const list=PETS.filter(p=>p.egg===k),n=list.filter(p=>has(p.id,false)).length,sh=list.filter(p=>has(p.id,true)).length;
  return `<section class="albumEgg${n===7?' done':''}"><h3>${eggImg(k)}<span>${EGGS[k].name}</span><em>${n} / 7${n===7?' ✓':''}</em></h3>
  <div class="albumGrid">${list.map(p=>slot(p,false)).join('')}</div>
  <h4>✦ Shiny <em>${sh} / 7</em></h4>
  <div class="albumGrid shiny">${list.map(p=>slot(p,true)).join('')}</div></section>`;
 };
 h.openSheet(`<h2>${t('Pet album')}</h2>
 <p class="lead">${t(st.petsFound.length+' / 28 found')} · ${t('Sold pets stay in your album.')}</p>
 <div class="btnrow"><button class="pbtn alt" data-back>Back</button></div>
 ${Object.keys(EGGS).map(egg).join('')}
 <p class="note">${t('Complete an egg to unlock its album title in Achievements.')}</p>`,el=>{
  el.scrollTop=scroll;
  el.querySelector('[data-back]').onclick=()=>nursery(h,'nature');
  el.querySelectorAll('[data-album]').forEach(b=>b.onclick=()=>{
   const p={...PETS.find(x=>x.id===b.dataset.album),shiny:b.dataset.shiny==='true'};
   detail(h,p,'album',el.scrollTop);
  });
 },'pets');
}
function detail(h,p,tab,scroll,index=-1,born=false){
 const g=h.game,preview=index<0,active=!preview&&g.state.equipped===index;
 h.openSheet(`<h2>${born?'New companion':p.nick?esc(p.nick):p.name}</h2>
 <div class="petFocus ${born?'newborn':''}" data-tier-pet="${p.rarity}">
 <small>${p.rarity} · ${fmtPct(PET_RARITY_ODDS[p.rarity])}</small>
 ${petArt(p)}${born?eggImg(p.egg):''}
 <b>${born||p.nick?p.name:eggName(p.egg)}${p.shiny?' · ✦ Shiny':''}</b>${finders.badgeFor('pet:'+p.id)}</div>
 ${finders.RANKED(p.rarity)&&g.online?`<p class="fdrLine">${finders.line('pet:'+p.id,!preview||!!finders.mine('pet:'+p.id))}</p>`:''}
 ${preview?'':`<form class="petNick" data-nickform><input id="petNick" maxlength="16" autocomplete="off" enterkeyhint="done" placeholder="${t('Name your pet')}" value="${esc(p.nick||'')}"><button class="pbtn alt" data-nick>${t('Save name')}</button></form>`}
 <p class="lead">${active?'Active':'When equipped'} · ${ability(p.ability)}<br>${scope[p.ability.type]}<br>Shiny · ${SHINY.shiny}% per hatch, same as Secret. White aura only.</p>
 <div class="btnrow"><button class="pbtn alt" data-back>Back</button>
 ${preview?'<button class="pbtn" aria-pressed="false" data-glow>Try Shiny</button>':`<button class="pbtn" data-equip>${active?'Call pet':'Equip'}</button>`}</div>
 ${CINEMATIC.has(p.rarity)&&g.roll?.present?'<div class="btnrow"><button class="pbtn alt" data-watch>▶ <span>Watch animation</span></button></div>':''}
 ${preview||born?'':`<div class="btnrow"><button class="pbtn alt petSell" data-sell ${active?'disabled':''}>Sell · ${amount(petSellPrice(p))} coins</button></div>
 <p class="note">${active?'Equip another pet before selling this one.':'Sold pets are gone for good. Shiny pets sell for the same price.'}</p>`}
 ${born&&EGGS[p.egg]?`<div class="btnrow"><button class="pbtn gold" data-again>Hatch again · ${eggName(p.egg)} · ${amount(EGGS[p.egg].price)} coins</button></div><p class="lead hatchCoins">${amount(g.state.coins)} coins</p>`:''}`,el=>{
 el.scrollTop=0;
 el.querySelector('[data-back]').onclick=()=>nursery(h,tab,scroll);
 const watch=el.querySelector('[data-watch]');
 if(watch)watch.onclick=()=>g.roll.present({pet:p.id,name:p.name,rarity:p.rarity,shiny:!!p.shiny,egg:eggName(p.egg)},t('Preview'));
 const again=el.querySelector('[data-again]');
 if(again){again.onclick=()=>hatchEgg(h,p.egg,again,scroll);holdHatch(again)}
 const nick=el.querySelector('[data-nickform]');
 if(nick)nick.onsubmit=async e=>{
  e.preventDefault();const input=nick.querySelector('input'),btn=nick.querySelector('button');
  btn.disabled=true;
  try{
   const r=await g.renamePet(index,input.value);if(!r)return;
   p.nick=r.nick||null;input.value=p.nick||'';input.blur();sfx.ui('saved');haptics.buzz(15);
   h.toast(p.nick?t('Name saved')+' · '+p.nick:t('Name removed'));
   if(g.state.equipped===index)g.showPal?.(g.state.pals[index]);
   if(!born){const title=el.closest('.sheet,#sheet')?.querySelector('h2')||el.querySelector('h2');if(title)title.textContent=p.nick||p.name}
  }finally{btn.disabled=false}
 };
 const sell=el.querySelector('[data-sell]');
 if(sell&&!active){
  // Two taps: the first arms the button for 3 s, the second sells.
  let armed=0;
  sell.onclick=async()=>{
   if(Date.now()>armed){armed=Date.now()+3000;sell.classList.add('armed');sell.textContent=t('Tap again to sell · '+amount(petSellPrice(p))+' coins');sfx.ui('tap');
    setTimeout(()=>{if(sell.isConnected&&Date.now()>armed){sell.classList.remove('armed');sell.textContent=t('Sell · '+amount(petSellPrice(p))+' coins')}},3100);return}
   armed=0;sell.disabled=true;
   try{
    const r=await g.act('sell',{pet:index,petId:p.id});
    if(!r)return;
    sfx.collect?.();haptics.buzz([20,40,30]);h.toast(t('Sold '+p.name+' · +'+amount(r.gain)+' coins'));
    nursery(h,'mine');
   }finally{if(sell.isConnected)sell.disabled=false}
  };
 }
 if(preview){
  const b=el.querySelector('[data-glow]'),art=el.querySelector('.petArt');
  b.onclick=()=>{const on=art.dataset.shiny!=='true';art.dataset.shiny=String(on);b.setAttribute('aria-pressed',String(on));b.textContent=on?'Show original':'Try Shiny'};
 }else{
  const b=el.querySelector('[data-equip]');
  b.onclick=async()=>{
   if(active){sfx.ui('pet');h.closeSheet();g.character.emote('wave');if(!g.flat)g.pet?.come();return}
   b.disabled=true;
   try{if(await g.act('equip',{index})){sfx.ui('equip');if(b.isConnected)h.closeSheet();h.toast(p.name+' equipped')}}finally{b.disabled=false}
  };
 }
 },'pet-preview');
}
