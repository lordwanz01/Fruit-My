// =========================================================
// FRUIT MY — KONFIGURASI PROTOTYPE UI
// Isi bahagian ini dengan maklumat projek Supabase ANDA.
// Gunakan URL & ANON KEY yang SAMA dengan game asal supaya
// login Google & data pemain dikongsi.
// JANGAN letak service_role key di sini (ia rahsia!).
// =========================================================

export const CONFIG = {
  // --- Supabase (wajib untuk Login, Chat, Inventory sebenar) ---
  SUPABASE_URL: '',        // contoh: 'https://abcdxyz.supabase.co'
  SUPABASE_ANON_KEY: '',   // anon / public key sahaja

  // --- Sistem ROLL ---
  // false = guna sistem roll sedia ada (window.FRUITMY_ROLL jika ada) atau mod DEMO tempatan.
  // true  = guna fungsi server 'roll_fruit' (lihat setup.sql). Hanya roll server
  //         yang boleh mencetuskan pengumuman SECRET global (anti-tipu).
  //         ⚠️ Hidupkan hanya selepas anda setuju & isi jadual katalog di server.
  USE_SERVER_ROLL: false,
  SERVER_ROLL_FN: 'roll_fruit',

  // --- Chat (jadual dicipta oleh setup.sql) ---
  CHAT_TABLE: 'chat_messages',
  CHAT_HISTORY_LIMIT: 50,
  CHAT_COOLDOWN_MS: 2000,

  // --- Jadual SEDIA ADA dalam game asal (BACA SAHAJA) ---
  // Tukar nama jadual/kolum supaya sama dengan database anda.
  // Biarkan table: null jika belum pasti — panel akan papar "belum disambung".
  PROFILE: {
    table: null,          // contoh: 'profiles'
    idCol: 'id',          // kolum yang sama dengan auth user id
    nameCol: 'username',
    levelCol: 'level',
    xpCol: null,          // 0-100 (peratus) atau null
    avatarCol: 'avatar_url',
    gemsCol: null,        // contoh: 'gems'
    coinsCol: null,       // contoh: 'coins'
  },
  INVENTORY: {
    table: null,          // contoh: 'inventory'
    userCol: 'user_id',
    fruitCol: 'fruit_name',
    rarityCol: 'rarity',
    mutationCol: 'mutation',
    timeCol: 'created_at',
    limit: 300,
  },
  HISTORY: {
    table: null,          // contoh: 'roll_history'
    userCol: 'user_id',
    fruitCol: 'fruit_name',
    rarityCol: 'rarity',
    mutationCol: 'mutation',
    timeCol: 'created_at',
    limit: 100,
  },
  LEADERBOARD: {
    table: null,          // contoh: 'profiles' atau view 'leaderboard'
    nameCol: 'username',
    scoreCol: 'total_rolls',
    scoreLabel: 'Rolls',
    limit: 50,
  },

  // Prototype TIDAK menulis ke jadual inventory/history asal secara lalai.
  // Hasil roll mod demo hanya disimpan untuk sesi ini.
  WRITE_TO_EXISTING_TABLES: false,

  // --- Visual ---
  BG_IMAGE: '',           // pilihan: 'assets/bg.webp' — kosong = latar CSS terbina
  DEFAULT_QUALITY: 'auto' // 'HD' | 'LITE' | 'auto' (auto = LITE pada telefon RAM rendah)
};
