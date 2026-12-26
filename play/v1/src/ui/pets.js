import {PETS,EGGS,PET_RARITY_ODDS,SHINY,petSellPrice,firstEggFree,eggName} from '../config/gameConfig.js';
import * as finders from './finders.js';
import {fmtPct} from './format.js';
import {sfx} from '../audio/sfx.js';
import {CINEMATIC} from '../roll/SpecialReveal.js';
import {t,lang} from '../i18n.js';
const L=(ms,en)=>lang==='en'?en:ms;
import {haptics} from '../haptics.js';
import {HATCH_COOLDOWN_MS} from '../guest.js';
const base='./v1/assets/pets/';
const amount=n=>n.toLocaleString('en-US');
const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ability=({type,value})=>({growth:'Growth time −',coin:'Coins +',mutationLuck:'Mutation luck +',fruitLuck:'Fruit luck +'})[type]+value+'%';
// Exclusive pets (Jeti, cave) have no album page.
const albumCount=st=>st.petsFound.filter(f=>EGGS[PETS.find(p=>p.id===f.id)?.egg]).length;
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
// My pets, tidy: copies of the same pet (same kind, same Shiny, no name) share one tile with ×N,
// the equipped pet and named pets keep their own tile. Highest rarity first, filter by rarity.
const ORDER=['secret','mythic','legendary','epic','rare','uncommon','common'];
let mineFilter='all';
// Multi-select selling: a chosen tile sells every copy in it (never the equipped pet).
let multi=false;const picks=new Set();
const keyOf=(st,p,i)=>i===st.equipped?'eq':p.nick?'n'+i:p.id+'|'+!!p.shiny;
function pickedPets(st){
 const out=[];
 st.pals.forEach((p,i)=>{const k=keyOf(st,p,i);if(k!=='eq'&&picks.has(k))out.push({i,p})});
 return out;
}
function stacks(st){
 const map=new Map();
 st.pals.forEach((p,i)=>{
  const key=keyOf(st,p,i);
  const s=map.get(key)||{key,p,i,n:0,eq:i===st.equipped};
  s.n++;map.set(key,s);
 });
 return [...map.values()].sort((a,b)=>b.eq-a.eq||ORDER.indexOf(a.p.rarity)-ORDER.indexOf(b.p.rarity)||!!b.p.shiny-!!a.p.shiny||a.p.name.localeCompare(b.p.name));
}
function myPets(st){
 const all=stacks(st);
 if(mineFilter!=='all'&&!all.some(s=>s.p.rarity===mineFilter))mineFilter='all';
 const count=r=>st.pals.filter(p=>p.rarity===r).length;
 const chips=`<div class="petFilter"><button data-pf="all" aria-pressed="${mineFilter==='all'}">${t('All')} ${st.pals.length}</button>${ORDER.filter(count).map(r=>`<button data-pf="${r}" data-tier-pet="${r}" aria-pressed="${mineFilter===r}">${r} ${count(r)}</button>`).join('')}</div>`;
 const list=all.filter(s=>mineFilter==='all'||s.p.rarity===mineFilter);
 for(const k of [...picks])if(!all.some(s=>s.key===k&&!s.eq))picks.delete(k);
 const chosen=pickedPets(st),gain=chosen.reduce((n,x)=>n+petSellPrice(x.p),0);
 const tog=`<button class="multiTog" data-multi aria-pressed="${multi}"><svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><rect x="2" y="2" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 10l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${L('Pilih','Select')}</span></button>`;
 const bar=multi?`<div class="petMultiBar"><p class="multiSum"><b>${chosen.length} ${L('pet dipilih','pets chosen')}</b> · <b class="gain">+${amount(gain)} ${L('coin','coins')}</b></p>
 <div class="btnrow"><button class="pbtn alt" data-pmall>${L('Pilih semua','Select all')}</button><button class="pbtn alt" data-pmnone ${chosen.length?'':'disabled'}>${L('Kosongkan','Clear')}</button><button class="pbtn gold" id="pmSell" ${chosen.length?'':'disabled'}>${L('Jual pilihan','Sell chosen')}</button></div>
 <p class="note">${L('Tekan pet untuk memilih. Tile ×N menjual semua salinan. Pet yang dipakai tidak boleh dijual.','Tap pets to choose them. A ×N tile sells every copy. The equipped pet cannot be sold.')}</p></div>`:'';
 return `<div class="petFilterRow">${chips}${tog}</div><div class="petStacks${multi?' multi':''}">${list.map(s=>`<button class="petStack${s.eq?' on':''}${multi&&picks.has(s.key)?' picked':''}" data-key="${esc(s.key)}" ${multi&&s.eq?'disabled':''} data-index="${s.i}" data-tier-pet="${s.p.rarity}">${petArt(s.p)}${finders.badgeFor('pet:'+s.p.id)}${s.n>1?`<i class="petN">×${s.n}</i>`:''}${s.eq?`<i class="petEq">${t('Equipped')}</i>`:''}<b>${s.p.nick?esc(s.p.nick):s.p.name}</b><small>${s.p.shiny?'✦ Shiny':s.p.rarity}</small></button>`).join('')}</div>`+bar;
}
/** Sells any number of seeds or pets, 200 at a time (the most one request may carry). */
export async function sellAll(g,{seeds=[],pets=[]},step){
 const all=[...seeds.map(x=>['seeds',x]),...pets.map(x=>['pets',x])];let gain=0,count=0;
 for(let i=0;i<all.length;i+=200){
  const part=all.slice(i,i+200),pick=k=>part.filter(x=>x[0]===k).map(x=>x[1]);
  if(i)step?.(count);
  const r=await g.act('sellMany',{seeds:pick('seeds'),pets:pick('pets')});
  if(!r)break;
  gain+=r.gain;count+=r.count;
 }
 return count?{gain,count}:null;
}
export function nursery(h,tab='nature',scroll=0){
 const g=h.game,st=g.state,own=tab==='mine',egg=EGGS[tab];
 h.petTab=tab;  // Back returns to this tab
 if(tab==='album')return album(h,scroll);
 const pets=own?st.pals:PETS.filter(p=>p.egg===tab);
 const found=new Set(st.petsFound.map(p=>p.id)),eggPets=PETS.filter(p=>EGGS[p.egg]&&found.has(p.id)).length;
 const tabs=Object.keys(EGGS).map(k=>`<button data-egg="${k}" aria-pressed="${tab===k}">${eggImg(k)}${EGGS[k].name}</button>`).join('');
 const owned=own?myPets(st):'';
 h.openSheet(`<h2>Pet Nursery</h2><p class="lead">${amount(st.coins)} coins · ${eggPets} / 14 discovered</p>
 ${st.pet?`<div class="activePet">✦ ${st.pet.name} · ${ability(st.pet.ability)}</div>`:''}
 <div class="nestTabs">${tabs}<button data-egg="mine" aria-pressed="${own}">My pets (${st.pals.length})</button></div>
 <button class="albumLink" data-egg="album">${t('Pet album')} · ${albumCount(st)} / 28 ›</button>
 ${own?owned||'<p class="lead">Hatch your first companion from either egg. Your first pet equips automatically.</p>':`
 <div class="nestInfo"><span>${t(eggPets+' / 14 discovered')}</span><span>✦ Shiny ${SHINY.shiny}%</span></div>
 <div class="petGrid">${pets.map(p=>card(p,found.has(p.id))).join('')}</div>
 <div class="hatchBar"><button class="pbtn" data-hatch>${firstEggFree(st)?t('Hatch '+egg.name+' · FREE'):`Hatch ${egg.name} · ${amount(egg.price)} coins`}</button>${firstEggFree(st)?'':`<div class="hatchMany">${[5,10].map(n=>`<button class="pbtn alt" data-hatchn="${n}">×${n} · ${amount(egg.price*n)}</button>`).join('')}</div>`}</div>`}
 `,el=>{
 el.scrollTop=scroll;
 el.querySelectorAll('[data-egg]').forEach(b=>b.onclick=()=>nursery(h,b.dataset.egg));
 el.querySelectorAll('[data-pet]').forEach(b=>b.onclick=()=>detail(h,PETS.find(p=>p.id===b.dataset.pet),tab,el.scrollTop));
 el.querySelectorAll('[data-mystery]').forEach(b=>b.onclick=()=>{sfx.ui('tap');mystery(h,PETS.find(p=>p.id===b.dataset.mystery),tab,el.scrollTop)});
 el.querySelectorAll('[data-index]').forEach(b=>b.onclick=()=>{
  if(multi&&own){const k=b.dataset.key;picks.has(k)?picks.delete(k):picks.add(k);sfx.ui('tap');return nursery(h,'mine',el.scrollTop)}
  detail(h,st.pals[+b.dataset.index],tab,el.scrollTop,+b.dataset.index)});
 const mt=el.querySelector('[data-multi]');
 if(mt)mt.onclick=()=>{multi=!multi;picks.clear();sfx.ui('tap');nursery(h,'mine',el.scrollTop)};
 const pa=el.querySelector('[data-pmall]');
 if(pa)pa.onclick=()=>{stacks(st).filter(s=>!s.eq&&(mineFilter==='all'||s.p.rarity===mineFilter)).forEach(s=>picks.add(s.key));sfx.ui('tap');nursery(h,'mine',el.scrollTop)};
 const pn=el.querySelector('[data-pmnone]');
 if(pn)pn.onclick=()=>{picks.clear();sfx.ui('tap');nursery(h,'mine',el.scrollTop)};
 const ps=el.querySelector('#pmSell');
 if(ps){
  // Two taps: the first shows the total for 3 s, the second sells.
  let armed=0;
  ps.onclick=async()=>{
   const chosen=pickedPets(st),gain=chosen.reduce((n,x)=>n+petSellPrice(x.p),0);
   if(!chosen.length)return;
   if(Date.now()>armed){armed=Date.now()+3000;ps.classList.add('armed');ps.textContent=L('Tekan lagi · jual ','Tap again · sell ')+chosen.length+' · +'+amount(gain);sfx.ui('tap');
    setTimeout(()=>{if(ps.isConnected&&Date.now()>armed){ps.classList.remove('armed');ps.textContent=L('Jual pilihan','Sell chosen')}},3100);return}
   armed=0;ps.disabled=true;
   const r=await sellAll(g,{pets:chosen.sort((a,b)=>b.i-a.i).map(x=>({pet:x.i,petId:x.p.id}))},n=>{if(ps.isConnected)ps.textContent=L('Menjual… ','Selling… ')+n+' / '+chosen.length});
   if(!r){if(ps.isConnected)ps.disabled=false;return}
   picks.clear();sfx.collect?.();haptics.buzz([20,40,30]);
   h.toast(L('Dijual ','Sold ')+r.count+L(' pet · +',' pets · +')+amount(r.gain)+L(' coin',' coins'));
   nursery(h,'mine');
  };
 }
 el.querySelectorAll('[data-pf]').forEach(b=>b.onclick=()=>{sfx.ui('tap');mineFilter=b.dataset.pf;nursery(h,'mine',0)});
 const hatch=el.querySelector('[data-hatch]');
 if(hatch){hatch.onclick=()=>hatchEgg(h,tab,hatch,el.scrollTop);holdHatch(hatch)}
 el.querySelectorAll('[data-hatchn]').forEach(b=>{b.onclick=()=>hatchMany(h,tab,b,+b.dataset.hatchn,el.scrollTop);holdHatch(b)});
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
const rank=r=>ORDER.length-ORDER.indexOf(r);
// Five or ten eggs in one go. The rare ones get their cinematic first (tap to close), then every pet is shown.
async function hatchMany(h,tab,btn,n,scroll){
 const g=h.game,egg=EGGS[tab],cost=egg.price*n;
 if(h.hatching)return;
 if(g.state.coins<cost)return sfx.error(),h.toast('Need '+amount(cost-g.state.coins)+' more coins');
 if(Date.now()<hatchReadyAt)return holdHatch(btn);
 const known=new Set(g.state.petsFound.map(p=>p.id));
 h.hatching=true;const all=[...document.querySelectorAll('.hatchBar button')];all.forEach(b=>b.disabled=true);
 try{
  const r=await g.act('hatchMany',{egg:tab,n});
  if(!r)return;
  hatchReadyAt=Date.now()+HATCH_COOLDOWN_MS;
  const pets=r.state.pals.slice(-n),best=[...pets].sort((a,b)=>rank(b.rarity)-rank(a.rarity)||!!b.shiny-!!a.shiny);
  g.checkAchievements?.();
  const show=best.filter(p=>CINEMATIC.has(p.rarity));
  for(const p of g.roll?.present?show:[]){
   const fdr=g.online&&(p.rarity==='mythic'||p.rarity==='secret')?import('./finders.js').then(f=>f.fresh(f.key('pet',p.id))).catch(()=>0):null;
   g.roll.present({pet:p.id,name:p.name,rarity:p.rarity,shiny:!!p.shiny,egg:eggName(p.egg),fdr},t('New companion'));
   await new Promise(ok=>{const iv=setInterval(()=>{if(!g.roll.endReveal&&!document.hidden){clearInterval(iv);ok()}},120)});
  }
  if(!show.length)sfx.hatch(best.some(p=>p.shiny),matchMedia('(prefers-reduced-motion: reduce)').matches);
  if(!h.sheetOpen||!btn.isConnected)return h.toast(L(`${n} telur menetas! Lihat di Pet saya.`,`${n} eggs hatched! See My pets.`));
  const back=n,cost2=amount(cost);
  h.openSheet(`<h2>${L(n+' telur menetas!',n+' eggs hatched!')}</h2><div class="petStacks manyGot">${best.map((p,i)=>`<div class="petStack" data-tier-pet="${p.rarity}" style="--d:${i}">${petArt(p)}<b>${p.name}</b><small>${p.shiny?'Shiny ':''}${p.rarity}</small>${known.has(p.id)?'':`<i class="petNew">${L('Baharu','New')}</i>`}</div>`).join('')}</div>
  <div class="hatchBar"><button class="pbtn" data-again>${L('Tetas lagi','Hatch again')} ×${back} · ${cost2}</button><div class="btnrow"><button class="pbtn alt" data-mine>${L('Pet saya','My pets')}</button><button class="pbtn alt" data-back>${L('Kembali','Back')}</button></div></div>`,el=>{
   const a=el.querySelector('[data-again]');a.onclick=()=>hatchMany(h,tab,a,n,scroll);holdHatch(a);
   el.querySelector('[data-mine]').onclick=()=>nursery(h,'mine');
   el.querySelector('[data-back]').onclick=()=>nursery(h,tab,scroll);
  },'pet-preview');
 }finally{h.hatching=false;all.forEach(b=>{if(b.isConnected){b.disabled=false;holdHatch(b)}})}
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
 <p class="lead">${t(albumCount(st)+' / 28 found')} · ${t('Sold pets stay in your album.')}</p>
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
 <small>${p.rarity}${EGGS[p.egg]?' · '+fmtPct(PET_RARITY_ODDS[p.rarity]):''}</small>
 ${petArt(p)}${born?eggImg(p.egg):''}
 <b>${born||p.nick?p.name:eggName(p.egg)}${p.shiny?' · ✦ Shiny':''}</b>${finders.badgeFor('pet:'+p.id)}</div>
 ${finders.RANKED(p.rarity)&&g.online?`<p class="fdrLine">${finders.line('pet:'+p.id,!preview||!!finders.mine('pet:'+p.id))}</p>`:''}
 ${preview||p.nick?'':(n=>n>1?`<p class="petCopies">${t('You own')} ×${n}</p>`:'')(g.state.pals.filter(x=>x.id===p.id&&!!x.shiny===!!p.shiny&&!x.nick).length)}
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
