# SmoothGraphics

`SmoothGraphics` adalah `Graphics` yang meng-anti-alias tepinya di shader: setiap tepi fill atau stroke mendapat kira-kira satu piksel cakupan, dihitung dalam piksel render target. Tepi tetap halus tanpa MSAA, pada skala dan resolusi berapa pun, dan dalam render texture.

Ia memperluas `Graphics` dan punya API menggambar yang sama. Mengalihkan `new Graphics()` ke `new SmoothGraphics()` tidak butuh perubahan lain.

```ts
import { SmoothGraphics } from "pixi.js";

const g = new SmoothGraphics()
  .circle(100, 100, 50)
  .fill(0xde3249)
  .stroke({ width: 2, color: 0xffffff });

app.stage.addChild(g);
```

Bentuk, path, lubang `cut()`, fill dan stroke tekstur, `FillGradient`, `FillPattern`, `g.texture()`, cap, join, `alignment`, tint, alpha, dan blend mode semuanya berperilaku seperti di `Graphics`.

## Kapan memilihnya dibanding Graphics

- App berjalan dengan `antialias: false` dan tepi vektor harus tampak halus.
- Bentuk digambar ke `RenderTexture`, melalui filter, atau dengan `cacheAsTexture()`: ini tidak punya MSAA secara default.
- Garis tipis, atau scene yang zoom, di mana MSAA masih meninggalkan langkah terlihat.

Pertahankan `Graphics` bila MSAA sudah tampak cukup baik atau tepi tidak penting: ia membangun dan bergerak dengan biaya lebih kecil.

## pixelLine mempertahankan lebar

`pixelLine: true` mempertahankan lebar stroke dalam piksel layar apa pun transform-nya. Pada `Graphics` garis piksel selalu selebar 1 piksel; pada `SmoothGraphics` `width` dipertahankan:

```ts
const g = new SmoothGraphics().circle(0, 0, 10).stroke({ width: 2, color: 0xffffff, pixelLine: true });

g.scale.set(5); // lingkaran tumbuh, stroke-nya tetap 2px
```

## Garis putus-putus dengan DashLineShader

```ts
import { DashLineShader, SmoothGraphics } from "pixi.js";

const dashes = new DashLineShader({ dash: 10, gap: 5 });
const g = new SmoothGraphics();

g.context.customShader = dashes;
g.moveTo(0, 0).lineTo(200, 100).stroke({ width: 3, color: 0xffffff });

dashes.dash = 20; // dash dan gap dapat berubah kapan pun (customShader bertipe Shader)
```

- Shader berlaku untuk setiap stroke konteks; dash mulai ulang di awal tiap bentuk.
- Fill tidak digambar dengan `DashLineShader`. Gambar dengan `SmoothGraphics` kedua.
- `dash` dan `gap` menskalakan bersama objek, seperti lebar garis.
- Pertahankan cap `'butt'` default: cap `'round'` di awal path dapat menampilkan serpihan dash.
- Konteks dengan shader kustom tidak pernah di-batch: satu draw call per konteks.
- `DashLineShader` hanya bekerja dengan `SmoothGraphics`, bukan `Graphics`.

## Konteks tidak dapat dipakai bersama Graphics

`Graphics` dan `SmoothGraphics` membangun geometri berbeda dan menyimpannya pada konteks, jadi satu `GraphicsContext` tidak dapat digambar keduanya. Salah satu dapat me-render kosong, dan tidak ada error yang dilempar. Beri salah satu salinan:

```ts
const context = new GraphicsContext().star(0, 0, 5, 50).fill(0xffcc00);

const aliased = new Graphics(context);
const smooth = new SmoothGraphics(context.clone());
```

Beberapa `SmoothGraphics` dapat berbagi konteks satu sama lain.

## Renderer

WebGL dan WebGPU menggambar anti-aliasing shader. Renderer canvas menggambar `SmoothGraphics` seperti `Graphics` biasa.

## Performa

- Konteks kecil men-batch seperti `Graphics`; yang besar dan yang punya `customShader` mendapat draw call-nya sendiri.
- Anti-aliasing memakai vertex lebih banyak dan lebih besar daripada `Graphics`. Scene statis memakan kira-kira sama, tetapi setiap `SmoothGraphics` ter-batch yang bergerak vertex-nya ditransformasi dan di-upload lagi.
- Banyak objek bergerak bersama: taruh container-nya dalam render group (`container.isRenderGroup = true`) agar memindahkannya tidak menyentuh vertex child.
- Objek ukuran sedang yang masing-masing bergerak sendiri: `g.context.batchMode = 'no-batch'` meng-upload vertex-nya sekali, pada satu draw call masing-masing.
- Jangan `clear()` dan menggambar ulang setiap frame; tukar konteks yang sudah dibangun.

## Catatan penting

- Piksel tepat di luar sudut fill sangat tajam dapat mendapat cakupan sedikit terlalu banyak.
- Bentuk blend satu demi satu, jadi dua bentuk berbagi tepi menampilkan sambungan samar di tempat tepi ter-anti-alias-nya tumpang tindih. Gambar union sebagai satu bentuk sebagai gantinya.
