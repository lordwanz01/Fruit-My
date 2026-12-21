import {PETS} from './config/gameConfig.js';
import {sfx} from './audio/sfx.js';
import {TEST_SCENARIOS} from './dev/testData.js';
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
export async function connect(g,progress){
 function apply(data){
  const s=data.state;
  g.revision=data.revision;g.clock=data.now-Date.now();
  s.seeds=new Map(s.seeds.map(e=>[e.key,e]));
  s.pals=s.pals.map(p=>({...PETS.find(d=>d.id===p.id),...p}));
  s.pet=s.pals[s.equipped]||null;
  const base=g.state?.character||structuredClone(TEST_SCENARIOS.demo.character);
  s.character={...base,colors:{...base.colors,...s.character?.colors,...s.colors},gender:s.character?.gender||s.gender||base.gender};
  const changed=g.state?.equipped!==s.equipped;
  g.state=s;
  if(g.hud){
   g.hud.setPlayer(s.player);
   if(changed&&s.pet)g.showPal(s.pet);
   g.roll.readyAt=performance.now()+Math.max(0,s.nextRoll-data.now);
  }
 }
 const initial=await loadGarden(progress);
 apply(initial);
 let tail=Promise.resolve(),needsSync=false;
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
 g.act=(type,args={})=>{
  const task=async()=>{
   const label=document.getElementById('pTag');
   if(needsSync){await sync();return null}
   label.textContent='Saving…';
   try{
    const d=await api({type,revision:g.revision,...args,compact:type==='roll'});
    if(d.delta){
     if(d.revision!==g.revision+1)throw Error('Resync garden');
     const {seed,player,rolls,nextRoll}=d.delta;
     g.state.seeds.set(seed.key,seed);
     Object.assign(g.state,{player,rolls,nextRoll});
     g.revision=d.revision;
     g.clock=d.now-Date.now();
     g.roll.readyAt=performance.now()+Math.max(0,nextRoll-d.now);
     g.hud.setPlayer(player);
    }
    if(d.state)apply(d);
    if(d.error){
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
 g.plantSeed=async(plot,key)=>{
  if(!await g.act('plant',{plot,key}))return false;
  g.character.emote('cheer');sfx.plant();g.hud.toast('Planted in plot '+plot);return true;
 };
 g.unlockPlot=async plot=>{
  if(!await g.act('unlock',{plot}))return false;
  g.plots.celebrate(plot);g.character.emote('cheer');sfx.plotUnlock();return true;
 };
 g.collectPlot=async plot=>{
  const d=await g.act('collect',{plot});if(!d)return;
  const budget={left:22};
  d.gains.forEach(({plot,amount},i)=>g.hud.flyCoins(g.plots.screenPos(plot,g.camera,g.size.width,g.size.height),amount,{delay:i*100,budget,quiet:!plot}));
  g.character.emote('cheer');plot?sfx.collect():sfx.collectAll();
 };
 g.collectAll=()=>g.collectPlot(0);
}
