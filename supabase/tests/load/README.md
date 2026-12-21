# Ujian beban (Fruit My SG)

Simulasi pemain sebenar terhadap server: roll, chat, muat kebun, heartbeat, ranking, Jeti.

1. `python3 create.py 30` mencipta 30 akaun Guest ujian (`accts.json`, jangan commit).
2. **Tanda akaun itu sebagai akaun ujian** (`player_profiles.is_test = true`) sebelum mula, supaya tiada pengumuman palsu di chat atau ranking.
3. `python3 load.py 10,25,50,75,100,150 25` menjalankan setiap kadar (permintaan sesaat) selama 25 saat.
4. Padam akaun ujian selepas itu dan buang `accts.json`.

Had kadar setiap pemain (contohnya chat 60/minit) akan menolak sebahagian permintaan bila 30 akaun menanggung beban ratusan pemain. Itu dijangka dan dikira sebagai `app-err`, bukan kegagalan server.
