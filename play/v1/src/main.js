import {bindSounds} from './audio/touch.js';
import {connect,GardenError,useBackend} from './cloud.js';
import {onlineWanted} from './online/config.js';
import {tutorial,chooseFarmer,firstGuides} from './ui/tutorial.js';
import {startGoals} from './ui/goals.js';
import {startI18n,lang} from './i18n.js';
import {illustrated} from './illustrated.js';
import {injectIconSprite} from './ui/icons.js';
import {plotStatus,nextCoinSec} from './dev/localSim.js';

const EMOTES=['wave','jump','spin','cheer'];
const loadBar = (p, text) => { window.__ldSet?.(p); if (text) document.getElementById('loadText').textContent = text; };

class Game {
  async init() {
    startI18n();
    injectIconSprite();
    bindSounds();
    if(onlineWanted()){
      // Online game (default). /play/?local=1 is the browser-only playtest.
      const {startOnline,status}=await import('./online/backend.js');
      const o=await startOnline(chooseAccount,t=>loadBar(.12,t));
      useBackend(o.api);this.online=true;this.account=o.account;this.social=o.social;this.authNotice=o.notice;
      // Beta label while the server says the Beta is running (cfg 'beta').
      const flag=document.getElementById('testflag');
      flag.innerHTML='<b>FRUIT MY</b> BETA';flag.classList.add('beta');flag.hidden=true;
      status().then(s=>{if(s?.beta)flag.hidden=false;else flag.remove()});
    }
    loadBar(.25);
    await connect(this,n=>loadBar(.3+n*.05,n?'Reconnecting… '+n+'/2':'Loading your saved garden…'));
    loadBar(.6,'Loading fruits…');
    try { await Promise.race([document.fonts.load('600 40px Fredoka'),new Promise(r=>setTimeout(r,2000))]); } catch { /* fallback font is fine */ }

    loadBar(.8);
    illustrated(this);
    await chooseFarmer(this);
    tutorial(this);
    firstGuides(this);
    startGoals(this);
    import('./cave.js').then(m=>m.start(this)).catch(console.error);
    if(this.online) import('./stall.js').then(m=>m.start(this)).catch(console.error);
    if(this.online) import('../jeti/game.js').then(m=>m.start(this)).catch(console.error);
    if(this.authNotice)this.hud.toast(this.authNotice,6000);
  }
  loadScenario() {
    this.scenarioKey='account';
    this.roll.readyAt=performance.now()+Math.max(0,this.state.nextRoll-Date.now()-this.clock)-(this.rollLead?.()||0);
    this.flatLoad();
  }
  /** Seconds until this plot's next whole coin. */
  nextCoin(d){return nextCoinSec(this.statusOf(d),d.capMs)}
  statusOf(d){return d.unlocked?plotStatus(d,Date.now()+this.clock):{state:'locked'}}
  emote() { this._em = ((this._em ?? -1) + 1) % EMOTES.length; this.character.emote(EMOTES[this._em]); }

}

// First visit in online mode: Play as Guest or Sign in with Google, on the loading screen.
function chooseAccount(notice){
  return new Promise(resolve=>{
    const box=document.createElement('div');
    box.className='ld-account';
    box.innerHTML=(notice?'<p class="ld-note"></p>':'')+
      '<button class="pbtn gold" data-c="guest">Play as Guest</button>'+
      '<button class="pbtn alt" data-c="google">Sign in with Google</button>'+
      '<p class="ld-note">Guest progress is saved online for this browser. Link Google later to keep it on every device.</p>'+
      (lang==='en'?'<p class="ld-note ld-legal">By playing you agree to the <a href="./terms.html" target="_blank" rel="noopener">Terms of Use</a> and <a href="./privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>'
        :'<p class="ld-note ld-legal">Dengan bermain, anda bersetuju dengan <a href="./terms.html" target="_blank" rel="noopener">Terma Penggunaan</a> dan <a href="./privacy.html" target="_blank" rel="noopener">Dasar Privasi</a>.</p>');
    if(notice)box.firstChild.textContent=notice;
    document.getElementById('loadText').textContent='Choose how to play';
    document.querySelector('#loading .ld-ui').insertBefore(box,document.getElementById('loadTip'));
    box.querySelectorAll('button').forEach(b=>b.onclick=()=>{box.remove();resolve(b.dataset.c)});
  });
}

new Game().init().catch((e) => {
  console.error(e);
  const message=document.getElementById('loadText');
  message.textContent=e instanceof GardenError?e.message:'Garden display failed. Please reload.';
  message.style.cssText='text-align:center;max-width:88vw';
  const retry=document.createElement('button');
  retry.textContent='Retry';retry.className='pbtn';
  retry.style.cssText='display:block;margin:12px auto 0';
  retry.onclick=()=>location.reload();
  message.append(retry);
});
