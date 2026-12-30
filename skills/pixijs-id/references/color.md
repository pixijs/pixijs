# color

Class `Color` dan `ColorSource`: input yang diterima dan rentangnya, rentang output, alpha dalam tint dan fill, dan `Color.shared`.

Setiap API yang menerima warna (`tint`, `fill`, `stroke`, `TextStyle.fill`) menerima `ColorSource` langsung; `new Color(...)` untuk mengonversi atau memanipulasi. `utils.string2hex` / `utils.hex2string` v7 hilang bersama namespace `utils`: gunakan `new Color("#ff0000").toNumber()` dan `new Color(0xff0000).toHex()`.

## Rentang input

```ts
import { Color } from "pixi.js";

new Color(0xff0000);
new Color("#f00");
new Color("#ff000080");
new Color("dodgerblue");
new Color("rgba(255, 0, 0, 0.5)");
new Color("hsl(0, 100%, 50%)");
new Color({ r: 255, g: 0, b: 0, a: 0.5 });
new Color({ h: 0, s: 100, l: 50 });
new Color({ h: 0, s: 100, v: 100 });
new Color([1, 0, 0, 0.5]);
new Color(new Uint8ClampedArray([255, 0, 0, 128]));
new Color(new Color("red"));
```

| Bentuk input                                   | r, g, b                           | alpha                                  |
| -------------------------------------------- | --------------------------------- | -------------------------------------- |
| angka `0xRRGGBB`                            | byte terkemas                      | selalu 1; apa pun di atas `0xffffff` melempar "Unable to convert color" |
| string hex `"#rgb"`, `"#rrggbb"`, `"#rgba"`, `"#rrggbbaa"` (`#` opsional) | digit hex | dari digit hex (`80` ≈ 0.5) |
| Objek `{ r, g, b, a }`, string `"rgb()"`/`"rgba()"` | 0-255                     | 0-1                                    |
| Objek `{ h, s, l }` / `{ h, s, v }`         | h 0-360, s/l/v 0-100              | 0-1                                    |
| `number[]`, `Float32Array` (panjang 3-4)      | 0-1, di-clamp                      | 0-1, di-clamp                           |
| `Uint8Array`, `Uint8ClampedArray` (panjang 3-4) | 0-255                           | 0-255 (default 255)                    |

Jadi `new Color([180, 60, 90])` adalah putih (setiap channel clamp ke 1; `[255, 0, 0]` hanya kebetulan clamp ke merah), dan `new Color(0x3366ff80)` melempar error. Bungkus data 0-255 dalam `Uint8Array` atau gunakan `{ r, g, b }`; untuk warna dengan alpha gunakan `"#3366ff80"` atau `{ r: 51, g: 102, b: 255, a: 0.5 }`.

## Rentang output

Output dinormalisasi 0-1 kecuali nama method mengatakan lain:

```ts
import { Color } from "pixi.js";

const color = new Color("#ff6600");
color.toHex(); // '#ff6600'
color.toHexa(); // '#ff6600ff'
color.toNumber(); // 0xff6600
color.toArray(); // [1, 0.4, 0, 1]
color.toRgbArray(); // [1, 0.4, 0]
color.toRgba(); // { r: 1, g: 0.4, b: 0, a: 1 }
color.toRgb(); // { r: 1, g: 0.4, b: 0 }
color.toUint8RgbArray(); // [255, 102, 0]
color.toRgbaString(); // 'rgba(255,102,0,1)'
```

`toRgba()`, `toRgb()`, `toArray()`, `toRgbArray()`, dan getter `red`/`green`/`blue`/`alpha` adalah 0-1 walau inputnya `{ r: 255, ... }`. Output 0-255 hanya berasal dari `toUint8RgbArray()` dan `toRgbaString()` (alpha tetap 0-1); `toHexa()` mengkodekan alpha sebagai dua digit hex. `toBgrNumber()` dan `toLittleEndianNumber()` mengembalikan nilai 24-bit dengan R dan B tertukar, untuk atribut vertex terkemas.

`toArray(out?)` dan `toRgbArray(out?)` menerima `number[]` atau `Float32Array`; `toUint8RgbArray(out?)` menerima `number[]`, `Uint8Array`, atau `Uint8ClampedArray`. Masing-masing menulis ke `out` dan mengembalikan array itu, bukan `Color`, jadi tidak dapat dirangkai (`setValue`, `setAlpha`, `multiply`, dan `premultiply` mengembalikan `Color`). Kirim buffer Anda sendiri di jalur panas untuk menghindari alokasi per frame; tanpa itu `Color` mengembalikan array cache internalnya.

## Alpha dalam tint dan fill

`tint` hanya mempertahankan RGB: `sprite.tint = "#3366ff80"` memberi tint biru opak. Terapkan alpha secara terpisah:

```ts
import { Color, Sprite } from "pixi.js";

declare const sprite: Sprite;

const c = new Color("#3366ff80");
sprite.tint = c.toNumber();
sprite.alpha = c.alpha;
```

Angka tidak pernah diperiksa rentangnya di jalur cepat tint: `sprite.tint = 0xff000080` tidak melempar error (tidak seperti `fill(0xff000080)`), ia diam-diam mempertahankan 24 bit rendah dan memberi tint biru tua (`0x000080`). Jaga angka tint dalam `0x000000`-`0xffffff`.

`Graphics.fill(color)` dan `stroke(color)` memang menghormati alpha warna, dan ia berkalian dengan `alpha` eksplisit: `fill({ color: "#ff000080", alpha: 0.5 })` menggambar pada kira-kira 0.25, dan `alpha` objek sendiri berkalian lagi di atasnya. Beri alpha di satu tempat.

## Manipulasi

- `setValue(v)` dan `setAlpha(a)` dapat dirangkai. `multiply(colorSource)` dan `premultiply(alpha, applyToRGB = true)` mengubah warna di tempat dan mengatur `value` ke null (format asli hilang); `premultiply(a, false)` hanya mem-premultiply alpha.
- `toPremultiplied(alpha, applyToRGB?)` mengembalikan integer 32-bit `0xAARRGGBB` tanpa mengubah warna (`new Color("red").setAlpha(0.5).toPremultiplied(0.5)` → `0x7F800000`; dengan `false`, hanya byte alpha yang dikemas: `0x7FFF0000`).
- `Color.isColorLike(v)` hanya memeriksa bentuk struktural (string, angka, array, atau objek yang dikenali); ia tidak memvalidasi nama CSS atau rentang array.

## Color.shared

`Color.shared` adalah singleton untuk konversi di jalur panas tanpa alokasi:

```ts
import { Application, Color, Sprite } from "pixi.js";

declare const app: Application;
declare const sprite: Sprite;

app.ticker.add(() => {
  const t = performance.now() / 1000;
  sprite.tint = Color.shared.setValue("white").multiply([Math.sin(t) * 0.5 + 0.5, 0.2, 0.8]).toNumber();
});
```

Ekstrak primitif (`toNumber()`, `toHex()`) segera; referensi `Color.shared` yang disimpan berubah saat berikutnya ada yang memanggil `setValue` padanya, dan PixiJS sendiri melakukannya (setiap penugasan `tint` non-angka melalui `Color.shared`).
