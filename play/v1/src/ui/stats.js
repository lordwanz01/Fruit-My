// FRUIT MY · player statistics in the profile (owner request 2026-12-23).
// Read-only numbers from the server (public.player_stats): nothing here changes the game.
import {lang} from '../i18n.js';
import {RARITIES} from '../../../fruitmy/src/core/rarity.js';
import {names as FISH_NAMES, kg} from '../../jeti/catalog.js';

const EN = lang === 'en';
const L = (ms, en) => EN ? en : ms;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const num = v => Number(v || 0).toLocaleString('en-US');
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const played = s => {
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return h ? `${h} ${L('jam', 'h')} ${m} ${L('minit', 'min')}` : `${m} ${L('minit', 'min')}`;
};
const date = ms => new Date(ms).toLocaleDateString(EN ? 'en-GB' : 'ms-MY', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur'});
const rar = r => `<em class="pStatR" style="color:${RARITIES[r]?.ui || '#fff'}">${cap(r)}</em>`;

export async function fillStats(hud, box) {
  let s;
  try { s = await hud.game.social.stats(); } catch { s = null; }
  if (!box.isConnected) return;
  if (!s || s.error) { box.innerHTML = `<p class="lead">${esc(s?.error || L('Statistik tidak dapat dimuatkan.', 'Statistics unavailable.'))}</p>`; return; }
  const cell = (label, value, sub = '') => `<div class="stat"><small>${label}</small><b>${value}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
  const fish = s.bestFish ? `${esc(FISH_NAMES?.[s.bestFish.item] || 'Ikan')} · ${kg(s.bestFish.weight)}` : L('Belum ada', 'None yet');
  box.innerHTML = `
    <div class="stats">
      ${cell(L('Masa bermain', 'Time played'), played(s.playSeconds), L('sejak ', 'since ') + date(s.joined))}
      ${cell(L('Jumlah roll', 'Total rolls'), num(s.rolls))}
      ${cell(L('Benih ditanam', 'Seeds planted'), num(s.plants))}
      ${cell(L('Coin dikutip', 'Coins collected'), num(s.gardenIncome), L('dari kebun', 'from the garden'))}
      ${cell(L('Coin diperoleh', 'Coins earned'), num(s.coinsEarned), L('semua sumber', 'all sources'))}
      ${cell(L('Coin dibelanja', 'Coins spent'), num(s.coinsSpent))}
      ${cell(L('Buah ditemui', 'Fruits found'), `${num(s.fruitsFound)} / ${num(s.fruitsTotal)}`, `${num(s.combosFound)} / ${num(s.combosTotal)} ${L('dengan mutasi', 'with mutations')}`)}
      ${cell(L('Pet ditemui', 'Pets found'), `${num(s.petsFound)} / ${num(s.petsTotal)}`, s.shiny ? `${num(s.shiny)} shiny` : '')}
      ${cell(L('Penemuan Legendary+', 'Legendary+ finds'), num(s.rareFinds))}
    </div>
    <div class="list pStatBest">
      <div class="row"><span class="grow"><small>${L('Buah paling jarang', 'Rarest fruit')}</small><br><b>${s.bestFruit ? `${esc(s.bestFruit.name)} ${s.bestFruit.mutation !== 'normal' ? cap(s.bestFruit.mutation) : ''}` : L('Belum ada', 'None yet')}</b></span>${s.bestFruit ? rar(s.bestFruit.rarity) : ''}</div>
      <div class="row"><span class="grow"><small>${L('Pet paling jarang', 'Rarest pet')}</small><br><b>${s.bestPet ? `${esc(s.bestPet.name)}${s.bestPet.shiny ? ' (Shiny)' : ''}` : L('Belum ada', 'None yet')}</b></span>${s.bestPet ? rar(s.bestPet.rarity) : ''}</div>
      <div class="row"><span class="grow"><small>${L('Ikan paling berat', 'Heaviest fish')}</small><br><b>${fish}</b></span></div>
    </div>`;
}
