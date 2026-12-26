// FRUIT MY · the "?" button (owner approved 2026-12-25): three short sentences with pictures for
// every screen, plus the card that explains mutations the first time a player rolls one.
// It is its own dialog, so it also opens on top of the Jeti, Gua, Gerai and Laut screens.
import {lang} from '../i18n.js';
import {icon, fruitImg} from './icons.js';
import {sfx} from '../audio/sfx.js';
import {fmtRate} from './format.js';
import {readPrefs, writePrefs} from '../preferences.js';
import {EGGS, MUTATIONS, petRate} from '../config/gameConfig.js';
import {fruitInfo} from '../fruitInfo.js';
import {mutColor} from '../roll/RollPanel.js';

const L = (ms, en) => (lang === 'en' ? en : ms);
const pic = src => `<img alt="" src="./v1/${src}" draggable="false">`;
const cap = s => s[0].toUpperCase() + s.slice(1);
const top = MUTATIONS.void.income;
const mutRow = () => [fruitImg('pisang', 'gold'), L(`<b>Mutasi</b> (Gold, Rainbow, Void...) ialah bonus: buah yang sama beri lebih banyak coin, hingga ${top} kali ganda!`, `A <b>mutation</b> (Gold, Rainbow, Void...) is a bonus: the same fruit makes more coins, up to ${top} times!`)];

