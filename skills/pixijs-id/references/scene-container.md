# scene-container

`Container`: child, transform, menyembunyikan, `zIndex`, bounds dan konversi koordinat, sizing, event container, dan opsi `destroy`.

Hanya `Container` yang memuat child; `Sprite`, `Graphics`, `Text`, dan `Mesh` adalah leaf (lihat [scene-core-concepts](scene-core-concepts.md#container-vs-leaf)). Opsi constructor, termasuk `isRenderGroup` dan `boundsArea`, dan yang berperilaku buruk sebagai opsi (`cacheAsTexture`, `width` sebelum `children`): [constructor-options](scene-core-concepts/constructor-options.md). `cullable` / `cullArea`: [performance](performance.md#culling). Nama v7: `cacheAsBitmap = true` adalah method `cacheAsTexture(true)` ([performance](performance.md#cacheastexture-untuk-performa)); `name` / `getChildByName` adalah alias deprecated `label` / `getChildByLabel`.

## Menambah dan menghapus child

- `addChild(a, b, c)` menerima child berapa pun dan mengembalikan yang pertama. Child me-render menurut urutan array: indeks 0 digambar lebih dulu (di belakang).
- `removeChildren(beginIndex?, endIndex?)` menghapus `[beginIndex, endIndex)` dan mengembalikan array terhapus. Di 8.22 ia hanya benar dengan `beginIndex = 0`: dengan awal non-nol ia men-splice `endIndex` item alih-alih `endIndex - beginIndex`, membuang child tambahan dari array tanpa event sementara `parent`-nya masih menunjuk ke sini. Untuk rentang tengah, loop `removeChildAt(beginIndex)` sebanyak (endIndex - beginIndex) kali.
- `addChildAt` dengan child yang sudah milik container yang sama diam-diam memindahkannya ke indeks baru. Tidak ada event `added` / `childAdded` / `removed` / `childRemoved` yang terpicu, karena hubungan parent-child tidak berubah.
- `reparentChild` / `reparentChildAt` memindahkan child sambil mempertahankan world transform-nya, tetapi keduanya membaca `worldTransform`, yang hanya diperbarui render; bila salah satu container dibuat atau dipindahkan sejak render terakhir, child melompat. Lalu hitung sendiri (hanya posisi; rotasi/skala tidak terbawa):

  ```ts
  const g = child.getGlobalPosition();
  newParent.addChild(child);
  newParent.toLocal(g, undefined, child.position);
  ```

- `replaceChild(old, next)` menukar child di tempat, menyalin local transform child lama. `child.removeFromParent()` melepas child tanpa referensi parent.
- `getChildByLabel(label, deep?)` mengembalikan kecocokan pertama menurut string atau `RegExp` (`true` mencari rekursif); ia bertipe `Container | null`, jadi di bawah TS ketat periksa null dan cast sebelum memakai member leaf. `getChildAt<Sprite>(i)` menerima argumen tipe sebagai gantinya. `getChildrenByLabel(label, deep?, out?)` mengembalikan semua kecocokan.

## Properti transform

```ts
obj.position.set(100, 200);
obj.scale = 2; // mengatur kedua sumbu
obj.angle = 45; // derajat; rotation adalah radian, dan keduanya tetap sinkron
obj.origin.set(50, 50);
```

- `position`, `scale`, `pivot`, `origin`, `skew` adalah `ObservablePoint`; salin ke dalamnya dengan `set` / `copyFrom` (lihat [math](math.md#point-dan-observablepoint)).
- `pivot` mengatur titik dalam ruang lokal yang memetakan ke `position` dalam ruang parent; rotasi dan skala terjadi di sekitarnya, dan mengubahnya menggeser gambar.
- `origin` (v8.11+) memutar dan menskalakan di sekitar titik lokal tanpa geseran itu: objek tetap di tempat `position` menaruhnya. Atur salah satu `pivot` atau `origin` pada container, tidak pernah keduanya; keduanya berpadu.
- `alpha` dan `tint` berkalian turun melalui child. `blendMode`: [blend-modes](blend-modes.md). Ketiga matriks dan alpha kumulatif: [transforms](scene-core-concepts/transforms.md).

## Menyembunyikan

Yang dipertahankan tiap cara menyembunyikan (transform tetap diperbarui dalam setiap kasus):

| Pengaturan             | Digambar | Dihitung dalam `getBounds()` | Di-hit-test / event pointer | Elemen aksesibilitas |
| ------------------- | ----- | ------------------------ | --------------------------- | --------------------- |
| `visible = false`   | tidak    | tidak                       | tidak                          | tidak                    |
| `renderable = false`| tidak    | ya                      | tidak                          | ya                   |
| `alpha = 0`         | tidak    | ya                      | ya                         | ya                   |

Untuk target klik tak terlihat gunakan `alpha = 0`, atau `hitArea` pada container interaktif; `renderable = false` diam-diam menghentikan event pointer.

## zIndex dan sortableChildren

```ts
ground.zIndex = 0;
player.zIndex = 10; // dunia mengurut ulang sebelum render berikutnya; tanpa sortableChildren
world.addChild(ground, player);
```

Menetapkan `zIndex` non-nol ke child (atau menambahkan child yang sudah memilikinya) mengatur `sortableChildren = true` dan menandai parent untuk urut ulang sebelum render berikutnya; Anda tidak perlu mengatur `sortableChildren` sendiri. Flag hanya penting bila Anda ingin pengurutan menyala sebelum child mana pun punya `zIndex`. Nilai `zIndex` yang sama mempertahankan urutan penyisipannya. Pengurutan terjadi selama render berikutnya: sampai saat itu `children` (dan `getChildIndex`) masih menampilkan urutan lama, jadi panggil `sortChildren()` dulu bila Anda membaca urutan segera setelah mengubah `zIndex`. `sortChildren()` tidak berpengaruh kecuali `zIndex` berubah sejak pengurutan terakhir; untuk mengurut ulang tanpa `zIndex`, gunakan `setChildIndex`, `addChildAt`, atau `swapChildren`.

`zIndex` hanya mengurutkan sibling. Sprite dengan `zIndex = 1000` di dalam container A tetap menggambar di bawah setiap child container B yang datang setelah A. Untuk satu urutan kedalaman melintasi parent berbeda (mis. y-sorting unit dari beberapa grup), attach ke `RenderLayer` yang dibuat dengan `sortableChildren: true` dan atur `obj.zIndex = obj.y` setiap frame; lihat [layers](scene-core-concepts/layers.md).

## Bounds dan konversi koordinat

```ts
container.getBounds().rectangle.contains(x, y);
const global = container.toGlobal(new Point(10, 20));
const fromOther = container.toLocal({ x: 0, y: 0 }, otherSprite);
```

`getBounds()` mengembalikan objek `Bounds`, bukan `Rectangle`: `x`, `y`, `width`, `height` bekerja, tetapi `contains` dan API yang butuh `Rectangle` menerima `.rectangle` (`getBounds().contains` melempar "is not a function"). Signature-nya adalah `getBounds(skipUpdate?: boolean, bounds?: Bounds)`; kirim `Bounds` sebagai argumen kedua untuk menghindari alokasi. `getLocalBounds()` mengukur dalam ruang container sendiri.

`toGlobal(point)` mengonversi ruang lokal container ini ke ruang root scene. `toLocal(point, from?)` mengonversi dari ruang lokal container lain (atau ruang global bila `from` dihilangkan). `getGlobalPosition()` adalah `parent.toGlobal(position)`: lokasi global titik pivot, yang berbeda dari `toGlobal({ x: 0, y: 0 })` bila `pivot` atau `origin` diatur. Ketiganya menerima titik output dan menghitung nilai segar walau sebelum render pertama. `worldTransform` (dan apa pun yang dikirim `skipUpdate = true`, `reparentChild`, hit testing) hanya mencerminkan render terakhir: sebelum render pertama ia identitas, dan setelah gerakan ia tertinggal sampai frame berikutnya.

## Ukuran

`setSize(w, h)` menyesuaikan `scale` agar bounds container saat ini cocok dengan ukuran piksel yang diminta, dalam satu operasi; `getSize()` membacanya kembali. Ia perhitungan skala sekali, bukan ukuran tersimpan: pada container kosong (atau yang kontennya ditambahkan kemudian, termasuk `width`/`height` yang dikirim dalam opsi constructor di samping `children`) skala tetap 1 dan konten tampil pada ukuran alami. Tambahkan konten dulu, lalu panggil `setSize` (lagi setelah konten berubah). Mengatur `.width` dan `.height` individual bekerja dengan cara yang sama, tetapi setiap penugasan mengukur ulang; utamakan `setSize` saat mengubah kedua sumbu.

## Event container

Ini tidak butuh `eventMode`; ini bukan event pointer.

| Event            | Terpicu pada                              | Argumen                   |
| ---------------- | ------------------------------------- | --------------------------- |
| `childAdded`     | parent yang menerima child        | `(child, container, index)` |
| `childRemoved`   | parent yang kehilangan child           | `(child, container, index)` |
| `added`          | child yang di-attach           | `(parent)`                  |
| `removed`        | child yang dilepas           | `(parent)`                  |
| `destroyed`      | container yang dihancurkan               | `(container)`               |
| `visibleChanged` | container yang `visible`-nya berbalik | `(visible)`                 |

`destroyed` terpicu setelah cleanup internal tetapi sebelum listener dihapus, jadi saat handler Anda berjalan `position`, `scale`, `pivot`, `origin`, `skew`, dan `parent` sudah di-null-kan, dan `children` sudah dikosongkan (panjang 0, tetapi referensi array sendiri tidak di-null-kan). Tangkap data apa pun yang Anda butuhkan dari container _sebelum_ memanggil `destroy()`, bukan di dalam handler. Dengan `{ children: true }` `destroyed` parent terpicu sebelum child mana pun dihancurkan (`destroyed` tiap child menyusul), dan pada Sprite `texture` masih diatur di dalam handler; opsi tekstur berjalan sesudahnya.

## Update per frame

`container.onRender = (renderer) => { ... }` berjalan sekali per render saat container terpasang ke scene yang di-render, walau `visible = false`, `renderable = false`, atau ter-cull; ia berhenti saat container meninggalkan scene yang di-render dan lanjut saat ditambahkan lagi. Atur ke `null` untuk berhenti. Dalam subclass, tetapkan dalam constructor. Ia menggantikan override `updateTransform` v7; aturan dan jebakan penamaan: [ticker](ticker.md#hook-onrender-per-objek).

## Destroy

```ts
container.destroy(); // node ini saja; child menjadi yatim, tidak dihancurkan

container.destroy({ children: true }); // seluruh subtree; tekstur bersama bertahan

container.destroy({
  children: true,
  texture: true, // hanya bila tidak ada objek lain yang memakai tekstur ini
  textureSource: true,
});
```

Secara default `destroy()` melepas container ini dari parent-nya dan menghapus (tetapi tidak menghancurkan) child-nya: mereka menjadi tanpa parent dan tetap hidup bila Anda masih merujuknya. `{ children: true }` secara rekursif menghancurkan setiap turunan, bersama `GraphicsContext` yang dibangun tiap Graphics untuk dirinya, dan mempertahankan tekstur, style teks, dan konteks yang Anda kirim atau pakai bersama dengan `clone()`; ia pemanggilan aman untuk membunuh subtree. Tambahkan `texture: true` / `textureSource: true` hanya untuk tekstur yang tidak dipakai yang lain (hasil `generateTexture`, canvas yang Anda buat); ini termasuk tekstur, `FillGradient`, atau `FillPattern` dalam fill atau stroke Graphics saat ini. Tambahkan `context: true` untuk juga menghancurkan konteks yang Anda kirim atau pakai bersama dengan `clone()`, hanya bila tidak ada di luar subtree yang memakainya; `context: false` mempertahankan setiap konteks. Cache `cacheAsTexture` dibebaskan `destroy()` secara otomatis. Jangan menghancurkan objek dari dalam `onRender` atau callback saat render lain; tunda dengan `app.ticker.addOnce(() => obj.destroy())`.

`destroy(true)` bukan bentuk singkat `{ children: true }`: boolean mengatur setiap opsi, dan ia diteruskan ke setiap turunan, jadi ia sama dengan `{ children: true, texture: true, textureSource: true, context: true, style: true }`. Setiap Sprite dalam subtree (termasuk `AnimatedSprite`, `TilingSprite`, `NineSliceSprite`) menghancurkan teksturnya dan sumber tekstur (seluruh atlas spritesheet, atau tekstur dari `Assets.load`), setiap Graphics `GraphicsContext`-nya (walau dipakai bersama lewat `new Graphics(context)`), setiap Text `TextStyle`-nya. Pemanggilan `destroy` tidak memunculkan apa pun; lalu setiap render melempar `Cannot read properties of null` sementara objek lain masih memakai tekstur atau konteks yang dihancurkan, `Spritesheet` yang dimuat tetap ter-cache dengan atlas mati, dan teks yang berbagi style yang dihancurkan menggambar salah. Untuk tekstur yang dimuat lewat `Assets`, hancurkan node dengan `{ children: true }` dan bebaskan file dengan `Assets.unload(url)` setelah tidak ada yang menggambar darinya.
