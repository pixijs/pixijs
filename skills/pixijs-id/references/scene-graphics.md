# scene-graphics

Bentuk dan path vektor dengan `Graphics`: fill, stroke, lubang, gradien, pola, transform saat menggambar, berbagi konteks, SVG, hit testing.

## Bentuk, lalu style

```ts
const g = new Graphics()
  .rect(10, 10, 200, 100)
  .fill({ color: 0x3498db, alpha: 0.8 })
  .stroke({ width: 3, color: 0x2c3e50 })
  .circle(300, 60, 40)
  .fill(0xe74c3c);
```

Gambar bentuk atau path, lalu `fill()` dan/atau `stroke()`; `stroke()` tepat setelah `fill()` memakai ulang path yang sama. Pemanggilan style hanya berlaku untuk bentuk yang digambar sebelumnya: urutan v7 `g.fill(0xff0000).rect(...)` tidak menggambar apa pun, dan bentuk apa pun yang tersisa setelah `fill()`/`stroke()` terakhir tidak pernah di-render.

`poly(points, close?)` menerima angka datar atau titik `{ x, y }`; stroke-nya adalah outline tertutup kecuali `close` adalah `false`. Stroke polyline terbuka dengan `poly(points, false)` atau `moveTo`/`lineTo`.

Constructor: `new Graphics({ context?, roundPixels? })` (`roundPixels` default `false`), atau `new Graphics(ctx)` sebagai bentuk singkat `{ context: ctx }`.

## Nama v7 → v8

v8 mengganti "set style, draw, end" dengan "draw shape, then style". `beginFill`, `endFill`, `lineStyle`, dan nama `draw*` hanya bertahan sebagai shim deprecated yang mencatat peringatan; tulis pemanggilan v8:

- `beginFill(c).drawRect(...).endFill()` → `rect(...).fill(c)`; `lineStyle(w, c)` → `stroke({ width: w, color: c })` setelah bentuk.
- `drawRect` → `rect`, `drawCircle` → `circle`, `drawEllipse` → `ellipse`, `drawPolygon` → `poly`, `drawRoundedRect` → `roundRect`, `drawStar` → `star`, `drawRegularPolygon` → `regularPoly`, `drawRoundedPolygon` → `roundPoly`, `drawRoundedShape` → `roundShape`, `drawChamferRect` → `chamferRect`, `drawFilletRect` → `filletRect`. Signature: `star(x, y, points, radius, innerRadius?, rotation?)`, `regularPoly(x, y, radius, sides, rotation?)`, `roundPoly(x, y, radius, sides, corner, rotation?)`, `roundShape(points: { x, y, radius? }[], radius)`, `chamferRect(x, y, w, h, chamfer)`, `filletRect(x, y, w, h, fillet)`.
- `beginHole()`/`endHole()` → `cut()` (lihat [Lubang](#lubang-dengan-cut)).
- `beginTextureFill({ texture })` → `fill({ texture, textureSpace: 'global' })` atau `FillPattern`; default `'local'` meregangkan tekstur.
- `GraphicsGeometry` → `GraphicsContext`. Tidak ada properti `.geometry`; pakai bersama konteks sebagai gantinya.

Kode v7 ter-porting gagal diam-diam lewat shim `lineStyle`: ia hanya mengatur style, dan tidak ada yang ter-commit sampai `endFill()`, jadi `lineStyle(...)` + `drawRect(...)` outline saja tanpa `endFill()` tidak menggambar apa pun. Shim juga hanya menerima `(width, color, alpha)`, membuang argumen alignment v7. Saat mem-porting stroke dengan `alignment`, balik: `alignment: 1` v7 (luar) adalah `alignment: 0` v8.

## Fill

`fill()` menerima `FillInput`: angka/string warna, `{ color, alpha, texture, matrix, textureSpace }`, `FillGradient`, `FillPattern`, atau `Texture`. Untuk tekstur, `textureSpace` mengatur pemetaan:

- `'local'` (default): satu salinan tekstur diregangkan melintasi bounding box tiap bentuk (koordinat ternormalisasi 0-1).
- `'global'`: tekstur mempertahankan ukuran pikselnya, ter-anchor pada origin Graphics dan ter-tile melintasi semua bentuk.
- Sub-tekstur atlas: `'global'` menghormati origin dan rotasi frame, jadi bentuk yang digambar pada ukuran frame cocok dengan `Sprite` frame itu. `'local'` memetakan seluruh gambar sumber; kirim `matrix` yang menargetkan region frame sumber, atau `renderer.generateTexture()` frame lebih dulu.

Objek `FillStyle` dapat menyarangkan `FillGradient` atau `FillPattern` di bawah key `fill`-nya. Gradien atau pola lalu mengambil alih `color` (dipaksa putih), `texture`, `matrix`, dan `textureSpace`; hanya `alpha` (dan atribut stroke, untuk `stroke()`) dari objek luar yang berlaku. `fill({ fill: gradient, color: 0xff0000 })` tidak ter-tint merah; bangun gradien dengan warna yang Anda inginkan, atau atur `tint` `Graphics`.

Fill tekstur dan pola mengalihkan `addressMode` bersama sumber tekstur dari `'clamp-to-edge'` ke `'repeat'` saat pertama digambar, yang juga memengaruhi setiap `Sprite` yang memakai sumber itu (pendarahan tepi dengan filtering linear). Beri pola teksturnya sendiri bila itu penting.

`g.texture(texture, tint?, dx?, dy?, dw?, dh?)` menggambar satu rect bertekstur tanpa `fill()`. Area yang digambar dengan cara ini tidak di-hit-test.

## Stroke

`stroke()` menerima warna, `FillGradient`, `FillPattern`, atau `StrokeStyle`: setiap key `FillStyle` (`color`, `alpha`, `texture`, `matrix`, `fill`, `textureSpace`) plus:

| Atribut    | Default   | Catatan                                                                   |
| ------------ | --------- | ----------------------------------------------------------------------- |
| `width`      | `1`       |                                                                         |
| `cap`        | `'butt'`  | `'butt'`, `'round'`, `'square'`                                         |
| `join`       | `'miter'` | `'miter'`, `'round'`, `'bevel'`                                         |
| `miterLimit` | `10`      |                                                                         |
| `alignment`  | `0.5`     | `1` = di dalam bentuk, `0.5` = tengah, `0` = di luar. Terbalik dari v7 (di mana `1` adalah luar). |
| `pixelLine`  | `false`   | Menyelaraskan garis 1 piksel ke grid piksel. Pada `SmoothGraphics`, mempertahankan `width` dalam piksel layar sebagai gantinya. |

Stroke gradien adalah `stroke({ width: 8, fill: gradient })`.

## Lubang dengan cut()

```ts
g.rect(0, 0, 200, 200).fill(0x00ff00).circle(100, 100, 50).cut();
```

`cut()` mengurangi path aktif dari fill atau stroke yang digambar sebelumnya:

- Lubang harus **sepenuhnya di dalam** bentuk target; lubang yang tumpang tindih tepi atau berada di luarnya tidak me-render dengan benar.
- `cut()` melihat kembali sampai **dua instruksi terakhir**. Setelah `fill()` lalu `stroke()` path yang sama, satu `cut()` menambahkan lubang ke stroke; `cut()` kedua menambahkannya ke fill di bawahnya.
- Ia juga memotong stroke: `g.rect(...).stroke(...).circle(...).cut()` memotong menembus outline.
- Beberapa bentuk yang digambar sebelum satu `cut()` semuanya menjadi lubang. Lubang dalam bentuk terpisah butuh `fill()` tiap bentuk diikuti `cut()`-nya sendiri.
- Memotong bentuk yang sudah punya lubang menambahkan ke path lubang alih-alih menggantinya.
- Path aktif direset setelah `cut()`.

## Path

Method path: `moveTo`, `lineTo`, `bezierCurveTo`, `quadraticCurveTo`, `arc(cx, cy, r, start, end, ccw?)`, `arcTo(x1, y1, x2, y2, r)`, `arcToSvg(rx, ry, xAxisRotation, largeArcFlag, sweepFlag, x, y)` (perintah `A` SVG), `closePath`. `beginPath()` membuang path aktif tanpa menyentuh instruksi ter-commit.

Bangun `GraphicsPath` sekali dan tambahkan berkali-kali dengan `g.path(path)` (juga `GraphicsContext.path()`):

```ts
const arrow = new GraphicsPath().moveTo(0, 0).lineTo(60, 10).lineTo(0, 20).closePath();
g.path(arrow).fill(0x3498db);
```

## Gradien dan pola

```ts
const linear = new FillGradient({
  end: { x: 1, y: 0 },
  colorStops: [
    { offset: 0, color: 0xff0000 },
    { offset: 1, color: 0x0000ff },
  ],
});
g.rect(0, 0, 200, 100).fill(linear);

// Koordinat piksel butuh textureSpace: "global"; gradien lalu membentang melintasi bentuk.
const radial = new FillGradient({
  type: "radial",
  center: { x: 100, y: 100 },
  outerRadius: 100,
  textureSpace: "global",
  colorStops: [
    { offset: 0, color: 0xffffff },
    { offset: 1, color: 0x000000 },
  ],
});
g.rect(0, 0, 200, 200).fill(radial);

const pattern = new FillPattern({ texture: tex, repetition: "repeat", textureSpace: "global" });
g.rect(0, 120, 200, 100).fill(pattern);
```

Default `FillGradient`: `type: 'linear'`, `start {0,0}` ke `end {0,1}` (vertikal), `textureSpace: 'local'` (koordinat bentuk ternormalisasi 0-1; radial tengah adalah `center`/`outerCenter` `{0.5, 0.5}`, `outerRadius: 0.5`). Radial memakai `center`/`innerRadius` dan `outerCenter`/`outerRadius`; `rotation` (radian, default `0`) dan `scale` (default `1`) membuatnya eliptis dan hanya berlaku untuk Graphics.

Gradien dirasterisasi menjadi tekstur saat pertama digambar dan tidak pernah dibangun ulang: pemanggilan `addColorStop()` berikutnya atau edit ke `colorStops`, `start`, `end`, atau radius diabaikan, walau setelah `clear()` dan gambar ulang. Atur setiap stop sebelum gambar pertama. Untuk menganimasikan warna, buat `FillGradient` baru (dan `destroy()` yang lama, yang membebaskan teksturnya) atau tint `Graphics`.

Bentuk posisional pra-8.5 `new FillGradient(x0, y0, x1, y1)` masih ter-compile tetapi kini default ke ruang `'local'`, jadi koordinat piksel meregangkan gradien melintasi ratusan lebar bentuk dan bentuk hanya menampilkan warna pertama. Gunakan objek opsi, dengan `textureSpace: "global"` untuk koordinat piksel.

`FillPattern` menerima `{ texture, repetition?, textureSpace? }` atau legacy `new FillPattern(texture, repetition?)`; `repetition` adalah `'repeat' | 'repeat-x' | 'repeat-y' | 'no-repeat'`. `textureSpace`-nya default `'global'` (tidak seperti fill tekstur): tile berulang melintasi sistem koordinat `Graphics`, jadi bentuk bersebelahan berbagi satu grid. `'local'` mencocokkan satu tile ke bounds tiap bentuk; gabungkan dengan `setTransform` untuk membagi bentuk menjadi grid tile. `pattern.setTransform(matrix)` menyalin matriks ke pola untuk menskalakan, memutar, atau mengoffset tiling; `setTransform()` tanpa argumen meresetnya.

Atur `textureSpace` dan transform pada `FillPattern` itu sendiri: di dalam objek style (`fill({ fill: pattern, textureSpace: "local" })`) nilai pola sendiri menggantikan `textureSpace` dan `matrix` style. `FillPattern.destroy()` menghancurkan tekstur dan sumbernya, jadi tidak pernah menghancurkan pola yang dibangun dari tekstur `Assets` yang masih Anda pakai.

## Transform saat menggambar

`Graphics` punya stack transform yang diterapkan ke titik **saat menggambar**, terpisah dari transform `Container`-nya. Method berganti nama untuk menghindari tabrakan dengan properti `Container`:

| Transform menggambar                                         | Transform Container       |
| --------------------------------------------------------- | ------------------------- |
| `g.rotateTransform(angle)`                                | `g.rotation`              |
| `g.scaleTransform(x, y?)`                                 | `g.scale.set(x, y)`       |
| `g.translateTransform(x, y?)`                             | `g.position.set(x, y)`    |
| `g.setTransform(matrix)` atau `setTransform(a,b,c,d,tx,ty)` | `g.setFromMatrix(matrix)` |
| `g.transform(matrix)` atau `transform(a,b,c,d,tx,ty)`       | n/a                       |
| `g.getTransform()` / `g.resetTransform()`                 | n/a                       |

```ts
// Persegi 50x50 berpusat pada (100, 100), diputar 45 derajat terhadap pusatnya.
g.save();
g.rotateTransform(Math.PI / 4).translateTransform(100, 100);
g.rect(-25, -25, 50, 50).fill(0x3498db);
g.restore(); // bentuk berikutnya tak tertransformasi lagi
```

**Urutan adalah kebalikan Canvas 2D.** `rotateTransform`, `scaleTransform`, dan `translateTransform` masing-masing berlaku *setelah* transform yang dibangun sejauh ini, dalam ruang parent: pemanggilan pertama diterapkan ke titik lebih dulu. Untuk menaruh bentuk yang digambar di sekitar `(0, 0)` pada `(x, y)` dengan sudut `a`, panggil `rotateTransform(a)` lalu `translateTransform(x, y)`. Kebiasaan Canvas `translateTransform(x, y).rotateTransform(a)` juga memutar translasi, jadi bentuk mengorbit origin (persegi yang dimaksudkan untuk `(100, 100)` mendarat berpusat dekat `(0, 141)`). Demikian pula `translateTransform(100, 0).scaleTransform(2)` menaruh bentuk pada `x = 200`.

`transform(matrix)` berpadu dengan cara lain (ia menerapkan `matrix` *sebelum* transform yang ada, seperti Canvas), jadi `translateTransform(100, 100).transform(new Matrix().rotate(a))` memang memutar terhadap `(100, 100)`. Untuk beberapa langkah, bangun satu `Matrix` (`rotate/scale/translate`-nya juga berlaku menurut urutan pemanggilan) dan `setTransform` itu: `g.setTransform(new Matrix().rotate(Math.PI / 4).translate(100, 100))`.

Transform menggambar memengaruhi setiap bentuk dan perintah path berikutnya. `save()` mendorong transform menggambar, style fill, dan style stroke; `restore()` mengeluarkannya.

## Style default

`setFillStyle(style)` / `setStrokeStyle(style)` mengatur style yang dipakai `fill()` / `stroke()` polos; baca atau ganti lewat properti `fillStyle` / `strokeStyle`. Fallback seluruh library adalah statis `GraphicsContext.defaultFillStyle` dan `GraphicsContext.defaultStrokeStyle`; ubah sekali saat startup.

## GraphicsContext: berbagi, cloning, menghancurkan

```ts
const ctx = new GraphicsContext().rect(0, 0, 50, 50).fill(0xff0000);
const g1 = new Graphics(ctx);
const g2 = new Graphics(ctx); // ditessellate sekali, digambar dua kali
```

Instruksi menggambar hidup pada `GraphicsContext`; berbagi satu menghindari tessellation dan geometri GPU duplikat. Tetapkan kemudian dengan `g.context = ctx`.

- `g.clone()` berbagi konteks sumber (keduanya berubah bersama); `g.clone(true)` menyalin konteks agar clone mengedit secara independen. `ctx.clone()` menyalin daftar instruksi (objek instruksi dan path-nya dipakai bersama), path aktif, transform, style, dan stack, dan mempertahankan `customShader` yang sama.
- `clear()` menghapus path aktif, instruksi, dan transform menggambar; style fill/stroke bertahan.
- `g.bounds` / `ctx.bounds` adalah bounds geometri sebelum transform `Container`, ter-cache melintasi instruksi fill/stroke/tekstur.
- `ctx.batchMode` adalah `'auto'` | `'batch'` | `'no-batch'`; `ctx.customShader` meng-override shader graphics.
- Konteks adalah `EventEmitter` yang memancarkan `update`, `destroy`, dan `unload`.

**Menghancurkan konteks bersama** membiarkan setiap `Graphics` lain yang memakainya memegang konteks yang dihancurkan, dan render berikutnya melempar error. `destroy({ context: true })` dan `destroy(true)` menghancurkan konteks walau ia dikirim ke constructor; `destroy(true)` juga menghancurkan tekstur dan sumbernya di balik style fill dan stroke konteks saat ini (fill tekstur, `FillPattern`, atau `FillGradient` terakhir yang dipakai), walau tekstur `Assets` yang masih ditampilkan sprite. Untuk `Graphics` pada konteks bersama, panggil `destroy()` (tanpa argumen), yang melepasnya dan mempertahankan konteks, lalu `ctx.destroy()` setelah pemakai terakhir hilang. Konteks milik sendiri (tidak dikirim lewat constructor) dihancurkan pemanggilan `destroy()` apa pun, termasuk `destroy({ children: true })` parent, kecuali Anda mengirim `context: false`. Menambahkan `texture: true` juga menghancurkan tekstur dalam fill dan stroke-nya saat ini, dan `FillGradient` atau `FillPattern` di sana bersama sumbernya, jadi hilangkan saat objek lain memakainya. `clone()` dangkal menyerahkan kepemilikan: sesudahnya, hancurkan konteks sendiri.

## Hit testing

Event pointer pada `Graphics` hanya mengenai bentuk tergambarnya, bukan bounding box. Untuk uji manual, `g.containsPoint(g.toLocal(globalPoint))` (juga `ctx.containsPoint`) menerima titik **lokal** dan menguji setiap bentuk ber-fill dan ber-stroke, termasuk lubang. Pita hit stroke mengikuti `width` dan `alignment`-nya (`1` dalam, `0.5` tengah, `0` luar), terlepas dari urutan winding. Area `g.texture()` tidak di-hit-test.

## Import dan export SVG

`g.svg(markup)` meng-parse ke konteks aktif: `<path>` (dengan lubang `fill-rule="evenodd"`), `<rect>`, `<circle>`, `<ellipse>`, `<line>`, `<polygon>`, `<polyline>`, `<g>`. Styling berasal dari `fill`, `stroke`, `stroke-width`, `fill-opacity`, `stroke-opacity`, dan `opacity`, sebagai atribut atau `style` inline. `<linearGradient>`/`<radialGradient>` dalam `<defs>` menjadi `FillGradient` lewat `url(#id)`; `gradientUnits` memetakan ke `textureSpace` dan koordinat persen diterima. Tidak didukung: atribut `transform`, blok `<style>`, `stroke-linecap`/`stroke-linejoin`/`stroke-dasharray`, `gradientTransform`, `spreadMethod`, `stop-opacity`, `<text>`, `<image>`, `<use>`, `<clipPath>`, `<mask>`, `<pattern>`, filter; elemen tak didukung mencatat peringatan dan dilewati. Geometri lubang kompleks mungkin me-render tidak akurat. `svg(string)` meng-parse lewat elemen DOM, jadi gagal di Web Worker.

`graphicsContextToSvg(graphicsOrContext, precision = 2)` mengembalikan string `<svg>` lengkap dengan `viewBox` terhitung otomatis:

- Output berada dalam ruang gambar konteks sendiri: posisi, skala, rotasi, pivot, dan transform parent `Graphics` tidak diterapkan, dan tidak ada export untuk seluruh `Container`. Export setiap `Graphics` dan bungkus dalam `<g transform="matrix(a b c d tx ty)">` dari `g.getGlobalTransform()`, atau baking penempatan dengan transform saat menggambar lebih dulu.
- Mengekspor setiap primitif (yang lanjutan seperti `regularPoly`/`filletRect` sebagai path), semua method path, `width`/`cap`/`join`/`miterLimit`, `fill-opacity`/`stroke-opacity`, dan `FillGradient` linear serta radial lewat `<defs>`. Lubang runtuh menjadi satu `<path>` dengan `fill-rule="evenodd"`.
- `FillPattern` fallback ke `color` solid fill; instruksi `texture()` dilewati. `alignment` dan `pixelLine` stroke tidak diekspor, jadi stroke tak tengah bergeser.
- Mengimpor ulang dengan `g.svg(...)` mempertahankan geometri, fill solid dan gradien, warna, lebar, dan opacity stroke, tetapi bukan `cap`, `join`, atau `miterLimit` stroke.

## Tepi halus tanpa MSAA

`SmoothGraphics` memperluas `Graphics` dengan API yang sama dan meng-anti-alias tepi di shader, jadi bentuk tetap halus dengan `antialias: false`, dalam render texture, dan dengan garis tipis atau ter-zoom. Stroke putus-putus menerima `DashLineShader` sebagai `customShader` konteks:

```ts
const smooth = new SmoothGraphics().circle(100, 100, 50).fill(0xde3249).stroke({ width: 1, color: 0xffffff });

const dashed = new SmoothGraphics();
dashed.context.customShader = new DashLineShader({ dash: 10, gap: 5 });
dashed.moveTo(0, 0).lineTo(200, 0).stroke({ width: 2, color: 0xffffff });
```

Satu `GraphicsContext` tidak dapat digambar oleh `Graphics` maupun `SmoothGraphics` (satu me-render kosong, tanpa error); beri salah satu `context.clone()`. Baca [scene-graphics/smooth-graphics.md](scene-graphics/smooth-graphics.md) untuk kapan memilihnya, aturan `pixelLine` dan dash, performa, dan peringatan.

## Jaga geometri stabil

`clear()` dan menggambar ulang setiap frame membangun ulang geometri GPU setiap kali; tidak seperti Canvas 2D, bentuk ditessellate sekali lalu murah di-render. Untuk visual dinamis, pindahkan atau transformasikan `Graphics` stabil atau `Sprite` tekstur pra-render, gunakan `cacheAsTexture(true)` untuk graphics statis kompleks ([performance](performance.md#cacheastexture-untuk-performa)), atau `Mesh` dengan vertex diperbarui untuk perubahan bentuk real-time. Untuk mask Graphics lihat [masking](scene-core-concepts/masking.md).
