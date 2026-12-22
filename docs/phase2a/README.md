# FRUIT MY · Phase 2A — Akaun, Supabase & Simpanan Awan

Cawangan: `backend-phase-2` · Status: **menunggu ujian & kelulusan pemilik**.
Jangan gabung ke `main` dan jangan mula Phase 2B sebelum diluluskan.

---

## 1. Ringkasan

| Perkara | Status |
|---|---|
| Skema pangkalan data (pemain, benih, plot, pet, sejarah syiling, tutorial, entitlement) | ✅ siap, diuji |
| Row Level Security + tiada tulis terus dari pelayar | ✅ siap, diuji |
| Fungsi server bertauliah (`game_load`, `game_action`, `complete_tutorial_step`, `heartbeat`) | ✅ siap, diuji |
| Main sebagai Guest (Supabase anonymous sign-in) | ✅ siap, diuji (mock) |
| Log masuk Google, pautan Guest → Google, log keluar | ✅ siap, diuji (mock) |
| Simpanan awan automatik + progres merentas peranti | ✅ siap untuk profil/nama/watak/garden permulaan |
| Perlindungan permintaan berganda, konflik simpanan, permintaan serentak, had kadar | ✅ siap, diuji |
| Tutorial asas 6 langkah (+10 syiling sekali sahaja pada langkah akhir, disahkan server) | ✅ siap, diuji |
| RNG / ekonomi / tanam / kutip / pet di server | ⏳ **Phase 2B** — server menolak tindakan ini buat masa ini |

`/play/` **kekal sebagai playtest Guest tempatan yang sama** (localStorage). Mod dalam talian
hanya aktif dengan `/play/?online=1` **dan** selepas `play/v1/src/online/config.js` diisi.

---

## 2. Audit: perbezaan spesifikasi vs kod sedia ada

Nilai gameplay dalam `gameConfig.js` **sepadan** dengan spesifikasi (odds buah, mutasi, pertumbuhan,
pendapatan, harga plot, harga jual benih, odds pet, 14 pet & kebolehan, shiny 0.05%, permulaan
0 syiling + 1 Pisang Normal + 4 plot). 48 ID buah dan rarity disalin 1:1 ke `cfg_fruits`
(diuji: 10/12/10/6/4/4/2). Perbezaan / perkara yang perlu keputusan anda:

1. **Formula level** `level = 1 + floor(rolls / 50)` wujud dalam kod tetapi tiada dalam spesifikasi.
   ➜ **Diputuskan:** level L → L+1 perlu **50 × L roll** (level 10 ≈ 2,250 roll, level 30 ≈ 21,750).
   Server: `private.level_for_rolls`; klien: `levelForRolls` dalam `gameConfig.js`.
2. **Stack penuh (999)**: roll tetap kena cooldown, benih **tidak** diberi, roll tidak dikira, Auto Roll
   berhenti. Nama tetapan `autoSellOverflowOnly: true` mengelirukan — tiada jualan automatik berlaku.
   Dikekalkan seperti diminta sehingga polisi overflow diluluskan.
3. **Warna watak tidak disimpan** dalam playtest (UI tukar warna tetapi tidak memanggil `act('color')`),
   dan **jantina** sentiasa lelaki dari data ujian. ➜ Dibaiki: warna & jantina kini disimpan
   (tempatan dan dalam talian). Dalam mod ilustrasi, warna belum dilukis pada seni (seni webp tetap).
4. **Nama pemain** lalai `Fruit Farmer` (tidak unik) dan membenarkan huruf Unicode.
   ➜ Dalam talian: nama unik (tidak peka huruf besar/kecil), lalai `Farmer<ID>`, **ASCII sahaja**
   (huruf, nombor, ruang, `_`, `-`, 3–16), nama terpelihara (admin, moderator, fruitmy, system,
   official, owner, `Farmer<nombor>`) ditolak.
   ➜ **Diputuskan:** tukar nama pertama percuma, kemudian **sekali setiap 7 hari**; penapis kata kesat
   Melayu + Inggeris di server (`private.blocked_words`, termasuk 0/1/3/4/5 sebagai huruf). Kata pendek
   seperti "sial" hanya ditolak sebagai perkataan penuh, jadi "Sosial", "Grape" tetap dibenarkan.
