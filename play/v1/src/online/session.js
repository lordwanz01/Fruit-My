// FRUIT MY · "Account opened somewhere else" screen (one active game per account).
// Shown when the server refuses this page's actions because another page took the
// account over. "Main di sini" takes it back and reloads the garden here.
export function showMoved(claim) {
  document.body.classList.add('sessionMoved');
  document.querySelector('dialog[open]')?.close?.();
  const el = document.createElement('div');
  el.className = 'sessionMoved';
  el.setAttribute('role', 'alertdialog');
  el.innerHTML = `<div class="smCard">
    <svg viewBox="0 0 48 48" class="smIco"><rect x="6" y="10" width="24" height="18" rx="3" fill="#1d6b7d" stroke="#ffd56a" stroke-width="2.5"/><rect x="26" y="18" width="16" height="22" rx="3" fill="#0f4352" stroke="#ffd56a" stroke-width="2.5"/><path d="M14 34h10" stroke="#ffd56a" stroke-width="2.5" stroke-linecap="round"/><circle cx="34" cy="35" r="1.8" fill="#ffd56a"/></svg>
    <h2>Akaun dibuka di tempat lain</h2>
    <p>Kebun anda sedang dimainkan di peranti atau tab lain. Satu akaun hanya boleh bermain di satu tempat pada satu masa.</p>
    <p class="smNote">Kemajuan anda selamat dan disimpan di server.</p>
    <button class="pbtn gold" id="smHere">Main di sini</button>
  </div>`;
  document.body.append(el);
  el.querySelector('#smHere').onclick = async e => {
    e.target.disabled = true; e.target.textContent = 'Memuatkan…';
    try { await claim(); } catch {}
    location.reload();
  };
}
