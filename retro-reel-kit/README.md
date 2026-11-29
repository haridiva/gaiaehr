# Kit Reel RPG Retro (edukasi pelayanan kesehatan)

Reel vertikal 9:16 bergaya game RPG 16-bit era SNES/NES: dunia piksel di kotak atas, kotak
dialog dengan potret ekspresi tokoh di bawah, gamepad dekoratif di dasar layar. Tanpa suara
narasi (seperti game lama): teks berjalan + bunyi "blip". Musik chiptune dan SFX 8-bit
disintesis di kode (asli, tanpa lagu pihak lain).

```
spec.json  --tools/plan.py-->  film/timeline.json + film/film.json
           --tools/audio.py--> film/audio/music.wav, sfx.wav, film/beats.json
           --render.mjs (skill motion-reel)--> out/film/video_9x16.mp4
           --mix.mjs (skill motion-reel)----> out/film/final.mp4  (-14 LUFS)
```

Jalankan dari folder kit: `SK=<Base directory skill motion-reel> ./make.sh` (±2-3 menit untuk
80 dtk). Tanpa `SK` dipakai salinan di `skill-fallback/`. Keluaran: `out/film/final.mp4`
(1080x1920, 30 fps, H.264 + AAC), `out/film/contact_9x16_p*.png`, `phone_9x16_p*.png`,
`poster_9x16.png`. Still tertentu: `node $SK/scripts/render.mjs --film film --format 9x16 --fps 30 --noblur --at 0.5,12,30`.
`plan.py` keluar dengan kode 2 bila film > 88 dtk (`MAXDUR`), kode 1 bila spec salah (pesannya
menyebut adegan/langkah).

## Tata letak layar (1080x1920)
HUD (EP, judul, QUEST, nyawa) y 70-182 · jendela game 960x720 y 200-920 (dunia 192x160 px
diperbesar 5x, 16 px atas dinding terpotong) · kotak dialog y 940-1530 (potret 200 px, nama,
label emosi, teks Indonesia besar diketik, garis putus, EN/ES/中 kecil) · label "Dibuat dengan
bantuan AI" · gamepad y 1580-1880 (tombol ikut ditekan: D-pad saat jalan/kursor, A saat dialog
baru/pilih, B saat menyemprot). Teks dijaga di x ≤ 960 agar tidak tertutup tombol platform.

## spec.json
Contoh lengkap: `spec.example.json` (EP.01 "USG TERBAKAR!").

```jsonc
{
 "slug": "2026-11-29-usg-terbakar-apar",   // tanggal-slug, dipakai nama file
 "ep": "EP.01", "title": "USG TERBAKAR!",   // judul HUD ≤ 22 karakter, HURUF BESAR
 "quest": "Padamkan api tanpa merusak alat", // ≤ 40 karakter
 "topic": "...", "sources": "...", "seed": 11,  // seed = variasi melodi
 "cast": ["bima", "wening"],                // id dari film/assets/characters.json
 "new_characters": { },                     // tokoh baru (skema sama dengan characters.json)
 "props_custom": { },                       // prop baru: {"nama": {"rows": [...], "pal": {...}}}
 "rooms_custom": { },                       // preset ruangan baru (skema rooms.json)
 "disclaimer": "...", "ending_line": {"id","en","es","zh"}, "ending_dur": 5.5,
 "scenes": [ { "room": "ruang_usg", "mood": "panic", "trans": "cut|fade|rewind", "hp": 3,
               "props": [...], "add_props": [...], "floor": "...", "wall": "...",
               "actors": {"bima": {"x": 6.2, "y": 4.4, "dir": "left", "hidden": false}},
               "steps": [ ... ] } ]
}
```
Koordinat dalam petak (1 petak = 16 px; dunia 12 x 10 petak; y < 2.5 adalah dinding; aktor
berdiri di y 3.2-8.6). Pecahan boleh.

### Jenis langkah (steps)
Setiap langkah boleh juga memuat: `par: true` (mulai bersamaan dengan langkah sebelumnya),
`shake: 1-3`, `flash: "#ffffff"`, `sfx: "nama"|[...]`, `mood: "<suasana musik>"` (ganti musik
mulai langkah ini), `dur` (detik, menimpa durasi otomatis).

