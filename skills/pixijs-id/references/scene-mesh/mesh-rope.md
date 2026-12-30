# MeshRope

Tekstur yang diregangkan atau ter-tile sepanjang polyline titik (tali, jejak, tentakel). `SimpleRope(texture, points)` v7 adalah `new MeshRope({ texture, points })`.

```ts
const points: Point[] = [];
for (let i = 0; i < 20; i++) points.push(new Point(i * 50, 0));

const rope = new MeshRope({ texture: tex, points, textureScale: 0 });

app.ticker.add(() => {
  const t = performance.now() / 500;
  points.forEach((p, i) => (p.y = Math.sin(i * 0.5 + t) * 30));
});
```

Sumbu x tekstur berjalan sepanjang path dan sumbu y-nya adalah ketebalan. Tali hanya menekuk pada titik, jadi kurva terlihat butuh banyak titik berjarak dekat (biasanya 15–30); dua titik menggambar segmen lurus. Dengan `autoUpdate` menyala (default), memindahkan titik memperbarui geometri pada render berikutnya.

Dua jebakan diam-diam:

- **Jaga jumlah titik tetap.** Dengan `textureScale: 0` buffer diukur sekali dari array awal; titik yang didorong kemudian tidak pernah digambar. Pra-alokasikan panjang penuh (jejak N titik yang digeser setiap frame), atau buat tali baru bila jumlah berubah. `textureScale > 0` membangun ulang pada setiap update dan memang mengikuti panjang.
- **Ketebalan adalah `texture.height`, bukan `width`.** Hook render tali mereset lebar geometri ke `texture.height` setiap frame, jadi opsi `width` hanya bertahan sampai render pertama. Gunakan tekstur yang tingginya adalah ketebalan yang Anda inginkan, atau ganti hook:

```ts
declare const points: Point[];
const thick = new MeshRope({ texture: tex, points, width: 60 });
thick.onRender = () => (thick.geometry as RopeGeometry).update();
```

## Opsi

| Opsi         | Default          | Catatan                                                                                                                       |
| -------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `texture`      | —                | Wajib.                                                                                                                   |
| `points`       | —                | Wajib. `PointData[]`, path berurutan.                                                                                  |
| `textureScale` | `0`              | `0` meregangkan tekstur melintasi panjang penuh. `> 0` mengulanginya pada rasio aspeknya, menskalakan ketebalan ke `texture.height * textureScale`, dan mengatur `addressMode` sumber bersama ke `'repeat'`. Nilai `< 1` dengan sumber lebih besar mengurangi artefak alpha. |
| `width`        | `texture.height` | Ditimpa dengan `texture.height` pada render pertama (lihat di atas).                                                          |

`geometry` bukan opsi (ia membangun `RopeGeometry`); `shader`, `state`, dan `roundPixels` berperilaku seperti pada [Mesh](mesh.md). `MeshRope.defaultOptions` meng-override default `textureScale` secara global.

`autoUpdate` adalah properti runtime (default `true`), bukan opsi constructor. Atur `rope.autoUpdate = false` dan panggil `(rope.geometry as RopeGeometry).update()` saat Anda memilih. Auto-update adalah `onRender` tali sendiri; menetapkan `rope.onRender = ...` menggantikannya, jadi panggil `(rope.geometry as RopeGeometry).update()` sendiri di dalam callback Anda.

Dengan `textureScale > 0` pada konteks WebGL1 (`preferWebGLVersion: 1`, atau device tanpa WebGL2), PixiJS memaksa tekstur non-pangkat-dua clamp, jadi tile mengoles menjadi piksel tepi teregang. WebGL2 dan WebGPU mengulang ukuran berapa pun; gunakan dimensi pangkat dua (128, 256, 512, ...) bila WebGL1 harus didukung.
