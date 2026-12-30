# Manifest

`Assets.init({ manifest })`: mendeklarasikan setiap bundle di muka, inline atau dari URL.

```ts
import { Assets } from "pixi.js";

await Assets.init({
  manifest: {
    bundles: [
      { name: "load-screen", assets: [{ alias: "logo", src: "logo.png" }] },
      {
        name: "game",
        assets: [
          { alias: ["hero", "player"], src: "hero@{1,2}x.{webp,png}" },
          { alias: "tile", src: "tile.png", data: { scaleMode: "nearest" } },
        ],
      },
    ],
  },
});

await Assets.loadBundle("load-screen");
Assets.backgroundLoadBundle("game");
```

- `Assets.init()` berjalan sekali dan harus sebelum load apa pun; pemanggilan kedua atau terlambat diabaikan, jadi taruh `manifest`, `basePath`, dan preferensi dalam satu pemanggilan ([assets](../assets.md#urutan-init)). Memanggil `Assets.add` atau `addBundle` sebelum `init` juga berjalan sebelum deteksi format dan resolusi; panggil `init` dulu, lalu tambahkan asset ad-hoc.
- `manifest` dapat berupa objek `AssetsManifest` atau string URL (`manifest: "assets/manifest.json"`), yang dimuat sebagai JSON lebih dulu, mis. yang dihasilkan `@assetpack/core`.
- Setiap entri adalah `UnresolvedAsset`: `alias` dapat berupa array (semua nama mengembalikan asset yang sama), `src` menerima pola format (`{webp,png}`) dan resolusi (`@{1,2}x`) ([resolution](resolution.md)), dan `data` diteruskan ke parser.
- Daftarkan format fallback dalam `src` (`hero.{webp,png}`, bukan `hero.webp`); format tunggal membiarkan browser tanpanya tidak punya fallback.
