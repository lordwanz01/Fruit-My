// FRUIT MY /play/ service worker: always-fresh game files.
// GitHub Pages lets browsers reuse files for 10 minutes, so a new release used
// to appear late. Here every same-site game file is revalidated with the server
// (ETag: an unchanged file costs a tiny 304 reply), so players get each update
// the next time they open the game. Nothing is stored by this worker, and other
// sites (Supabase, Google sign-in) are never touched.
// Emergency switch: replace this file with one that calls self.registration.unregister().
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||r.headers.has('range'))return;
  const u=new URL(r.url);
  if(u.origin!==self.location.origin||!u.pathname.startsWith(new URL('./',self.registration.scope).pathname))return;
  if(r.mode==='navigate'){
    e.respondWith(fetch(r.url,{cache:'no-cache',credentials:'same-origin'})
      .then(res=>res.redirected?Response.redirect(res.url,302):res)
      .catch(()=>fetch(r)));
    return;
  }
  e.respondWith(fetch(r,{cache:'no-cache'}).catch(()=>fetch(r)));
});

// Phone notifications (owner request 2026-12-23): ripe fruit and the daily reward,
// sent by the server only to players who allowed them. Tapping opens the game.
self.addEventListener('push',e=>{
  let m={};try{m=e.data?e.data.json():{}}catch{}
  e.waitUntil(self.registration.showNotification(m.title||'FRUIT MY',{
    body:m.body||'',tag:m.tag||'fruitmy',renotify:false,
    icon:new URL('./v1/assets/app/icon-192.png',self.registration.scope).href,
    badge:new URL('./v1/assets/app/icon-192.png',self.registration.scope).href,
    data:{url:new URL('./',self.registration.scope).href}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url=e.notification.data?.url||self.registration.scope;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    const w=list.find(c=>c.url.startsWith(self.registration.scope));
    return w?w.focus():self.clients.openWindow(url);
  }));
});
