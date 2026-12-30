# renderers

Memilih WebGL, WebGPU, atau Canvas; opsi `renderer.render()` dan render target; `generateTexture`; interop dan kehilangan konteks.

`WebGLRenderer` (WebGL2) adalah pilihan produksi dan default. `WebGPURenderer` lengkap fiturnya tetapi eksperimental; implementasi browser punya inkonsistensi. `CanvasRenderer` adalah backend 2D jalan terakhir dengan set fitur tereduksi. `autoDetectRenderer` (dipanggil `app.init`) memilih satu dari `preference`.

## Bentuk preferensi

```ts
import type { Application } from "pixi.js";

declare const app: Application;

await app.init({ preference: "webgpu" }); // string: coba webgpu dulu, lalu urutan default
await app.init({ preference: ["webgpu", "webgl"] }); // array: hanya ini, dalam urutan ini
await app.init({ preference: ["webgl"] }); // tidak pernah webgpu atau canvas
```

- Urutan default dengan `preference` tidak diatur: `webgl`, `webgpu`, `canvas`.
- String adalah hint: ia lanjut ke urutan default bila backend itu tidak tersedia, jadi periksa hasilnya sebelum memakai fitur khusus backend.
- Array mengecualikan setiap backend yang tidak terdaftar. `["webgpu"]` saja gagal init di browser tanpa WebGPU; daftarkan `"webgl"` sesudahnya kecuali dukungan WebGPU terverifikasi di hulu.
- Opsi khusus renderer masuk ke `webgl`, `webgpu`, atau `canvasOptions` dan hanya berlaku bila renderer itu terpilih; lihat [application-options](../application/application-options.md#override-per-renderer).

## Memeriksa backend

```ts
import { isWebGLSupported, isWebGPUSupported, WebGPURenderer, type Renderer } from "pixi.js";

declare const renderer: Renderer;

if (await isWebGPUSupported()) {
  // aman mengutamakan webgpu
}
const hasWebGL = isWebGLSupported();

if (renderer instanceof WebGPURenderer) {
  renderer.device.extensions.transientAttachment; // PixiJS memakai GPUTextureUsage.TRANSIENT_ATTACHMENT
  renderer.limits.supportsOverrideConstants; // konstanta pipeline vs override yang dibakar di sumber
}
```

`isWebGPUSupported()` async; `isWebGLSupported()` sinkron. Cabangkan pada `renderer.name` (`'webgl' | 'webgpu' | 'canvas'`); `renderer.type` adalah id numerik untuk dispatch internal. `name` bertipe `string`, jadi `renderer.name === "webgpu"` tidak mempersempit `Renderer`; gunakan `instanceof WebGPURenderer` (atau cast) sebelum menyentuh sistem khusus WebGPU.

## Yang dilewati renderer Canvas

Renderer Canvas tidak punya filter, tidak punya mask selain clipping dasar, tidak punya tekstur terkompresi, dan tidak punya shader kustom, dan semuanya gagal diam-diam: filter bawaan dilewati dengan peringatan console, dan `Mesh` (termasuk `MeshPlane`, `MeshRope`, `PerspectiveMesh`) tidak menggambar apa pun, tanpa error. Targetkan WebGL atau WebGPU bila Anda membutuhkannya.

## Sistem dan pipe

Setiap renderer adalah sekumpulan `System` (layanan siklus hidup per renderer: tekstur, buffer, state, event, filter, mask) dan `RenderPipe` (pembangun instruksi per renderable, satu per tipe: sprite, graphics, mesh, particle, text, tiling-sprite, berjalan setiap frame). Renderable kustom adalah `RenderPipe` plus class `BatchableX`, keduanya didaftarkan lewat ekstensi; lihat [custom-rendering](../custom-rendering.md).

### Lazy-load sistem dan pipe khusus backend

Sistem dan pipe yang hanya dibutuhkan satu backend dapat tetap di luar bundle utama. Daftarkan loader renderer (`ExtensionType.WebGLLoader`, `ExtensionType.WebGPULoader`, atau `ExtensionType.CanvasLoader`) yang `load()`-nya meng-dynamic-import modul yang mendaftarkannya. Selama `init`, renderer menunggu setiap loader untuk backend-nya sendiri setelah ekstensi environment dimuat dan sebelum ia membuat sistem dan pipe-nya; loader untuk backend lain tidak pernah berjalan.

```ts
import { extensions, ExtensionType } from "pixi.js";

extensions.add({
  extension: { type: ExtensionType.WebGLLoader, name: "my-plugin" },
  load: () => import("./gl/register"), // mendaftarkan sistem dan pipe WebGL saat import
});
```

Nama loader unik per backend; loader kedua dengan nama sama diabaikan. Loader berjalan bersamaan; sistem dan pipe terdaftar diurutkan menurut `priority`-nya sendiri, bukan penyelesaian loader. `skipExtensionImports: true` juga melewati loader, jadi build kustom meng-import modul backend langsung.

## Konstruksi renderer langsung

```ts
import { WebGLRenderer } from "pixi.js";

const renderer = new WebGLRenderer();
await renderer.init({ width: 800, height: 600 });
```

Seperti `Application`, renderer yang dikonstruksi langsung (tes, tooling, editor) menerima opsinya dalam `init()` async.

## Opsi `renderer.render()`

```ts
import { Matrix, type Container, type Renderer, type RenderTexture } from "pixi.js";

declare const renderer: Renderer;
declare const stage: Container;
declare const renderTexture: RenderTexture;

renderer.render(stage); // bentuk singkat

renderer.render({ container: stage, clear: true, transform: new Matrix() });

// ke mip level, layer array, muka cube, atau slice 3D sebuah tekstur
renderer.render({ container: stage, target: renderTexture, mipLevel: 1, layer: 0 });

// simpan capture dalam orientasi layar (untuk UV 3D)
renderer.render({ container: stage, target: renderTexture, flipY: true });
```

`container` adalah root scene; `target` adalah tujuan terpisah seperti `RenderTexture`. `mipLevel > 0` melayani LOD kustom atau pembuatan mipmap manual. `flipY` default-nya `false`; atur untuk menyimpan render tekstur tanpa flip, dengan winding disesuaikan agar back-face culling tetap bekerja. `layer` memilih layer array, muka cube, atau slice kedalaman `TextureSource` 3D (`depth`); kirim sumbernya sendiri sebagai `target`.

## Render target

```ts
import { CLEAR, RenderTarget, Texture, TextureSource, type Container, type Renderer } from "pixi.js";

declare const renderer: Renderer;
declare const container: Container;

const depthSource = new TextureSource({ width: 512, height: 512, format: "depth24plus-stencil8" });

const target = new RenderTarget({
  colorAttachments: [{ texture: new TextureSource({ width: 512, height: 512 }), clearValue: [0, 0, 0, 1] }],
  depthStencilAttachment: { texture: depthSource, depthLoadOp: "clear" },
});

renderer.render({ container, target });

// bind langsung dari kode render kustom; selalu gunakan objek opsi
renderer.renderTarget.push({ target, clear: CLEAR.COLOR, mipLevel: 0 });
renderer.renderTarget.pop();

const saved = renderer.renderTarget.getBindState();
renderer.renderTarget.bind(saved); // memutar ulang tanpa menghapus

// salin attachment depth ke tekstur format depth lain (WebGL2 dan WebGPU)
const depthCopy = new Texture({
  source: new TextureSource({ width: 512, height: 512, format: "depth24plus-stencil8" }),
});
renderer.renderTarget.copyDepthTexture(target, depthCopy, { x: 0, y: 0 }, { width: 512, height: 512 });
```

- `RenderTarget` menerima `colorAttachments`/`depthStencilAttachment` gaya WebGPU atau opsi lama `colorTextures`/`depth`/`stencil`/`depthStencilTexture`. `colorTextures: 0` dengan `depth: true` membuat target depth saja.
- Attachment warna target masing-masing dapat punya format sendiri (`rgba16float`, `rg16float`, `r32uint`, ...). Sebuah draw hanya menulis attachment yang output-nya dimiliki shader-nya; attachment integer tidak pernah blend dan tidak dapat di-antialias. `clear` pada bind menentukan apakah ada yang menghapus; attachment dengan `loadOp: "load"` tetap mempertahankan isinya, dan `clear: false` tidak pernah menghapus. Lihat [advanced-gpu](../custom-rendering/advanced-gpu.md#beberapa-color-attachment) untuk menulis beberapa output.
- `bind(target, clear, ...)` dan `push(...)` posisional deprecated sejak 8.20.0. `pop()` melempar error bila stack kosong.
- `copyDepthTexture` butuh WebGL2 atau WebGPU dan tujuan format depth. Render berikutnya ke target tujuan harus menghapus warna saja (`clear: CLEAR.COLOR`), atau depth yang disalin hilang.
- Hancurkan target yang Anda konstruksi dengan `target.destroy()`; renderer membebaskan objek GPU yang dibuatnya untuk itu. Tekstur ber-antialias yang Anda kirim mempertahankan memori multisample-nya sampai Anda menghancurkan atau meng-unload teksturnya.

## Menghasilkan tekstur dari container

```ts
import { Graphics, Rectangle, Sprite, type Renderer } from "pixi.js";

declare const renderer: Renderer;

const panel = new Graphics().roundRect(0, 0, 30, 30, 6).fill(0x3355ff);

const texture = renderer.generateTexture(panel); // 30x30, bounds lokal panel

const padded = renderer.generateTexture({
  target: panel,
  frame: new Rectangle(-10, -10, 50, 50), // region ruang lokal; margin 10px di tiap sisi
  resolution: 2, // default: renderer.resolution
  antialias: true,
  clearColor: [0, 0, 0, 0], // default: transparan
  textureSourceOptions: { scaleMode: "nearest" },
});

const sprite = new Sprite(padded);
// setelah selesai: padded.destroy(true)
```

- Hanya isi target yang ditangkap, dalam ruang lokalnya: `position`, `scale`, `rotation` miliknya sendiri dan parent-nya diabaikan. Graphics 30x30 dengan `scale = 2` tetap memberi tekstur 30x30; untuk membakar skala, bungkus objek dalam `Container` dan kirim wrapper-nya, atau naikkan `resolution`.
- `frame` harus instance `Rectangle`. `{ x, y, width, height }` polos gagal di TypeScript dan melempar `copyTo is not a function` saat runtime. Tanpa `frame` region-nya adalah bounds lokal target; lebar dan tinggi dipotong ke integer.
- Resolusi tekstur default-nya resolusi renderer, jadi pada renderer `resolution: 2` ia memuat 2x piksel sementara `texture.width` tetap dalam satuan logis.
- Hasilnya adalah `RenderTexture` baru milik Anda; hancurkan dengan `texture.destroy(true)` bila tidak ada yang memakainya.

## Interop dengan library GPU lain

```ts
import type { Container, Renderer } from "pixi.js";

declare const pixiRenderer: Renderer;
declare const stage: Container;
declare const otherRenderer: { resetState(): void; render(): void };

otherRenderer.resetState();
otherRenderer.render();

pixiRenderer.resetState();
pixiRenderer.render({ container: stage });
```

Panggil `resetState()` masing-masing library sebelum ia me-render. Keduanya meninggalkan state GPU (tekstur terikat, blend mode, shader aktif) yang bertabrakan dengan yang lain; tanpa itu, objek hilang atau blend secara salah.

3D tidak butuh ini. `@pixi/3d` menggambar melalui renderer PixiJS, jadi tidak ada library kedua untuk direset; panduannya adalah skill `pixijs-3d`.

### Kehilangan konteks dan device

```ts
import { WebGPURenderer, type RenderBundle, type Renderer } from "pixi.js";

declare const renderer: Renderer;
declare let bundle: RenderBundle;
declare function record(): RenderBundle;

// kedua renderer pulih sendiri; render bundle WebGPU perlu direkam ulang
if (renderer instanceof WebGPURenderer && !renderer.encoder.isBundleValid(bundle)) {
  bundle = record();
}
```

Renderer WebGL memulihkan dirinya setelah `webglcontextrestored`. Renderer WebGPU meminta device baru bila browser melaporkan `GPUDevice.lost` dan membangun ulang resource GPU-nya pada render berikutnya. Device yang Anda kirim lewat opsi WebGPU `gpu` tidak dipulihkan maupun dihancurkan PixiJS. Render bundle yang direkam pada device yang hilang gagal `isBundleValid` dan harus direkam ulang. Byte yang ditulis dengan `renderer.buffer.write()` atau `renderer.buffer.copy()` hanya hidup di GPU, jadi setelah kehilangan konteks atau device buffer kembali dengan `data`-nya, atau nol bila tidak punya. Tulis lagi pada `contextChange` renderer.
