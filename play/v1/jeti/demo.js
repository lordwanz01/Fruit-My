import {tier,draw,judge} from './catalog.js';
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
   const id=draw(Math.floor(Math.random()*200000));
   cast={id,level:tier(id),token:Array.from({length:32},()=>'0123456789abcdef'[Math.floor(Math.random()*16)]).join(''),gear:1,wait:4000+Math.floor(Math.random()*5000)};
   return cast;
 }
 const result={};
 if(action==='finish'&&cast&&args.token===cast.token){
   const {id,level}=cast;cast=null;
   if(judge(level,args.token,String(args.trace||''),1)==='catch'){
     const max=[60,300,170,30,10,180,95,250,620,980,2000,2400,1750,3300,650,4200,850,2500,1400,2000,8000,3100,2200,9500];
     const weight=id<24?1+Math.floor(Math.random()*max[id]):0;
     const item=data.bag[id]??={best:0,qty:0};
     item.best=Math.max(item.best,weight);item.qty++;
     if(id<24){const w=[20,40,80,160,500,1200,3000][level];data.value+=w;item.worth=(item.worth||0)+w}
     data.version++;result.catch={id,weight};
   }
 }
 if(action==='sell'){
   // Optional list of fish kinds to sell (same as the server); none = every fish.
   const pick=Array.isArray(args.items)?new Set(args.items.map(Number)):null;
   let gain=0;
   for(const [i,item] of Object.entries(data.bag))if(i<24&&(!pick||pick.has(+i))){gain+=item.worth||0;item.qty=0;item.worth=0}
   if(!pick)gain=data.value;
   result.gain=gain;data.coins+=gain;data.value=Math.max(0,data.value-gain);
   data.version++;
 }
 try{localStorage.setItem(key,JSON.stringify(data))}catch{/* in-memory preview */}
 return {...data,...result};
}
