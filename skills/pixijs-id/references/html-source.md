# html-source

Elemen DOM langsung (`HTMLSource`) atau snapshot beku (`ElementImageSource`) sebagai sumber tekstur, lewat API browser HTML-in-Canvas eksperimental.

Keduanya `TextureSource`, bukan display object: tampilkan dengan `Sprite.from(source)` atau `new Sprite(Texture.from(source))`, iris menjadi frame `Texture`, atau petakan ke `Mesh`. `HTMLSource` mencerminkan piksel elemen langsung ke GPU sementara elemen tetap dapat diedit dan diklik di browser; `ElementImageSource` membungkus snapshot tak berubah yang tidak pernah melukis ulang. Tidak tersedia di Web Worker (tanpa DOM). Untuk HTML berlapis *di atas* canvas sebagai gantinya, lihat [scene-dom-container](scene-dom-container.md).

```ts
import { Application, Sprite } from "pixi.js";
import { HTMLSource } from "pixi.js/html-source";

const app = new Application();
await app.init({ resizeTo: window });
document.body.appendChild(app.canvas);

// Elemen harus berada di dalam canvas Pixi.
const form = document.createElement("form");
form.innerHTML = '<input value="still editable" />';
app.canvas.appendChild(form);

const source = new HTMLSource({ resource: form });
const sprite = Sprite.from(source);
app.stage.addChild(sprite);
```

Tiga aturan yang dibutuhkan setiap pemakaian:

- **Import dari `pixi.js/html-source`, bukan `pixi.js`.** Class dan uploader `'html'` WebGL/WebGPU-nya hanya diekspor di sana. Meng-import apa pun dari path itu menjalankan `extensions.add(...)` (modul ditandai side-effectful, jadi bundler mempertahankannya); tanpa itu renderer tidak punya uploader `'html'` dan sumber ini tidak pernah me-render. `import "pixi.js/html-source"` polos hanya dibutuhkan bila Anda tidak meng-import apa pun lagi darinya.
- **Elemen harus berada di dalam canvas.** `app.canvas.appendChild(el)` sebelum mengkonstruksi sumber; elemen di tempat lain (mis. `document.body`) membuat constructor melempar error. Chrome sebelum 155 juga membutuhkan child langsung.
- **`new Sprite(source)` tidak menggambar apa pun.** Ia lolos type-check, tetapi `new Sprite(x)` hanya mengonversi `x` bila ia `Texture`; `TextureSource` apa pun (`HTMLSource`, `ElementImageSource`, `CanvasSource`, ...) disebar sebagai opsi dan sprite mempertahankan `Texture.EMPTY` ([scene-sprite](scene-sprite.md#memuat-sebelum-membuat)).

## Dukungan browser dan deteksi fitur

Ditandai EKSPERIMENTAL di PixiJS v8; API dapat berubah antar-rilis minor. Chrome menyalakan API browser secara default dari Chrome 157; Chrome lebih lama butuh origin trial atau flag, dan browser lain tidak memilikinya. Di tempat ia hilang, uploader tekstur melempar error pada render pertama, jadi deteksi fitur dulu:

```ts
import type { HTMLSourceCanvas } from "pixi.js/html-source";

const canvas = app.canvas as HTMLSourceCanvas;
if (!canvas.requestPaint) {
  // Fallback ke gambar statis, overlay DOMContainer, atau pesan.
}
```

Cast `app.canvas` ke `HTMLSourceCanvas` untuk member bertipe `requestPaint`, `captureElementImage`, `updateElementGeometry`, dan `clearElementGeometry`. `source.requestPaint()` mengembalikan `false` bila browser kekurangan API.

Error API hilang adalah `[HTMLSource] WebGLRenderingContext.texElementSubImage2D is not available...` di WebGL atau `[HTMLSource] GPUQueue.drawElementImageToTexture is not available...` di WebGPU. Uploader memakai `texElementSubImage2D`/`drawElementImageToTexture` di Chrome 155+ dan fallback ke signature lama `texElementImage2D`/`copyElementImageToTexture` di Chrome 150-154 dan sebelumnya.

## HTMLSource (elemen langsung)

Opsi: setiap key `TextureSourceOptions` (`resolution`, `scaleMode`, `addressMode`, `label`, ...) plus:

| Opsi             | Default | Catatan |
| ------------------ | ------- | ----- |
| `resource`         | —       | Wajib. `Element` langsung; sumber mengatur `drawable` padanya. |
| `canvas`           | disimpulkan | `HTMLSourceCanvas` pemilik. Harus ancestor `<canvas>` terdekat elemen, atau constructor melempar error. |
| `autoLayout`       | `true`  | Mengatur `content="drawable"` (plus `layoutsubtree` pra-Chrome-155) pada canvas pemilik; browser hanya menata layout dan melukis turunan canvas bila ia ada. Atur `false` bila Anda menulis `<canvas content="drawable">` sendiri. |
| `autoUpdate`       | `true`  | Dengarkan event `paint` canvas dan upload ulang bila elemen melukis ulang. `false` untuk tekstur statis sekali tangkap. |
| `autoRequestPaint` | `true`  | Minta satu paint awal setelah konstruksi. |

Ubah default untuk setiap `HTMLSource` lewat statis `HTMLSource.defaultOptions` (mis. `HTMLSource.defaultOptions.autoUpdate = false`).

`source.isReady` adalah `false` sampai paint pertama mendarat, lalu `true`; ia langsung `true` bila `autoUpdate` adalah `false`. `resourceWidth`/`resourceHeight` melaporkan ukuran piksel nyata elemen (`offsetWidth`/`offsetHeight`).

Di Chrome 155+ elemen dapat bersarang: setiap elemen `drawable` menangkap subtree-nya minus turunan `drawable` bersarang, jadi panel dan tombol di dalamnya dapat menjadi sumber terpisah. WebGPU di Chrome 156 masih melempar error untuk yang bersarang (WebGL menerimanya).

### Animasi berkelanjutan dengan requestPaint

Browser hanya melukis ulang child canvas sesuai permintaan. Elemen statis memperbarui pada event `paint` dengan sendirinya, tetapi konten yang berubah setiap frame tidak pernah meng-upload ulang kecuali ada yang memicu paint. Atur `autoRequestPaint: false` dan panggil `requestPaint()` dalam ticker Anda:

```ts
declare const clock: HTMLElement; // child app.canvas
const source = new HTMLSource({ resource: clock, autoRequestPaint: false });

app.ticker.add(() => {
  clock.textContent = new Date().toLocaleTimeString();
  source.requestPaint(); // snapshot ulang DOM frame ini
});
```

### Hit testing dengan updateElementGeometry

WebGL dan WebGPU tidak pernah memberitahu browser di mana elemen digambar. Di Chrome 155+ elemen tidak dapat di-hit-test dan tidak punya bounds aksesibilitas sampai Anda memanggil `canvas.updateElementGeometry(element, { canvasTransform })`, di mana `canvasTransform` memetakan border box elemen ke piksel CSS canvas; mengatur `element.style.transform` tidak lagi menyelaraskan hit testing di sana, dan Anda tidak boleh mengatur keduanya. Build lama memakai `transform` CSS elemen (elemen di origin canvas, `transform-origin: 0 0`). Panggil setiap kali sprite bergerak:

```ts
declare const sprite: Sprite;
declare const form: HTMLFormElement;
const canvas = app.canvas as HTMLSourceCanvas;

app.ticker.add(() => {
  const { a, b, c, d, tx, ty } = sprite.getGlobalTransform();
  const transform = new DOMMatrix([a, b, c, d, tx, ty]).translate(
    -sprite.anchor.x * sprite.texture.width,
    -sprite.anchor.y * sprite.texture.height,
  );

  if (canvas.updateElementGeometry) {
    canvas.updateElementGeometry(form, { canvasTransform: transform }); // Chrome 155+
  } else {
    form.style.transform = transform.toString(); // build lama; butuh transform-origin: 0 0
  }
});
```

Cuplikan mengasumsikan satu satuan dunia per piksel CSS (`resolution: 1` atau `autoDensity: true`).

## ElementImageSource (snapshot tak berubah)

```ts
declare const element: HTMLElement;
const canvas = app.canvas as HTMLSourceCanvas;
const snapshot = canvas.captureElementImage!(element);

const source = new ElementImageSource({ resource: snapshot, autoClose: true });
const sprite = Sprite.from(source);
```

`captureElementImage()` membekukan piksel elemen saat ini menjadi `ElementImage` tak berubah. Tidak ada canvas pemilik, tidak ada listener `paint`, dan tidak ada siklus hidup lukis ulang, jadi sumber siap saat ia dikonstruksi. Gunakan untuk salinan beku yang hidup lebih lama dari elemennya atau diteruskan (transisi, efek "shatter" atau jejak).

Opsi: `TextureSourceOptions` plus `resource` (`ElementImage` wajib) dan `autoClose` (default `false`): panggil `snapshot.close()` saat sumber dihancurkan. Atur `autoClose: true` hanya bila sumber memiliki snapshot secara eksklusif; menghancurkan satu sumber menutup snapshot yang masih dipakai sumber lain (use-after-free). Untuk snapshot bersama biarkan mati dan panggil `snapshot.close()` sekali, setelah sumber terakhir dihancurkan.

## Deteksi otomatis lewat Texture.from

Elemen HTML generik atau `ElementImage` yang dikirim ke `Texture.from`/`Sprite.from` teresolusi ke `HTMLSource` / `ElementImageSource` pada prioritas sumber tekstur terendah (`-10`), jadi keduanya hanya mengklaim resource yang tidak ditangani sumber bawaan lain. Elemen gambar, video, dan canvas sengaja ditolak; ketiganya punya sumber khusus yang lebih cepat. Konstruksi sumber secara eksplisit bila Anda butuh opsi (`autoUpdate`, `autoClose`) atau elemen non-HTML seperti SVG.

## Pembersihan

`HTMLSource.destroy()` melepas listener `paint` canvas dan men-null-kan referensi canvas-nya. `ElementImageSource.destroy()` menutup snapshot bila `autoClose` diatur; selain itu panggil `snapshot.close()` sendiri untuk membebaskan memori.