5. **ID pemain awam** tiada. ➜ `player_profiles.public_id` (nombor, mula 100001) untuk carian masa depan.
6. **Masa** dalam playtest datang dari jam peranti (boleh ditipu). ➜ Dalam talian semua masa dari server.
7. **`guest.js` menyalin semula** `gameConfig.js`, katalog dan `localSim.js` dalam satu fail. Risiko
   nilai tidak selaras. Server kini menjadi sumber utama (`cfg_*`).
8. **Harga jual pet** (`PET_SELL`) ada dalam config tetapi tidak digunakan — kekal tidak aktif.
9. **Kebolehan pet `growth`** mengira semula baki masa tumbuh apabila pet ditukar (bukan hanya tanaman baharu).
   Perlu disahkan untuk Phase 2B.
10. **Had pet 999** ("Nursery full") — tiada dalam spesifikasi.
11. **`index.html` akar** pernah menggunakan projek Ireland untuk log masuk dan ujian sambungan.
    Kini butang **Main Online** membuka `./play/?online=1` yang menggunakan **Fruit My SG**.
    Roll tempatan di halaman akar kekal dalam `fruitmy_save` dan tidak dimuat naik.

---

## 3. Seni bina

```
Pelayar (GitHub Pages /play/)            Supabase (projek "Fruit My")
──────────────────────────────           ─────────────────────────────────────────
main.js ── ?online=1 ──► online/backend.js ─► Auth: anonymous / Google / linkIdentity
cloud.js ◄─ protokol sama ─┘     │
  {type, revision} ──────────────┴──► RPC public.game_action / game_load  (SECURITY DEFINER)
  ◄── {now, revision, state}              │  kunci baris pemain (FOR UPDATE)
                                          │  semak revision, request id, had kadar
                                          ▼
                       public.* (RLS: baca baris sendiri sahaja, TIADA tulis)
                       private.* (tidak didedahkan API: admins, action_requests, rate_limits)
```

Klien tidak pernah menghantar syiling, rarity atau inventori. Ia hanya menghantar **niat**
(`name`, `color`, `gender`, … dan dalam 2B `roll`, `plant`, …). Server membaca pemain dari JWT,
mengesahkan, menulis dalam satu transaksi dan memulangkan keadaan penuh.

---

## 4. Fail yang diubah / ditambah

**Ditambah**
- `supabase/migrations/20261221000000_phase2a_accounts.sql` — skema, RLS, fungsi.
- `supabase/migrations/20261222000000_phase2a_decisions.sql` — keputusan pemilik: lengkung level, peraturan nama + penapis, ganjaran tutorial, buang import simpanan lama.
- `supabase/config.jsonc` — konfigurasi Supabase CLI untuk projek dev (anonymous + manual linking ON, Google OFF sehingga diisi).
- `supabase/tests/supabase_stub.sql` — stub `auth` untuk ujian di PostgreSQL biasa (**ujian sahaja**).
- `supabase/tests/phase2a_test.sql`, `run_local.sh` — 67 ujian pangkalan data.
- `supabase/tests/concurrency_test.sh` — ujian permintaan serentak.
- `supabase/tests/e2e/` — ujian pelayar (Playwright) + `mock.js` (pengganti Auth/PostgREST, **ujian sahaja**).
- `play/v1/src/online/config.js` — URL + *publishable key* projek "Fruit My" (hanya aktif dengan `?online=1`).
- `play/v1/src/online/backend.js` — log masuk, pautan Google, log keluar, panggilan RPC dengan cuba semula selamat.
- `play/v1/src/ui/tutorial.js` — tutorial 6 langkah.
- `play/v1/vendor/supabase-js-2.120.1.umd.js` (+ LICENSE MIT) — dimuat **hanya** dalam mod dalam talian.
- `docs/phase2a/README.md` — dokumen ini.

**Diubah (minimum)**
- `play/v1/src/cloud.js` — boleh tukar backend; mesej ralat ikut mod; watak (jantina/warna) dari simpanan.
- `play/v1/src/main.js` — mod dalam talian pilihan, skrin "Play as Guest / Sign in with Google", tutorial.
- `play/v1/src/ui/hud.js` — label akaun, bahagian Akaun dalam profil, simpan warna & jantina.
- `play/v1/src/guest.js` — tindakan `gender` dan `tutorialReward` tempatan, lengkung level baharu.
- `play/v1/src/config/gameConfig.js` — `levelForRolls` / `rollsForLevel`.
- `play/v1/src/illustrated.js` — teks chat sistem ikut mod (1 baris).
- `play/v1/style.css` — gaya kecil untuk tutorial, butang akaun, cip jantina (ditambah di hujung).

