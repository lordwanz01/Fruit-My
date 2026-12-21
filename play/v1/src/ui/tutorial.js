// FRUIT MY · first-time tutorial (Phase 2A).
//
// Six short steps shown in a small bubble under the top bar. A step finishes
// only when the player really did it (a successful server/local action, or the
// panel being opened). Online, each finished step is reported to the server,
// which checks it again and pays any approved reward ONCE (rewards are 0 until
// approved). Old local gardens that already have progress never see it.
import {readPrefs,writePrefs} from '../preferences.js';

export const STEPS = [
  ['plant', 'Tap an empty plot and plant your free Pisang seed.'],
  ['grow', 'Your seed is growing. Wait until the fruit is ripe.'],
  ['collect', 'Ripe fruit earns coins. Tap Collect All.'],
  ['roll', 'Rolling is free. Tap ROLL to get a new seed.'],
  ['inventory', 'Open Seeds to plant, lock, sell or replay your seeds.'],
  ['eggs', 'Pets hatch from eggs and give one bonus. Open the Pet Nursery.'],
];
// The local playtest keeps its old key; each online account gets its own, so a
// browser that played the local playtest still shows the steps to a new account.
const prefKey = g => (g.online ? 'tutorial.' + (g.state.player.publicId || 'online') : 'tutorial');

export function tutorial(g) {
  const s = g.state, KEY = prefKey(g), saved = readPrefs(KEY);
  const fresh = s.rolls === 0 && s.coins === 0 && !s.pals.length;
  const done = new Set(g.online ? s.tutorial || [] : saved.done || []);
  if (!g.online && !saved.done && !fresh) return;           // existing local garden: no tutorial
  if (saved.hidden || done.size >= STEPS.length) return;

  const el = document.createElement('div');
  el.className = 'tutorial';
  el.setAttribute('role', 'status');
  el.innerHTML = '<small></small><b></b><button type="button" aria-label="Hide tutorial">Skip</button>';
  document.getElementById('hud').append(el);
  el.querySelector('button').onclick = () => { writePrefs(KEY, {...readPrefs(KEY), hidden: true}); stop(); };

  const current = () => STEPS.find(([k]) => !done.has(k))?.[0];
  function paint() {
    const k = current();
    if (!k) { el.querySelector('small').textContent = 'Tutorial complete'; el.querySelector('b').textContent = 'Your garden is ready. Have fun!'; setTimeout(stop, 4000); return; }
    const i = STEPS.findIndex(([x]) => x === k);
    el.querySelector('small').textContent = `Tutorial ${i + 1}/${STEPS.length}`;
    el.querySelector('b').textContent = STEPS[i][1];
  }
  let busy = Promise.resolve();
  function finish(k) {
    if (current() !== k) return;
    done.add(k); paint();
    if (!g.online) {
      writePrefs(KEY, {...readPrefs(KEY), done: [...done]});
      if (k === STEPS.at(-1)[0]) g.act('tutorialReward').then(d => d?.gain && g.hud.toast('Tutorial reward +' + d.gain + ' coins · hatch your first pet!'));
      return;
    }
    // The server re-checks the step; if it disagrees, the step is shown again.
    busy = busy.then(() => g.account.tutorial(k)).then(d => {
      if (d?.code === 'not_done' || d?.code === 'order') { done.delete(k); paint(); }
      else if (d?.reward > 0) { g.hud.toast('Tutorial reward +' + d.reward + ' coins · hatch your first pet!'); return g.act('load'); }
    }, () => {});
  }

  // Successful actions move the tutorial forward.
  const act = g.act;
  g.act = async (type, args) => {
    const d = await act(type, args);
    if (d && !d.error) {
      if (type === 'plant') finish('plant');
      if (type === 'collect') { finish('grow'); finish('collect'); }
      if (type === 'roll' && d.roll) finish('roll');
    }
    return d;
  };
  const wrap = (name, step) => { const f = g.hud[name].bind(g.hud); g.hud[name] = (...a) => { finish(step); return f(...a); }; };
  wrap('openSeeds', 'inventory');
  wrap('kennel', 'eggs');
  const ripe = setInterval(() => {
    if (current() === 'grow' && g.state.plots.some(p => g.statusOf(p).state === 'mature')) finish('grow');
  }, 1000);
  function stop() { clearInterval(ripe); el.remove(); }
  paint();
}

// New gardens choose a male or female farmer once, before the tutorial.
// Only the gender is chosen here (the approved artwork has two farmers);
// it can be changed later by tapping the farmer in the garden.
export function chooseFarmer(g) {
  const s = g.state, KEY = prefKey(g), saved = readPrefs(KEY);
  const fresh = s.rolls === 0 && s.coins === 0 && !s.pals.length && !(s.tutorial || []).length
    && (!g.online || /^Farmer\d+$/.test(s.player.username));
  if (!fresh || saved.farmer || saved.hidden || saved.done) return Promise.resolve();
  return new Promise(resolve => {
    const h = g.hud, close = h.closeSheet.bind(h);
    let pick = s.character.gender || 'male';
    const finish = () => { h.closeSheet = close; writePrefs(KEY, {...readPrefs(KEY), farmer: true}); resolve(); };
    h.closeSheet = () => { close(); finish(); };
    const card = (k, i) => `<button class="farmerPick" data-g="${k}" aria-pressed="${pick === k}"><img alt="" src="./v1/assets/art/hero${i}.webp"><b>${k === 'male' ? 'Male farmer' : 'Female farmer'}</b></button>`;
    h.openSheet(`<h2>Choose your farmer</h2>
      <div class="farmerPicks">${card('male', 0)}${card('female', 1)}</div>
      <p class="note">You can change this later by tapping your farmer in the garden.</p>
      <div class="btnrow"><button class="pbtn gold" id="farmerGo">Start farming</button></div>`, el => {
      const btns = el.querySelectorAll('[data-g]');
      btns.forEach(b => b.onclick = () => { pick = b.dataset.g; btns.forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
      el.querySelector('#farmerGo').onclick = async e => {
        e.currentTarget.disabled = true;
        if (pick !== s.character.gender && await g.act('gender', {value: pick})) { g.drawFarmer(); g.hud.setAvatar(g.icons.portrait()); }
        h.closeSheet();
      };
    }, 'farmer');
  });
}
