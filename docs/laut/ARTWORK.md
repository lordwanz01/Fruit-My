# FRUIT MY · Pengembaraan Laut (Fasa 1) · Artwork

Artwork sahaja. Jangan ubah kod, database atau fail lain.

- Branch baharu daripada `main` terkini: `artwork/laut`
- Gaya: sama dengan artwork Jeti Rimba, Gerai dan Kedai (ilustrasi 2.5D Anime Fantasy, warna kaya, cahaya lembut, garisan kemas).
- **Tiada teks, huruf, nombor, logo atau watermark** dalam mana-mana gambar.
- Tiada orang dalam latar. Watak pemain diletak oleh game.
- Format WebP. Latar RGB; objek RGBA dengan latar **betul-betul lutsinar** (bukan corak petak, tiada kotak bayang), tidak terpotong di tepi.

## 1. Latar: `play/v1/assets/laut/` (1080 x 1920, bawah 350 KB setiap satu)

| Fail | Isi |
|---|---|
| `peta.webp` | Peta laut dari atas, siang yang ceria. Enam tempat dengan pusat pada (x%, y% dari atas): jeti hutan (50, 84); paya bakau (22, 64); lubuk laut biru tua (76, 55); kelong kayu dengan lampu, suasana malam (24, 40); sungai jeram berbatu (78, 28); palung gelap dengan cahaya gerhana ungu (48, 13). Laut lapang di antara tempat supaya laluan bot jelas. Atas 7% ringkas untuk tajuk. |
| `dalam-1.webp` | Zon 1, 0 hingga 100 m, Laut Cerah: biru firus, sinar matahari menembusi air, batu karang di tepi. |
| `dalam-2.webp` | Zon 2, 100 hingga 200 m, wilayah jerung: biru tua, cahaya makin malap, siluet batu besar dan bangkai kapal di tepi. |
| `dalam-3.webp` | Zon 3, 200 hingga 300 m, Laut Gelap: hampir hitam kebiruan, tumbuhan bercahaya teal dan ungu, dasar pasir di bawah. |
| `paya.webp` | Paya bakau waktu petang, akar bakau dan kelip-kelip di tepi. Permukaan air tenang dan **kosong** pada enam titik (x%, y%): (25, 38), (73, 36), (49, 48), (21, 60), (78, 59), (50, 71). Bawah 15% ringkas untuk butang. |

Untuk tiga gambar `dalam-`, **60% bahagian tengah mesti lapang** (tiada ikan atau batu), sebab pemain bergerak di situ.

## 2. Objek: `play/v1/assets/laut/` (512 x 512 lutsinar, bawah 60 KB; bot 768 x 512, bawah 90 KB; `karang` 1024 x 320; `jerung` 768 x 440)

| Fail | Isi |
|---|---|
| `bot-1.webp` | Sampan kayu ringkas, pandangan sisi, menghala ke kanan. |
| `bot-2.webp` | Bot nelayan kayu dicat teal, ada bumbung kecil dan lampu. |
| `bot-3.webp` | Bot mewah teal dan emas, ukiran perahu Terengganu, lampu bercahaya. |
| `kail.webp` | Mata kail emas dengan lampu kecil bercahaya, tegak, tali keluar dari bahagian atas tengah. |
| `obor-1.webp` | Obor-obor merah jambu bercahaya, tegak. |
| `obor-2.webp` | Obor-obor ungu elektrik, lebih garang. |
| `karang.webp` | Batu karang yang tumbuh **dari tepi kiri ke kanan** (melintang panjang, 1024 x 320). Tepi kiri rata dan penuh tinggi; hujung kanan runcing. Game akan terbalikkan untuk sebelah kanan. |
| `bayang.webp` | Bayang ikan misteri: siluet biru gelap dengan garis tepi bercahaya, menghala ke kanan. |
| `jerung.webp` | Jerung garang tapi bergaya, pandangan sisi, menghala ke kanan, mata merah bercahaya. 768 x 440. |
| `mutiara.webp` | Sebiji mutiara berkilau, putih merah jambu, jelas walaupun kecil (24 px). |
| `kuasa-perisai.webp` | Buih bulat bercahaya biru muda, simbol perisai di dalam. |
| `kuasa-magnet.webp` | Buih bulat bercahaya merah jambu, magnet ladam di dalam. |
| `kuasa-turbo.webp` | Buih bulat bercahaya kuning emas, simbol kilat di dalam. |
| `lari.webp` | Ketam oren comel berlari, pandangan depan, kedua-dua sepit terangkat. |
| `buntal.webp` | Ikan buntal hijau kembung berduri, muka marah yang lucu. |
| `peti.webp` | Peti harta dasar laut, terbuka, penuh coin emas dan mutiara. |
| `bubu.webp` | Bubu rotan tradisional dengan pelampung, separuh terapung. |
| `bubu-penuh.webp` | Bubu yang sama, terangkat, ada sepit ketam terkeluar dan percikan air. |
| `ikon-peta.webp` | Ikon peta laut dengan kompas emas, bingkai teal dan emas seperti ikon Mancing. |

