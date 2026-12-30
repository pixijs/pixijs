# Caching

Cache `Assets`: key pencarian, `Assets.get` dengan array, unloading dengan aman, dan `Cache` level rendah.

- Semua yang dimuat lewat `Assets` tetap ter-cache sampai di-unload. Pemanggilan `Assets.load` berulang untuk key yang sama mengembalikan objek yang sama, dan pemanggilan bersamaan berbagi satu load.
- `Assets.get(key)` sinkron dan mengembalikan `undefined` (dengan peringatan "not found in the Cache") bila key belum dimuat; `await Assets.load` dulu atau gunakan nilai kembaliannya. Ambil dengan key persis yang Anda muat: URL polos hanya ter-cache di bawah string itu, jadi `Assets.get("hero")` meleset kecuali Anda mendaftarkan `Assets.add({ alias: "hero", src: "hero.png" })` lebih dulu.
- `Assets.get([...])` mengembalikan objek yang di-key menurut indeks array (`"0"`, `"1"`), bukan alias, jadi `all["hero"]` bernilai `undefined`. Untuk akses ber-key, panggil `Assets.load([...])` lagi (ia mengembalikan entri cache tanpa mengambil ulang) atau `Assets.get(alias)` per key.

## Unload

```ts
import { Assets, type Sprite } from "pixi.js";

declare const sprite: Sprite;

sprite.destroy();
await Assets.unload("hero.png");
```

`Assets.unload(id)` menghapus asset dari cache, memanggil `destroy()` pada tekstur (membebaskan memori GPU), dan menghapus wrapper khusus loader. Sprite yang masih memegang tekstur me-render `Texture.EMPTY` atau crash bergantung backend, jadi hancurkan display object (atau tetapkan ulang teksturnya) lebih dulu. Hancurkan dengan `destroy()` polos, bukan `destroy(true)`, yang menghancurkan tekstur bersama di bawah setiap sprite lain ([scene-container](../scene-container.md#destroy)).

Untuk game berbasis level, `Assets.unloadBundle(name)` setelah menghancurkan display object level; tanpa unloading, memori GPU tumbuh level demi level sampai menyentuh batas browser. Ia tidak punya reference counting: setiap asset dalam bundle dihancurkan, walau bundle lain mendeklarasikan `src` yang sama, dan alias bundle itu tetap rusak sampai dimuat ulang.

Class `Cache` level rendah (`import { Cache } from "pixi.js"`) mendasari `Assets.get` dan mengekspos `has(key)`, `get(key)`, `set(key, value)`, dan `remove(key)`, untuk diagnostik atau plugin loader kustom.
