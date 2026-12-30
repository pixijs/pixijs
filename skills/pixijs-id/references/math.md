# math

`Point` / `ObservablePoint`, `Matrix` (urutan operasi, `decompose`, `setFromMatrix`), bentuk dan uji hit-nya, helper `Rectangle`, dan method vektor `pixi.js/math-extras`.

Memetakan pointer atau titik antar-ruang: `container.toLocal(e.global)` / `toGlobal(p)` tetap benar di bawah rotasi, skala, dan pivot serta sebelum render pertama; lihat [scene-container](scene-container.md#bounds-dan-konversi-koordinat). Memakai bentuk sebagai `hitArea`: [events](events.md#hit-testing).

## Point dan ObservablePoint

`position`, `scale`, `pivot`, `origin`, dan `skew` adalah `ObservablePoint`: mengubah `.x` / `.y` menandai transform kotor. Tulis ke dalamnya dengan `set(x, y)` (`set(v)` mengatur keduanya), `copyFrom(p)` (`PointData` apa pun), atau menetapkan titik ke properti (`container.position = p` menyalin). Tidak ada method `copy()` pada `Point` atau `ObservablePoint` (`position.copy(p)` melempar error); gunakan `copyFrom(p)`. Member lain: `clone()`, `equals(p)`, `copyTo(p)`.

`Point.shared`, `Matrix.shared`, dan `Matrix.IDENTITY` direset ke nol/identitas setiap kali diakses, dan setiap pemanggil mendapat objek yang sama. Gunakan hanya dalam satu ekspresi (`m.equals(Matrix.IDENTITY)`); tidak pernah menyimpan referensi, karena `Point.shared` yang disimpan membaca `0` pada akses berikutnya.

Tipe: `PointData` adalah `{ x, y }` minimal yang diterima kebanyakan API; `PointLike` menambahkan `set()`, `copyFrom()`, `copyTo()`, `equals()` dan diimplementasikan kedua class titik; `Size` adalah `{ width, height }`. Konstanta `DEG_TO_RAD`, `RAD_TO_DEG`, dan `PI_2` (`Math.PI * 2`) diekspor dari `pixi.js`.

## Matrix

`Matrix` adalah afin 2D `| a c tx | b d ty | 0 0 1 |`. `apply(p)` memetakan lokal → ruang parent, `applyInverse(p)` kebalikannya; `invert()`, `clone()`, `equals()`.

**Urutan pemanggilan.** `translate`, `rotate`, dan `scale` masing-masing berlaku setelah yang sudah dilakukan matriks, jadi titik ditransformasi menurut urutan pemanggilan, dan `rotate`/`scale` juga memutar/menskalakan translasi apa pun yang sudah ada dalam matriks. `new Matrix().translate(100, 50).rotate(r).scale(2, 2)` memindahkan titik lebih dulu, lalu memutar dan menskalakan offset itu juga; ia tidak cocok dengan Container di (100, 50). Untuk TRS gaya Container tulis `scale().rotate().translate()` atau `setTransform(x, y, pivotX, pivotY, scaleX, scaleY, rotation, skewX, skewY)`. Rotasi positif searah jarum jam di layar (y menunjuk ke bawah).

```ts
const m = new Matrix().scale(2, 2).rotate(Math.PI / 4).translate(100, 50); // sama seperti Container

const a = new Matrix().translate(50, 0);
const b = new Matrix().rotate(Math.PI / 2);
a.clone().append(b); // titik mendapat b dulu, lalu a: (10, 0) -> (50, 10)
a.clone().prepend(b); // titik mendapat a dulu, lalu b: (10, 0) -> (0, 60)
```

Transformasi terhadap titik P: `.translate(-P.x, -P.y).scale(s, s).translate(P.x, P.y)` (sama dengan `rotate`). Rangkai beberapa langkah seperti itu dalam urutan seharusnya terjadi, lalu taruh hasilnya pada display object dengan `container.setFromMatrix(m)` (ia terdekomposisi menjadi `position`/`scale`/`rotation`/`skew` dan mempertahankan `pivot` saat ini).

`m.decompose(t)` menulis ke `{ position, scale, pivot, skew, rotation }` (`Point` plus angka). Matriks tercermin (satu sumbu terbalik, sumbu tetap tegak lurus) terdekomposisi menjadi rotasi + `scale.x` negatif dengan skew nol. `scale.y` tidak pernah negatif: flip sumbu y kembali sebagai `scale.x = -1` plus setengah putaran. Dengan cara mana pun bagian-bagiannya membangun ulang matriks.

```ts
const transform = { position: new Point(), scale: new Point(), pivot: new Point(), skew: new Point(), rotation: 0 };
new Matrix().rotate(Math.PI / 6).scale(-1, 1).decompose(transform);
transform.scale.x; // -1
transform.skew.x; // 0
```

## Bentuk dan hit testing

`Rectangle`, `Circle`, `Ellipse`, `Polygon`, `RoundedRectangle`, dan `Triangle` semuanya punya `contains(x, y)`, `getBounds(out?)` (mengembalikan `Rectangle`), dan `strokeContains(x, y, width, alignment?)`, dan masing-masing mengekspos `type` (`'rectangle' | 'circle' | 'ellipse' | 'polygon' | 'roundedRectangle' | 'triangle'`, union `SHAPE_PRIMITIVE`) untuk pencabangan tanpa `instanceof`.

`strokeContains` mengikuti stroke tergambar: `alignment` 1 = dalam, 0.5 = tengah (default), 0 = luar, terlepas dari urutan winding poligon. `Triangle` mengabaikan `alignment` dan selalu menguji stroke tengah. Stroke yang menjangkau melewati pusat bentuk menutupi seluruh interior; tidak ada lubang.

```ts
rect.strokeContains(0, 50, 4); // pada stroke tengah 4px?
new Ellipse(0, 0, 10, 10).strokeContains(0, 0, 40, 1); // true: stroke dalam lebih lebar daripada radius
const outer = new Polygon([0, 0, 100, 0, 100, 100, 0, 100]);
outer.strokeContains(-5, 50, 20); // true (stroke tengah memanjang 10px ke luar)
outer.strokeContains(-5, 50, 20, 1); // false (stroke dalam tetap di dalam)
outer.strokeContains(5, 50, 20, 0); // false (stroke luar tetap di luar)
```

### Rectangle

- `left`/`right`/`top`/`bottom`, `isEmpty()`. `Rectangle.EMPTY` mengembalikan rect kosong baru pada setiap akses.
- Native (tanpa math-extras): `containsRect(other)` true bila `other` sepenuhnya di dalam, tepi rata atau rect identik termasuk; `intersects(other)` mengembalikan `boolean`, dan `intersects(other, matrix)` menguji tumpang tindih setelah mentransformasi `other`. Jangan kelirukan dengan `intersection(other)` math-extras, yang mengembalikan `Rectangle` tumpang tindih.
- Helper pengubah yang mengembalikan `this`: `pad(5)` menumbuhkan semua sisi (`(10, 10, 100, 50)` → `(5, 5, 110, 60)`), `pad(10, 4)` horizontal/vertikal; `scale(2)` mengalikan x, y, width, dan height; `fit(viewport)` mengecilkan ini agar berada di dalam rect lain (`(150, 150, 200, 200).fit((0, 0, 200, 200))` → `(150, 150, 50, 50)`); `enlarge(other)` menumbuhkan ini untuk mencakup rect lain; `ceil(resolution?)` menempel keluar ke grid piksel (1 = piksel utuh, 2 = setengah piksel); `copyFromBounds(container.getBounds())` menyalin `Bounds` menjadi `Rectangle`.

### Polygon

```ts
new Polygon([0, 0, 100, 0, 50, 100]); // angka datar
new Polygon([new Point(0, 0), new Point(100, 0), new Point(50, 100)]); // PointData[]
new Polygon(0, 0, 100, 0, 50, 100); // angka tersebar
new Polygon(new Point(0, 0), new Point(100, 0), new Point(50, 100)); // titik tersebar
```

`points` adalah array datar yang dapat diubah; `closePath` adalah `true` secara default (`false` menghasilkan path terbuka); `startX`/`startY` dan `lastX`/`lastY` memberi vertex pertama dan terakhir. `isClockwise()` adalah uji winding shoelace, dan `outer.containsPolygon(hole)` menguji kandungan poligon-dalam-poligon (keduanya berguna untuk deteksi lubang SVG).

## math-extras

`import "pixi.js/math-extras"` sekali dalam file entry menambahkan method ke `Point`, `ObservablePoint`, dan `Rectangle` lewat ekstensi prototipe; ia tidak ada dalam bundle default. Tipenya selalu terlihat, jadi tsc tidak menangkap import yang hilang: `p.add(q)` ter-compile, lalu melempar `TypeError: p.add is not a function` saat runtime.

Point / ObservablePoint mendapat `add`, `subtract`, `multiply` (per komponen), `multiplyScalar`, `dot`, `cross` (komponen z), `magnitude`, `magnitudeSquared`, `normalize`, `project`, `reflect` (melintasi normal), dan `rotate`. Tidak satu pun mengubah `this`: method yang mengembalikan Point menulis ke argumen `out` opsional, atau Point baru tanpanya; `dot`, `cross`, `magnitude`, dan `magnitudeSquared` mengembalikan angka. Untuk memperbarui di tempat, kirim target sebagai `out`:

```ts
import "pixi.js/math-extras";
import { Point, Sprite } from "pixi.js";

declare const sprite: Sprite;
const velocity = new Point(2, 1);

sprite.position.add(velocity); // hasil dibuang: sprite tidak bergerak
sprite.position.add(velocity, sprite.position); // memindahkan sprite
velocity.normalize(velocity); // menormalisasi velocity itu sendiri
velocity.copyFrom(velocity.rotate(Math.PI / 2)); // rotate tidak dapat menulis ke dirinya sendiri
```

`rotate` adalah pengecualian: dengan `out` sama dengan `this` ia menimpa `x` sebelum menghitung `y`, jadi `p.rotate(a, p)` mengembalikan `y` yang salah. Putar ke titik lain lalu salin kembali.

Rectangle mendapat `equals(other)`, `intersection(other, out?)` (rect tumpang tindih: `(0, 0, 100, 100)` ∩ `(50, 50, 100, 100)` → `(50, 50, 50, 50)`) dan `union(other, out?)` (amplopnya: `(0, 0, 150, 150)`).

### Perpotongan garis dan segmen

`floatEqual`, `lineIntersection`, dan `segmentIntersection` tidak dapat di-import dari package npm di 8.22: `pixi.js/math-extras` hanya menambal prototipe dan tidak mengekspor apa pun, dan named import darinya gagal di tsc maupun browser. Tulis helper-nya sendiri:

```ts
import { Point, type PointData } from "pixi.js";

// Perpotongan segmen a1-a2 dan b1-b2, atau null bila tidak bersilangan.
function segmentIntersection(a1: PointData, a2: PointData, b1: PointData, b2: PointData): Point | null {
  const d = (a2.x - a1.x) * (b2.y - b1.y) - (a2.y - a1.y) * (b2.x - b1.x);
  if (d === 0) return null; // paralel atau kolinear
  const t = ((b1.x - a1.x) * (b2.y - b1.y) - (b1.y - a1.y) * (b2.x - b1.x)) / d;
  const u = ((b1.x - a1.x) * (a2.y - a1.y) - (b1.y - a1.y) * (a2.x - a1.x)) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return new Point(a1.x + t * (a2.x - a1.x), a1.y + t * (a2.y - a1.y));
}
```

Buang pemeriksaan rentang `t`/`u` untuk garis tak hingga.
