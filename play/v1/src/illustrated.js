import './lowfx.js';
import {audio,sfx} from './audio/sfx.js';
import {rollArt} from './roll/artCache.js';
import {auraLayer,setAura} from './ui/aura.js';
import {companions} from './companions.js';
import {dress,onDressed} from './outfit.js';
import {CATALOG} from '../../fruitmy/src/fruits/catalog.js';
import {fruitArt,fruitInfo} from './fruitInfo.js';
import {RARITIES} from '../../fruitmy/src/core/rarity.js';
import {icon,useIconFactory} from './ui/icons.js';
import {Hud} from './ui/hud.js';
import {RollPanel} from './roll/RollPanel.js';
import {DEFAULT_SCENARIO,TEST_CHAT} from './dev/testData.js';
import {t as tr} from './i18n.js';
import {haptics} from './haptics.js';
import {gardenView} from './ui/gardenView.js';
import {readPrefs,writePrefs} from './preferences.js';
import {growArt,growStage,ripeSparks,startAmbience} from './ui/ambience.js';
const art='./v1/assets/art/', fruit=fruitArt;
const $=id=>document.getElementById(id);
// Time left on a growing plot: 45s, 12m 05s, 4h 48m.
const left=sec=>{sec=Math.ceil(sec);return sec<60?sec+'s':sec<3600?Math.floor(sec/60)+'m '+String(sec%60).padStart(2,'0')+'s':Math.floor(sec/3600)+'h '+String(Math.floor(sec%3600/60)).padStart(2,'0')+'m'};
const colours={normal:'#31fff6',gold:'#ffcb00',galaxy:'#9296ff',rainbow:'#ff70ee',toxic:'#81ff27',diamond:'#aaddff',void:'#ad59ff'};
const aura={pisang:'#ffbe00',anggur:'#b64fff',rambutan:'#ff4884',tembikai:'#72f424',nanas:'#18bcff',betik:'#ff9b1f',manggis:'#cd56ff','belimbing-merah':'#fffcfa',durian:'#ffd329'};
export function illustrated(g){
 g.flat=true;
 document.body.classList.add('flat');
 const garden=document.createElement('main');garden.className='terrace';garden.setAttribute('aria-label','Your garden');
 $('garden').replaceWith(garden);
 garden.innerHTML='<button id="farmer" aria-label="Farmer"></button><button id="pal" aria-label="Companion"></button>';
 document.querySelectorAll('[data-ic]').forEach(el=>el.innerHTML=icon(el.dataset.ic==='income'?'coin':el.dataset.ic));
 g.icons={url:()=>null,fruit,portrait:()=>dress(art+'hero'+Number(g.state.character.gender==='female')+'.webp',g.state.character.colors?.main)};
 // A tinted outfit picture finished: show it on the farmer and the avatar.
 onDressed(src=>{if(src.includes('/art/hero')&&g.drawFarmer&&g.state){g.drawFarmer();g.hud?.setAvatar(g.icons.portrait())}});
 useIconFactory(g.icons);
 const prepare=rollArt(CATALOG.map(f=>fruit(f.id)));
 const pop=el=>el.animate([{transform:'translateY(0)'},{transform:'translateY(-22%) rotate(-8deg)'},{transform:'translateY(0)'}],{duration:550});
 companions(g);
 g.flatLoad=()=>{
   g.drawFarmer();
   g.showPal(g.state.pet);g.hud.setPlayer(g.state.player);g.hud.setAvatar(g.icons.portrait());g.hud.closeSheet()
 };
 g.flatStage={prepare:(r,expanded)=>prepare(fruit(r.fruit),expanded?r.mutation:'normal'),showIdle(){this.paint('pisang','normal')},show(r,mode){this.result=r;this.paint(r.fruit,r.mutation,mode)},paint(id,m,mode){
   const el=$('rpStage');let img=$('prize');if(!img){img=document.createElement('img');img.id='prize';el.prepend(img)}
   const item=fruitInfo(id);
   const tone=RARITIES[item.rarity].led;
   const glow=m==='normal'?tone:colours[m]||tone;
   setAura(img,m);img.getAnimations().forEach(a=>a.cancel());
   img.fetchPriority='high';
   img.alt=item.name; img.draggable=false;
   const animate=mode!=='instant'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
   const show=()=>{
    img.style.opacity='1';
    if(!animate)return;
    img.animate([{transform:'scale(.48) rotate(-20deg)'},{transform:'scale(1.08)',offset:.68},{transform:'none'}],{duration:300,easing:'ease-out'});
   };
   img.decoding='async';
   img.onload=show;
   img.onerror=()=>{img.style.opacity='0'};
   img.src=fruit(id);
   if(img.complete&&img.naturalWidth){img.onload=null;show()}
   el.style.setProperty('--tone',tone);
   el.style.setProperty('--glow',glow);
   this.release();
 },skip(){ $('prize')?.getAnimations().forEach(a=>a.finish()) },update(){},
 grab(){this.angle=0},
 release(){this.angle=0;$('rpStage').style.setProperty('--turn','0deg')},
 rotateBy(dx){
   this.angle=Math.max(-30,Math.min(30,this.angle+dx*.45));
   $('rpStage').style.setProperty('--turn',this.angle+'deg');
 }};
 g.hud=new Hud(g);g.hud.setChat([{user:'FRUIT MY',text:g.online?'Your progress is saved on the server':'Guest playtest · Saved in this browser'}]);g.roll=new RollPanel(g);if(g.social){import('./ui/social.js').then(m=>m.startChat(g));import('./ui/daily.js').then(m=>m.startDaily(g)).catch(console.error);import('./ui/install.js').then(m=>m.startInstallHint(g)).catch(console.error);import('./ui/notice.js').then(m=>m.startNotices(g)).catch(console.error);import('./ui/achievements.js').then(m=>m.watchAchievements(g)).catch(console.error);import('./ui/push.js').then(m=>{m.refresh(g);m.startPushAsk(g)}).catch(console.error);import('./ui/whatsNew.js').then(m=>m.startWhatsNew(g)).catch(console.error)}g.loadScenario(location.hash==='#festival'?'festival':DEFAULT_SCENARIO,true);
 const buttons=[[130,429],[290,429],[61,358],[358,358],[56,264],[364,264],[105,191],[314,191],[210,165]].map(([x,y],i)=>{
   const b=document.createElement('button');b.className='plotBtn';b.style.left=x/4.2+'%';b.style.top=y/6.3+'%';b.onclick=()=>g.hud.openPlot(i+1);garden.append(b);return b;
 });
 g.view=gardenView(garden);startAmbience(g,garden);
 // One tip per device: the zoom gestures are not visible otherwise (not during the tutorial).
 setTimeout(()=>{if(readPrefs('zoom_tip2').on||document.querySelector('#hud .tutorial'))return;writePrefs('zoom_tip2',{on:true});g.hud.toast(tr('Tap + to zoom the garden, then drag to look around'),5000)},9000);
 g.plots={celebrate:n=>pop(buttons[n-1]),burst:()=>{},screenPos(n){const r=buttons[n-1].getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}}};
 g.size={width:innerWidth,height:innerHeight};
 let lastPaint=-Infinity,lastState;
 function tick(){
  if(document.hidden)return;
  const now=performance.now();
  g.roll.tick(now,.1);
  if(lastState===g.state&&now-lastPaint<450)return;
  lastState=g.state;lastPaint=now;
  let rate=0,total=0,ripened=false;const ripeNow=[];
  g.state.plots.forEach((p,i)=>{
    const b=buttons[i],s=g.statusOf(p),m=s.state==='mature',t=s.state==='growing';
    if(m){rate+=s.rate;total+=s.pending}
    const stage=t?growStage(s):0,key=[p.fruit,p.mutation,s.state,g.scenarioKey,stage].join();
    if(key!==b.dataset.key){
     if(m&&b.dataset.mode==='growing'){ripened=true;ripeNow.push(b)}
     const grew=t&&b.dataset.mode==='growing'&&stage>0;
     b.dataset.key=key;b.dataset.mode=s.state;
     const tier=RARITIES[s.rarity],festival=g.scenarioKey==='festival';
     const colour=festival?aura[p.fruit]:tier?.led;
     b.style.setProperty('--lit',(p.mutation!=='normal'&&colours[p.mutation])||colour||'#43eee6');
     b.style.setProperty('--halo',p.mutation==='normal'?aura[p.fruit]||colour||'#43eee6':colours[p.mutation]||'#43eee6');
     b.style.setProperty('--speed',(6.2-(tier?.order||0)*.55)+'s');
     b.dataset.mutation=p.mutation||'';
     b.classList.toggle('ripe',Boolean(m));
     b.classList.toggle('rareGlow',Boolean(m&&tier.order>=4));
     // Legendary, Mythic and Secret have their own platform light (.pf), also while growing.
     const high=(m||t)&&tier?.order>=4;
     if(high)b.dataset.rarity=s.rarity;else delete b.dataset.rarity;
     b.innerHTML=(high?'<i class="pf"></i>':'')+(m||t?auraLayer(p.mutation)+(t?growArt(stage,fruit(p.fruit),p.fruit):'<img src="'+fruit(p.fruit)+'" alt="'+p.fruit+'">'):'')+'<b></b>';
     if(grew){b.classList.remove('grew');void b.offsetWidth;b.classList.add('grew')}
    }
    const label=m?s.pending||!isFinite(g.nextCoin(p))?'+'+s.pending:'coin '+Math.ceil(g.nextCoin(p))+'s':t?left(s.remainingSec):tr(p.unlocked?'+ Plant':'Plot '+p.plot+' 🔒');
    if(b.lastChild.textContent!==label)b.lastChild.textContent=label;
  });
  if(ripened){sfx.mature();haptics.buzz([15,50,25]);ripeNow.forEach(b=>{pop(b);ripeSparks(b);b.classList.remove('justRipe');void b.offsetWidth;b.classList.add('justRipe')})}
  g.hud.setCoins(g.state.coins,rate);g.hud.setPending(total);g.hud.refreshPlot()
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){g.roll.onHidden();audio.suspend()}else{audio.resume();g.roll.onVisible()}
 });
 tick();setInterval(tick,100);window.__ldSet?.(1);$('loading').classList.add('done');
 // After the fade, take the loading screen out of rendering: its rotating rays
 // and shimmer would otherwise keep the phone's GPU busy for the whole session.
 setTimeout(()=>{if($('loading').classList.contains('done'))$('loading').classList.add('gone')},900);
 import('./ui/warm.js').then(m=>m.startWarm(g)).catch(console.error);
 import('./ui/away.js').then(m=>m.startAway(g)).catch(console.error);
 import('./ui/gardenPlus.js').then(m=>{m.startGardenPlus(g);g.hud.gardenPlus=m}).catch(console.error);
 if(location.hash==="#reveal")g.hud.openRollSettings();
 if(location.hash==="#pets")g.hud.kennel();
 if(location.hash==="#mutation")g.hud.openSheet(g.hud.album(),el=>g.hud.bindAlbum(el,CATALOG.findIndex(f=>f.id==="mangga")),"index");
 if(location.hash==="#void-laici")g.hud.openSheet(g.hud.album(),el=>g.hud.bindAlbum(el,CATALOG.findIndex(f=>f.id==="laici"),"void"),"index");
}
