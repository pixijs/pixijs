# scene-sprite

`Sprite` dan `Texture`: memuat sebelum membuat, sub-tekstur dan frame, destroy tekstur bersama, dan varian sprite mana yang dipakai.

| Varian           | Gunakan untuk                                                        | Sub-halaman                                                 |
| ----------------- | -------------------------------------------------------------- | -------------------------------------------------------- |
| `Sprite`          | Satu tekstur pada posisi                                      | [sprite.md](scene-sprite/sprite.md)                      |
| `AnimatedSprite`  | Animasi frame dari `Texture[]` atau spritesheet; subclass `Sprite` | [animated-sprite.md](scene-sprite/animated-sprite.md)    |
| `NineSliceSprite` | Panel dan tombol yang dapat diubah ukuran dengan sudut tetap (`NineSlicePlane` v7, kini objek opsi: `new NineSliceSprite({ texture, leftWidth, topHeight, rightWidth, bottomHeight })`) | [nineslice-sprite.md](scene-sprite/nineslice-sprite.md)  |
| `TilingSprite`    | Background berulang atau bergulir (`tilePosition`)            | [tiling-sprite.md](scene-sprite/tiling-sprite.md)        |

Ribuan sprite identik milik `ParticleContainer` ([scene-particle-container](scene-particle-container.md)).

## Anchor vs pivot

`Sprite.anchor` ternormalisasi `[0, 1]` dan hanya menggeser origin gambar tekstur; posisi tidak bergerak. `Container.pivot` adalah ruang piksel dan menggeser origin transform maupun posisi visual. Pusatkan sprite dengan `anchor.set(0.5)`. Untuk memutar atau menskalakan di sekitar titik lokal lain tanpa memindahkan sprite, atur `origin` (ruang piksel, diwarisi dari `Container`), bukan `pivot`.

## Memuat sebelum membuat

`Sprite.from(id)` dan `Texture.from(url)` hanya membaca cache Assets; keduanya tidak mengambil dari jaringan (`Texture.from(url)` v7 memuat gambar). Key yang belum dimuat mencatat peringatan "not found in the Cache" dan sprite tidak menggambar apa pun. `await Assets.load(url)` dulu; ia mengembalikan tekstur, jadi kirim itu ke `new Sprite(texture)`.

Constructor `Sprite`, `TilingSprite`, dan `NineSliceSprite` hanya menerima `Texture` atau objek opsi. `TextureSource` (`CanvasSource`, `VideoSource`, `ImageSource`, atau sumber yang Anda bangun) lolos type-check sebagai objek opsi dan diam-diam memberi sprite kosong (`Texture.EMPTY`) seukuran sumber. Bungkus: `Sprite.from(source)`, `new Sprite(Texture.from(source))`, atau `new Sprite({ texture: new Texture({ source }) })`.

## Sub-tekstur dan frame

Sub-region gambar adalah `Texture` baru yang berbagi `TextureSource` gambar:

```ts
import { Rectangle, Sprite, Texture } from "pixi.js";

declare const sheet: Texture;

const region = new Texture({
  source: sheet.source,
  frame: new Rectangle(0, 0, 50, 50),
  dynamic: true,
});
const sprite = new Sprite(region);

region.frame.x = 50;
region.update();

sprite.texture = new Texture({ source: sheet.source, frame: new Rectangle(50, 0, 50, 50) });
```

- `frame` dalam satuan piksel sumber (`source.width/height`) dan `texture.frame` readonly: ubah `x/y/width/height`-nya; menetapkan `Rectangle` baru gagal di tsc (TS2540).
- Sprite hanya mendengarkan event `update` teksturnya bila `texture.dynamic` sudah `true` saat tekstur ditetapkan padanya. Mengatur `dynamic = true` kemudian, lalu `update()`, tidak mengubah apa pun di layar; tidak ada event, dan `onViewUpdate` protected. Kirim `dynamic: true` ke constructor sebelum menyerahkan tekstur ke sprite, atau tetapkan `Texture` segar ke `sprite.texture` (selalu bekerja, dan menjaga pemakai tekstur lama lain tak berubah).
- Kirim `frame` saat konstruksi. Tekstur yang dibuat tanpa itu (`new Texture({ source })`, kebanyakan tekstur dimuat atau dihasilkan) mereset `frame.width/height` ke sumber penuh pada setiap `update()`.
- `texture.source.update()` meng-upload ulang piksel berubah (gambar ulang canvas); `texture.update()` hanya menghitung ulang frame/UV.

## Menghancurkan sprite dengan tekstur bersama

`sprite.destroy(true)` (atau `destroy(true)` parent) juga menghancurkan tekstur dan `TextureSource`-nya, jadi setiap sprite lain pada spritesheet yang sama atau gambar dimuat `Assets` membuat render berikutnya melempar error. Panggil `sprite.destroy()`, lalu `Assets.unload(key)` setelah tidak ada yang menggambar darinya; aturan opsi lengkap di [scene-container](scene-container.md#destroy).
