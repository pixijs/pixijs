# Memuat SVG

`.svg` sebagai tekstur raster (default) atau sebagai `GraphicsContext`, dan apa yang tidak dapat di-parse mode Graphics.

```ts
import { Assets, Graphics, Sprite, type GraphicsContext, type Texture } from "pixi.js";

const texture = await Assets.load<Texture>({ src: "icon.svg", data: { resolution: 2 } });
const sprite = new Sprite(texture);

const context = await Assets.load<GraphicsContext>({ src: "logo.svg", data: { parseAsGraphicsContext: true } });
const small = new Graphics(context);
const large = new Graphics(context);
large.scale.set(3);
```

- **Mode tekstur** (default): browser merasterisasi SVG sekali pada ukuran native-nya, dikali `data.resolution` (pasangkan dengan `autoGenerateMipmaps` untuk downscale halus). Ia men-batch seperti sprite mana pun dan punya dukungan SVG/CSS penuh browser, tetapi berpiksel bila diskalakan melewati resolusi itu.
- **Mode Graphics** (`data: { parseAsGraphicsContext: true }`): di-parse menjadi `GraphicsContext` yang dapat dipakai bersama beberapa `Graphics`, tajam pada skala berapa pun; biaya parse awal lebih tinggi, dan `resolution` tidak berlaku. `Assets.setPreferences({ parseAsGraphicsContext: true })` menjadikannya default untuk load berikutnya kecuali `data` asset meng-override-nya.
- Mode Graphics memakai parser yang sama dengan `graphics.svg()`; elemen dan atribut yang didukung ada di [scene-graphics](../scene-graphics.md#import-dan-export-svg). Elemen yang tidak didukung dilewati dengan peringatan console, dan gradien memetakan ke `FillGradient`. Ia sama sekali tidak membaca blok `<style>` atau selector class; hanya atribut presentasi dan `style="..."` inline yang di-parse, jadi bentuk ber-style class me-render dengan fill hitam default. Pindahkan styling ke inline, atau gunakan mode tekstur.
- SVG yang merujuk gambar eksternal (`<image href="...">`) cross-origin tanpa header CORS mungkin gagal dimuat; inline gambarnya sebagai base64 atau sajikan dari origin yang sama.