| langkah | contoh | catatan |
|---|---|---|
| dialog | `{"say":"bima","emo":"kaget","emote":"!","id":"...","en":"...","es":"...","zh":"..."}` | id ≤ 150 kar (ideal ≤ 80), en/es ≤ 110, zh ≤ 40 aksara tanpa huruf Latin. Durasi otomatis 1 + len(id)/20 dtk |
| narasi | `{"narrate":true,"label":"★ SEMENTARA ITU","id":...}` | tanpa potret |
| jalan | `{"move":"bima","to":[10.6,4.4],"run":true,"via":"xy|yx","face":"up"}` | jalur L (x dulu / y dulu) |
| hadap | `{"face":"bima","dir":"left"}` | down/up/left/right |
| emote | `{"emote":"bima","e":"?","block":1.0}` | `! ? !? vein ... note drop idea heart x ok` |
| efek | `{"fx":"fire","at":"usg","size":1.4}` / `{"fx":"fire","at":"usg","on":false}` | `fire smoke spark electric explosion alarm stink bubbles sparkle puddle dark residue`; semprot: `{"fx":"spray","kind":"water|co2|powder|foam","from":"bima","to":"usg"}`; pancing: `{"fx":"fishing","from":"darmo","to":[5,4]}`. `at`: nama prop, id aktor, atau [x,y] |
| prop | `{"prop":"swap","name":"usg","to":"usg_rusak"}` / `{"prop":"add","p":"ember","x":5,"y":6}` / `{"prop":"remove","name":"apar_co2"}` | |
| pegang | `{"hold":"bima","item":"apar_co2"}` (`item: null` = lepas) | item = nama prop |
| menu | `{"menu":{"options":[{"id":"...","en":"...","es":"..."}],"pick":0,"hesitate":true},"verdict":"wrong|right"}` | kursor bergerak, ragu, lalu memilih |
| banner | `{"banner":"hook|gameover|clear|wrong|right|info|chapter","id":"...","en","es","zh"}` | `hook` WAJIB di langkah pertama adegan 1 (detik 0) |
| tips | `{"tips":{"title":{id,en,es,zh},"items":[{"icon":"1","id","en","es","zh","bad":false}]}}` | jendela daftar; 4 bahasa item terbaru tampil di kotak dialog. Maks 4-5 item, id ≤ 60 kar |
| nyawa | `{"hp":1}` | hati di HUD (0-3) |
| lain | `{"wait":1.0}`, `{"show":"wening"}`, `{"hide":"wening"}` | |

Suasana musik (`mood`): `upbeat panic calm sad victory ending mystery funny`. Banner `gameover`
menghentikan musik + jingle kalah; `clear` = jingle menang lalu musik `victory`.
SFX manual: `blip step cursor select buzzer chime alert question dots angry pop pickup whoosh thud
explode stinger damage rewind jingle_over jingle_clear levelup splash door coin zap glitch fall laugh`.

### Pola cerita yang dianjurkan (lucu + edukatif, 60-85 dtk)
1. **Hook** (0-2 dtk): banner `hook` + kejadian heboh (ledakan/api/alarm/tumpah), `shake`.
2. **Mode gagal**: tokoh panik/sok tahu, menu pilihan → memilih yang salah, akibat lucu tapi jelas.
3. **GAME OVER** + tokoh mentor menjelaskan kesalahannya (marah/kesal secukupnya).
4. **Pelajaran**: `tips` 3-4 poin dari sumber resmi (fade).
5. **CONTINUE? → rewind**: ulangi dengan benar, **QUEST CLEAR**.
6. Kartu penutup otomatis (dr. Cahya, legawa.com, akun sosial, disclaimer, `ending_line`).

## Pustaka aset (jangan buat ulang; tambah saja)
- **Tokoh**: `film/assets/characters.json` (id → konfigurasi). Sprite dan potret dibangkitkan dari
  konfigurasi (lib/chars.js), jadi tokoh lama selalu tampil konsisten. Skema: `name, role,
  skin (light|medium|tan|dark), hair (short|spiky|bob|long|bun|hijab|bald), hairColor, headColor
  (warna hijab), outfit (scrub|coat|uniform|gown), outfitColor, shirtColor (coat), collarColor,
  pantsColor, hat (helmet|nursecap), hatColor, extras [glasses, mustache, mask, stethoscope,
  badge], blip (Hz bunyi ketik), bg (latar potret)`. Tokoh baru: tambahkan ke characters.json
  (id huruf kecil tanpa spasi), lalu ekspor aset.
- **Emosi potret** (14): `normal senang tertawa marah kesal sedih takut kaget bingung lega panik
  bangga malu serius`.
- **Prop**: `film/lib/props.js` (grid karakter + palet; garis tepi otomatis). Tersedia: bed usg
  usg_rusak apar_powder apar_co2 apar_air alarm desk computer chair cabinet plant sink door window
  bin_kuning bin_hitam tank fish board poster iv_pole wheelchair exit counter vital oksigen sofa
  lemari_obat trolley pipa pohon ember kertas gelang obat map_mutu.
- **Ruangan**: `film/assets/rooms.json`: ruang_usg bangsal nurse_station apotek kantor_mutu ipal
  lorong ugd. Lantai: keramik mint biru kayu rumput beton; dinding: krem mint biru pink kuning none.

### Aturan nama berkas aset (PNG hasil ekspor `node tools/sheet.mjs <lembar.png> --export <folder>`)
```
tokoh/<id>/<id>__potret__<emosi>.png          mis. tokoh/bima/bima__potret__kaget.png
tokoh/<id>/<id>__sprite__<arah>-<langkah>.png  arah: bawah|atas|kiri|kanan; langkah: diam|jalan1|jalan2
prop/prop__<nama>.png                          mis. prop/prop__apar_co2.png
ruang/ruang__<nama>.png                        mis. ruang/ruang__ipal.png
lembar-model-semua-tokoh.png                   lembar model semua tokoh x semua ekspresi
```
Semua nama huruf kecil, kata dipisah `_`, bagian dipisah `__`. PNG = skala 8x (ruang 4x),
latar transparan. Salinan di Google Drive dan OneDrive: folder `Claude Aset/Reel RPG Retro/`.

## Font
Pixelify Sans dan Press Start 2P (OFL, di `film/fonts/`), GNU Unifont untuk aksara Mandarin
(disalin `make.sh` dari sistem, tidak disimpan di kit).
