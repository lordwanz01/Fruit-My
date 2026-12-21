import {tier,step} from './catalog.js';
const key='fruitmy.jeti.demo.v1';
let saved;
try{saved=JSON.parse(localStorage.getItem(key))}catch{}
let data=saved||{bag:{},coins:0,version:0,value:0};
let cast;
export async function demo(action,args={}){
 if(action==='rank'){
   const top=Object.entries(data.bag).filter(([i])=>i<24).sort((a,b)=>b[1].best-a[1].best)[0];
   return {rank:top?[{name:'Demo',id:+top[0],weight:top[1].best}]:[]};
 }
 if(action==='cast'){
   const roll=Math.random()*10000;
   const group=[5000,7700,9200,9800,9950,9980,9985,9995,10000].findIndex(n=>roll<n);
   const pick=n=>Math.floor(Math.random()*n);
   const id=group<5?group*4+pick(4):group<7?20+(group-5)*2+pick(2):24+(group-7)+2*([0,0,0,0,0,0,0,1,1,2][pick(10)]);
   cast={id,level:tier(id),token:Date.now(),wait:1200+pick(1300)};
   return cast;
 }
 const result={};
 if(action==='finish'&&cast&&args.token===cast.token){
   const {id,level}=cast;cast=null;
   let pos=50,good=0;
   for(const b of args.trace){
     pos=step(pos,b==='1',level);
     if(Math.abs(pos-50)<=25-level*2)good++;
   }
   if(good>=30){
     const max=[60,300,170,30,10,180,95,250,620,980,2000,2400,1750,3300,650,4200,850,2500,1400,2000,8000,3100,2200,9500];
     const weight=id<24?1+Math.floor(Math.random()*max[id]):0;
     const item=data.bag[id]??={best:0,qty:0};
     item.best=Math.max(item.best,weight);item.qty++;
     if(id<24)data.value+=[1,2,4,8,24,60,150][level];
     data.version++;result.catch={id,weight};
   }
 }
 if(action==='sell'){
   result.gain=data.value;data.coins+=data.value;data.value=0;
   for(const [i,item] of Object.entries(data.bag))if(i<24)item.qty=0;
   data.version++;
 }
 try{localStorage.setItem(key,JSON.stringify(data))}catch{/* in-memory preview */}
 return {...data,...result};
}
