// Shared prediction and server accounting. A checkpoint freezes only elapsed
// time at the previous rate. Equipping never pays or resets the offline cap.
import {INCOME_TICK_SEC,INCOME_BASIS_SEC,OFFLINE_INCOME_CAP_SEC,petRate,growSeconds} from '../config/gameConfig.js';
import {fruitInfo as getFruitInfo} from '../fruitInfo.js';
const tickMs=INCOME_TICK_SEC*1000,capMs=OFFLINE_INCOME_CAP_SEC*1000;
const unit=INCOME_BASIS_SEC*1000*1000; // one whole coin, in milli-coins times milliseconds

export function plotStatus(plot,now){
 if(!plot?.fruit)return {state:'empty'};
 const rarity=getFruitInfo(plot.fruit).rarity;
 const c=plot.cycle||{};
 const duration=c.duration??growSeconds(rarity)*1000;
 const rate=c.rate??petRate(rarity,plot.mutation);
 const matureAt=c.matureAt??plot.plantedAt+duration;
 if(now<matureAt)return {state:'growing',rarity,rate,matureAt,duration,
  progress:Math.max(0,1-(matureAt-now)/duration),remainingSec:(matureAt-now)/1000};
 const from=Math.max(matureAt,plot.collectedAt??0);
 const cap=plot.capMs??capMs,elapsed=Math.max(0,Math.min(now-from,cap));
 const ticks=Math.floor(elapsed/tickMs);
 const at=from+elapsed;
 const boundary=from+ticks*tickMs;
 const prev=c.at??from, perMs=Math.round(rate*1000);
 let earned=c.earned??0, partial=c.partial??0;
 if(boundary>prev){
  earned+=partial+(boundary-prev)*perMs;
  partial=(at-boundary)*perMs;
 }else partial+=Math.max(0,at-prev)*perMs;
 return {state:'mature',rarity,rate,matureAt,duration,from,at,earned,partial,ticks,pending:Math.floor(earned/unit)};
}
/** Seconds until a ripe plot's next whole coin (Infinity once the offline cap is full). */
export function nextCoinSec(s,capAt=Infinity){
 if(s.state!=='mature')return Infinity;
 const perMs=Math.round(s.rate*1000),wait=s.from+(s.ticks+1)*tickMs-s.at;
 const short=unit-s.earned%unit-s.partial-wait*perMs;     // still missing after the next payment
 const ms=wait+(short>0?Math.ceil(short/(tickMs*perMs))*tickMs:0);
 return s.at+ms-s.from>Math.min(capMs,capAt)?Infinity:ms/1000;
}
export function setPlotAbility(plot,now,a){
 if(!plot.fruit)return;
 const s=plotStatus(plot,now);
 const duration=growSeconds(s.rarity,a)*1000;
 const rate=petRate(s.rarity,plot.mutation,a);
 const matureAt=s.state==='growing'&&duration!==s.duration
   ?now+(s.matureAt-now)*duration/s.duration:s.matureAt;
 plot.cycle={duration,rate,matureAt,at:s.at,earned:s.earned,partial:s.partial};
}
export function collectPlot(plot,now){
 const s=plotStatus(plot,now);
 if(s.state!=='mature'||!s.pending)return 0;
 const capped=now-s.from>=(plot.capMs??capMs);
 plot.collectedAt=capped?now:s.from+s.ticks*tickMs;
 plot.cycle={duration:s.duration,rate:s.rate,matureAt:s.matureAt,at:capped?now:s.at,
  earned:s.earned%unit,partial:s.partial};
 return s.pending;
}
