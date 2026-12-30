# Font

Web font (`.ttf`, `.otf`, `.woff`, `.woff2`) dan bitmap font (`.fnt`, `.xml`) lewat `Assets`: nama family, deskriptor `data`, key cache, dan urutan load.

## Web font

```ts
import { Assets, Text } from "pixi.js";

await Assets.load({ src: "fonts/inter.woff2", data: { family: "Inter", weights: ["400", "700"] } });
const text = new Text({ text: "Hello", style: { fontFamily: "Inter", fontWeight: "700" } });
```

- Muat font sebelum membuat `Text`. `Text` yang dibuat lebih dulu dirasterisasi dengan font fallback browser dan di-cache pada style itu; memuat font kemudian tidak melukis ulang objek Text yang ada.
- Tanpa `data.family`, nama family diturunkan dari nama file: ekstensi dibuang, tanda hubung dan garis bawah menjadi spasi, kata di-title-case (`fonts/titan-one.woff` → `'Titan One'`, `my_hero_font.woff` → `'My Hero Font'`). Gunakan string persis itu di `fontFamily`, atau atur `data.family`.
- Font didaftarkan ke `FontFaceSet` browser, jadi elemen DOM dan `Text` dapat memakainya. `HTMLText` hanya dapat memakai font yang dimuat dengan cara ini ([html-text](../scene-text/html-text.md#font-harus-melalui-assets)).
- URL font tanpa ekstensi butuh `parser: "web-font"` (atau `"bitmap-font"`) di top-level deskriptor ([assets](../assets.md#memaksa-parser-dengan-parser)).

Field `data` memetakan ke deskriptor `FontFace`:

| Field             | Tujuan |
| ----------------- | ------- |
| `family`          | Meng-override nama family turunan |
| `weights`         | Weight yang didaftarkan, satu `FontFace` per weight, semua berbagi URL yang sama: `'normal'`, `'bold'`, `'100'`–`'900'` |
| `style`           | `'normal'`, `'italic'`, `'oblique'` |
| `display`         | CSS `font-display` (`'auto'`, `'block'`, `'swap'`, `'fallback'`, `'optional'`) |
| `unicodeRange`    | Membatasi codepoint yang dicakup font |
| `stretch`         | `'normal'`, `'condensed'`, `'expanded'`, ... |
| `variant`         | Nilai CSS font-variant |
| `featureSettings` | Fitur OpenType, mis. `'"liga" 1, "dlig" 1'` |

## Bitmap font

```ts
import { Assets, BitmapText, type BitmapFont } from "pixi.js";

const font = await Assets.load<BitmapFont>({ alias: "arial", src: "fonts/arial.fnt" });
const text = new BitmapText({ text: "Score: 9999", style: { fontFamily: font.fontFamily, fontSize: 32 } });
```

- Tidak perlu side-effect import di build apa pun: Assets mendaftarkan loader bitmap-font dan `BitmapText` mendaftarkan render pipe-nya sendiri. `pixi.js/text-bitmap` hanya ada untuk setup ekstensi manual.
- `fontFamily` harus cocok dengan `face` yang dideklarasikan di dalam `.fnt` atau key tempat ia dimuat; ketidakcocokan diam-diam fallback ke font dinamis yang dibangun dari font sistem.
- Asset cache adalah `BitmapFont`. `Assets.get('arial')` dan `Assets.get('arial-bitmap')` keduanya mengembalikannya, dan `Assets.get('Arial-bitmap')` bekerja bila `fontFamily` cocok.
- Parser mengendus konten BMFont teks vs XML. Gambar page yang disebut dalam `.fnt` diresolusi relatif terhadap URL `.fnt` dan dimuat otomatis; search param pada URL `.fnt` (cache busting) merambat ke gambar itu.
- Metadata distance-field dalam `.fnt` mengalihkan atlas ke scale mode `linear` dan menonaktifkan mipmap secara otomatis; font SDF/MSDF tetap tajam pada ukuran berapa pun.