/** Numbers the jetty fills in for the combo card. */
export const helpData = {combo: 0, steps: [[5, 50], [10, 150], [20, 400], [30, 600]], left: null};
const HELP = {
  roll: () => [L('Roll Benih', 'Seed Roll'), [
    [icon('roll'), L('Tekan <b>ROLL</b> untuk dapat 1 benih. Sentiasa percuma, tanpa had.', 'Tap <b>ROLL</b> to get 1 seed. Always free, no limit.')],
    [icon('sparkle'), L('Warna menunjukkan <b>rarity</b>. Common paling mudah dapat, Secret paling jarang dan paling banyak coin.', 'The colour shows the <b>rarity</b>. Common is the easiest, Secret is the rarest and makes the most coins.')], mutRow()]],
  seeds: () => [L('Inventori Benih', 'Seed Inventory'), [
    [icon('seeds'), L('Semua benih anda ada di sini. Tekan satu benih untuk <b>Tanam, Jual atau Kunci</b>.', 'All your seeds are here. Tap a seed to <b>Plant, Sell or Lock</b> it.')],
    [icon('coin'), L('Angka coin ialah pendapatan setiap 5 saat bila buah masak. <b>Tanam yang paling tinggi dahulu.</b>', 'The coin number is the income every 5 seconds once ripe. <b>Plant the highest first.</b>')], mutRow()]],
  plot: () => [L('Petak Kebun', 'Garden Plot'), [
    [icon('seeds'), L('Tanam benih di petak kosong. Makin jarang buah, makin lama tumbuh, tetapi <b>makin banyak coin</b>.', 'Plant a seed in an empty plot. Rarer fruit grows slower but makes <b>more coins</b>.')],
    [icon('collect'), L('Buah masak beri coin setiap 5 saat, juga semasa game ditutup. <b>Kutip selalu</b> sebelum simpanan penuh.', 'Ripe fruit makes coins every 5 seconds, also while the game is closed. <b>Collect often</b> before the storage is full.')],
    [icon('close'), L('Nak tukar buah? Buang tanaman dan <b>benihnya dikembalikan</b> kepada anda.', 'Want another fruit? Remove the plant and <b>its seed comes back</b> to you.')]]],
  pets: () => [L('Pet', 'Pets'), [
    [icon('egg'), L(`Tetaskan telur untuk dapat pet (${EGGS.nature.price.toLocaleString('en-US')} coin). Telur pertama percuma.`, `Hatch an egg to get a pet (${EGGS.nature.price.toLocaleString('en-US')} coins). The first egg is free.`)],
    [icon('pets'), L('<b>Pakai satu pet</b> dan bonusnya terus aktif, contohnya lebih banyak coin atau tumbuh lebih cepat.', '<b>Equip one pet</b> and its bonus is on, for example more coins or faster growth.')],
    [icon('sparkle'), L('Pet Shiny bercahaya putih. Ia untuk kecantikan sahaja, bonusnya sama.', 'A Shiny pet glows white. It is only for looks; its bonus is the same.')]]],
  index: () => [L('Indeks', 'Index'), [
    [icon('index'), L('Semua buah yang pernah anda dapat ada di sini. Gambar gelap bermaksud <b>belum dijumpai</b>.', 'Every fruit you have ever had is here. A dark picture means <b>not found yet</b>.')],
    [icon('sparkle'), L('Peluang setiap rarity dan mutasi ada di bahagian bawah.', 'The odds of every rarity and mutation are at the bottom.')], mutRow()]],
  visit: () => [L('Rakan', 'Friends'), [
    [icon('user'), L('Cari pemain dengan nama atau ID, kemudian <b>lawat kebun mereka</b>.', 'Find players by name or ID, then <b>visit their garden</b>.')],
    [icon('plus'), L('Tambah sebagai rakan dan beri Like pada kebun yang anda suka.', 'Add friends and Like the gardens you enjoy.')],
    [icon('lock'), L('Kebun anda selamat. Pelawat <b>tidak boleh ambil</b> coin atau buah anda.', 'Your garden is safe. Visitors <b>cannot take</b> your coins or fruit.')]]],
  leaderboard: () => [L('Ranking', 'Ranking'), [
    [icon('trophy'), L('Tekan setiap tab untuk lihat pemain terbaik, contohnya pendapatan kebun dan jumlah roll.', 'Tap the tabs to see the best players, for example garden income and most rolls.')],
    [icon('user'), L('Kedudukan anda ada di bahagian bawah.', 'Your own place is at the bottom.')],
    [icon('visit'), L('Tekan nama pemain untuk <b>lawat kebun mereka</b> dan dapat idea.', 'Tap a player to <b>visit their garden</b> and get ideas.')]]],
  shop: () => [L('Kedai', 'Shop'), [
    [icon('plus'), L('<b>Naik Taraf</b> dibeli sekali dan kekal selamanya.', '<b>Upgrades</b> are bought once and last for ever.')],
    [icon('seeds'), L('<b>Barang Harian</b> bertukar setiap 12 tengah malam.', '<b>Daily Items</b> change every midnight (Malaysia time).')],
    [icon('coin'), L('Semuanya guna coin game yang anda kumpul di kebun.', 'Everything uses the game coins you earn in your garden.')]]],
  daily: () => [L('Harian', 'Daily'), [
    [icon('coin'), L('Ambil <b>hadiah percuma</b> setiap hari. Makin lama berturut-turut, makin besar.', 'Take a <b>free gift</b> every day. The more days in a row, the bigger.')],
    [icon('trophy'), L('Siapkan <b>misi kebun</b> dan tekan untuk ambil ganjaran.', 'Finish the <b>garden missions</b> and tap to take the reward.')],
    [icon('auto'), L('Misi baharu setiap 12 tengah malam.', 'New missions every midnight (Malaysia time).')]]],
  jetty: () => [L('Jeti Rimba', 'Jungle Jetty'), [
    [pic('jeti/art/16.webp'), L('<b>Tahan BALING</b> dan lepas. Tunggu ikan makan, kemudian tekan <b>SENTAP</b>.', '<b>Hold CAST</b> and let go. Wait for a bite, then tap <b>STRIKE</b>.')],
    [icon('auto'), L('<b>Tahan TARIK</b> = ke kanan, lepas = ke kiri. Kekalkan pelampung dalam zon ikan sampai meter penuh. Ikan jarang terlalu kuat? Naik taraf <b>Joran</b> di Kedai.', '<b>Hold PULL</b> = right, let go = left. Keep the float in the fish zone until the meter is full. Rare fish too strong? Upgrade the <b>Rod</b> in the Shop.')],
    [icon('coin'), L('<b>Jual ikan</b> untuk coin. Misi harian dan Bos Ikan hujung minggu beri ganjaran lebih.', '<b>Sell fish</b> for coins. Daily missions and the weekend Boss Fish give more.')]]],
  sea: () => [L('Peta Laut', 'Sea Map'), [
    [pic('assets/laut/ikon-peta.webp'), L('Tekan satu tempat dan <b>bot anda belayar ke sana</b>.', 'Tap a place and <b>your boat sails there</b>.')],
    [pic('jeti/art/16.webp'), L('Tempat berkunci dibuka dengan menangkap <b>jenis ikan yang berlainan</b> di Jeti Rimba: 3 jenis untuk Paya Bakau, 6 jenis untuk Laut Dalam.', 'Locked places open when you catch <b>different kinds of fish</b> at the Jungle Jetty: 3 kinds for Paya Bakau, 6 kinds for Laut Dalam.')],
    [pic('assets/laut/bot-2.webp'), L('Tekan <b>Bot</b> di bawah untuk naik taraf. Bot lebih besar boleh pasang lebih banyak bubu.', 'Tap the <b>boat</b> at the bottom to upgrade it. A bigger boat sets more traps.')]]],
  paya: () => [L('Paya Bakau', 'Mangrove Swamp'), [
    [pic('assets/laut/bubu.webp'), L('Tekan tempat kosong untuk <b>pasang bubu</b>, kemudian pilih 1, 4 atau 8 jam. Lebih lama, lebih banyak tangkapan.', 'Tap an empty spot to <b>set a trap</b>, then choose 1, 4 or 8 hours. Longer means more catches.')],
    [pic('assets/laut/bubu-penuh.webp'), L('Bubu berjalan walaupun game ditutup. Bila keluar tulisan <b>Angkat!</b>, tekan bubu itu.', 'Traps keep working while the game is closed. When one says <b>Angkat!</b>, tap it.')],
    [pic('assets/laut/lari.webp'), L('<b>Tekan setiap ketam</b> sebelum masa habis. Jangan sentuh ikan buntal, nanti masa berkurang.', '<b>Tap every crab</b> before time runs out. Do not touch the puffer fish, they cost you time.')]]],
  dalam: () => [L('Laut Dalam', 'Deep Sea'), [
    [pic('assets/laut/kail.webp'), L('<b>Seret jari ke kiri dan kanan</b> untuk gerakkan kail. Sentuh bayang ikan untuk tangkap, sampai 5 ekor.', '<b>Swipe left and right</b> to move the hook. Touch fish shadows to catch them, up to 5.')],
    [pic('assets/laut/mutiara.webp'), L('Kutip <b>mutiara</b> untuk coin. Bola perisai, magnet dan turbo membantu anda.', 'Pick up <b>pearls</b> for coins. The shield, magnet and turbo balls help you.')],
    [pic('assets/laut/obor-1.webp'), L('Elakkan karang, obor-obor dan jerung. <b>Kena 3 kali</b>, separuh hasil terlepas. Tekan <b>TARIK NAIK</b> bila-bila masa untuk selamat.', 'Avoid coral, jellyfish and sharks. <b>3 hits</b> and you lose half of it. Tap <b>TARIK NAIK</b> (pull up) any time to be safe.')]]],
  combo: () => [L('Combo', 'Combo'), [
    [pic('jeti/art/16.webp'), L(`Combo ialah bilangan ikan yang anda tangkap <b>berturut-turut</b>. Sekarang: <b>×${helpData.combo}</b>.`, `Your combo is how many fish you caught <b>in a row</b>. Now: <b>×${helpData.combo}</b>.`)],
    [icon('coin'), L(`Setiap sasaran beri <b>bonus coin</b>: ${helpData.steps.map(([k, v]) => `×${k} = +${v}`).join(', ')}.`, `Each step pays <b>bonus coins</b>: ${helpData.steps.map(([k, v]) => `×${k} = +${v}`).join(', ')}.`)
      + (helpData.left === null || helpData.left === undefined ? '' : L(` Baki bonus hari ini: ${helpData.left}.`, ` Bonus left today: ${helpData.left}.`))],
    [icon('close'), L('Combo <b>kembali kosong</b> kalau ikan terlepas, tali putus atau lambat sentap.', 'The combo <b>starts again</b> if a fish escapes, the line snaps or you strike late.')]]],
  kelong: () => [L('Kelong Malam', 'Night Platform'), [
    [pic('assets/laut/sotong.webp'), L('<b>Tekan lampu</b> tepat semasa sotong sampai. Ikut rentak lagu!', '<b>Tap the lamp</b> just when a squid reaches it. Follow the beat!')],
    [pic('assets/laut/buntal.webp'), L('Jangan tekan bila <b>ikan buntal</b> sampai. Terlepas sotong atau salah tekan, lampu makin malap.', 'Do not tap when a <b>puffer fish</b> comes. Missed squid and wrong taps dim the lamp.')],
    [pic('assets/laut/umpan.webp'), L('<b>Umpan</b> guna benih buah biasa. Hidupan laut yang belum anda ada akan datang dahulu. Peluang rarity tetap sama.', '<b>Bait</b> uses normal fruit seeds. Sea creatures you do not have yet come first. The rarity odds stay the same.')]]],
  cave: () => [L('Gua Kristal', 'Crystal Cave'), [
    [pic('assets/batu-1.webp'), L('Pecahkan <b>30 batu setiap hari</b>. Tiga ketukan untuk satu batu.', 'Break <b>30 rocks a day</b>. Three hits for each rock.')],
    [pic('assets/cangkul.webp'), L('Tekan KETUK! bila garisan putih masuk <b>zon emas</b>. Tepat 3 kali = kristal berganda.', 'Tap HIT! when the white line is in the <b>gold zone</b>. 3 good hits = double crystals.')],
    [pic('assets/kristal-rare.webp'), L('Jual kristal dalam <b>Koleksi</b>. Ada juga buah dan pet yang hanya wujud di Gua.', 'Sell crystals in <b>Collection</b>. Some fruits and pets live only in the cave.')]]],
  stall: () => [L('Gerai Buah', 'Fruit Stall'), [
    [pic('assets/gerai/pelanggan-1.webp'), L('<b>6 pelanggan</b> setiap hari. Setiap pesanan perlukan benih buah dari beg anda.', '<b>6 customers</b> a day. Each order needs fruit seeds from your bag.')],
    [pic('assets/gerai/hidangan-jus-oren.webp'), L('Tekan <b>Masak</b> dan ikut 3 langkah. Lebih tepat, lebih banyak tip!', 'Tap <b>Cook</b> and follow 3 steps. The better you do, the bigger the tip!')],
    [icon('lock'), L('Hanya benih Normal digunakan. Benih bermutasi dan berkunci selamat.', 'Only Normal seeds are used. Mutated and locked seeds are safe.')]]],
};

