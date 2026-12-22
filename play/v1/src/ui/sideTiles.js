// The Harian and Akuarium tiles sit side by side at the top left, under the FRUIT MY BETA label.
export function sideTiles(){
 let c=document.querySelector('#hud .sideTiles');
 if(!c){c=document.createElement('div');c.className='sideTiles';(document.getElementById('hud')||document.body).append(c)}
 return c;
}
