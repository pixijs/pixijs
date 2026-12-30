# masking

Clipping dengan `container.mask` / `setMask`: tipe mask mana yang dipilih tiap objek, channel mask sprite, mask inverse, dan menghapus mask.

```ts
const photoGroup = new Container();
photoGroup.addChild(new Sprite(await Assets.load("photo.png")));

const mask = new Graphics().circle(100, 100, 80).fill(0xffffff); // warna fill diabaikan; hanya bentuk yang dihitung
photoGroup.mask = mask;
photoGroup.addChild(mask);
```

Taruh mask dalam ruang koordinat objek yang di-mask, biasanya sebagai child `Container` yang di-mask, agar transform-nya melacak subtree. `Sprite`, `Text`, atau leaf lain tidak dapat memuat mask sebagai child (`allowChildren = false`); bungkus dalam `Container` seperti di atas.

## Pemilihan tipe mask

Tipe dipilih dari yang Anda tetapkan:

| Objek mask           | Tipe yang dipakai   | Biaya                                   |
| --------------------- | ----------- | -------------------------------------- |
| Angka (mis. `0xF`)  | ColorMask   | Termurah: bitmask pada channel RGBA     |
| Graphics atau Container | StencilMask | Sedang: draw tambahan ke stencil buffer (mask persegi panjang juga) |
| Sprite                | AlphaMask   | Termahal: satu filter pass          |

Banyak mask sprite bersamaan menurunkan performa secara signifikan; gunakan bentuk `Graphics` bila hasil visual memungkinkan. `ScissorMask` diekspor tetapi tidak terdaftar sebagai efek mask di 8.22; ia tidak dapat dipilih.

## Mask sprite: channel

Mask sprite (alpha) membaca **channel merah** tekstur secara default: merah tinggi terlihat, merah nol tersembunyi. Untuk mask yang bentuknya berada dalam transparansinya (PNG dengan gradien alpha), pilih channel alpha:

```ts
const maskSprite = new Sprite(await Assets.load("alpha-gradient.png"));
photoGroup.setMask({ mask: maskSprite, channel: "alpha" }); // 'red' (default) | 'alpha'
photoGroup.addChild(maskSprite);
```

## Mask inverse

`setMask({ mask, inverse: true })` menampilkan semua di luar bentuk mask:

```ts
const holeMask = new Graphics().circle(100, 100, 80).fill(0xffffff);
const container = new Container();
container.setMask({ mask: holeMask, inverse: true });
container.addChild(holeMask);
```

Mask alpha (sprite) maupun stencil mendukung inverse di WebGL dan WebGPU. Renderer Canvas hanya mendukung mask `Graphics`, tanpa inverse; mask `Sprite` dan `Container` lain dilewati dengan peringatan.

## Menghapus mask

```ts
container.mask = null;
mask.destroy();

// Mask sprite: bersihkan mask sebelum menghancurkan teksturnya
photoGroup.mask = null;
maskSprite.destroy({ texture: true, textureSource: true });
```

Bersihkan dengan `container.mask = null`; `setMask({ mask: null })` tidak bekerja karena pemeriksaan falsy internal. Hapus referensi mask sebelum menghancurkan mask, objek yang di-mask, atau (untuk mask sprite) tekstur mask. Mask sprite yang teksturnya dihancurkan saat masih ditetapkan me-render sebagai kosong dan, dalam build debug, mencatat `[MaskFilter] The mask texture was destroyed while the mask is still in use. Remove the mask before destroying its texture.`
