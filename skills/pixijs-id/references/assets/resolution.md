# Deteksi resolusi dan format

`texturePreference`, pola `@{1,2}x` dan `{webp,png}` dalam `src`, dan cara resolver memilih file.

```ts
import { Assets } from "pixi.js";

await Assets.init({
  texturePreference: {
    resolution: window.devicePixelRatio,
    format: ["avif", "webp", "png"],
  },
});

Assets.add({ alias: "hero", src: "hero@{0.5,1,2}x.{avif,webp,png}" });
const texture = await Assets.load("hero");
```

- Pola memakai kurung kurawal (brace expansion gaya shell). `hero@[1,2]x.png` tidak dikenali dan resolver mencoba memuat nama file literal itu. Pola resolusi dan format bergabung sebagai produk Kartesian (3 × 3 = 9 kandidat); resolver memilih kecocokan terbaik untuk kedua preferensi.
- `texturePreference.resolution` adalah angka tunggal (ambang kecocokan terbaik) atau array resolusi yang dapat diterima. `format` dalam urutan preferensi; yang pertama didukung browser menang. Deteksi format berjalan sekali selama `Assets.init()`; `skipDetections` mematikannya ([assets](../assets.md#opsi-init-preferensi-dan-perutean-fetch)).
- Resolusi yang terkode dalam nama file mengatur resolusi sumber tekstur, jadi `width`/`height` tetap pada ukuran logis file mana pun yang dipilih. File pada resolusi yang diketahui tanpa suffix menerima `data: { resolution: 2 }`.
- `Resolver.RETINA_PREFIX` (default `/@([0-9\.]+)x/`) mengubah pola nama file, mis. `/@([0-9\.]+)density/` untuk `hero@{1,2}density.png`.
- Daftarkan format yang didukung setiap browser target sebagai fallback terakhir (`hero.{avif,png}`); dengan hanya `hero.avif`, load gagal di tempat AVIF tidak didukung.
- Resolusi spritesheet berasal dari JSON `meta.scale`-nya, bukan nama file ([spritesheet](spritesheet.md#metascale-mengatur-resolusi)).
