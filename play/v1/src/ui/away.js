// "While you were away": when the player comes back after 5 minutes or more, a short report
// shows what the garden made and offers Collect All. Display only: the coins themselves are
// still collected (and checked) by the server through the normal Collect All action.
import {fruitInfo} from '../fruitInfo.js';
import {OFFLINE_INCOME_CAP_SEC} from '../config/gameConfig.js';
import {fmtCoins} from './format.js';
import {icon} from './icons.js';
import {mutColor} from '../roll/RollPanel.js';
import {lang} from '../i18n.js';
import {haptics} from '../haptics.js';
const KEY='fruitmy.seen.v1',AWAY_MS=5*60e3,CAP_MS=OFFLINE_INCOME_CAP_SEC*1000;
const L=(ms,en)=>lang==='en'?en:ms;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const read=()=>{try{return +localStorage.getItem(KEY)||0}catch{return 0}};
const save=()=>{try{localStorage.setItem(KEY,String(Date.now()))}catch{/* private mode */}};
function span(ms){
 const m=Math.floor(ms/60e3),h=Math.floor(m/60),d=Math.floor(h/24);
 if(d)return d+L('h ',' d ')+(h%24)+L('j','h');
 if(h)return h+L('j ','h ')+(m%60)+'m';
 return m+L(' minit',' min');
}
export function startAway(g){
 let tries=0;
 function report(away){
  const now=Date.now()+(g.clock||0);
  const rows=g.state.plots.map(p=>({p,s:g.statusOf(p)})).filter(x=>x.s.state==='mature'&&x.s.pending>0);
  const total=rows.reduce((a,x)=>a+x.s.pending,0);
  if(!total)return;
  // Wait for the daily reward, tutorial or any other sheet to close first (up to 30 s).
  if(g.hud.sheetOpen||g.roll?.stage?.cinematicPlaying){if(tries++<15)setTimeout(()=>report(away),2000);return}
  const full=rows.filter(x=>now-x.s.from>=(x.p.capMs||CAP_MS)).map(x=>x.p.capMs||CAP_MS),capped=full.length>0,hrs=+(Math.max(0,...full)/36e5).toFixed(1);
  const list=rows.map(({p,s})=>{
   const f=fruitInfo(p.fruit),m=p.mutation||'normal';
   return '<div class="awayRow"><img alt="" src="'+g.icons.fruit(p.fruit)+'"><span><b>'+esc(f?.name||p.fruit)+'</b>'+
     (m!=='normal'?'<em style="--rc:'+mutColor(m)+'">'+m[0].toUpperCase()+m.slice(1)+'</em>':'')+'</span><strong>+'+fmtCoins(s.pending)+'</strong></div>';
  }).join('');
  g.hud.openSheet('<div class="away"><h2>'+icon('coin')+' '+L('Semasa anda tiada','While you were away')+'</h2>'+
   '<p class="lead">'+L('Anda tiada selama ','You were away for ')+'<b>'+span(away)+'</b>. '+L('Kebun anda menghasilkan:','Your garden made:')+'</p>'+
   '<div class="awayTotal">'+icon('coin')+'<span>+'+fmtCoins(total)+'</span></div>'+
   '<div class="awayList">'+list+'</div>'+
   (capped?'<p class="note">'+L('Sebahagian buah sudah mencapai had '+hrs+' jam. Kutip lebih kerap supaya tiada pendapatan terbuang.','Some fruit reached the '+hrs+'-hour limit. Collect more often so no income is lost.')+'</p>':'')+
   '<div class="btnrow"><button class="pbtn alt" id="awayLater">'+L('Nanti','Later')+'</button><button class="pbtn gold" id="awayCollect">'+icon('coin')+' '+L('Kutip Semua','Collect All')+'</button></div></div>',el=>{
    el.querySelector('#awayLater').onclick=()=>g.hud.closeSheet();
    el.querySelector('#awayCollect').onclick=()=>{g.hud.closeSheet();setTimeout(()=>g.collectAll(),180)};
   },'away');
  haptics.buzz([25,60,25]);
 }
 function check(){
  const last=read();save();
  if(last&&Date.now()-last>=AWAY_MS){tries=0;setTimeout(()=>report(Date.now()-last),1500)}
 }
 check();
 setInterval(()=>{if(!document.hidden)save()},30e3);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save();else check()});
 addEventListener('pagehide',save);
}
