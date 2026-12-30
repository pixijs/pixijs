# Text

`Text` canvas: opsi constructor, default `TextStyle` dan field yang kurang jelas, `tagStyles`, berbagi style, dan fill gradien atau pola.

```ts
import { Text } from "pixi.js";

const label = new Text({
  text: "Hello PixiJS",
  style: {
    fontSize: 36,
    fill: 0xffffff,
    stroke: { color: "#4a1850", width: 5 },
    dropShadow: { color: "#000000", blur: 4, distance: 6 },
    padding: 6,
  },
  anchor: 0.5,
});

const pixel = new Text({
  text: "PIXEL",
  style: { fontFamily: "monospace", fontSize: 16, fill: 0xffffff },
  textureStyle: { scaleMode: "nearest" },
});
```

## Opsi constructor

`new Text({...})` menerima `CanvasTextOptions`: `TextOptions` dasar plus `textureStyle` dan `autoGenerateMipmaps`.

| Opsi                | Default | Catatan |
| --------------------- | ------- | ----- |
| `text`                | `''`    | `string \| number \| { toString(): string }`; `'\n'` memutus baris. |
| `style`               | `new TextStyle()` | `TextStyle` atau opsinya. |
| `anchor`              | `0`     | `[0, 1]`; `0.5` memusatkan. |
| `resolution`          | `null` (otomatis) | Kerapatan piksel tekstur yang dirasterisasi; `null` mengikuti resolusi renderer (mengatur `null` saat runtime mengaktifkan lagi otomatis, walau tipe antarmuka adalah `number`). |
| `roundPixels`         | `false` | Tempelkan x/y yang di-render ke piksel bulat. |
| `textureStyle`        | `undefined` | Scale mode untuk tekstur yang dihasilkan (`nearest` atau `linear`); setiap field `TextureStyle` lain diabaikan. |
| `autoGenerateMipmaps` | `TextureSource.defaultOptions.autoGenerateMipmaps` | Kualitas lebih baik bila digambar lebih kecil dari ukuran asli. |

## TextStyle

Default bila properti dihilangkan: `fill: 'black'`, `fontSize: 26`, `fontFamily: 'Arial'`, `whiteSpace: 'pre'`, `wordWrap: false` (`wordWrapWidth: 100`), `padding: 0`, tanpa stroke atau bayangan. Objek `dropShadow` parsial digabungkan dengan `{ alpha: 1, angle: Math.PI / 6, blur: 0, color: 'black', distance: 5 }`. `stroke` adalah objek, `{ color, width }`.

Field yang perilakunya mudah salah:

- `padding`: canvas diukur dari metrik teks, jadi stroke berat atau drop shadow terpotong di tepi; naikkan `padding` untuk memperbesar tekstur.
- `breakWords` memutus di tengah kata hanya dengan `wordWrap: true`. `align` (`'left' | 'center' | 'right' | 'justify'`) hanya memengaruhi teks multi-baris.
- `whiteSpace`: `'normal' | 'pre' | 'pre-line'`. `textBaseline`: `'alphabetic' | 'top' | 'hanging' | 'middle' | 'ideographic' | 'bottom'`. `leading` menambah piksel di atas `lineHeight`.
- `trim` memangkas padding transparan setelah rasterisasi (mahal).
- `filters` dalam style diterapkan ke tekstur yang dihasilkan saat pembakaran, lebih murah daripada filter pada node `Text` untuk string statis.
- `tagStyles` memetakan nama tag ke override style: `text: "<red>Warning:</red> <b>overloaded</b>"` dengan `tagStyles: { red: { fill: 0xff0000 }, b: { fontWeight: "bold" } }`. Tag hanya di-parse bila `tagStyles` punya entri; selain itu `<` literal. Tag bersarang mewarisi dari yang luar.

Muat web font dengan `await Assets.load({ src: "my-font.woff2", data: { family: "MyFont" } })` sebelum membuat `Text`, lalu atur `fontFamily: "MyFont"`; field `data` dan aturan nama turunan ada di [fonts](../assets/fonts.md).

## Berbagi TextStyle

```ts
import { BitmapText, Text, TextStyle } from "pixi.js";

const style = new TextStyle({ fontSize: 24, fill: 0xffffff });
const title = new Text({ text: "Title", style });
const label = new BitmapText({ text: "Label", style });

style.fill = 0xff0000;
title.destroy();
```

Satu instance `TextStyle` dapat mendukung berapa pun objek `Text`, `BitmapText`, dan `HTMLText`; mengubahnya me-render ulang semuanya. `destroy()` melepaskan teks dari style tanpa menghancurkannya; `destroy({ style: true })` dan `destroy(true)` menghancurkan instance bersama ([scene-container](../scene-container.md#destroy)).

## Fill gradien dan pola

`fill` menerima `FillInput` apa pun yang diterima `Graphics`: warna, `FillGradient`, `FillPattern`, `Texture`, atau objek `FillStyle` (`{ color, alpha, texture, fill }`). Array angka adalah satu warna RGB(A) (komponen 0-1), tidak pernah stop gradien; gradien `fill: ['#ff0', '#f00']` v7 menjadi `new FillGradient(...)`:

```ts
import { Assets, FillGradient, FillPattern, Text } from "pixi.js";

const gradient = new FillGradient({
  end: { x: 0, y: 1 },
  colorStops: [
    { color: 0xff0000, offset: 0 },
    { color: 0x0000ff, offset: 1 },
  ],
});
const title = new Text({ text: "Gradient", style: { fontSize: 64, fill: gradient } });

const pattern = new FillPattern({ texture: await Assets.load("bricks.png"), repetition: "repeat" });
const label = new Text({ text: "PixiJS", style: { fontSize: 64, fill: pattern, stroke: { fill: pattern, width: 10 } } });
```

Teks yang di-render canvas mengabaikan `textureSpace` pola; tekstur men-tile dalam ruang piksel teks pada ukuran aslinya. Gunakan `pattern.setTransform(matrix)` untuk menskalakan, memutar, atau meng-offset tile ([scene-graphics](../scene-graphics.md#gradien-dan-pola)).
