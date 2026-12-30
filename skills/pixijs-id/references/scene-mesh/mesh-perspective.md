# PerspectiveMesh

Bidang bertekstur terdistorsi ke empat titik sudut (kartu miring, lantai palsu). Ia memproyeksikan grid vertex terbagi; UV tetap grid teratur dan berinterpolasi linear per segitiga, jadi kerapatan mengatur kualitas. Tidak ada sumbu Z, depth buffer, atau kamera; untuk 3D sungguhan gunakan `@pixi/3d` dan skill `pixijs-3d`-nya.

```ts
const card = new PerspectiveMesh({
  texture: tex,
  verticesX: 20,
  verticesY: 20,
  x0: 0, y0: 0, // kiri-atas tekstur
  x1: 300, y1: 30, // kanan-atas
  x2: 280, y2: 300, // kanan-bawah
  x3: 20, y3: 280, // kiri-bawah
});

app.ticker.add(() => {
  const wave = Math.sin(performance.now() / 1000) * 30;
  card.setCorners(0, wave, 200, -wave, 200, 200, 0, 200);
});
```

Sudut berjalan searah jarum jam dari kiri-atas: sudut `0` menerima kiri-atas tekstur, `1` kanan-atas, `2` kanan-bawah, `3` kiri-bawah, apa pun posisi layarnya. Untuk lantai, taruh sudut 0 dan 1 (tepi atas tekstur) lebih tinggi dan lebih berdekatan. Jaga quad cembung; quad bow-tie atau tak cembung menghasilkan artefak. `setCorners(x0, y0, x1, y1, x2, y2, x3, y3)` memperbarui geometri di tempat.

Opsi: tipe opsi adalah `PerspectivePlaneOptions` (bukan `PerspectiveMeshOptions`), memperluas `MeshPlaneOptions`. Default: `texture` `Texture.WHITE`, `verticesX`/`verticesY` `10`, sudut membentuk persegi 100x100 (`x1`, `x2`, `y2`, `y3` = `100`, sisanya `0`); `PerspectiveMesh.defaultOptions` meng-override-nya secara global. `geometry` bukan opsi (ia membangun `PerspectivePlaneGeometry`); `shader`, `state`, dan `roundPixels` berperilaku seperti pada [Mesh](mesh.md).

Kerapatan: grid 2×2 adalah dua segitiga dan tidak menampilkan koreksi perspektif, 5×5 menampilkan peregangan segitiga jelas, 20×20 adalah default baik; gunakan lebih dari 10×10 untuk kemiringan terlihat apa pun.

Menetapkan `texture` baru membangun ulang geometri ke dimensi baru dan mempertahankan sudut.
