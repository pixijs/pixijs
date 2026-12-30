# BitmapText

`BitmapText`: atlas dinamis dan yang memakainya bersama, `BitmapFont.install` dan `dynamicFill`, font `.fnt` yang dimuat, MSDF, dan opsi yang diabaikannya.

```ts
import { Application, BitmapText } from "pixi.js";

declare const app: Application;

const score = new BitmapText({ text: "Score: 0", style: { fontFamily: "Arial", fontSize: 32, fill: 0xffffff } });
app.stage.addChild(score);

app.ticker.add(() => {
  score.text = `Score: ${Math.floor(performance.now() / 100)}`;
});
```

Perubahan teks hanya mereposisi quad glyph: tanpa gambar ulang canvas, tanpa upload GPU.

## Opsi

`BitmapText` menerima `TextOptions` dasar (`text`, `style`, `anchor`, `roundPixels`) dengan perbedaan ini dari [Text](text.md):

- `style` adalah `TextStyle` yang sama, dengan `fill` default `0xffffff`. `fontFamily`, `fontSize`, `fill`, `stroke`, `align`, `wordWrap`, `wordWrapWidth`, dan `lineHeight` dihormati; fill gradien dan `filters` style tidak.
- `resolution` diterima tetapi diabaikan, dan nilai non-null (constructor atau `text.resolution = 2`) mencatat peringatan. Resolusi milik font: `BitmapFont.install({ resolution })`, atau instal pada `fontSize` lebih besar dan skalakan teks ke bawah.
- Tidak ada `textureStyle` atau `autoGenerateMipmaps`; atur style tekstur atlas dengan `BitmapFont.install({ textureStyle })`.

## Font dinamis

`fontFamily` sistem tanpa install menghasilkan atlas secara malas saat pemakaian pertama. Tanpa stroke atau drop shadow atlas dipakai bersama menurut `fontFamily`, weight, style, dan varian (fill solid diterapkan sebagai tint, jadi setiap warna memakainya lagi). Stroke atau drop shadow mengikat atlas ke objek `TextStyle` itu sendiri: kirim satu instance `TextStyle` bersama (atau `BitmapFont.install` style-nya) ke setiap BitmapText ber-stroke, atau masing-masing membangun atlas-nya sendiri. `fontSize` bukan bagian key: glyph dirasterisasi sekali pada ukuran dasar tetap dan diskalakan ke tiap `fontSize`, jadi ukuran sangat kecil dapat tampak lembut; instal font pada ukuran target untuk teks kecil tajam. Karakter yang hilang dirasterisasi saat pemakaian pertama (gambar canvas plus upload), jadi aksara apa pun tanpa shaping kompleks bekerja, termasuk CJK; pra-hangatkan dengan `chars`. Tidak ada shaping (satu glyph per grafem), jadi aksara Arab, Indic, dan aksara tersambung lain me-render sebagai bentuk terisolasi: gunakan `Text` atau `HTMLText` untuknya.

## BitmapFont.install

```ts
import { BitmapFont, BitmapFontManager, BitmapText } from "pixi.js";

BitmapFont.install({
  name: "UIFont",
  chars: BitmapFontManager.ALPHANUMERIC,
  resolution: window.devicePixelRatio,
  padding: 8,
  textureStyle: { scaleMode: "nearest" },
  dynamicFill: true,
  style: { fontFamily: "Arial", fontSize: 32, fill: 0xffffff, stroke: { color: "#000000", width: 2 } },
});

const hp = new BitmapText({ text: "100", style: { fontFamily: "UIFont", fill: "red" } });
```

Fill terinstal dibakar ke glyph kecuali style dapat di-tint (fill putih, tanpa stroke, tanpa bayangan atau bayangan hitam) atau Anda mengirim `dynamicFill: true`. Tanpa `dynamicFill` di sini, stroke membuat style tidak dapat di-tint, jadi `fill: "red"` akan diabaikan dan teks me-render putih dengan stroke hitam. Dengan `dynamicFill: true` fill per instance berlaku dan juga men-tint stroke (stroke hitam tetap hitam).

| Opsi         | Default | Catatan |
| -------------- | ------- | ----- |
| `chars`        |         | String, rentang bersarang, atau `BitmapFontManager.ALPHA` / `NUMERIC` / `ALPHANUMERIC` / `ASCII`. Daftar pra-hangat, bukan whitelist: karakter lain dihasilkan saat pemakaian pertama. |
| `resolution`   | `1`     | Resolusi atlas; `window.devicePixelRatio` untuk HiDPI. |
| `padding`      | `4`     | Padding glyph dalam atlas; naikkan untuk menghentikan pendarahan pada skala besar. |
| `skipKerning`  | `false` | Lewati data kerning untuk menghemat memori dan waktu install. |
| `textureStyle` |         | Opsi `TextureStyle` atlas, mis. `{ scaleMode: 'nearest' }` untuk font piksel. |
| `dynamicFill`  | otomatis    | Render glyph putih dan warnai dengan `style.fill` tiap BitmapText; menyala otomatis bila style dapat di-tint. Cara mewarnai teks bitmap tanpa atlas per warna. |

## Bitmap font yang dimuat (FNT / XML) dan MSDF

```ts
import { Assets, BitmapText } from "pixi.js";

await Assets.load("fonts/arcade.fnt");
const arcade = new BitmapText({ text: "HIGH SCORE", style: { fontFamily: "arcade", fontSize: 36 } });
```

File BMFont AngelCode `.fnt` / `.xml` dimuat lewat Assets tanpa import tambahan; [AssetPack](https://pixijs.io/assetpack/) menghasilkannya dari `.ttf` / `.otf`. `style.fontFamily` harus nama `face` yang dideklarasikan di dalam file (baca dengan `(await Assets.load<BitmapFont>(url)).fontFamily`) atau key persis tempat ia dimuat, bukan nama file; pada ketidakcocokan BitmapText diam-diam membangun font dinamis dari font sistem bernama itu. Font yang dimuat hanya menggambar glyph yang dimuatnya dan diam-diam melewati yang hilang; untuk konten buatan pengguna fallback ke font dinamis, `Text`, atau `HTMLText`.

Font MSDF / SDF (dari AssetPack atau msdf-bmfont) terdeteksi otomatis bila `.fnt` mendeklarasikan bagian `distanceField`; keduanya me-render melalui fragment shader kustom dan tetap tajam pada skala berapa pun.