Tidak disentuh: `index.html` akar, `/v1/`, `/fruitmy/`, `/prototype/`, seni, animasi, bunyi.

---

## 5. Pangkalan data

**Konfigurasi (baca sahaja, awam):** `cfg_rarities`, `cfg_mutations`, `cfg_fruits` (48),
`cfg_eggs` (harga 10 = *playtest*, `price_is_final=false`), `cfg_pets` (14), `cfg_plots`,
`cfg_game`, `cfg_tutorial_steps` (10 syiling pada langkah terakhir sahaja).

**Pemain (baca baris sendiri sahaja):**
`player_profiles` (ID awam, nama unik, watak, `is_test`, `last_online_at`), `player_state` (revision,
syiling, rolls, level, cooldown roll, pet dipakai), `player_seeds` (0–999 setiap buah+mutasi, lock),
`player_plots` (9 baris, medan pendapatan pecahan untuk 2B), `player_pets`, `coin_transactions`
(setiap perubahan syiling + baki selepas), `player_tutorial`, `entitlements` (Fast Roll, kosong).

**Peribadi (tidak didedahkan API):** `private.admins`, `private.action_requests`
(id permintaan → jawapan, 1 hari), `private.rate_limits`, `private.blocked_words`.

---

## 6. Polisi keselamatan

- RLS aktif pada setiap jadual. Polisi `owner can read`: `user_id = auth.uid()`. **Tiada** polisi
  INSERT/UPDATE/DELETE; semua geran tulis lalai Supabase **ditarik balik** untuk `anon` dan `authenticated`.
- Semua tulis melalui fungsi `SECURITY DEFINER` dengan `search_path = ''`. `EXECUTE` hanya untuk
  `authenticated` (Guest anonymous juga `authenticated`, tetapi `guest=true` dalam keadaan).
- Fungsi dalaman (`private.add_coins`, `ensure_player`, …) tidak boleh dipanggil dari pelayar.
- **Permintaan berganda:** setiap tindakan membawa UUID; ulang dengan UUID sama → jawapan pertama, tiada kesan.
- **Serentak:** baris `player_state` dikunci `FOR UPDATE`; permintaan kedua menunggu.
- **Konflik simpanan:** `revision` mesti sepadan; jika tidak → `conflict` + keadaan terkini.
- **Had kadar:** 40 tindakan / 10 s, 30 muat / min, 30 tutorial / min; tukar nama sekali / 7 hari (yang pertama percuma).
- **Masa server** (`now()`) untuk semua cap masa; klien hanya menerima `now` untuk paparan.
- **Syiling** hanya berubah melalui `private.add_coins`, yang menulis `coin_transactions` dalam transaksi yang sama dan menolak baki negatif.
- Admin: `private.admins` + `private.is_admin()` (semakan server, belum digunakan). Tiada kunci rahsia di klien.

---

## 7. Strategi migrasi simpanan pelayar lama (localStorage) — **diputuskan**

Simpanan lama **tidak diimport langsung** ke ekonomi dalam talian, kerana sesiapa boleh mengubahnya
melalui DevTools. Fungsi `submit_legacy_snapshot` dan jadual `legacy_snapshots` telah dibuang.
Playtest tempatan `/play/` dan simpanannya kekal tidak berubah dan berasingan. Semua pemain dalam
talian bermula dengan akaun permulaan yang sama. Jika mahu menghargai playtester: lencana kosmetik
"Playtester" diberi manual oleh admin pada Phase 4 (bukan syiling atau item).

---

## 8. Persediaan (dipasang dalam projek sedia ada "Fruit My")

> **Kemas kini 22/12/2026:** projek lama "Fruit My" (`akztvnuxlwgbcbqqdmyz`, Ireland) sudah **dipadam** oleh pemilik.
> Satu-satunya database game ialah **Fruit My SG** (`mlpqzcunxegueugcydkx`, Singapura). Bahagian di bawah disimpan sebagai sejarah sahaja.

