// Phone vibration (Android browsers). iPhone Safari has no vibration API, so
// every call is a safe no-op there. The player can switch it off in Settings.
import {readPrefs,writePrefs} from './preferences.js';
let on=readPrefs('vibrate').on!==false;
export const haptics={
 supported:typeof navigator!=='undefined'&&typeof navigator.vibrate==='function',
 get on(){return on},
 set(value){on=!!value;writePrefs('vibrate',{on});if(on)this.buzz(30)},
 // Ends a long vibration early (the strike, or the fish swam off).
 stop(){if(this.supported)try{navigator.vibrate(0)}catch{/* ignore */}},
 buzz(pattern){
  if(!on||!this.supported||document.hidden)return;
  try{navigator.vibrate(pattern)}catch{/* blocked before the first tap */}
 }
};
