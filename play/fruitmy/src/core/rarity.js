// FRUIT MY — rarity tiers. LED colours drive platforms + UI only (never fruit colour).
export const RARITIES = {
  common:    { key: 'common',    label: 'Common',    order: 0, led: '#f4f7ff', ui: '#e8edf7', accent: '#c9d3e6', platform: 'gunmetal' },
  uncommon:  { key: 'uncommon',  label: 'Uncommon',  order: 1, led: '#38ff8b', ui: '#3cf58e', accent: '#1fbf66', platform: 'gunmetal' },
  rare:      { key: 'rare',      label: 'Rare',      order: 2, led: '#2f8bff', ui: '#4aa0ff', accent: '#1b63d6', platform: 'gunmetal' },
  epic:      { key: 'epic',      label: 'Epic',      order: 3, led: '#b14bff', ui: '#c070ff', accent: '#8a2be2', platform: 'gunmetal' },
  legendary: { key: 'legendary', label: 'Legendary', order: 4, led: '#ffc21a', ui: '#ffd24a', accent: '#e0a100', platform: 'gunmetal' },
  mythic:    { key: 'mythic',    label: 'Mythic',    order: 5, led: '#ff2741', ui: '#ff4b5f', accent: '#d10f2a', platform: 'gunmetal' },
  secret:    { key: 'secret',    label: 'Secret',    order: 6, led: '#ffffff', ui: '#ffffff', accent: '#9aa3b5', platform: 'obsidian' },
};
export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'secret'];
