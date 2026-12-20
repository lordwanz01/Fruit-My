# FRUIT MY — V1 Garden (Phase 1: visual prototype)

This folder is the new version of FRUIT MY, built **next to** the live game.
It does not touch the live game (`/index.html`), the old `/prototype/`, the
3D fruit gallery (`/fruitmy/`), Supabase, Google login or the current RNG.

When uploaded, it opens at: **https://lordwanz01.github.io/Fruit-My/v1/**

> Phase 1 is a **visual prototype**. All coins, plots, fruits, chat messages and
> players are **temporary test data** (yellow "TEST DATA" tag on screen).
> Nothing is saved and nothing talks to Supabase yet.

---

## What Phase 1 contains (visual redesign)

| Part | Status |
|---|---|
| Premium stylised island: soft sage lawn with noise detail and baked ambient occlusion, swaying instanced grass and flowers, paved paths with flowing LED strips, stone and gunmetal plot pedestals, palms, shrubs, ferns, rocks, curved lamp posts, animated sea and sky (fixed lighting, no weather or day/night) | Done |
| Soft real-time sun shadows (off in Battery saver) + ambient sky light | Done |
| Central plaza with a paved emblem, LED ring, the player's chibi farmer (about 30% larger) and the equipped pet | Done (**placeholder** models until the final character and pet art) |
| 9 plot positions, 4 unlocked + 5 locked (steel iris shutters; tap for the price 10K / 50K / 250K / 1M / 5M) | Done |
| Existing 3D fruits and mutations from `/fruitmy/`, shown bigger on rarity-coloured platforms | Done (reused, not copied) |
| Compact plot labels that sit on the platform rim, never over the fruit | Done |
| Premium HUD: sculpted 3D icons (rendered from real 3D models, no emoji), enamel and gold panels, smaller medallion side buttons, coin balance + garden income, compact collapsible chat | Done |
| **Seed Roll Panel**: expanded / minimized / closed, live 3D reveal, name, rarity, mutation, real probability, cooldown, Manual Roll, Auto Roll | Done (**TEST RNG** in the browser) |
| Reveal animations for all 7 rarities; Legendary, Mythic and Secret cinematics; tap to skip | Done |
| Roll settings: Auto Minimize, Skip Animation, Rare Cinematic, Roll Sound, Auto Roll | Done |
| Seed inventory (test): rarity and mutation filters, sorting, lock, quantity selection, plant into an empty plot | Done (selling comes in Phase 2) |
| Responsive layouts for Android portrait, landscape and desktop; swipe, pinch and mouse camera | Done |
| Real server RNG, saving, login, real plot unlocking, pets, chat, payments | **Not in Phase 1** |

What works in the preview, only on test data:
- **ROLL** opens the floating Seed Roll Panel; you stay in the garden. Every rolled seed goes straight into the test Seed Inventory (max 999 per fruit + mutation; if a stack is full, rolling stops and nothing is destroyed).
- **Minimize** turns the panel into a small bar above the bottom buttons. **Auto Roll** keeps going while the panel is minimized or closed; the panel never opens by itself. Rare finds flash the bar and show a banner.
- Rolls use the **approved odds** in the browser for this preview only (`src/dev/testRng.js`). In Phase 2 every roll and cooldown comes from the server.
- **Settings → Roll settings → Preview reveal animations** plays any rarity's reveal (including Legendary, Mythic and Secret) without changing the odds and without adding a seed.
- **Settings → Test tools → Fast Roll owned (test)** previews the 2-second cooldown. No purchase is made.
- Fruits grow and earn coins every 10 seconds (simulated in the browser). **Collect All** and the plot card's **Collect** add test coins.
- Tap an empty plot (or a seed in **Seeds**) to plant a test seed.
- **Settings** also switches test scenarios (Demo, New player, Showcase with 9 plots), graphics (Battery Saver, Balanced, High), music, sound effects and fullscreen.
- Tap a locked plot to see its price and unlock it with **test coins** (not saved).

---

## Upload to GitHub from an Android phone

You only upload the **`v1` folder**. The `/fruitmy/` folder is already on GitHub, and V1 loads the fruit models from it.

### 1. Unzip
Download `FRUIT_MY_V1_Phase1_Redesign.zip`, open it in **Files by Google** and tap **Extract**.
You get a `v1` folder.

### 2. Upload each folder
GitHub's upload page on a phone cannot upload folders, only files. So upload the files of one folder at a time.

**Option A: upload links (easiest).**
Open each link below in Chrome while logged in to GitHub. Tap **choose your files**, select the files listed, then tap **Commit changes**.
If a link shows "404", use Option B for that folder.