Atas permintaan pemilik (21/12/2026), Phase 2A dipasang terus dalam projek `akztvnuxlwgbcbqqdmyz`
melalui Supabase MCP. **Sudah dibuat:**
- Kedua-dua migrasi dijalankan (`phase2a_accounts`, `phase2a_decisions`) dan disahkan pada projek itu.
- Jadual lama (`profiles`, `fruits`, `inventory`, `roll_history`, `game_settings`, `rarities`,
  `mutations`) dan 4 akaun Google sedia ada **tidak disentuh**. Jadual profil Phase 2 dinamakan
  `player_profiles` supaya tidak bertembung dengan `profiles` lama.
- Nota: trigger lama `on_auth_user_created → handle_new_user()` masih mencipta satu baris dalam
  `profiles` lama untuk setiap pengguna baharu (termasuk Guest). Ini tidak menjejaskan Phase 2.
- `play/v1/src/online/config.js` diisi dengan URL dan publishable key (selamat untuk pelayar).

**Masih perlu dibuat oleh pemilik di Dashboard** (tidak boleh melalui MCP):
1. **Authentication → Sign In / Providers**: hidupkan **Allow anonymous sign-ins** dan
   **Allow manual linking**. Disyorkan: CAPTCHA (Cloudflare Turnstile).
2. **Authentication → URL Configuration → Redirect URLs**: *tambah* (jangan buang yang lama)
   `https://lordwanz01.github.io/Fruit-My/play/?online=1` dan `http://localhost:8080/play/?online=1`.
3. Google sudah dikonfigurasi dalam projek ini.

Untuk projek baharu (pilihan): jalankan kedua-dua fail migrasi mengikut urutan di SQL Editor,
hidupkan tetapan di atas, sediakan Google, dan tukar `config.js`.

Buka: `http://localhost:8080/play/?online=1` (`python3 -m http.server 8080` dari akar repo).
Selepas digabung kelak: `https://lordwanz01.github.io/Fruit-My/play/?online=1`.

Senarai semak ujian untuk anda: Play as Guest → tukar nama → tukar jantina → muat semula (kekal) →
Profile → Link Google account → masih garden yang sama → buka di telefon lain → Sign in with Google →
garden yang sama → Log out.

---

## 9. Keputusan ujian (dijalankan dalam sesi ini)

- **Pangkalan data** (PostgreSQL 16 + stub auth): **67/67 lulus** — `supabase/tests/run_local.sh`.
  Termasuk: odds = 100%, 48 buah, akaun permulaan tepat, tiada tulis terus (UPDATE syiling, INSERT
  benih/pet/ledger, DELETE profil, fungsi `private` → semua ditolak), RLS antara pemain, nama unik,
  ID permintaan berganda, konflik revision, tindakan gameplay ditolak, tutorial sekali sahaja +
  ledger, pautan Google kekalkan garden, had kadar, tukar nama 7 hari, penapis kata (termasuk tiada
  salah tolak "Grape"/"Sosial"/"Dickson"), lengkung level tepat di setiap sempadan hingga level 5000,
  ganjaran tutorial 10 hanya pada langkah terakhir, tiada laluan import simpanan lama.
- **Serentak**: **3/3 lulus** — 4 muat pertama serentak = 1 akaun; 2 peranti pada revision sama =
  satu berjaya, satu konflik; UUID sama dihantar 3× serentak = sekali sahaja.
- **Pelayar (Playwright, Android viewport)**: mod tempatan tanpa ralat & tanpa permintaan luar;
  tutorial penuh 6 langkah dengan ganjaran +10 sekali sahaja (cubaan kedua ditolak); simpanan lama (12 roll, 345 syiling) dimuat tanpa tutorial;
  mod dalam talian: Guest, nama & jantina kekal selepas muat semula, tindakan palsu dari konsol
  ditolak, pautan Google (garden sama), peranti kedua (garden sama), konflik pautan Google
  (mesej jelas), log keluar.
- **Had ujian:** Docker tidak dapat menarik imej Supabase dalam persekitaran ini, jadi Auth/PostgREST
  diuji dengan `mock.js`. Fungsi & RLS sebenar diuji dalam PostgreSQL. Ujian akhir pada projek
  Supabase dev sebenar (Google OAuth sebenar) **perlu dijalankan oleh anda** (langkah 8).

