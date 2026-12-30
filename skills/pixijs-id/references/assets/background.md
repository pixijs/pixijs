# Memuat di background

`Assets.backgroundLoad` dan `backgroundLoadBundle`: menyiapkan asset yang akan segera Anda butuhkan tanpa memblokir.

```ts
import { Assets } from "pixi.js";

declare function showMenu(): void;
declare function startLevel(): void;

await Assets.loadBundle("menu");
showMenu();

Assets.backgroundLoadBundle("level1");

async function onStartClicked() {
  await Assets.loadBundle("level1");
  startLevel();
}
```

- Kedua pemanggilan langsung kembali (fire-and-forget) dan mengantrekan asset satu per satu, berurutan. `backgroundLoad` menerima URL, alias, atau array; `backgroundLoadBundle` butuh bundle yang sudah terdaftar lewat manifest atau `addBundle`.
- `Assets.load()` atau `Assets.loadBundle()` eksplisit menyela background loading dengan aman: asset background saat ini selesai, lalu load eksplisit mengambil prioritas. Untuk asset yang sudah dalam perjalanan, load eksplisit langsung selesai bila pekerjaan background selesai, atau menunggu load yang sedang berjalan.
- Background loading bersifat best-effort: selalu `await` `load`/`loadBundle` foreground sebelum memakai asset-nya.
- Tidak ada callback progress; `backgroundLoadBundle("level2", onProgress)` tidak melaporkan apa pun. Untuk bar yang terlihat, muat di foreground dengan `onProgress` ([progress](progress.md)).