| Open this link | Select these files from the extracted `v1` folder |
|---|---|
| https://github.com/lordwanz01/Fruit-My/upload/main/v1 | `index.html`, `style.css`, `README.md` |
| https://github.com/lordwanz01/Fruit-My/upload/main/v1/assets/fonts | `assets/fonts/fredoka.woff2` |
| https://github.com/lordwanz01/Fruit-My/upload/main/v1/src | `src/main.js` |
| https://github.com/lordwanz01/Fruit-My/upload/main/v1/src/config | `src/config/gameConfig.js` |
| https://github.com/lordwanz01/Fruit-My/upload/main/v1/src/dev | `src/dev/testData.js`, `src/dev/localSim.js`, `src/dev/testRng.js` |
| https://github.com/lordwanz01/Fruit-My/upload/main/v1/src/scene | all 8 files in `src/scene/` |
| https://github.com/lordwanz01/Fruit-My/upload/main/v1/src/ui | `src/ui/hud.js`, `src/ui/icons.js`, `src/ui/format.js`, `src/ui/fullscreen.js`, `src/ui/qualityInfo.js` |
| https://github.com/lordwanz01/Fruit-My/upload/main/v1/src/render | `src/render/IconFactory.js`, `src/render/envMap.js` |
| https://github.com/lordwanz01/Fruit-My/upload/main/v1/src/roll | `src/roll/RollPanel.js`, `src/roll/RevealStage.js` (new folder) |
| https://github.com/lordwanz01/Fruit-My/upload/main/v1/src/audio | `src/audio/sfx.js` (new folder) |

**Already uploaded Phase 1 before?** Upload everything again: almost every file changed. Old files with the same name are simply replaced.

**Option B: create the folder first.**
1. Open your repo, tap **Add file → Create new file**.
2. In the name box type the folder path and a dummy file, for example `v1/src/scene/.keep`. Typing `/` creates folders.
3. Commit. Open the new folder, then tap **Add file → Upload files** and upload that folder's files.

Tip: if the **Add file** button is hidden, turn on **Desktop site** in Chrome's ⋮ menu.

### 3. Check the folder structure on GitHub
```
Fruit-My/
├── index.html            ← live game (unchanged)
├── fruitmy/              ← 3D fruit assets (unchanged, used by v1)
└── v1/
    ├── index.html
    ├── style.css
    ├── README.md
    ├── assets/fonts/fredoka.woff2
    └── src/
        ├── main.js
        ├── config/gameConfig.js
        ├── audio/sfx.js
        ├── dev/testData.js
        ├── dev/localSim.js
        ├── dev/testRng.js
        ├── render/IconFactory.js
        ├── render/envMap.js
        ├── roll/RevealStage.js
        ├── roll/RollPanel.js
        ├── scene/GardenCamera.js
        ├── scene/character.js
        ├── scene/environment.js
        ├── scene/face.js
        ├── scene/layout.js
        ├── scene/mats.js
        ├── scene/pet.js
        ├── scene/plots.js
        ├── ui/format.js
        ├── ui/fullscreen.js
        ├── ui/hud.js
        ├── ui/icons.js
        └── ui/qualityInfo.js
```

### 4. Test
Wait 1–2 minutes for GitHub Pages to update, then open
**https://lordwanz01.github.io/Fruit-My/v1/**.
If it looks old, pull down to refresh, or add `?v=2` to the end of the address.

---

## How the code is organised

| File | What it does |
|---|---|
| `src/config/gameConfig.js` | **All approved gameplay values**: odds, mutation multipliers, growth times, income, plot prices, sell prices, pets, eggs, shiny, products. No UI or 3D code. |
| `src/dev/testData.js` | **Temporary test data** (marked `__TEST__`). Phase 2 replaces it with Supabase data. |
| `src/dev/localSim.js` | Temporary browser-side growth and income simulation, for previewing only. Phase 2 moves this logic to the server. |
| `src/dev/testRng.js` | **Temporary test RNG** using the approved odds (rarity first, then fruit, mutation independent). Phase 2 replaces it with the server roll. |
| `src/roll/RollPanel.js` | Seed Roll Panel: expanded / minimized / closed states, cooldown, Auto Roll loop, roll settings. |
| `src/roll/RevealStage.js` | The 3D reveal: real fruit on its rarity platform, rarity animations and cinematics. Drawn into the main canvas (no second 3D context). |
| `src/render/IconFactory.js` | Builds the sculpted 3D icons, fruit thumbnails and the player portrait once, as images. |
| `src/audio/sfx.js` | Synthesised sound effects (7 rarity reveals, coins, planting, unlock) and the original procedural background music. No audio files. Music / SFX settings and pausing while the tab is hidden. |
| `src/render/envMap.js` | The garden's reflection map. Rebuilt after an Android WebGL context loss (the black-platform fix). |
| `src/ui/qualityInfo.js`, `fullscreen.js` | Graphics presets (Battery Saver / Balanced / High) and fullscreen with a safe fallback. |
| `src/scene/mats.js`, `face.js` | Shared soft-toy materials with rim light; painted anime faces for the farmer and pet. |
| `src/scene/environment.js` | Island, plaza, paths, plot pedestals, vegetation, water, sky. Static objects are merged into a few draw calls; grass and flowers are instanced. |
| `src/scene/layout.js` | Plaza size and the 9 plot positions. |
| `src/scene/plots.js` | The 9 plots: locked, empty, seed (0–30 %), growing fruit (30–99 %), mature (100 %). Non-overlapping labels, collect and unlock ring effects. Uses `FruitDisplay` and `Platform` from `/fruitmy/`. |
| `src/scene/character.js` | Chibi farmer (**placeholder** until final art) with 7 colour slots (hair, eyes, skin, main, secondary, shoes, backpack), breathing, look-around, blinking, stretch idle and 4 emotes. |
| `src/scene/pet.js` | Chibi Banana Monkey (**placeholder** for all 14 pets): hops, sits, looks at the farmer, wags its tail and wanders the plaza. |
| `src/scene/GardenCamera.js` | Touch orbit camera. Fits the garden to any screen shape. |
| `src/ui/hud.js`, `icons.js`, `format.js` | HUD, sheets (Seeds, Pets, Index, Visit, Leaderboard, Shop, Settings, Roll settings, Profile, Plot), chat, toasts, banner, coin effects. `icons.js` keeps an SVG fallback for the 3D icons. |
| `src/main.js` | Starts everything, runs the frame loop (30 FPS cap in Battery Saver), handles WebGL context loss/restore, tab hide/show and resizing. |