let dlg;
function dialog() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog'); dlg.className = 'helpDlg raw';
  document.body.append(dlg);
  let at = 0; dlg.addEventListener('pointerdown', e => { at = e.target === dlg ? 1 : 0; });
  dlg.onclick = e => { if ((e.target === dlg && at) || e.target.closest('[data-ok]')) { sfx.ui?.('close'); dlg.close(); } };
  return dlg;
}
export const hasHelp = k => k === 'mutation' || !!HELP[k];
export function openHelp(k) {
  if (!HELP[k]) return;
  const [title, rows] = HELP[k](), d = dialog();
  d.innerHTML = `<div class="helpCard"><small>${L('Cara main', 'How to play')}</small><h2>${title}</h2>
    ${rows.map(([p, text]) => `<div class="helpRow"><span class="helpPic">${p}</span><p>${text}</p></div>`).join('')}
    <button type="button" class="pbtn gold" data-ok>${L('Faham', 'Got it')}</button></div>`;
  if (!d.open) d.showModal();
}
export const helpButton = k => `<button type="button" class="helpQ" data-help="${k}" aria-label="${L('Cara main', 'How to play')}">?</button>`;
document.addEventListener('click', e => { const b = e.target.closest?.('[data-help]'); if (b) { sfx.ui?.('open'); openHelp(b.dataset.help); } });