---

## 10. Konfigurasi luaran yang masih diperlukan

- Projek Supabase **dev** + migrasi.
- Anonymous sign-ins ON, Manual linking ON, (disyorkan) CAPTCHA.
- Google OAuth client + redirect URL.
- `config.js` diisi dengan URL + publishable key dev.
- (Keputusan level, nama, ganjaran tutorial dan simpanan lama sudah dibuat — lihat bahagian 2 dan 7.)

## 11. Phase 2B (rancangan asal — kini siap, lihat bahagian 12)

Port `roll`, `plant`, `removePlant`, `collect`, `sell`, `lock`, `unlock`, `hatch`, `equip` ke
`game_action` (RNG `gen_random_bytes`, ledger syiling, kiraan pendapatan pecahan dalam milli-syiling,
had 8 jam, cooldown server), kemudian hidupkan tutorial dalam talian sepenuhnya.

---

## 10. Pengerasan objek lama (21/12/2026, diluluskan pemilik)

Migrasi `20261223000000_harden_legacy_objects.sql` (sudah dijalankan pada projek "Fruit My"):
- TRUNCATE / REFERENCES / TRIGGER dibuang daripada `anon` dan `authenticated` pada jadual lama
  (`profiles`, `fruits`, `rarities`, `mutations`, `inventory`, `roll_history`, `game_settings`).
- EXECUTE dibuang daripada `handle_new_user()` dan `rls_auto_enable()` (trigger masih berjalan
  seperti biasa; disahkan).
- Tiada data diubah.

---

## 11. Pilih watak, Bahasa Malaysia (21/12/2026, diluluskan pemilik)

- **Pilih petani**: kebun baharu memilih petani lelaki atau perempuan sekali sebelum tutorial
  (`chooseFarmer` dalam `play/v1/src/ui/tutorial.js`). Boleh ditukar kemudian dengan menekan petani,
  atau Profil → **Watak**.
- **Butang warna disorok** dalam mod 2.5D kerana artwork watak belum menyokong warna. Data warna
  tetap disimpan.
- **Bahasa Malaysia** ialah bahasa lalai (`play/v1/src/i18n.js`); Tetapan → Bahasa boleh tukar
  ke English. Nama buah, pet, telur, rarity, mutasi dan produk tidak diterjemah. Label butang
  bawah (Seeds, Pets, Index, Visit, Ranks, Shop) dan penerangan buah ada dalam artwork/teks visual
  dan perlu dikemas kini oleh bahagian visual.
- Ujian pelayar kini menyekat sebarang permintaan ke Supabase sebenar.

## 12. Phase 2B — gameplay di server (dipasang 2026-12-21)

Migrasi: `supabase/migrations/20261224000000_phase2b_gameplay.sql` (sudah dipasang pada projek Fruit My).

Semua tindakan gameplay dalam mod `?online=1` kini diputuskan oleh server melalui `public.game_action`:
roll, tanam, cabut, kunci benih, jual, buka petak, kutip, tetas telur dan pasang pet.

- RNG buah, mutasi, pet dan shiny dijalankan di server (`private.rand()`), dengan peluang daripada jadual `cfg_*`.
- Cooldown roll, syiling, benih, pet, petak, masa tumbuh dan pendapatan dikira di server. Klien hanya menghantar tindakan, bukan nilai.
- Setiap tindakan: satu transaksi, kunci baris pemain, ID permintaan (elak dua kali), had kadar, semakan `revision`.
- Setiap perubahan syiling direkod dalam `coin_transactions` (harvest, sell_seeds, unlock_plot, hatch_egg).
- Rekod baharu: `player_discoveries` (koleksi), `rare_finds` (Legendary ke atas), `player_state.income_total`.

Ujian: `supabase/tests/phase2b_test.sql` (dijalankan oleh `tests/run_local.sh`), `tests/concurrency_test.sh` (jual serentak dari dua peranti), dan aliran penuh dalam `tests/e2e/online.test.js`.

Masih menunggu kelulusan pemilik: jualan pet (dimatikan), harga telur muktamad (sekarang 10), polisi limpahan stok 999 (roll tidak memberi benih).