V1 imports the fruit models directly from `../fruitmy/src/`. If you improve a fruit in `/fruitmy/`, V1 shows the change automatically.

## Performance notes
- **Balanced** (default): on phones, lighter vegetation, platforms and mutation effects, 1024 px soft shadows, resolution up to 1.5×, lowered step by step (down to about 1×) if the phone stays under ~45 FPS. **Battery Saver**: 30 FPS cap, no shadows, 1× resolution. **High**: full scenery, 2048 px shadows, up to 2×.
- Demo garden on a phone: about 200 draw calls and 400K triangles per frame, **including the shadow pass**. Small details on the farmer and pet do not cast shadows to save draw calls.
- Icons, fruit thumbnails and the portrait are rendered once into images, so the HUD costs nothing per frame.
- The Roll Panel's 3D reveal is drawn into the same canvas only while the panel is open.
- All shaders, including every mutation effect and the reveal stage, are compiled during the loading screen.
- Auto Roll, music and rendering pause when the browser tab is hidden; WebGL context loss is recovered automatically.
- Tested in headless Chrome (Pixel 7 portrait and landscape, 1440×900 desktop). Please check the frame rate on your own phone and try **Battery saver** if it feels slow.

---

## Conflicts and missing requirements found (please confirm before Phase 2)

1. **Live game odds differ from the V1 brief.** The live `index.html` rolls fruit rarity at 50 / 28 / 14 / 6 / 1.5 / 0.45 / 0.05 %. That matches the V1 **pet egg** odds, not the V1 **fruit** odds (55.435 / 30 / 12 / 2.5 / 0.05 / 0.01 / 0.005 %). V1 uses the brief's values. The live game was not changed.
2. **The live RNG runs in the browser** (`Math.random`), so it is not server-authoritative. Phase 2 needs a Supabase database function or Edge Function for rolls and cooldowns.
3. **Payment provider not chosen.** GitHub Pages is static, so RM payments need a provider (for example Stripe, Billplz, ToyyibPay or Google Play Billing) plus a server webhook to verify each payment.
4. **Fruit Luck and Mutation Luck formula.** I read "relatively" as: multiply each boosted rate by (1 + bonus), then take the added total away from Common (or Normal). For example, Fruit Luck +30% makes Epic 3.25% and Common about 54.67%. Please confirm.
5. **Growth bonus when a pet is unequipped mid-growth.** Should the remaining time be recalculated, or keep the time from when the seed was planted?
6. **Removing or moving a mature fruit.** What happens to a removed fruit (destroyed, or back to the inventory as a seed)? Can it move to any empty unlocked plot?
7. **Plot unlock order.** I assumed plots unlock in order (5, then 6, ...). The TEST unlock button follows that rule.
8. **Income cap.** I applied the 8-hour cap to all uncollected coins, online and offline. Please confirm.
9. **Not yet defined:** VIP cosmetic rewards per level, collection milestone cosmetics, username rules, and the final character and pet models (Phase 1 uses placeholders).
10. **Supabase settings needed for Phase 2:** enable **Anonymous sign-ins** (guest login) and **Manual identity linking** (guest → Google) in the Supabase dashboard.
11. **Roll Panel details I chose (please confirm):** the bottom **ROLL** button opens the panel (and rolls when the panel is already open); **Auto Minimize** means "minimize the panel when Auto Roll starts"; Legendary, Mythic and Secret cinematics also play during Auto Roll if **Rare Cinematic** is on (they are very rare), while Common–Epic reveals stay under 1 second. Turning Auto Roll on while the panel is closed shows the minimized bar. Auto Roll is always OFF after a reload.
12. **Auto Roll after returning to the browser.** When you come back, Auto Roll resumes (if it was ON) after one normal cooldown. Nothing is rolled for the time away.

## Next: Phase 2 (after you test Phase 1)
Supabase schema with RLS, guest and Google login with safe account linking, server-side roll, plant, collect and unlock functions, the real seed inventory, and the starter tutorial.
