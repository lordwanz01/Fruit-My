import {MUTATION_ORDER} from '../config/gameConfig.js';

// Decorative only. Never recolour the fruit or modify its saved mutation.
const kind = key => MUTATION_ORDER.includes(key) ? key : 'normal';
export function auraLayer(key) {
  return `<i class="fruitAura" data-fx="${kind(key)}" aria-hidden="true"><span></span></i>`;
}
export function setAura(image,key) {
  const layer=image.previousElementSibling;
  if (!layer?.classList.contains('fruitAura')) {
    image.insertAdjacentHTML('beforebegin',auraLayer(key));
  } else if(layer.dataset.fx!==kind(key)) {
    layer.dataset.fx=kind(key);
  }
}
