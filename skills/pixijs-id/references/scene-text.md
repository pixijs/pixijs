# scene-text

Memilih antara `Text`, `BitmapText`, `HTMLText`, `SplitText`, dan `SplitBitmapText`, biaya tiap update, dan default yang dipakai bersama setiap objek teks.

Semua class teks menerima objek opsi: `new Text({ text, style })`. Bentuk posisional `(string, style)` v7 masih berjalan tetapi deprecated dan mencatat peringatan. `Text` tanpa `fill` adalah hitam (default `TextStyle`: `fill: 'black'`, `fontSize: 26`, `fontFamily: 'Arial'`), yang tak terlihat di canvas hitam default.

| Varian           | Gunakan untuk                                                           | Trade-off                                                              | Sub-halaman |
| ----------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------- | -------- |
| `Text`            | Label ber-style yang jarang berubah                                  | Setiap perubahan adalah gambar ulang canvas + upload GPU                           | [text.md](scene-text/text.md) |
| `BitmapText`      | Skor, timer, apa pun yang berubah setiap frame                 | Styling terbatas; atlas glyph; skala tajam butuh MSDF                | [bitmap-text.md](scene-text/bitmap-text.md) |
| `HTMLText`        | Markup HTML/CSS sungguhan (`<b>`, `<i>`, `<br>`, style bersarang)        | Tekstur muncul beberapa frame setelah render pertama; ukuran diketahui segera | [html-text.md](scene-text/html-text.md) |
| `SplitText`       | Animasi per karakter dengan styling kaya                         | Setiap char adalah `Text` penuh; mahal untuk string panjang                | [split-text.md](scene-text/split-text.md) |
| `SplitBitmapText` | Animasi per karakter pada string panjang atau konten dinamis        | Mewarisi batas BitmapText                                            | [split-text.md](scene-text/split-text.md) |

- Tag berwarna inline (`<red>Warning:</red>`): `Text` atau `HTMLText` dengan `tagStyles`.
- Aksara Arab, Indic, aksara berbentuk lain, atau emoji: `Text` atau `HTMLText`. `BitmapText` menggambar satu glyph per grafem, jadi tidak dapat menyambung atau membentuk aksara. CJK bekerja dengan `BitmapText` dinamis (glyph dirasterisasi saat pemakaian pertama), tetapi font `.fnt` pra-bangun membuang glyph apa pun yang tidak dimilikinya.
- Font kustom: `await Assets.load({ src: 'font.woff2', data: { family: 'MyFont' } })` dulu, lalu `style.fontFamily: 'MyFont'`; bekerja untuk `Text` dan `HTMLText` ([fonts](assets/fonts.md)).
- `BitmapFont.install` pra-menghasilkan atlas sebelum Anda membuat `BitmapText` apa pun; tanpa itu, `BitmapText` pertama dengan `fontFamily` baru menghasilkan atlas secara malas. Font MSDF (dari msdf-bmfont atau AssetPack) tetap tajam pada ukuran berapa pun dan dimuat dengan `Assets.load('font.fnt')`. Tidak perlu import tambahan di build apa pun: Assets mendaftarkan loader bitmap-font dan `BitmapText` mendaftarkan render pipe-nya sendiri.

## Perbandingan biaya update

| Pemicu update      | Text | BitmapText | HTMLText | SplitText                     | SplitBitmapText          |
| ------------------- | ---- | ---------- | -------- | ----------------------------- | ------------------------ |
| Mengubah `.text`    | Tinggi | Sangat rendah   | Tinggi     | Sangat tinggi (N render ulang teks) | Rendah (N reposisi quad) |
| Mengubah `.style`   | Tinggi | Sedang     | Tinggi     | Sangat tinggi                     | Sedang                   |
| Memindahkan, memutar, menskalakan | Gratis | Gratis | Gratis     | Gratis                          | Gratis                     |

"Tinggi" = gambar canvas baru + upload GPU; "Sangat rendah" = reposisi quad saja. Taruh string yang berubah kebanyakan frame (skor, timer, penghitung) dalam `BitmapText` atau `SplitBitmapText`. Setter `text` `Text`, `BitmapText`, dan `HTMLText` mengabaikan nilai yang sama dengan string saat ini, jadi menetapkan setiap frame tidak memakan apa pun sampai nilai berubah (guard kesamaan tidak menambah apa pun); `SplitText` dan `SplitBitmapText` membangun ulang pada setiap penugasan.
