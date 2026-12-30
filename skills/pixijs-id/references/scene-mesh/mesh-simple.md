# MeshSimple

`Mesh` yang membangun `MeshGeometry`-nya sendiri dari `vertices` dan meng-upload buffer posisi setiap frame. `SimpleMesh` v7 (argumen posisional) tidak diekspor.

```ts
const triangle = new MeshSimple({
  texture: tex,
  vertices: new Float32Array([0, 0, 100, 0, 50, 100]),
  uvs: new Float32Array([0, 0, 1, 0, 0.5, 1]),
  indices: new Uint32Array([0, 1, 2]),
});

app.ticker.add(() => {
  triangle.vertices[5] = 100 + Math.sin(performance.now() / 500) * 20;
});
```

| Opsi     | Default              | Catatan                                                                                      |
| ---------- | -------------------- | ------------------------------------------------------------------------------------------ |
| `texture`  | —                    | Wajib.                                                                                  |
| `vertices` | `undefined`          | Pasangan `x, y` datar, dikirim ke `MeshGeometry` sebagai `positions`; juga getter `mesh.vertices`. |
| `uvs`      | `undefined`          | UV yang dihilangkan adalah nol, jadi mesh hanya men-sample piksel `(0, 0)`. Jalankan `0..1` melintasi frame tekstur, juga untuk frame spritesheet. |
| `indices`  | `[0, 1, 2, 0, 2, 3]` | Default adalah quad; kirim indeks untuk jumlah vertex atau topologi lain apa pun (mesh 3 vertex tanpa itu membaca vertex keempat yang tidak ada; line strip akan mengikuti `0-1-2-0-2-3`). |
| `topology` | `'triangle-list'`    | Topologi `MeshGeometry` apa pun.                                                               |

`geometry` bukan opsi; `shader`, `state`, dan `roundPixels` berperilaku seperti pada [Mesh](mesh.md).

`autoUpdate` adalah properti runtime (default `true`), bukan opsi constructor: mengubah `vertices` di tempat atau menetapkan array baru mencapai GPU pada render berikutnya. Atur `autoUpdate = false` untuk meng-upload sendiri dengan `mesh.geometry.getBuffer("aPosition").update()`.

Auto-update berjalan sebagai callback `onRender` mesh sendiri. Menetapkan `mesh.onRender = ...` menggantikannya, dan perubahan vertex diam-diam berhenti mencapai GPU. Animasikan dari `app.ticker` sebagai gantinya, atau panggil `mesh.geometry.getBuffer("aPosition").update()` di dalam `onRender` Anda.
