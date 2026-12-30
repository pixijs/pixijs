# MeshPlane

Tekstur yang dipetakan ke grid terbagi untuk distorsi per vertex (gelombang, kain, kabut panas). `SimplePlane(texture, 10, 10)` v7 adalah `new MeshPlane({ texture, verticesX: 10, verticesY: 10 })`.

Opsi: `texture` (wajib; mengatur `width`/`height` awal), `verticesX` dan `verticesY` (masing-masing default `10`). `geometry` bukan opsi (ia membangun `PlaneGeometry`); `shader`, `state`, dan `roundPixels` berperilaku seperti pada [Mesh](mesh.md).

Mesh hanya men-batch dengan 100 vertex atau kurang, jadi default 10×10 adalah ukuran ter-batch terakhir; bidang lebih rapat apa pun memakan draw call-nya sendiri. Kerapatan vertex tidak mengubah cara bidang tak terdeformasi men-sample teksturnya, dan `roundPixels` hanya menempelkan posisi: untuk pixel art buram atur `texture.source.scaleMode = "nearest"`.

## Mendeformasi grid

```ts
const plane = new MeshPlane({ texture: tex, verticesX: 30, verticesY: 30 });
const { buffer } = plane.geometry.getAttribute("aPosition");
const original = new Float32Array(buffer.data);

app.ticker.add(() => {
  const t = performance.now() / 500;
  for (let i = 0; i < buffer.data.length; i += 2) {
    buffer.data[i + 1] = original[i + 1] + Math.sin(t + original[i] * 0.1) * 5;
  }
  buffer.update();
});
```

Buffer tidak mengamati array `data`-nya sendiri: tanpa `buffer.update()` render berikutnya menggambar vertex basi. UV tetap setelah bidang dibangun, jadi memindahkan vertex meregangkan tekstur mengikutinya.

## Ukuran dan autoResize

`autoResize` adalah properti runtime yang diatur constructor ke `true`, bukan opsi constructor. Saat menyala, mengubah tekstur (atau tekstur memancarkan `'update'`) membangun ulang geometri ke dimensi tekstur baru. Untuk ukuran terlepas dari tekstur:

```ts
declare const plane: MeshPlane;
plane.autoResize = false;
const geometry = plane.geometry as PlaneGeometry; // bertipe MeshGeometry
geometry.width = 500;
geometry.height = 300;
geometry.build({});
```

`build()` mempertahankan `verticesX`/`verticesY`/`width`/`height` geometri saat ini dan mengabaikan key yang sama dalam argumennya, jadi `build({ verticesX: 20 })` tidak mengubah apa pun: tetapkan field, lalu panggil `build({})`.