## 13. Pindah ke Singapura dan roll lebih lancar (2026-12-21, diluluskan pemilik)

- Projek baharu **Fruit My SG** (`mlpqzcunxegueugcydkx`, `ap-southeast-1`) kerana projek pertama di Ireland (`eu-west-1`) menyebabkan setiap tindakan lambat ±0.3–0.6 s dari Malaysia. Pangkalan data sendiri hanya ±13 ms.
- Migrasi dipasang pada projek baharu: `phase2a_accounts`, `phase2a_decisions`, `phase2b_gameplay`, `roll_grace`. (`harden_legacy_objects` tidak perlu: tiada jadual lama di sana.) Fungsi dibandingkan dengan projek lama dan pangkalan data ujian: sama.
- Projek Ireland dikekalkan. Akaun dan simpanan lama tidak dipindahkan secara automatik ke SG.
- `20261225000000_roll_grace.sql`: server terima roll sehingga 400 ms awal, tetapi roll seterusnya dikira dari masa yang dirancang (`greatest(now, next_roll_at) + cooldown`). Purata tetap 1 roll / 3 s (2 s Fast Roll).
- Klien (`cloud.js`): ukur masa pergi-balik rangkaian; hantar roll lebih awal (maks 400 ms) dalam mod dalam talian sahaja; tanam dan kutip dipaparkan serta-merta (pengiraan sama seperti server, `localSim.js`), kemudian disahkan oleh server. Jika server menolak, kebun dimuat semula.
- Tetapan Auth projek baharu mesti dibuat oleh pemilik: Anonymous sign-ins, Manual linking, Google provider, Site URL dan Redirect URLs.

## 14. Phase 3 — sosial (tanpa ranking)

Migrasi: `supabase/migrations/20261226000000_phase3_social.sql` (sudah dipasang di Fruit My SG).

| Ciri | Siapa boleh | Perlindungan |
|---|---|---|
| Cari pemain (nama atau ID), senarai dalam talian | Semua yang log masuk | Had 60 permintaan/minit; tiada syiling atau benih ditunjuk |
| Lawat kebun | Semua yang log masuk | Baca sahaja; tiada fungsi untuk mengubah kebun orang lain |
| Suka Kebun | Akaun Google | Sekali sehari setiap kebun; bukan kebun sendiri |
| Kawan (minta, terima, tolak, buang) | Akaun Google | Had 200 kawan, 50 permintaan menunggu; serentak dikunci |
| Sekat pemain | Semua | Mesej dan permintaan dari pemain disekat tidak sampai |
| Chat global | Google hantar, Guest baca | 120 aksara, 3 s antara mesej, 6 mesej / 30 s, tiada mesej berulang 60 s, tiada pautan, penapis kata kesat |
| Lapor mesej | Semua | Sekali setiap mesej, 10 laporan / 10 minit |
| Pengumuman buah jarang | Automatik | Legendary, Mythic, Secret sahaja; pet shiny tidak diumumkan |
| Moderasi (sorok, mute, ban) | Pemilik sahaja (`private.admins`) | Disemak di server; setiap tindakan direkod dalam `private.moderation_log` |

Chat dikemas kini setiap 3 saat semasa dibuka dan 20 saat semasa ditutup (polling, bukan Realtime).

Untuk menambah atau membuang admin, jalankan di SQL Editor:
`insert into private.admins (user_id) select user_id from public.player_profiles where public_id = <ID>;`

Ujian: `tests/phase3_test.sql` (dalam `run_local.sh`), ujian serentak 5–6, dan ujian browser (chat, lawat, suka, kawan).

## 15. Label Bahasa Malaysia, Rakan, pengumuman Epic+ (2026-12-21, diminta pemilik)

- Label butang bawah (Benih, Pet, Indeks, Rakan, Ranking, Kedai) kini teks, ditulis atas salinan gambar tanpa tulisan (`assets/art/d0–d5.webp`). Gambar asal `n0–n5.webp` disimpan. Bahasa English masih boleh dipilih di Tetapan.
- "Visit" kini "Rakan"; ON/OFF kini HIDUP/MATI.
- Migrasi `20261227000000_announcements.sql`: buah Epic ke atas dan pet Epic ke atas diumumkan dalam chat global (nama pemain, rarity, mutasi, buah atau pet). Shiny tidak pernah diumumkan. Tahap minimum boleh ditukar di `cfg_game.announce_min_rarity`.

