# scene-particle-container

`ParticleContainer` dan `Particle`: ribuan sprite ringan berbagi satu sumber tekstur dalam satu draw call.

```ts
const texture = await Assets.load<Texture>("particle.png");

const container = new ParticleContainer<Particle>({
  texture,
  boundsArea: new Rectangle(0, 0, app.screen.width, app.screen.height),
  dynamicProperties: { position: true, color: true },
});

for (let i = 0; i < 10000; i++) {
  container.addParticle(new Particle({ texture, x: Math.random() * 800, y: Math.random() * 600 }));
}
app.stage.addChild(container);
```

v8 mengerjakannya ulang sepenuhnya. `ParticleContainer` v7 menerima child `Sprite` dan argumen posisional `(maxSize, properties)`; v8 menerima satu objek opsi, menumbuhkan buffer-nya agar cocok (tanpa `maxSize`), dan memuat instance `Particle` (atau `IParticle` apa pun) dalam array `particleChildren`-nya sendiri. `children` tetap kosong, dan method child `Container` standar melempar error:

| Method Container             | Padanan ParticleContainer         |
| ---------------------------- | ------------------------------------ |
| `addChild(child)`            | `addParticle(...particles)`          |
| `removeChild(child)`         | `removeParticle(particle)`           |
| `addChildAt(child, index)`   | `addParticleAt(particle, index)`     |
| `removeChildAt(index)`       | `removeParticleAt(index)`            |
| `removeChildren(begin, end)` | `removeParticles(begin, end)`        |
| `getChildAt(index)`          | `container.particleChildren[index]`  |
| `swapChildren()`, `reparentChild()` | Tidak tersedia                 |

Untuk mengelompokkan partikel dengan sprite atau UI, taruh `ParticleContainer` di dalam `Container` polos.

## Opsi `particles` tidak menggambar apa pun sendiri

Daftar `particles` constructor tidak pernah ditandai untuk upload, dan buffer GPU diukur agar cocok dengannya, jadi atribut statis (vertex, UV, warna) tetap kosong dan setiap partikel tak terlihat. Gunakan `addParticle(...list)`, yang mengatur flag, atau panggil `container.update()` sekali tepat setelah konstruksi. `children` bukan opsi.

## Mengetik particleChildren

`ParticleContainer<T extends IParticle = IParticle>`: `particleChildren` adalah `T[]`, dan `IParticle` hanya punya `x`, `y`, `scaleX`, `scaleY`, `anchorX`, `anchorY`, `rotation`, `color`, dan `texture`. Membaca atau menulis `tint` atau `alpha` pada `particleChildren` gagal pemeriksaan tipe ketat (TS2339) kecuali Anda menulis `new ParticleContainer<Particle>({...})` (mengirim opsi `particles: Particle[]` juga menyimpulkannya). Atau pertahankan array `Particle[]` Anda sendiri dan loop itu.

## Opsi

`ParticleContainer`:

| Opsi              | Default                                                                        | Catatan |
| ------------------- | ------------------------------------------------------------------------------ | ----- |
| `texture`           | `null`                                                                         | Tekstur bersama. Bila dihilangkan, container memakai tekstur partikel pertama. Setiap partikel harus berbagi sumber tekstur dasar yang sama (atlas bekerja; tekstur tak berhubungan tidak). |
| `particles`         | `[]`                                                                           | Butuh `update()`; lihat di atas.                                                                     |
| `dynamicProperties` | `{ vertex: false, position: true, rotation: false, uvs: false, color: false }` | Lihat di bawah.                                                                                       |
| `roundPixels`       | `false`                                                                        |                                                                                                  |
| `shader`            | shader partikel default                                                        | Lihat [Shader kustom](#shader-kustom).                                                             |

`Particle` adalah struct datar, bukan `Container` (tanpa hierarki, event, filter, atau `ContainerOptions`). Opsi dan default: `texture` (wajib), `x`/`y` `0`, `scaleX`/`scaleY` `1`, `anchorX`/`anchorY` `0` (kiri-atas), `rotation` `0` (radian), `tint` `0xffffff` (`ColorSource` apa pun), `alpha` `1` (di-clamp ke 0–1). `tint` dan `alpha` adalah setter yang digabungkan ke field `color` internal. `new Particle(texture)` adalah bentuk singkat `new Particle({ texture })`. Ubah default secara global dengan `Particle.defaultOptions = { ...Particle.defaultOptions, anchorX: 0.5, anchorY: 0.5 }`.

## dynamicProperties dan update()

`dynamicProperties` memilih atribut mana yang meng-upload ulang setiap frame; override hanya key yang Anda animasikan, sisanya mempertahankan default di atas (`ParticleContainer.defaultOptions.dynamicProperties`). Perubahan pada properti statis diabaikan (tanpa error, tidak ada yang berubah di layar) sampai `container.update()` meng-upload ulang semuanya.

| Yang Anda ubah per frame                     | Key yang harus `true`                     |
| ---------------------------------------- | ------------------------------------------- |
| `x`, `y`                                 | `position` (default menyala)                     |
| `rotation`                               | `rotation`                                  |
| `scaleX`, `scaleY`, `anchorX`, `anchorY` | `vertex`                                    |
| `texture` (penggantian frame)                   | `uvs` (plus `vertex` bila ukuran frame berbeda) |
| `tint`, `alpha` (`color`)                | `color`                                     |

Key adalah `vertex` dan `color`; key `vertices`/`scale` dan `tint`/`alpha` v7 tidak dibaca (key tak dikenal diam-diam diabaikan saat runtime), jadi `{ tint: true }` gaya v7 membiarkan warna statis dan fade per frame tidak pernah tampil.

```ts
// Perubahan sekali pada properti statis: ubah, lalu update() sekali.
declare const container: ParticleContainer<Particle>;
container.particleChildren.forEach((p) => (p.tint = 0x00ff00));
container.update();

// Fade per frame: jadikan color dinamis sebagai gantinya.
const sparks = new ParticleContainer<Particle>({ texture: tex, dynamicProperties: { color: true } });
app.ticker.add(() => {
  for (const p of sparks.particleChildren) p.alpha = Math.max(0, p.alpha - 0.01);
});
```

## Menambah dan menghapus

`addParticle(...list)` dan `removeParticles(begin, end)` menandai container sekali per pemanggilan. Setelah mengedit `particleChildren` langsung (push, splice, tetapkan ulang, `length = 0`), panggil `update()`, atau data statis (ukuran, UV, warna) slot yang berubah tidak pernah ter-upload dan partikel itu menggambar salah atau tidak sama sekali. Menyebar array sangat besar (~100k+) ke satu pemanggilan dapat meluapkan call stack; tambahkan dalam potongan.

Setiap tambah atau hapus meng-upload ulang data statis semua partikel pada render berikutnya, dan `removeParticle` adalah `indexOf` + `splice` per partikel. Untuk emitter yang memunculkan dan mengakhiri partikel setiap frame, pertahankan pool tetap dan daur ulang partikel berakhir (reset posisinya, dan `alpha`-nya dengan `color` dinamis) alih-alih menghapus dan menambahkannya lagi.

## Bounds dan hit testing

`ParticleContainer` melaporkan bounds kosong `(0, 0, 0, 0)`, jadi tanpa `boundsArea` ia ter-cull bila culling aktif, `getBounds()` kosong, dan filter padanya dilewati (`filterArea` juga bekerja untuk filter). `boundsArea` **tidak** membuatnya dapat di-hit-test: `containsPoint` mengabaikannya. Untuk event pointer atur `hitArea` dan `eventMode`:

```ts
const area = new Rectangle(0, 0, 800, 600);
const particles = new ParticleContainer({ boundsArea: area });
particles.hitArea = area;
particles.eventMode = "static";
```

Partikel tidak punya event sendiri: event terpicu pada container; cari tahu partikel mana yang terkena hit dari `e.getLocalPosition(container)`.

## Alpha, tint, dan blend mode seluruh sistem

`alpha` dan `tint` pada container atau ancestor mana pun berkalian ke setiap partikel, di atas `alpha`/`tint` tiap partikel sendiri, jadi `burst.tint = 0x66ccff` atau memudarkan `Container` parent mewarnai ulang atau memudarkan seluruh sistem tanpa menyentuh `particleChildren`. Tidak ada filter, mask, atau blend mode per partikel: seluruh batch berbagi satu `blendMode`, diatur pada `ParticleContainer` atau diwarisi dari parent (default `"inherit"` teresolusi ke blend mode ancestor, seperti `Sprite` dan `Mesh`).

## Shader kustom

`shader` menggantikan shader partikel default dengan `Shader` apa pun. Pipe selalu mengikat kelima atribut (`aVertex`, `aPosition`, `aRotation`, `aUV`, `aColor`) dan mengisi uniform `uTranslationMatrix`, `uColor`, `uRound`, `uResolution` serta tekstur `uTexture`/`uSampler`; mulai dari `ParticleShader` sebagai template.
