// Install FRUIT MY on the Home Screen (PWA). Chrome / Android hands us an
// install offer (captured early in index.html as window.__fmInstall); iPhone
// Safari has no such offer, so it gets short instructions instead.
import {icon} from './icons.js';
import {sfx} from '../audio/sfx.js';
import {lang} from '../i18n.js';
import {readPrefs, writePrefs} from '../preferences.js';

const EN = lang === 'en';
export const T = EN ? {
  title: 'Install FRUIT MY', row: 'Install app', rowSub: 'Add FRUIT MY to your Home Screen: full screen, opens straight into your garden',
  lead: 'Add the game to your Home Screen. It opens full screen, straight into your garden, like an app.',
  install: 'Install', later: 'Later', done: 'FRUIT MY is installed. Open it from your Home Screen.',
  ios: 'On iPhone: tap Share, then "Add to Home Screen".',
  other: 'Open the browser menu (⋮) and choose "Install app" or "Add to Home screen".',
  installed: 'Already installed on this device',
} : {
  title: 'Pasang FRUIT MY', row: 'Pasang aplikasi', rowSub: 'Tambah FRUIT MY ke skrin utama: skrin penuh, terus masuk ke kebun anda',
  lead: 'Tambah game ini ke skrin utama telefon. Ia dibuka dalam skrin penuh dan terus masuk ke kebun anda, seperti aplikasi.',
  install: 'Pasang', later: 'Nanti', done: 'FRUIT MY sudah dipasang. Buka dari skrin utama.',
  ios: 'Di iPhone: tekan Kongsi, kemudian "Tambah ke Skrin Utama".',
  other: 'Buka menu browser (⋮) dan pilih "Pasang aplikasi" atau "Tambah ke skrin utama".',
  installed: 'Sudah dipasang di peranti ini',
};

export const installed = () => matchMedia('(display-mode: fullscreen)').matches
  || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Runs the install offer, or shows how to install. Resolves true when installed. */
export async function install(hud) {
  const offer = window.__fmInstall;
  if (!offer) { hud.toast(ios() ? T.ios : T.other, 4200); return false; }
  window.__fmInstall = null;
  offer.prompt();
  const {outcome} = await offer.userChoice.catch(() => ({}));
  if (outcome === 'accepted') { sfx.ui('sell'); hud.toast(T.done, 3600); return true; }
  return false;
}

/** A gentle offer, at most once every 3 days and 3 times in all, when the
 * browser can install and nothing else is on screen. */
export function startInstallHint(g) {
  if (installed()) return;
  addEventListener('appinstalled', () => writePrefs('install_hint', {n: 99}));
  const quiet = () => !g.hud.sheetOpen && !document.querySelector('#hud .tutorial, dialog[open], #loading:not(.done), .fruitCinema');
  const offer = () => {
    const p = readPrefs('install_hint'), n = p.n || 0;
    if (!window.__fmInstall || installed() || n >= 3 || Date.now() - (p.at || 0) < 3 * 864e5) return;
    if (!quiet()) return void setTimeout(offer, 30000);
    writePrefs('install_hint', {n: n + 1, at: Date.now()});
    sfx.ui('open');
    g.hud.openSheet(`
      <div class="raw pw">
        <img class="pw-icon" src="./v1/assets/app/icon-192.png" alt="">
        <h2>${T.title}</h2>
        <p class="lead">${T.lead}</p>
        <div class="btnrow"><button class="pbtn gold" id="pwGo">${icon('plus')} ${T.install}</button><button class="pbtn alt" id="pwLater">${T.later}</button></div>
      </div>`, el => {
      el.querySelector('#pwLater').onclick = () => g.hud.closeSheet();
      el.querySelector('#pwGo').onclick = async () => { g.hud.closeSheet(); await install(g.hud); };
    }, 'install');
  };
  // Wait until the player has had a minute in the garden.
  const arm = () => setTimeout(offer, 60000);
  if (window.__fmInstall) arm(); else addEventListener('fm-installable', arm, {once: true});
}