## 16. Jeti Rimba (memancing) dalam game utama (2026-12-21, diminta pemilik)

- Petak **Memancing** (`assets/art/d6.webp`) terapung di atas dock kanan; enam petak dock tidak berubah. Hanya dalam `?online=1`, dan hanya selepas `jetty('ready')` berjaya.
- Skrin loading penuh (`jeti/loader.js`): latar tasik, air dan partikel bergerak, bar 0–100% mengikut gambar yang benar-benar dimuat, tip rawak. Kemudian pudar masuk ke jeti; butang kembali pudar keluar ke kebun.
- Watak ikut jantina akaun. Kebun terus tumbuh di server semasa memancing.
- Migrasi `20261229000000_jeti_rimba.sql`: semua RNG, berat, harga dan tangkapan di server; jualan masuk ke baki coin utama melalui lejar (`jetty_sale`); tangkapan Legendary ke atas masuk `rare_finds` (kind `jetty`) dan dipaparkan dalam chat global; ranking ikan paling berat dalam Jeti.
- Had diketahui: jejak tarikan (TARIK) dihantar oleh klien dan disemak semula di server; ia menghalang tekaan, tetapi bot yang meniru tekanan jari tidak dapat dibezakan sepenuhnya.

## 17. Kemas kini terus + misi harian Jeti (2026-12-21, diminta pemilik)

- `play/sw.js`: service worker yang menyemak setiap fail game dengan server (ETag, 304 bila tidak berubah), jadi kemas kini kelihatan sebaik game dibuka semula, bukan selepas 10 minit. Ia tidak menyimpan apa-apa dan tidak menyentuh Supabase atau Google. Untuk mematikannya: ganti sw.js dengan versi yang memanggil `self.registration.unregister()`.
- Migrasi `20261230000000_jeti_daily.sql`:
  - Misi harian (reset 12 malam waktu Malaysia): tangkap 10 ikan (+20), tangkap 1 Rare atau lebih jarang (+30), combo 5 (+40). Tetapan `cfg_game.jetty_missions`.
  - Combo: tangkapan berturut-turut; terlepas, tidak sentap atau balingan ditinggalkan memutuskan combo. Bonus 5→+3, 10→+8, 20→+20, 30→+30 (`jetty_combo_bonus`), had 150 coin sehari (`jetty_combo_daily_cap`).
  - Lencana koleksi (kosmetik) dikira daripada koleksi: satu bagi setiap set rarity lengkap dan satu untuk 6 hadiah eksklusif. Dipaparkan dalam Koleksi Jeti dan semasa melawat kebun.
  - Semua coin melalui lejar (`jetty_mission`, `jetty_combo`); tuntutan serentak dibayar sekali.

## 18. Ranking dan ganjaran log masuk harian (2026-12-21, diluluskan pemilik)

Migrasi `20261231000000_ranking_daily.sql`.
- `public.leaderboard(board)`: 6 ranking (income, rolls, collection, pets, richest, jetty). Akaun ujian dan pemain diban tidak dikira; "richest" menolak coin pemberian admin. Cache 60 saat, top 50 dipaparkan, kedudukan sendiri sentiasa ditunjukkan.
- Ranking Jeti mingguan (Isnin 00:00 waktu Malaysia). Juara minggu yang sudah tamat dapat lencana "Juara Mingguan" (kosmetik).
- `public.daily_reward(claim, request)`: 50/75/100/150/200/250/500 coin (cfg `daily_login_rewards`), sekali sehari waktu Malaysia, terlepas sehari mula semula dari Hari 1. Tuntutan serentak dibayar sekali.

## 19. Pasang aplikasi (PWA) dan panel admin pemilik (2026-12-21, diluluskan pemilik)

PWA:
- `play/manifest.webmanifest` dan ikon `play/v1/assets/app/` (ikon dibina daripada artwork Durian sedia ada). Aplikasi terpasang dibuka terus ke `/play/?online=1` dalam skrin penuh.
- Butang **Pasang aplikasi** di Tetapan (mod dalam talian), dan tawaran lembut sekali setiap 3 hari (paling banyak 3 kali). iPhone mendapat arahan "Kongsi → Tambah ke Skrin Utama".
- `sw.js` tidak berubah: game masih sentiasa ambil versi terbaru.

