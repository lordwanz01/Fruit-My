import {PETS} from './config/gameConfig.js';
import {sfx} from './audio/sfx.js';
import {haptics} from './haptics.js';
import {TEST_SCENARIOS} from './dev/testData.js';
import {setPlotAbility,collectPlot,plotStatus} from './dev/localSim.js';
export class GardenError extends Error {
 constructor(message,retry=false){super(message);this.retry=retry}
}
import {guestAction} from './guest.js';
// Local guest playtest by default. Online mode swaps in the server API, which
// speaks the same {type, revision} -> {now, revision, state} protocol.
let api=guestAction,online=false;
export function useBackend(fn){api=fn;online=true}
async function loadGarden(){
 try{return await api({type:'load'})}
 catch(e){throw new GardenError(online?(e?.message||'Could not reach the FRUIT MY server.'):'Allow site storage to play. Your garden is saved only in this browser.')}
}
const ROLL_GRACE_MS=400; // same as cfg_game.roll_grace_ms on the server
export async function connect(g,progress){
 // Online: a roll may be sent up to one network round trip early (max 400 ms),
 // so Auto Roll keeps its exact rhythm. The server still counts every cooldown
 // from the planned time. Local playtest: no lead.
 g.rtt=0;
 g.rollLead=()=>online?Math.min(ROLL_GRACE_MS,g.rtt):0;
 function apply(data){
  const s=data.state;
  g.revision=data.revision;g.clock=data.now-Date.now();
  s.seeds=new Map(s.seeds.map(e=>[e.key,e]));
  s.pals=s.pals.map(p=>({...PETS.find(d=>d.id===p.id),...p}));
  s.pet=s.pals[s.equipped]||null;
  s.petsFound||=s.pals.map(p=>({id:p.id,shiny:!!p.shiny}));
  const base=g.state?.character||structuredClone(TEST_SCENARIOS.demo.character);
  s.character={...base,colors:{...base.colors,...s.character?.colors,...s.colors},gender:s.character?.gender||s.gender||base.gender};
  const changed=g.state?.equipped!==s.equipped;
  g.state=s;
  if(g.hud){
   g.hud.setPlayer(s.player);
   if(changed&&s.pet)g.showPal(s.pet);
   g.roll.readyAt=performance.now()+Math.max(0,s.nextRoll-data.now)-g.rollLead();
  }
 }
 const initial=await loadGarden(progress);
 apply(initial);
 let tail=Promise.resolve(),needsSync=false;
 if(online)g.reloadJettyBalance=()=>{tail=tail.then(async()=>{try{apply(await loadGarden())}catch{await sync()}})};
 async function sync(){
  needsSync=true;
  document.getElementById('pTag').textContent='Syncing…';
  try{
   apply(await loadGarden());
   needsSync=false;
   g.hud.refreshSeeds();
   g.hud.toast(online?'Garden reloaded from the server.':'Local save reloaded. Check your inventory and coins.');
  }catch(e){
   document.getElementById('pTag').textContent='Not synced';
   g.hud.toast(e.message,4500);
  }
 }
 window.addEventListener('online',()=>{tail=tail.then(()=>needsSync&&sync())});
 // Cosmetic pet name. Online it goes to pet_rename (no garden revision); offline through the guest save.
 g.renamePet=async(index,name)=>{
  const p=g.state.pals[index];if(!p)return null;
  if(!online)return g.act('renamePet',{index,petId:p.id,name});
  let r;try{r=await g.social.petRename(index,p.id,name)}catch(e){r={error:e.message}}
  if(r?.error){g.hud.toast(r.error);return null}
  p.nick=r.nick||null;if(g.state.equipped===index)g.showPal?.(p);
  return r;
 };
 g.act=(type,args={})=>{
  const task=async()=>{
   const label=document.getElementById('pTag');
   if(needsSync){await sync();return null}
   label.textContent='Saving…';
   try{
    const t0=performance.now();
    const d=await api({type,revision:g.revision,...args,compact:type==='roll'});
    const dt=performance.now()-t0;g.rtt=g.rtt?g.rtt*.7+dt*.3:dt;
    if(d.delta){
     if(d.revision!==g.revision+1)throw Error('Resync garden');
     const {seed,player,rolls,nextRoll}=d.delta;
     g.state.seeds.set(seed.key,seed);
     Object.assign(g.state,{player,rolls,nextRoll});
     // a short roll reply carries no garden: count today's roll missions here (the server counts too)
     for(const x of g.state.garden?.missions?.list||[])
      if(x.id==='roll'||(x.id==='rare'&&['rare','epic','legendary','mythic','secret'].includes(d.roll?.rarity)))x.progress=Math.min(x.goal,x.progress+1);
     g.revision=d.revision;
     g.clock=d.now-Date.now();
     g.roll.readyAt=performance.now()+Math.max(0,nextRoll-d.now)-g.rollLead();
     g.hud.setPlayer(player);
    }
    if(d.state)apply(d);
    if(d.error){
     if(d.code==='afk'){g.roll?.afkPrompt?.();return null}
     if(!d.state)apply(await loadGarden());
     g.hud.toast(d.error);return null;
    }
    return d;
   }catch{
    await sync();g.hud.toast(online?'Could not reach the server. Your garden was reloaded.':'Could not save. Check browser storage.');
    return null;
   }
  };
  return tail=tail.then(task,task);
 };
 const planted=plot=>{g.character.emote('cheer');sfx.plant();haptics.buzz(25);g.hud.toast('Planted in plot '+plot)};
 g.plantSeed=async(plot,key)=>{
  const seed=g.state.seeds.get(key),p=g.state.plots[plot-1];
  if(online&&seed&&seed.count>0&&!seed.locked&&p?.unlocked&&!p.fruit){
   // Show it at once; the server confirms in the background. If it refuses,
   // act() shows the reason and reloads the real garden.
   const now=Date.now()+g.clock,np={...p,fruit:seed.fruit,mutation:seed.mutation,plantedAt:now,collectedAt:null};
   setPlotAbility(np,now,g.state.pet?.ability);
   const plots=g.state.plots.slice();plots[plot-1]=np;
   g.state.seeds.set(key,{...seed,count:seed.count-1});
   g.state={...g.state,plots};
   planted(plot);
   g.act('plant',{plot,key});
   return true;
  }
  if(!await g.act('plant',{plot,key}))return false;
  planted(plot);return true;
 };
 g.unlockPlot=async plot=>{
  if(!await g.act('unlock',{plot}))return false;
  g.plots.celebrate(plot);g.character.emote('cheer');sfx.plotUnlock();haptics.buzz([40,60,90]);return true;
 };
 const flyGains=(gains,plot,auto)=>{
  const budget={left:auto?9:22};
  gains.forEach(({plot,amount},i)=>g.hud.flyCoins(g.plots.screenPos(plot,g.camera,g.size.width,g.size.height),amount,{delay:i*100,budget,quiet:!plot||auto}));
  if(auto)return;  // auto collect: coins fly, no sound, vibration or cheer
  g.character.emote('cheer');plot?sfx.collect():sfx.collectAll();
  if(!plot)setTimeout(()=>g.petReact?.('dance'),250);
  haptics.buzz(plot?20:[20,40,20,40,50]);
 };
 g.collectPlot=async(plot,opt={})=>{
  if(online){
   // Same maths as the server (localSim.js): pay out at once, then the
   // server's answer sets the exact balance.
   const now=Date.now()+g.clock,gains=[];
   const plots=g.state.plots.map(p=>{
    if(!p.unlocked||!p.fruit||(plot&&p.plot!==plot)||plotStatus(p,now).state!=='mature')return p;
    const c={...p},amount=collectPlot(c,now);
    if(amount>0)gains.push({plot:p.plot,amount});
    return amount>0?c:p;
   });
   if(gains.length){
    g.state={...g.state,plots,coins:g.state.coins+gains.reduce((a,x)=>a+x.amount,0)};
    flyGains(gains,plot,opt.auto);
    g.act('collect',{plot});
    return;
   }
   if(opt.auto)return;
   // Nothing predicted (e.g. this device's clock is slightly off): ask the server.
  }
  const d=await g.act('collect',{plot});if(!d)return;
  flyGains(d.gains,plot);
 };
 g.collectAll=()=>g.collectPlot(0);
 // Auto collect (owner request 2026-12-23): while the player is in the game and has
 // touched it within 30 minutes, ripe coins are collected every 3 minutes. It stops
 // with the AFK rule (no touch for 30 min), in the background tab, during the tutorial
 // and at the jetty. Offline earnings still wait for Collect All (8 h cap unchanged).
 if(online){
  const AUTO_MS=window.__fmAutoCollectMs||180e3,ACTIVE_MS=30*60e3;let lastAuto=performance.now();  // the override is for the browser tests
  setInterval(()=>{
   const now=performance.now();
   if(document.hidden||now-lastAuto<AUTO_MS||now-(g.roll?.lastTouch??0)>ACTIVE_MS)return;
   if(document.querySelector('#hud .tutorial')||document.body.classList.contains('jettyOpen'))return;
   lastAuto=now;g.collectPlot(0,{auto:true});
  },15e3);
 }
}
