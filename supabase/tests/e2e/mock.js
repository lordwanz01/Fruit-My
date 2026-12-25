// TEST HARNESS ONLY: static server for the repo + a tiny stand-in for Supabase
// Auth (anonymous, Google OAuth via PKCE, identity linking) and PostgREST RPC.
// RPCs run against a real PostgreSQL that has the real Phase 2A migration,
// as role `authenticated` with the caller's JWT claims (like PostgREST).
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{Pool}=require('pg');
const ROOT=process.argv[2]||require('path').resolve(__dirname,'../../..'), pool=new Pool({database:process.env.TEST_DB||'fruitmy_phase2a_e2e'}) // PGHOST/PGPORT/PGUSER from env;
const SECRET='test-secret', PORT=+process.env.PORT||8080, API_PORT=PORT===8080?54321:PORT+1000, API='http://127.0.0.1:'+API_PORT;
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const sign=c=>{const h=b64({alg:'HS256',typ:'JWT'}),p=b64(c);return h+'.'+p+'.'+crypto.createHmac('sha256',SECRET).update(h+'.'+p).digest('base64url')};
const verify=t=>{try{const [h,p,s]=t.split('.');if(crypto.createHmac('sha256',SECRET).update(h+'.'+p).digest('base64url')!==s)return null;return JSON.parse(Buffer.from(p,'base64url'))}catch{return null}};
const codes=new Map(); // auth code -> {uid, challenge}
const googleOwner=new Map(); // google account -> uid
async function userRow(id){return (await pool.query('select id,email,is_anonymous from auth.users where id=$1',[id])).rows[0]}
function userJson(u){const ids=u.email?[{provider:'google',identity_data:{email:u.email}}]:[];return {id:u.id,aud:'authenticated',role:'authenticated',email:u.email||'',is_anonymous:u.is_anonymous,identities:ids,app_metadata:{provider:u.email?'google':'anonymous'},user_metadata:{},created_at:new Date().toISOString()}}
function session(u){const exp=Math.floor(Date.now()/1000)+3600;
 return {access_token:sign({sub:u.id,role:'authenticated',aud:'authenticated',is_anonymous:u.is_anonymous,email:u.email||'',exp,session_id:crypto.randomUUID()}),token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'r.'+u.id,user:userJson(u)}}
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS','access-control-expose-headers':'*'};
const send=(res,code,obj,extra={})=>{res.writeHead(code,{'content-type':'application/json',...cors,...extra});res.end(obj===undefined?'':JSON.stringify(obj))};
const body=req=>new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(d?JSON.parse(d):{})}catch{r({})}})});
const challenge=v=>crypto.createHash('sha256').update(v).digest('base64url');
let ACCOUNT='player@example.test'; // which Google account the fake Google screen signs in as

