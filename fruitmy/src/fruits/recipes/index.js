// FRUIT MY — recipe registry: catalog id -> recipe function.
import * as common from './common.js';
import * as uncommon from './uncommon.js';
import * as rare from './rare.js';
import * as epic from './epic.js';
import * as legendary from './legendary.js';
import * as mythic from './mythic.js';
import * as secret from './secret.js';

const toId = (name) => name.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
export const RECIPES = {};
for (const mod of [common, uncommon, rare, epic, legendary, mythic, secret]) {
  for (const [name, fn] of Object.entries(mod)) {
    if (typeof fn === 'function' && !name.startsWith('_') && name !== 'standardLeaf') RECIPES[toId(name)] = fn;
  }
}