/** What a mutation means, with the fruit that was just rolled. Once per device. */
export function mutationOnce(g, r) {
  const seen = readPrefs('help_seen');
  if (!r || r.mutation === 'normal' || r.preview || seen.mutation || readPrefs('tutorial_off').on) return;
  setTimeout(() => {
    if (document.hidden || readPrefs('help_seen').mutation || g.hud.sheetOpen || g.roll?.endReveal
      || document.querySelector('#hud .tutorial, .fruitCinema, dialog[open]')) return;   // busy: the next mutated seed explains it
    writePrefs('help_seen', {...readPrefs('help_seen'), mutation: true});
    const info = fruitInfo(r.fruit), rate = m => fmtRate(petRate(info.rarity, m) / 2), d = dialog();
    const third = r.mutation === 'void' ? 'gold' : 'void';
    const box = (m, on) => `<figure class="${on ? 'on' : ''}" style="--mc:${mutColor(m)}">${fruitImg(r.fruit, m)}<figcaption><b>${cap(m)}</b>${icon('coin')}${rate(m)}</figcaption></figure>`;
    d.innerHTML = `<div class="helpCard mutCard"><small>${L('Tahniah!', 'Congratulations!')}</small><h2>${L('Benih anda bermutasi!', 'Your seed has a mutation!')}</h2>
      <div class="mutBoxes">${box('normal')}${box(r.mutation, true)}${box(third)}</div>
      <p>${L(`Mutasi ialah bonus. ${info.name} <b>${cap(r.mutation)}</b> ini beri <b>${MUTATIONS[r.mutation].income} kali ganda</b> coin berbanding yang biasa. Tanam ia dahulu!`, `A mutation is a bonus. This <b>${cap(r.mutation)}</b> ${info.name} makes <b>${MUTATIONS[r.mutation].income} times</b> the coins of a normal one. Plant it first!`)}</p>
      <p class="mutNote">${L('Angka di atas: coin setiap 5 saat bila masak.', 'Numbers above: coins every 5 seconds once ripe.')}</p>
      <button type="button" class="pbtn gold" data-ok>${L('Faham', 'Got it')}</button></div>`;
    d.showModal(); sfx.ui?.('open');
  }, 1300);
}
