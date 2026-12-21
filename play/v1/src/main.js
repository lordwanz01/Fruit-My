import {bindSounds} from './audio/touch.js';
import {connect,GardenError} from './cloud.js';
import {illustrated} from './illustrated.js';
import {injectIconSprite} from './ui/icons.js';
import {plotStatus} from './dev/localSim.js';

const EMOTES=['wave','jump','spin','cheer'];
const loadBar = (p, text) => { document.getElementById('loadBar').style.width = `${Math.round(p * 100)}%`; if (text) document.getElementById('loadText').textContent = text; };

class Game {
  async init() {
    injectIconSprite();
    bindSounds();
    await connect(this,n=>loadBar(.01+n*.015,n?'Reconnecting… '+n+'/2':'Loading your saved garden…'));
    loadBar(0.05);
    try { await Promise.race([document.fonts.load('600 40px Fredoka'),new Promise(r=>setTimeout(r,2000))]); } catch { /* fallback font is fine */ }

    illustrated(this);
  }
  loadScenario() {
    this.scenarioKey='account';
    this.roll.readyAt=performance.now()+Math.max(0,this.state.nextRoll-Date.now()-this.clock);
    this.flatLoad();
  }
  statusOf(d){return d.unlocked?plotStatus(d,Date.now()+this.clock):{state:'locked'}}
  emote() { this._em = ((this._em ?? -1) + 1) % EMOTES.length; this.character.emote(EMOTES[this._em]); }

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
