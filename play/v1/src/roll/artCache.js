// Warm one low-priority asset at a time. Keep only a small decoded working set.
export function rollArt(urls){
 const cache=new Map(), pending=new Map();
 function load(url, priority){
  if(cache.has(url)){
   const item=cache.get(url);cache.delete(url);cache.set(url,item);
   return Promise.resolve(item);
  }
  if(pending.has(url)){
   const task=pending.get(url);
   if(priority==='high')task.img.fetchPriority='high';
   return task.ready;
  }
  const img=new Image();
  img.decoding='async';img.fetchPriority=priority;
  const loaded=new Promise(resolve=>{
   img.onload=()=>resolve(img);img.onerror=()=>resolve(null);
  });
  img.src=url;
  const ready=(img.decode?img.decode().then(()=>img,()=>loaded):loaded).then(value=>{
   pending.delete(url);
   if(value){
    cache.set(url,value);
    if(cache.size>10)cache.delete(cache.keys().next().value);
   }
   return value;
  });
  pending.set(url,{ready,img});
  return ready;
 }
 const queue=[...urls];
 async function warm(){
  if(!queue.length)return;
  if(document.hidden){document.addEventListener('visibilitychange',warm,{once:true});return}
  await load(queue.shift(),'low');
  setTimeout(warm,160);
 }
 if(!navigator.connection?.saveData&&!/2g/.test(navigator.connection?.effectiveType||''))setTimeout(warm,600);
 return async (url,mutation)=>{
  let timeout;
  const tasks=[load(url,'high')];
  if(mutation!=='normal')tasks.push(load('./v1/assets/aura/'+(mutation==='void'?'laici':mutation)+'-stage.webp','high'));
  // Never let a slow image hold the next roll hostage.
  try{await Promise.race([Promise.all(tasks),new Promise(r=>{timeout=setTimeout(r,380)})])}
  finally{clearTimeout(timeout)}
 };
}
