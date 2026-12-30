# Bundle

Grup asset bernama: `addBundle`, bentuk hasil dan key `loadBundle`, unloading, dan kegagalan diam-diam bundle yang tidak terdaftar.

```ts
import { Assets, Sprite } from "pixi.js";

Assets.addBundle("level1", [
  { alias: "bg", src: "level1/background.png" },
  { alias: "config", src: "level1/config.json" },
]);

const resources = await Assets.loadBundle("level1", (progress) => console.log(progress));
const bg = Sprite.from("bg");
```

- `loadBundle(name)` mengembalikan `Record<alias, asset>`, dan setiap alias juga tersedia lewat `Assets.get(alias)`. `loadBundle(["ui", "level1"])` memuat secara paralel dan mengembalikan objek yang di-key menurut nama bundle: `{ ui: {...}, level1: {...} }`.
- Argumen kedua hanya fungsi progress (`[0, 1]` di seluruh bundle); objek opsi di sana melempar error ([assets](../assets.md#opsi-load-dan-penanganan-error)).
- Entri memakai bentuk `{ alias, src, data? }` dari `Assets.add()`. Di dalam resolver entri disimpan di bawah key gabungan, `'level1-bg'` secara default; `'bg'` polos tetap teresolusi. Ubah formatnya dengan `bundleIdentifier` di `Assets.init()`.
- `loadBundle` nama yang tidak dikenal resolver menghasilkan `undefined` tanpa error atau peringatan; kegagalan muncul kemudian sebagai tekstur yang hilang. Penyebab umum adalah `Assets.init({ manifest })` yang berjalan setelah `load` dan diabaikan ([assets](../assets.md#urutan-init)). Daftarkan bundle dengan `addBundle` atau `Assets.init` yang berjalan lebih dulu, dan cocokkan nama persis.

## Unload

```ts
import { Assets, type Container } from "pixi.js";

declare const level1Container: Container;

level1Container.destroy({ children: true });
await Assets.unloadBundle("level1");
```

`unloadBundle` menghancurkan setiap asset dalam bundle dan menghapus entri cache. Hancurkan atau lepaskan display object yang memakainya lebih dulu, atau renderer menyentuh memori GPU yang sudah dibebaskan. Tidak ada reference counting: bila dua bundle mendeklarasikan alias dan `src` yang sama, tekstur dimuat sekali dan dipakai bersama, dan meng-unload salah satu bundle menghancurkannya, membiarkan alias bundle lain rusak sampai Anda memuatnya lagi.