Panel admin (migrasi `20270101000000_admin_panel.sql`):
- `public.admin(action, args)`: hanya akaun dalam `private.admins`. Disemak di server setiap panggilan; pelayar tidak pernah menerima kunci admin.
  - Baca: `whoami`, `overview` (pemantauan ekonomi: aliran coin 24 jam ikut sebab, pemain paling banyak dapat coin), `search`, `player` (coin, benih, pet, petak, transaksi, sekatan), `transactions`, `reports`, `log`.
  - Ubah: `announce`, `clear_notice`, `maintenance`, `test_flag`. Mute/ban/sorok mesej guna `admin_moderate` (Phase 3).
  - Tiada tindakan untuk memberi coin atau item.
  - Setiap perubahan direkod dalam `private.moderation_log`.
- Mod penyelenggaraan: `private.require_user()` menolak semua panggilan pemain dengan `maintenance` kecuali admin. Pemain melihat skrin penyelenggaraan dan game dibuka semula sendiri bila mod dimatikan.
- `public.server_status()` (tanpa log masuk): status penyelenggaraan dan pengumuman semasa. Pengumuman dipaparkan sebagai banner di atas skrin.
- Panel dibuka dari **Profil → Panel Admin** (butang hanya muncul untuk pemilik).

## 20. Laporan ralat dan sambung semula (2026-12-21, diminta pemilik)

- Migrasi `20270102000000_error_reports.sql`: `public.report_error()` menerima ralat dari browser pemain (pemain log masuk sahaja, 30 laporan / 10 minit, teks dipendekkan, ralat sama dikumpul, simpan 30 hari). Pemain tidak boleh membacanya. `public.admin('errors')` dan `clear_errors` untuk pemilik; tab **Ralat** dalam Panel Admin.
- `play/v1/src/online/errors.js`: tangkap ralat skrip dan janji yang gagal, serta panggilan server yang gagal (paling banyak 15 jenis setiap lawatan; ralat dari sambungan luar seperti extension diabaikan).
- `play/v1/src/online/link.js` + `call()` dalam `backend.js`: bila tiada jawapan langsung (offline / isyarat lemah), panggilan menunggu sehingga 3 minit dengan pil "Menyambung semula…" / "Tiada sambungan internet", kemudian dihantar semula dengan ID permintaan yang SAMA, jadi tindakan tidak pernah berlaku dua kali.

## 21. Sandaran harian dan ujian beban (2026-12-21, diminta pemilik)

Sandaran (migrasi `20270103000000_backups.sql`):
- Pelan percuma Supabase tiada sandaran. `private.take_backup()` menyalin data permainan setiap pemain (kebun, benih, pet, penemuan, coin dan kiraan, beg Jeti, streak) ke `private.backup_rows`, satu dokumen JSON setiap pemain.
- `pg_cron` menjalankannya setiap hari 04:17 waktu Malaysia; 7 sandaran disimpan (`backup_keep_days`).
- Panel Admin → **Sandaran**: senarai, ambil sekarang (sekali setiap 5 minit), muat turun fail (salinan luar server). Panel Admin → Pemain → **Pulihkan**: ganti data seorang pemain dengan salinan; perubahan coin direkod sebagai `admin_restore` (admin_grant, tidak dikira dalam ranking).
- Tidak termasuk: lejar coin dan chat (sejarah), akaun log masuk (disimpan oleh Supabase Auth).

Ujian beban (`supabase/tests/load/`), 2026-12-21, 30 akaun ujian, dari luar Malaysia (~250 ms rangkaian):
- 10 hingga 150 permintaan/saat: 0 kegagalan server, masa balas rata (p95 ~280 ms, semuanya masa rangkaian).
- 250/saat: mula perlahan (p95 ~730 ms). Had praktikal pelan percuma: ~150-200 permintaan/saat, kira-kira 200-300 pemain aktif serentak.
- Had sebenar pelan percuma ialah trafik keluar 5 GB/bulan: pemain aktif guna ~2-3 MB sejam (gambar dan fail game dari GitHub Pages tidak dikira), iaitu kira-kira 2,000 jam main sebulan.