## 3. Hidupan laut: `play/v1/jeti/art/` (512 x 390 lutsinar, bawah 75 KB)

Gaya, sudut dan pencahayaan sama dengan `0.webp` hingga `23.webp` dalam folder itu. Ikan menghala ke arah yang sama. Seekor sahaja setiap gambar.

| Fail | Nama | Rarity | Rupa |
|---|---|---|---|
| `30.webp` | Kembung Biru | Common | Badan perak, belakang biru berbelang |
| `31.webp` | Selar Kuning | Common | Perak dengan jalur kuning terang |
| `32.webp` | Jenahak Merah | Uncommon | Merah jambu kemerahan, sisik besar |
| `33.webp` | Tuna Sirip Kuning | Rare | Badan padat biru tua, sirip kuning panjang |
| `34.webp` | Ikan Tanglung | Epic | Ikan laut dalam comel tapi garang, umpan bercahaya di kepala |
| `35.webp` | Layaran Emas | Legendary | Ikan layaran emas, sirip belakang seperti layar bercahaya |
| `36.webp` | Naga Laut Merah | Mythic | Naga laut merah dengan sirip seperti api |
| `37.webp` | Paus Gerhana | Secret | Paus hitam putih, corak gerhana bercahaya, aura gelap |
| `38.webp` | Udang Bakau | Common | Udang kelabu kehijauan, sesungut panjang |
| `39.webp` | Siput Belitung | Common | Cangkerang panjang berpusar coklat |
| `40.webp` | Ketam Bunga | Uncommon | Ketam biru kehijauan bertompok putih |
| `41.webp` | Udang Galah | Rare | Udang besar dengan sepit biru panjang |
| `42.webp` | Ketam Nipah | Epic | Ketam hijau tua besar, sepit gagah, kilauan ungu |
| `43.webp` | Belangkas Emas | Legendary | Belangkas berperisai emas bercahaya |
| `44.webp` | Ketam Api | Mythic | Ketam merah dengan bara dan api pada sepit |
| `45.webp` | Udang Kara Eclipse | Secret | Udang kara hitam putih, gelang gerhana bercahaya |

## Semak sebelum hantar

- 40 fail semuanya, nama dan saiz tepat seperti di atas.
- Letak semua objek lutsinar atas latar gelap dan latar cerah: tiada kotak putih atau corak petak.
- Kecilkan hidupan laut ke 90 px: bentuk masih jelas.
- Push ke `artwork/laut` sahaja. Jangan merge ke main.

## Kelong Malam

Prompts: PROMPT-FLOW.md. `kelong.webp` 1080x1920 (add 'kelong' to SEA_HAVE when it is in), `lampu`, `sotong`, `sotong-emas`, `umpan` 256 px in assets/laut, creatures 46-53 512x390 in jeti/art. All but the background are simple stand-ins today.
