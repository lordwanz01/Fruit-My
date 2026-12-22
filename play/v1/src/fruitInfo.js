// One place for fruit name, rarity, lore and picture: the 48 roll fruits of the
// catalog plus the Jeti Rimba exclusive fruits (src/config/gameConfig.js).
import {CATALOG, getFruitInfo} from '../../fruitmy/src/fruits/catalog.js';
import {JETI_FRUITS} from './config/gameConfig.js';

const jeti = new Map(JETI_FRUITS.map(f => [f.id, f]));
export const isJetiFruit = id => jeti.has(id);
export const fruitInfo = id => getFruitInfo(id) || jeti.get(id);
export const fruitArt = id => jeti.get(id)?.art || './v1/assets/art/f' + CATALOG.findIndex(f => f.id === id) + '.webp';
export const ALL_FRUITS = [...CATALOG, ...JETI_FRUITS];
