// Optional device preferences must never block the account save.
export function readPrefs(key){
 try{return JSON.parse(localStorage.getItem("guest_play_"+key)||'{}')||{}}catch{return {}}
}
export function writePrefs(key,value){
 try{localStorage.setItem("guest_play_"+key,JSON.stringify(value))}catch{/* session only */}
}
