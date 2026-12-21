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
