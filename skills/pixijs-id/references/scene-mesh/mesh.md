# Mesh

`Mesh` dasar: opsi constructor, memperbarui buffer vertex, menggambar sebagian index buffer, shader kustom. Aturan geometri, UV, indeks, dan batching ada di [scene-mesh](../scene-mesh.md).

## Opsi constructor

`new Mesh({ geometry, shader?, state?, texture?, roundPixels? })`

| Opsi        | Default         | Catatan                                                                                 |
| ------------- | --------------- | ------------------------------------------------------------------------------------- |
| `geometry`    | —               | Wajib. Dapat dipakai bersama melintasi mesh.                                                    |
| `shader`      | `null`          | Bila diatur, mesh melewati batching dan shader menentukan yang di-sample.              |
| `state`       | `State.for2d()` | Blend, depth, culling. Flag depth atau culling menonaktifkan batching.                       |
| `texture`     | `Texture.WHITE` | Di-sample shader default. Diabaikan bila `shader` kustom menyediakan teksturnya sendiri. |
| `roundPixels` | `false`         |                                                                                       |

Constructor menetapkan `texture` dari `shader.texture` bila shader kustom dikirim tanpa opsi `texture` eksplisit. Menetapkan `null`/`undefined` ke `mesh.texture` saat runtime memaksanya ke `Texture.EMPTY`.

## Memperbarui vertex saat runtime

```ts
declare const mesh: Mesh<MeshGeometry>;
mesh.geometry.positions[1] = Math.sin(performance.now() / 500) * 20;
mesh.geometry.getBuffer("aPosition").update();
```

Getter `positions`, `uvs`, dan `indices` mengembalikan `Float32Array` / `Uint32Array` di bawahnya langsung: data yang sama dengan `getBuffer('aPosition').data` / `getBuffer('aUV').data` / `getIndex().data`. Ubah di tempat, atau tetapkan seluruh array baru lewat setter (setter melakukan `buffer.data = value` tanpa pemeriksaan panjang; invarian nyata adalah `uvs.length >= positions.length` agar setiap vertex punya UV).

Panggil `update()` pada buffer setelah mengubah array `data`-nya untuk mendorong perubahan ke GPU. Nama atribut adalah `aPosition` dan `aUV` (`aVertexPosition`/`aTextureCoord` v7 melempar error di `getBuffer`); shader kustom harus mendeklarasikan nama yang sama. `MeshSimple` meng-upload otomatis.

## Menggambar sebagian index buffer

```ts
declare const pool: MeshGeometry; // indeks untuk jumlah quad terbesar
declare const activeQuads: number;

pool.batchMode = "no-batch"; // mesh ter-batch mengabaikan indexCount
pool.indexCount = activeQuads * 6; // 0 (default) menggambar setiap index
```

`geometry.indexCount` hanya menggambar `n` indeks pertama; ia dibaca saat draw, jadi mengubahnya tidak meng-upload apa pun. Hanya draw langsung (tak ter-batch) yang menghormatinya: mesh ter-batch selalu menggambar setiap indeks dalam `geometry.indices`. Dengan shader default dan 100 vertex atau kurang mesh men-batch, jadi atur juga `batchMode = 'no-batch'` (shader kustom, atau state depth/culling, sudah menonaktifkan batching). `MeshGeometry` tidak punya opsi constructor `indexCount`; tetapkan propertinya.

## Shader kustom

```ts
declare const geometry: MeshGeometry;
const shader = Shader.from({
  gl: { vertex: vertSrc, fragment: fragSrc },
  resources: { uTexture: tex.source, uSampler: tex.source.style },
});
const mesh = new Mesh({ geometry, shader });
```

Dengan shader, `texture` opsional dan batching dilewati. Penulisan shader: [custom-rendering](../custom-rendering.md).
