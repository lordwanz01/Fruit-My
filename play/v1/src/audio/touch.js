// One capture listener also covers panels replaced during a cloud update.
import {sfx} from './sfx.js';
export function bindSounds(){
 document.addEventListener('pointerdown',()=>sfx.unlock(),{once:true,capture:true});
 document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled||b.closest('.fruitCinema'))return;
  sfx.unlock();
  if(b.matches('#sAnimation,#rpRoll,#rmRoll,#btnCollect,#collectOne,#sfxTog,[data-r]'))return;
  if(b.matches('#sheetClose,#rmClose,#rpClose,#rpMin,[data-back],#keepPlant'))return sfx.ui('close');
  if(b.matches('#chatToggle'))return sfx.ui(b.getAttribute('aria-expanded')==='true'?'close':'chat');
  if(b.matches('#pal,[data-pet],[data-index],#callPet'))return sfx.ui('pet');
  if(b.matches('[data-glow]'))return sfx.ui(b.getAttribute('aria-pressed')==='true'?'close':'shine');
  if(b.matches('[data-choice]'))return sfx.ui('aura');
  if(b.matches('[data-em],#farmer,#emoteBtn'))return sfx.ui('wave');
  if(b.matches('.plotBtn'))return sfx.ui('plot');
  if(b.matches('.seed,[data-fruit]'))return sfx.ui('seed');
  if(b.matches('#qPlus,#qMinus'))return sfx.ui(b.id==='qPlus'?'up':'down');
  if(b.matches('#rs-autoRoll'))return;
  if(b.matches('.tog'))return sfx.ui(b.getAttribute('aria-checked')==='true'?'off':'on');
  if(b.matches('#btnAuto,#rpAuto,#sLock'))return;
  if(b.matches('.medal,#btnProfile,#rollSet,#rpSettings,#rmExpand,#rmInfo,#myPets'))return sfx.ui('open');
  if(b.id==='btnRoll'&&document.body.dataset.roll==='expanded')return;
  sfx.click();
 },true);
}
