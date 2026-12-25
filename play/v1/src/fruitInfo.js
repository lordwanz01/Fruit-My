// One place for fruit name, rarity, lore and picture: the 48 roll fruits of the
// catalog plus the Jeti Rimba and Gua Kristal exclusive fruits (src/config/gameConfig.js).
import {CATALOG, getFruitInfo} from '../../fruitmy/src/fruits/catalog.js';
import {JETI_FRUITS, CAVE_FRUITS} from './config/gameConfig.js';

export const EXCLUSIVE_FRUITS = [...JETI_FRUITS, ...CAVE_FRUITS];
const exclusive = new Map(EXCLUSIVE_FRUITS.map(f => [f.id, f]));
export const fruitInfo = id => getFruitInfo(id) || exclusive.get(id);
export const fruitArt = id => exclusive.get(id)?.art || './v1/assets/art/f' + CATALOG.findIndex(f => f.id === id) + '.webp';
export const ALL_FRUITS = [...CATALOG, ...EXCLUSIVE_FRUITS];