http.createServer(async(req,res)=>{
 const u=new URL(req.url,API);
 if(req.method==='OPTIONS')return send(res,204);
 const claims=verify((req.headers.authorization||'').replace(/^Bearer /,''));
 try{
  if(u.pathname==='/test/google-account'){ACCOUNT=u.searchParams.get('email');return send(res,200,{ok:true})}
  if(u.pathname==='/auth/v1/signup'){const r=(await pool.query("insert into auth.users (is_anonymous) values (true) returning id,email,is_anonymous")).rows[0];return send(res,200,session(r))}
  if(u.pathname==='/auth/v1/user'&&req.method==='GET'){if(!claims)return send(res,401,{message:'invalid'});return send(res,200,userJson(await userRow(claims.sub)))}
  if(u.pathname==='/auth/v1/logout')return send(res,204);
  if(u.pathname==='/auth/v1/token'){
   const b=await body(req),g=u.searchParams.get('grant_type');
   if(g==='refresh_token'){const r=await userRow(b.refresh_token.slice(2));return send(res,200,session(r))}
   if(g==='pkce'){const c=codes.get(b.auth_code);if(!c||challenge(b.code_verifier)!==c.challenge)return send(res,400,{error:'invalid_grant'});codes.delete(b.auth_code);return send(res,200,session(await userRow(c.uid)))}
  }
  // signInWithOAuth: browser navigates here; fake Google signs in as ACCOUNT
  if(u.pathname==='/auth/v1/authorize'){
   let uid=googleOwner.get(ACCOUNT);
   if(!uid){uid=(await pool.query('insert into auth.users (email,is_anonymous) values ($1,false) returning id',[ACCOUNT])).rows[0].id;googleOwner.set(ACCOUNT,uid)}
   const code=crypto.randomUUID();codes.set(code,{uid,challenge:u.searchParams.get('code_challenge')});
   const back=new URL(u.searchParams.get('redirect_to'));back.searchParams.set('code',code);
   res.writeHead(302,{location:back.toString()});return res.end();
  }
  // linkIdentity: returns the URL of the (fake) Google screen
  if(u.pathname==='/auth/v1/user/identities/authorize'){
   if(!claims)return send(res,401,{message:'no session'});
   const back=new URL(u.searchParams.get('redirect_to'));
   if(googleOwner.has(ACCOUNT)&&googleOwner.get(ACCOUNT)!==claims.sub){
    back.searchParams.set('error','server_error');back.searchParams.set('error_code','identity_already_exists');back.searchParams.set('error_description','Identity is already linked to another user');
   }else{
    googleOwner.set(ACCOUNT,claims.sub);
    await pool.query('update auth.users set email=$1,is_anonymous=false where id=$2',[ACCOUNT,claims.sub]);
    const code=crypto.randomUUID();codes.set(code,{uid:claims.sub,challenge:u.searchParams.get('code_challenge')});
    back.searchParams.set('code',code);
   }
   return send(res,200,{url:back.toString()});
  }
  const m=u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if(m){
   // No session: like PostgREST, run as role anon (only functions granted to anon work).
   const args=await body(req),keys=Object.keys(args);
   const c=await pool.connect();
   try{
    await c.query('begin');
    await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims||{role:'anon'})]);
    // Like PostgREST: a stable or immutable function runs in a read-only transaction.
    if((await c.query("select 1 from pg_proc where proname=$1 and pronamespace='public'::regnamespace and provolatile<>'v'",[m[1]])).rowCount)await c.query('set transaction read only');
    await c.query(claims?'set local role authenticated':'set local role anon');
    const r=await c.query(`select public.${m[1]}(${keys.map((k,i)=>`${k} => $${i+1}`).join(',')}) as r`,keys.map(k=>typeof args[k]==='object'&&args[k]!==null?JSON.stringify(args[k]):args[k]));
    await c.query('commit');
    return send(res,200,r.rows[0].r);
   }catch(e){await c.query('rollback');return send(res,e.code==='42501'?(claims?403:401):400,{message:e.message,code:e.code})}
   finally{c.release()}
  }
  return send(res,404,{message:'not mocked: '+u.pathname});
 }catch(e){console.error(e);send(res,500,{message:e.message})}
}).listen(API_PORT);

http.createServer((req,res)=>{
 const u=new URL(req.url,'http://x');
 if(u.pathname.endsWith('/play/v1/src/online/config.js')){
  const src=fs.readFileSync(path.join(ROOT,'play/v1/src/online/config.js'),'utf8')
      // Always point the test at this mock, never at a real Supabase project.
   .replace(/supabaseUrl: '[^']*',/,"supabaseUrl: '"+API+"',").replace(/supabaseKey: '[^']*',/,"supabaseKey: 'sb_publishable_test',");
  res.writeHead(200,{'content-type':'text/javascript'});return res.end(src);
 }
 let f=path.join(ROOT,decodeURIComponent(u.pathname));if(f.endsWith('/'))f+='index.html';
 fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end()}
  const t={'.js':'text/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json','.mp3':'audio/mpeg','.ogg':'audio/ogg','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream';
  // Part requests, like GitHub Pages: films are streamed and can be sought.
  const r=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(r){const from=+r[1],to=Math.min(d.length-1,r[2]?+r[2]:d.length-1);if(from>to){res.writeHead(416,{'content-range':'bytes */'+d.length});return res.end()}
   res.writeHead(206,{'content-type':t,'accept-ranges':'bytes','content-range':`bytes ${from}-${to}/${d.length}`,'content-length':to-from+1});return res.end(d.subarray(from,to+1))}
  res.writeHead(200,{'content-type':t,'accept-ranges':'bytes','content-length':d.length});res.end(d)});
}).listen(PORT);
console.log('mock up');
