# Tekstur terkompresi

Tekstur DDS, KTX, KTX2, Basis, dan ASTC mentah: side-effect import yang dibutuhkan masing-masing, fallback resolver, dan batas renderer.

```ts
import "pixi.js/ktx2";
import { Assets } from "pixi.js";

Assets.add({ alias: "background", src: "background.{ktx2,webp,png}" });
const texture = await Assets.load("background");
```

- Setiap format hanya mendaftarkan loader-nya lewat side-effect import-nya: `pixi.js/dds`, `pixi.js/ktx`, `pixi.js/ktx2` (dengan dukungan Basis Universal), `pixi.js/basis`, `pixi.js/astc` (file `.astc` mentah dari `astcenc`). Tanpa itu, tidak ada parser yang mengenali ekstensinya, jadi load mencatat "don't know how to parse it" dan menghasilkan `null` ([assets](../assets.md#memaksa-parser-dengan-parser)). Import hanya format yang Anda pakai; masing-masing menambah kode decoder ke bundle.
- `pixi.js/astc` meng-upload blok ASTC file tanpa transcoding, jadi pada device tanpa ASTC `Assets.load` reject dengan `Unsupported ASTC texture format`. Daftarkan file `.astc` sebelum fallback WebP/PNG. File mentah punya satu gambar 2D, tanpa mipmap dan tanpa color space. Biarkan `data.srgb` tidak diatur dan ia menggambar seperti PNG asalnya; `srgb: true` membuat GPU mengonversi sRGB ke linear saat sampling, jadi nada tengah menggambar lebih gelap (abu-abu 128 menggambar sebagai 55).
- KTX2 + Basis adalah pilihan lazim untuk proyek baru; Basis melakukan transcode ke format native GPU saat load pada worker bila didukung, tanpa yang perlu di-await selain `Assets.load`.
- Daftarkan format terkompresi lebih dulu dalam pola `src` dengan fallback WebP/PNG: resolver fallback pada browser atau hardware yang tidak dapat men-sample-nya. Renderer Canvas sama sekali tidak dapat men-sample tekstur terkompresi, jadi ia juga butuh fallback itu.
- Di WebGL1 tanpa ekstensi, beberapa device mendapat transcode Basis tak terkompresi, kehilangan penghematan memori. `await getSupportedCompressedTextureFormats()` (diekspor dari `pixi.js`) mendaftar yang didukung device.
