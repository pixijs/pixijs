# split-text

`SplitText` dan `SplitBitmapText`: teks terpecah menjadi `lines`, `words`, dan `chars` yang dapat Anda animasikan satu per satu, dan yang membangunnya ulang.

`SplitText` membungkus `Text` canvas: setiap karakter adalah `Text` penuh dengan canvas dan tekstur GPU-nya sendiri, jadi string 40 karakter membuat 40 render teks. `SplitBitmapText` punya API yang sama tetapi membungkus `BitmapText`, jadi setiap karakter memakai ulang atlas glyph; gunakan untuk string panjang, banyak instance, atau teks yang sering berubah. Keduanya baru di v8 dan API-nya mungkin masih berubah.

## Opsi

```ts
import { SplitText } from "pixi.js";

const full = new SplitText({
  text: "Animate\nEvery Character",
  style: { fontSize: 48, fill: "white", stroke: { color: "black", width: 2 } },
  autoSplit: true,
  lineAnchor: 0.5,
  wordAnchor: { x: 0, y: 0.5 },
  charAnchor: { x: 0.5, y: 1 },
  x: 100,
  y: 200,
});

full.chars.forEach((char, i) => {
  char.onRender = () => {
    char.y = Math.sin(performance.now() / 200 + i) * 5;
  };
});
```

Kedua class adalah `Container` (bukan `ViewContainer`), jadi tidak seperti `Text` keduanya tidak menerima `anchor`, `resolution`, `roundPixels`, `textureStyle`, atau `autoGenerateMipmaps` top-level; itu milik objek teks per karakter.

| Opsi       | Tipe                                     | Default | Deskripsi |
| ------------ | ---------------------------------------- | ------- | ----------- |
| `text`       | `string`                                 | —       | Konten teks untuk di-render dan disegmentasi. Wajib. |
| `style`      | `TextStyle \| Partial<TextStyleOptions>` | —       | `TextStyle` yang diterima `Text` ([text](text.md)); untuk `SplitBitmapText`, subset yang dihormati `BitmapText` ([bitmap-text](bitmap-text.md)), dengan `fill` default `0xffffff`. Wajib. |
| `autoSplit`  | `boolean`                                | `true`  | Pecah ulang bila `text` atau `style` berubah; atur `false` untuk men-batch update dan panggil `split.split()` manual. |
| `lineAnchor` | `number \| PointData`                    | `0`     | Origin transform ternormalisasi (0–1) tiap container baris, jadi rotasi dan skala per baris berporos di sana. |
| `wordAnchor` | `number \| PointData`                    | `0`     | Hal yang sama untuk tiap container kata. |
| `charAnchor` | `number \| PointData`                    | `0`     | Hal yang sama untuk tiap karakter. |

`SplitText.defaultOptions` / `SplitBitmapText.defaultOptions` meng-override default ini secara global.

## Segmen

`lines` dan `words` adalah `Container[]`; `chars` adalah `Text[]` (`BitmapText[]` untuk `SplitBitmapText`). Dengan `autoSplit: true` constructor memecah sinkron, jadi ketiganya terisi tepat setelah `new SplitText(...)`; dengan `autoSplit: false` panggil `split.split()` dulu. Array dikelola: mendorong ke dalamnya diabaikan dan ditimpa pada pemecahan berikutnya, jadi ubah konten lewat `text`.

Menetapkan `text` (walau string yang sama) atau `style` dengan `autoSplit` menyala menghancurkan setiap objek baris, kata, dan char lama, jadi referensi yang dipegang, hook `onRender` per char, dan tween mati bersamanya: baca ulang `split.chars` dan pasang lagi animasi setelah setiap perubahan.

`SplitText.from(existingText)` dan `SplitBitmapText.from(existingBitmapText, options?)` menyalin konten dan style, lalu memecah. `SplitBitmapText.from` membuang `tagStyles` sumber dengan peringatan, karena teks bitmap tidak memilikinya.

## Font SplitBitmapText

```ts
import { BitmapFont, SplitBitmapText } from "pixi.js";

BitmapFont.install({ name: "GameFont", style: { fontFamily: "Arial", fontSize: 48 } });

const split = new SplitBitmapText({
  text: "Fast Animate",
  style: { fontFamily: "GameFont", fontSize: 48 },
});
```

`fontFamily` sistem bekerja tanpa install (font bitmap dinamis dihasilkan saat pemakaian pertama); menginstal dulu menghindari biaya render pertama. Ia mewarisi batas `BitmapText`: tanpa shaping (gunakan `SplitText` untuk aksara Arab atau Indic), dan font `.fnt` pra-bangun diam-diam melewati glyph yang tidak dimilikinya, jadi indeks `chars` mungkin tidak selaras dengan string sumber. Font dinamis dan terinstal menghasilkan glyph yang hilang (termasuk CJK) saat pemakaian pertama.
