# scene-core-concepts

Scene graph v8 secara keseluruhan: container vs leaf, urutan render, dan referensi mana yang memiliki tiap konsep dan display object.

## Scene graph

Pohon berakar di `app.stage`. Setiap display object adalah subclass `Container`; `DisplayObject` v7 hilang, jadi parameter tipe dan class dasar memakai `Container`. Sibling lebih awal menggambar di belakang yang lebih akhir. Tidak ada yang di-cull kecuali Anda menjalankan culler ([performance](performance.md#culling)).

## Container vs leaf

Hanya `Container` (atau `RenderLayer`, lewat `attach`) yang mengelompokkan node lain. `Sprite` dan variannya, `Graphics`, `Text` dan variannya, `Mesh` dan variannya, `ParticleContainer`, `DOMContainer`, dan `GifSprite` adalah leaf dengan `allowChildren = false`: `sprite.addChild(...)` mencatat peringatan deprecation dan dijadwalkan menjadi error, dan `ParticleContainer.addChild` melempar error (ia memuat objek data `Particle` lewat `addParticle`, lihat [scene-particle-container](scene-particle-container.md)). Untuk mengelompokkan leaf dengan node lain atau mask-nya, jadikan mereka child `Container` polos.

## Tempat tiap konsep berada

- Transform, `pivot`/`origin`, `toGlobal`/`toLocal`, bounds, `zIndex`, menyembunyikan (`visible`/`renderable`/`alpha`), event container, `destroy`: [scene-container](scene-container.md). `worldTransform` basi sampai render berikutnya; baca posisi dengan `toGlobal`/`getGlobalPosition`.
- Ketiga matriks, koordinat layar vs global, alpha kumulatif, skala 0: [transforms](scene-core-concepts/transforms.md).
- Satu urutan draw melintasi parent berbeda, atau urutan draw terlepas dari hierarki: `RenderLayer`, lihat [layers](scene-core-concepts/layers.md).
- Subtree besar yang menggeser atau memudar sebagai kesatuan: `isRenderGroup: true`, lihat [render-groups](scene-core-concepts/render-groups.md).
- Clipping: atur `container.mask`; mask `Graphics`/`Container` memakai stencil buffer, mask `Sprite` filter alpha (channel merah secara default), angka `ColorMask`. Bersihkan dengan `container.mask = null`. Mask inverse, channel, dan teardown: [masking](scene-core-concepts/masking.md).
- `blendMode`: [blend-modes](blend-modes.md). Culling dan `cacheAsTexture`: [performance](performance.md).
- Opsi constructor yang dipakai bersama setiap node, dan yang berperilaku buruk sebagai opsi: [constructor-options](scene-core-concepts/constructor-options.md).

## Referensi mana yang mencakup leaf mana

| Leaf | Kegunaan utama | Referensi |
| --- | --- | --- |
| `Sprite`, `NineSliceSprite`, `TilingSprite`, `AnimatedSprite` | Tekstur pada posisi; panel yang dapat diubah ukuran; background berulang; animasi frame | [scene-sprite](scene-sprite.md) |
| `Text` / `BitmapText` / `HTMLText` / `SplitText` / `SplitBitmapText` | Teks | [scene-text](scene-text.md) |
| `Graphics` | Bentuk vektor, path, fill, stroke (didukung `GraphicsContext`) | [scene-graphics](scene-graphics.md) |
| `Mesh` / `MeshSimple` / `MeshPlane` / `MeshRope` / `PerspectiveMesh` | Geometri kustom, tekstur terdeformasi atau mengikuti path, perspektif 2D | [scene-mesh](scene-mesh.md) |
| `ParticleContainer` + `Particle` | Ribuan sprite ringan | [scene-particle-container](scene-particle-container.md) |
| `DOMContainer` | Elemen HTML yang diposisikan scene graph | [scene-dom-container](scene-dom-container.md) |
| `GifSprite` | Pemutaran GIF beranimasi (`pixi.js/gif`) | [scene-gif](scene-gif.md) |
