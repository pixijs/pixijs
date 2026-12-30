# scene-mesh

`Mesh` dan `MeshGeometry`, plus varian `MeshSimple`, `MeshPlane`, `MeshRope`, dan `PerspectiveMesh`: aturan geometri, UV, batching, dan hit testing.

```ts
const texture = await Assets.load("pattern.png");

const geometry = new MeshGeometry({
  positions: new Float32Array([0, 0, 100, 0, 100, 100, 0, 100]),
  uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  topology: "triangle-list",
});
const mesh = new Mesh({ geometry, texture });
```

Setiap class mesh menerima satu objek opsi. `Mesh` dasar membutuhkan `geometry`; subclass membangun geometrinya sendiri dan membutuhkan `texture`. v7 → v8: `SimpleMesh` → `MeshSimple`, `SimplePlane` → `MeshPlane`, `SimpleRope` → `MeshRope` (nama lama tidak diekspor); `new MeshGeometry(vertices, uvs, indices)` → `new MeshGeometry({ positions, uvs, indices })` (propertinya adalah `positions`; `vertices` hanya nama `MeshSimple`); `new Mesh(geometry, shader)` deprecated untuk `new Mesh({ geometry, shader })`, dan argumen `drawMode`-nya hilang: atur `geometry.topology`.

## Varian

| Varian           | Gunakan bila                                                         | Referensi                                       |
| ----------------- | ---------------------------------------------------------------- | ----------------------------------------------- |
| `Mesh`            | Geometri kustom atau shader kustom; draw parsial terindeks        | [mesh.md](scene-mesh/mesh.md)                   |
| `MeshSimple`      | Bentuk bertekstur cepat dengan animasi vertex per frame             | [mesh-simple.md](scene-mesh/mesh-simple.md)     |
| `MeshPlane`       | Persegi panjang bertekstur terbagi untuk distorsi (gelombang, kain)      | [mesh-plane.md](scene-mesh/mesh-plane.md)       |
| `MeshRope`        | Tekstur mengikuti polyline (tali, jejak); ketebalan adalah `texture.height` | [mesh-rope.md](scene-mesh/mesh-rope.md)         |
| `PerspectiveMesh` | Bidang 2D terdistorsi ke empat sudut (kartu miring, lantai); bukan 3D, tanpa depth buffer | [mesh-perspective.md](scene-mesh/mesh-perspective.md) |

Quad bertekstur polos adalah `Sprite` ([scene-sprite](scene-sprite.md)), bukan mesh. Geometri 3D dengan kedalaman, kamera, dan cahaya adalah `@pixi/3d` (skill `pixijs-3d`). Penulisan shader ada di [custom-rendering](custom-rendering.md).

## MeshGeometry memiliki data vertex

`MeshGeometry` memuat `positions`, `uvs`, `indices`, dan `topology` (`'triangle-list'` default, `'triangle-strip'`, `'line-list'`, `'line-strip'`, `'point-list'`; topologi adalah properti geometri, bukan mesh). Satu geometri dapat dipakai bersama melintasi mesh. Ia tidak di-reference-count dan `mesh.destroy()` tidak menghancurkannya; panggil `geometry.destroy()` setelah mesh terakhir yang memakainya hilang.

`new MeshGeometry({ shrinkBuffersToFit: true })` mengalokasi ulang buffer GPU bila Anda kemudian menetapkan array `positions`/`uvs`/`indices` lebih kecil. Default `false` mempertahankan alokasi lebih besar dan memakainya lagi, yang lebih murah bila ukuran sering berubah.

## Indeks tidak pernah opsional dalam praktik

`indices` yang dihilangkan default ke daftar quad `[0, 1, 2, 0, 2, 3]`; tidak ada mode tanpa indeks "gambar menurut urutan vertex". Kirim `indices` untuk apa pun selain quad 4 vertex yang digambar sebagai `'triangle-list'`, apa pun topologinya: untuk strip melintasi `n` vertex kirim `[0, 1, ..., n - 1]`. Tanpa itu segitiga membaca vertex yang tidak ada dan strip hanya menggambar quad pertamanya.

## UV relatif terhadap frame tekstur

UV mesh `0..1` membentang frame tekstur, bukan gambar sumbernya: renderer mengalikannya dengan `texture.textureMatrix`. Untuk sub-tekstur atlas gunakan UV `0..1` (atau pecahan frame). Memberi UV ruang atlas (seperti nilai `subTexture.uvs`, atau `frame.x / source.width`) ke sub-tekstur memetakan frame dua kali dan men-sample region salah. Untuk mengalamati seluruh atlas dalam koordinat atlas, gunakan tekstur sumber penuh (`new Texture({ source: sub.source })`) sebagai gantinya.

UV di atas `1` hanya ter-tile setelah `texture.source.addressMode = "repeat"`; default `'clamp-to-edge'` mengoles piksel tepi sebagai gantinya. Pengaturan mengubah setiap pemakai sumber itu, dan repeat membungkus seluruh sumber, jadi tile gambar mandiri, bukan frame atlas. `uvs` yang dihilangkan semuanya nol, jadi mesh men-sample satu texel.

## Batching

Mesh hanya men-batch bila geometrinya adalah `MeshGeometry` atau subclass (`Geometry` polos tidak pernah men-batch), ia tidak punya shader kustom dan tidak punya state depth atau culling, dan `geometry.batchMode` mengizinkannya: `'auto'` (default) men-batch pada 100 vertex atau kurang, `'batch'` selalu, `'no-batch'` tidak pernah.

`geometry.indexCount = n` hanya menggambar `n` indeks pertama, tetapi hanya di jalur tak ter-batch: mesh ter-batch menggambar setiap indeks. Atur `geometry.batchMode = "no-batch"` dengannya bila mesh memakai shader default (lihat [mesh](scene-mesh/mesh.md#menggambar-sebagian-index-buffer)).

## Hit testing dan state

`Mesh.containsPoint(point)` (dan jadi event pointer) menguji segitiga dalam index buffer. Ia bekerja untuk `'triangle-list'` terhubung (quad, `MeshPlane`, `MeshRope`). Pada `'triangle-strip'` ia hanya menguji setiap segitiga ketiga, jadi kebanyakan strip mengabaikan pointer; pada daftar yang memuat potongan terpisah ia juga menguji segitiga yang menjembatani dua tetangga, jadi celah antar-potongan mendaftarkan hit. Beri mesh itu `hitArea` (`Polygon` outline) atau bangun strip sebagai daftar segitiga.

`new Mesh({ geometry, state })` menerima `State` untuk blend, depth, dan culling (default `State.for2d()`); flag depth atau culling menonaktifkan batching.
