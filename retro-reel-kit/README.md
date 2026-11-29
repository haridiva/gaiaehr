# Kit Reel RPG Retro (edukasi pelayanan kesehatan)

Reel vertikal 9:16 bergaya game RPG 16-bit era SNES/NES: dunia piksel di kotak atas, kotak
dialog dengan potret ekspresi tokoh di bawah, gamepad dekoratif di dasar layar. Dialog dan monolog
disuarakan dengan ElevenLabs (lihat "Suara"); teks tetap berjalan seperti game lama. Musik chiptune dan SFX 8-bit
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

## Gaya "NES+" (wajib dipatuhi; dirangkum dari pilar artikel rujukan dr. Cahya)
Tujuannya menghindari "uncanny valley" game retro modern. Mesin kit sudah menegakkan aturan ini
secara otomatis; saat membuat tokoh/prop/ruangan baru, ikuti juga semangatnya:
1. **Batas warna per sprite (termasuk garis tepi)**: sprite kecil (≤ 8 px) 3 warna, 16x16 4 warna,
   sprite besar 5 warna; potret tokoh utama boleh 6 (pengecualian tokoh utama). `sprite()` di
   lib/pixel.js menggabungkan warna berlebih secara otomatis (`budget`). Tokoh memakai peran warna:
   gelap (garis/mata/rambut gelap), kulit, putih, utama (seragam), sekunder (rambut/hijab/helm).
2. **Blok warna ≥ 2 piksel**: tanpa dither, tanpa titik hiasan 1 piksel (lencana, stetoskop 1 px
   dihapus dari sprite dunia). Efek emosi potret (urat marah, keringat, air mata, kilau) adalah
   sprite tumpuk terpisah dengan anggaran 3 warnanya sendiri (trik "wajah tumpuk" ala Mega Man).
3. **Palet sendiri yang dibangkitkan rumus** (lib/palette.js, "NES+"): 12 vektor hue x 5 tingkat
   kecerahan + 6 abu-abu, dari YIQ dengan kroma lembut di ujung (tidak oversaturasi; merah neon
   memang tidak ada). SEMUA piksel dunia game dikunci ke palet ini tiap frame; warna UI juga.
   Jangan memakai palet RGB orang lain.
4. **Tanpa trik non-NES**: tanpa alpha/transparansi, tanpa rotasi/penskalaan sprite, tanpa gradasi,
   tanpa filter CRT palsu (blur/aberasi). Fade = turun tingkat palet (4 langkah), alarm = tint
   "colour emphasis" merah, ledakan/flash = kilat palet putih 1-3 frame, gerak per piksel utuh.
5. **Layar tidak ramai dan sprite tampil besar**: jendela dunia 12 x 9 petak 16 px (sprite tokoh
   16x24 = 80x120 px di layar), maksimal 3 tokoh dalam satu adegan, prop secukupnya.
6. **Teks**: Bahasa Indonesia memakai fon 8x8 gaya NES (Press Start 2P, 32 px = 4x; turun ke 24 px
   bila panjang). Jaga baris Indonesia ≤ 80 karakter agar tetap 32 px. EN/ES (Pixelify Sans) dan
   中文 (Unifont 16 px x2) lebih kecil.

## Kombinasi tiga skill (motion-reel + procedural-film + pixel-art)
Kit ini tetap menjadi tulang punggung (format, tokoh, tata letak, 4 bahasa, NES+ disetujui pemilik).
Ketiga skill dimuat dengan alat Skill pada setiap run dan dipakai sesuai perannya:
- **motion-reel** (`motion-reel:motion-reel`): render frame-exact dan mixing -14 LUFS (`SK=<base dir> ./make.sh`).
- **procedural-film** (`anthropic-skills:procedural-film`, mode *retro*): acuan teknik film retro.
  Baca SKILL.md-nya serta `templates/art-bible-retro.md`, `reference/retro-sound.md` dan
  `reference/retro-display.md` di folder skill; terapkan yang cocok ke spec (ketukan aksi pada grid,
  keterbacaan sprite 16 px, pola lagu/SFX chip) dan pakai metode *critic waves*-nya (lembar 24 frame
  kecil: tiap adegan harus terbaca di ponsel, tokoh utama ditemukan < 1 detik, teks piksel cukup
  besar; perbaikan P1/P2 diverifikasi pada frame baru). JANGAN menjalankan pipeline 10 langkahnya,
  mode drawn/photo-doodle, atau pembuat game platformer: format retronya 1920x1080 lanskap, tidak
  cocok dengan reel 9:16 pemilik. Bila sarannya bertentangan dengan "Gaya NES+" / format pemilik, kit menang.
- **pixel-art** (`anthropic-skills:pixel-art`, preset NES): membuat/mengubah gambar menjadi aset piksel baru yang
  dibutuhkan skenario (prop, objek, latar kecil). Pilih preset NES sendiri (lewati langkah
  `clarify`), lalu impor: `python3 tools/png2prop.py <png> <nama> --max 48 --colors 5 --into library`
  (prop pustaka, kemudian ekspor aset) atau `--into spec` (tempel ke `props_custom`). Gambar sumber
  tanpa garis tepi; sprite() menambah garis tepi dan mengunci warna ke palet NES+.
Kredit di keterangan posting menyebut hanya skill yang benar-benar dimuat dan dipakai.

## Suara dialog & monolog (ElevenLabs)
Setiap `say` disuarakan dengan suara tokohnya (`voice` di characters.json), sedangkan `narrate`, item
`tips`, dan `ending_line` disuarakan narator (`assets/voices.json`, "Lucky Adrian"). Model `eleven_v3`
(bahasa Indonesia + tag emosi; tag diambil otomatis dari `emo`: kaget→[surprised], marah→[angry], dst.).
Banner, menu, dan SFX tidak disuarakan. Alur:
1. `python3 tools/vo_lines.py film/spec.json` → `film/vo/lines.json` (key, voice_id, teks, jumlah karakter).
2. Buat tiap baris dengan `creative_generate_speech` (model dari lines.json, generations_count 1, satu
   flow untuk semua baris; JANGAN mengulang panggilan yang sama: menagih dua kali), ambil URL dengan
   `creative_get_generations` (≤ 4 id per panggilan), unduh dengan curl ke `film/audio/vo/<key>.mp3`
   (host `elevenlabsusercontent.com` sudah diizinkan di lingkungan).
3. `./make.sh`: plan.py menyesuaikan durasi tiap langkah dengan panjang suara (teks diketik seiring
   suara, blip ketik dimatikan untuk baris bersuara), audio.py membuat `vo.wav`, mix.mjs menurunkan musik
   di bawah suara (sidechain), potret bergerak mulutnya saat tokoh bicara.
Baris tanpa berkas suara tetap jalan (blip ketik), jadi set suara yang tidak lengkap tidak merusak film.
Pengucapan: tambahkan `"tts"` pada langkah/item bila ejaan perlu dibantu (mis. `"tts": "U Es Ge"` untuk
"USG", `"C O dua"` untuk "CO2"); teks di layar tetap dari `id`. Suara menambah durasi ±10%: rancang
naskah ≤ 75 dtk tanpa suara agar tetap ≤ 88 dtk. Kuota akun gratis 40.000 karakter/bulan dipakai
bersama tugas lain: periksa `account_get_usage` dulu.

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
| dialog | `{"say":"bima","emo":"kaget","emote":"!","id":"...","en":"...","es":"...","zh":"..."}` | id ≤ 120 kar (ideal ≤ 80), en/es ≤ 110, zh ≤ 40 aksara tanpa huruf Latin. Durasi otomatis 1 + len(id)/20 dtk |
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
