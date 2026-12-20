// FRUIT MY — official fruit list (48). Names and rarities are fixed by design.
// `id` is a stable slug for code/DB integration; `name` is the display name.
export const CATALOG = [
  // COMMON (10)
  { id: 'pisang',          name: 'Pisang',          rarity: 'common',    lore: 'A sunny triple-hand of bananas, freckle-tipped and ready to peel.' },
  { id: 'betik',           name: 'Betik',           rarity: 'common',    lore: 'Halved to show off its sunset flesh and glossy black seed pearls.' },
  { id: 'tembikai',        name: 'Tembikai',        rarity: 'common',    lore: 'A plump striped melon with a curly tendril — summer in a sphere.' },
  { id: 'nanas',           name: 'Nanas',           rarity: 'common',    lore: 'Golden diamond scales crowned with a spray of teal leaves.' },
  { id: 'oren',            name: 'Oren',            rarity: 'common',    lore: 'Juicy dimpled citrus with a single glossy leaf.' },
  { id: 'epal',            name: 'Epal',            rarity: 'common',    lore: 'Candy-red with a sunlit blush around its stem.' },
  { id: 'anggur',          name: 'Anggur',          rarity: 'common',    lore: 'A dusky violet cluster under a broad vine leaf.' },
  { id: 'mangga',          name: 'Mangga',          rarity: 'common',    lore: 'The classic curved mango, ripening green to flame.' },
  { id: 'kelapa',          name: 'Kelapa',          rarity: 'common',    lore: 'Young green coconut, freshly opened — straw included.' },
  { id: 'jambu-batu',      name: 'Jambu Batu',      rarity: 'common',    lore: 'Pebbly lime-green guava with a tiny crown at its base.' },
  // UNCOMMON (12)
  { id: 'rambutan',        name: 'Rambutan',        rarity: 'uncommon',  lore: 'Ruby shell wrapped in soft hair that fades to lime at the tips.' },
  { id: 'langsat',         name: 'Langsat',         rarity: 'uncommon',  lore: 'A pale golden string of little ovals hanging from one stalk.' },
  { id: 'manggis',         name: 'Manggis',         rarity: 'uncommon',  lore: 'The Queen: royal plum skin under a chunky jade calyx.' },
  { id: 'nangka',          name: 'Nangka',          rarity: 'uncommon',  lore: 'A heavy jackfruit studded with hundreds of tiny pyramids.' },
  { id: 'ciku',            name: 'Ciku',            rarity: 'uncommon',  lore: 'Suede-brown outside, honey-caramel inside.' },
  { id: 'salak',           name: 'Salak',           rarity: 'uncommon',  lore: 'Snake-scaled teardrop in burnished mahogany.' },
  { id: 'laici',           name: 'Laici',           rarity: 'uncommon',  lore: 'A crinkled pink shell beside its peeled, pearl-white twin.' },
  { id: 'kedondong',       name: 'Kedondong',       rarity: 'uncommon',  lore: 'Twin glossy green ovals, crisp and tangy.' },
  { id: 'mata-kucing',     name: 'Mata Kucing',     rarity: 'uncommon',  lore: 'One peeled berry stares back — the cat’s eye.' },
  { id: 'limau-bali',      name: 'Limau Bali',      rarity: 'uncommon',  lore: 'A giant pear-shaped pomelo in soft chartreuse.' },
  { id: 'dokong',          name: 'Dokong',          rarity: 'uncommon',  lore: 'A tight, bright-yellow bouquet of round berries.' },
  { id: 'duku',            name: 'Duku',            rarity: 'uncommon',  lore: 'Fewer, fatter, velvet-tan globes on a stout stalk.' },
  // RARE (10)
  { id: 'pulasan',         name: 'Pulasan',         rarity: 'rare',      lore: 'Wine-dark shell bristling with stubby knobs; chrome growth collar.' },
  { id: 'kuini',           name: 'Kuini',           rarity: 'rare',      lore: 'Perfumed olive mango freckled with pale lenticels.' },
  { id: 'bacang',          name: 'Bacang',          rarity: 'rare',      lore: 'The broad-shouldered horse mango, forest green with a rust blush.' },
  { id: 'binjai',          name: 'Binjai',          rarity: 'rare',      lore: 'Sliced open to reveal snow-white flesh around a golden stone.' },
  { id: 'durian-belanda',  name: 'Durian Belanda',  rarity: 'rare',      lore: 'Heart-shaped soursop with soft curling spines.' },
  { id: 'markisa',         name: 'Markisa',         rarity: 'rare',      lore: 'Wrinkled amethyst shell; its half spills golden seeded pulp.' },
  { id: 'cermai',          name: 'Cermai',          rarity: 'rare',      lore: 'Ribbed jade lanterns clustered tight along a twig.' },
  { id: 'kundang',         name: 'Kundang',         rarity: 'rare',      lore: 'Glossy apricot-orange plum-mangoes in a little trio.' },
  { id: 'rambai',          name: 'Rambai',          rarity: 'rare',      lore: 'A long pendant chain of sandy-gold berries.' },
  { id: 'sentul',          name: 'Sentul',          rarity: 'rare',      lore: 'Velvety amber globe with a star-shaped calyx.' },
  // EPIC (6)
  { id: 'tarap',           name: 'Tarap',           rarity: 'epic',      lore: 'Soft-spiked and luminous: every nub glows like a lime lantern.' },
  { id: 'bambangan',       name: 'Bambangan',       rarity: 'epic',      lore: 'Bronze skin cracked with molten amber veins.' },
  { id: 'dabai',           name: 'Dabai',           rarity: 'epic',      lore: 'Obsidian olives, each holding a violet spark within.' },
  { id: 'tampoi',          name: 'Tampoi',          rarity: 'epic',      lore: 'Golden globes stitched with seams of warm light.' },
  { id: 'marang',          name: 'Marang',          rarity: 'epic',      lore: 'A shaggy emerald giant with teal-glowing tendrils.' },
  { id: 'cempedak',        name: 'Cempedak',        rarity: 'epic',      lore: 'Long honeycomb fruit whose seams shine like circuitry.' },
  // LEGENDARY (4)
  { id: 'durian',          name: 'Durian',          rarity: 'legendary', lore: 'The King of Fruits — gilded thorns and a jewelled crown.' },
  { id: 'buah-tin',        name: 'Buah Tin',        rarity: 'legendary', lore: 'A royal fig and its rose-gold heart, under a golden leaf.' },
  { id: 'buah-zaitun',     name: 'Buah Zaitun',     rarity: 'legendary', lore: 'An olive branch forged in gold — the fruit of peace.' },
  { id: 'delima',          name: 'Delima',          rarity: 'legendary', lore: 'Split to reveal a treasury of ruby arils beneath a gold crown.' },
  // MYTHIC (4)
  { id: 'matoa',           name: 'Matoa',           rarity: 'mythic',    lore: 'A celestial cluster orbited by a crimson ring.' },
  { id: 'nam-nam',         name: 'Nam Nam',         rarity: 'mythic',    lore: 'Three crescent pods etched with glowing runes — a moon emblem.' },
  { id: 'keranji',         name: 'Keranji',         rarity: 'mythic',    lore: 'Black velvet pods; one cracks open around an ember core.' },
  { id: 'buah-mentega',    name: 'Buah Mentega',    rarity: 'mythic',    lore: 'Crimson velvet laced with gold filigree, crowned and haloed.' },
  // SECRET (2)
  { id: 'belimbing-merah', name: 'Belimbing Merah', rarity: 'secret',    lore: 'A blood-red star with a floating slice of starlight.' },
  { id: 'durian-sukang',   name: 'Durian Sukang',   rarity: 'secret',    lore: 'The obsidian king, split open to reveal glowing crimson flesh.' },
].map((f, i) => ({ ...f, index: i + 1, mutation: 'normal' }));

const byId = new Map(CATALOG.map((f) => [f.id, f]));
export const getFruitInfo = (id) => byId.get(id);
