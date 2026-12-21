// Full-screen "under maintenance" notice. Shown when the owner switches on
// maintenance mode (the server then refuses every player call). Checks every
// 20 seconds and reloads the game as soon as the server is open again.
import {lang} from '../i18n.js';

const EN = lang === 'en';
const T = EN ? {title: 'Under maintenance', lead: 'FRUIT MY is being updated. Your garden is safe and keeps growing.', wait: 'The game reopens by itself when the update is done.', owner: 'Owner sign in'}
  : {title: 'Penyelenggaraan', lead: 'FRUIT MY sedang dikemas kini. Kebun anda selamat dan terus tumbuh.', wait: 'Game akan dibuka semula sendiri bila kemas kini selesai.', owner: 'Log masuk pemilik'};
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export async function showMaintenance(status, signIn) {
  const s = await status();
  const box = document.createElement('div');
  box.className = 'mt raw'; box.setAttribute('role', 'alertdialog');
  box.innerHTML = `<div class="mt-card">
      <img src="./v1/assets/app/icon-192.png" alt="">
      <h2>${T.title}</h2>
      <p>${T.lead}</p>
      ${s?.maintenance?.message ? `<p class="mt-msg">${esc(s.maintenance.message)}</p>` : ''}
      <small>${T.wait}</small>
      ${signIn ? `<button class="mt-owner" type="button">${T.owner}</button>` : ''}
    </div>`;
  document.body.append(box);
  const ld = document.getElementById('loading'); ld?.classList.add('done');
  setTimeout(() => { if (ld?.classList.contains('done')) ld.classList.add('gone'); }, 900);
  const ob = box.querySelector('.mt-owner'); if (ob) ob.onclick = () => signIn();
  setInterval(async () => {
    const x = await status();
    if (x && !x.maintenance?.on) location.reload();
  }, 20000);
}
