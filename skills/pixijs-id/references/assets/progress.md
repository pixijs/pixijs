# Pelacakan progress

Callback progress pada `Assets.load` dan `Assets.loadBundle` untuk loading bar.

```ts
import { Assets, Graphics } from "pixi.js";

declare const loadingBar: Graphics;
declare function showGame(): void;

await Assets.loadBundle("level1", (progress) => {
  loadingBar.clear().rect(0, 0, progress * 400, 20).fill(0x66ccff);
});
showGame();
```

- `Assets.load(urls, onProgress)` menerima callback sebagai argumen kedua, atau di dalam `LoadOptions` sebagai `{ onProgress, onError, strategy }` ([assets](../assets.md#opsi-load-dan-penanganan-error)). `Assets.loadBundle(name, onProgress)` hanya menerima fungsinya.
- Nilainya dinormalisasi `[0, 1]` di seluruh pemanggilan dan terpicu setelah setiap asset selesai; setiap asset menyumbang langkah yang sama (ketiga dari empat → `0.75`), jadi bundle tiga asset melompat `0 → 0.33 → 0.66 → 1`. Animasikan bar menuju target untuk tampilan lebih halus. Asset tunggal biasanya melaporkan sekali, pada `1`.
- `progress === 1` dapat terpicu sedikit sebelum promise selesai. Perlakukan callback hanya sebagai UI dan lanjutkan setelah `await`.
- Progress dilingkupi per pemanggilan; untuk satu bar melintasi beberapa load berurutan, hitung penyelesaian sendiri.
- Background loading tidak melaporkan progress ([background](background.md)).
