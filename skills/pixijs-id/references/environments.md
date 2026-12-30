# environments

Menjalankan PixiJS v8 di luar halaman browser standar (Web Worker, Node/SSR, CSP ketat), adapter kustom, dan build kustom tree-shaken.

`DOMAdapter` mengabstraksi setiap akses DOM yang dilakukan PixiJS (pembuatan canvas, pemuatan Image, fetch, parsing XML). Panggil `DOMAdapter.set(...)` sebelum `app.init()`: renderer membaca adapter selama `init()`, sementara `new Application()` hanya membuat stage. `settings.ADAPTER = X` v7 hilang bersama objek `settings`; gunakan `DOMAdapter.set(X)`. Tekstur gambar adalah pengecualian terhadap adapter: secara default ia diambil di dalam Web Worker yang melewati `adapter.fetch` (lihat [Merutekan request asset](#merutekan-request-asset-lewat-adapterfetch)).

## Web Worker dengan OffscreenCanvas

Transfer OffscreenCanvas dari main thread, lalu inisialisasi PixiJS di worker. Main thread memiliki sizing, karena worker tidak punya `window`:

```ts
// main.ts
const canvas = document.createElement("canvas");
document.body.appendChild(canvas);

const offscreen = canvas.transferControlToOffscreen();
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

function measure() {
  canvas.style.width = `${window.innerWidth}px`; // ukuran CSS; worker tidak dapat mengaturnya
  canvas.style.height = `${window.innerHeight}px`;
  return { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio };
}

worker.postMessage({ type: "init", canvas: offscreen, ...measure() }, [offscreen]);
window.addEventListener("resize", () => worker.postMessage({ type: "resize", ...measure() }));
```

```ts
// worker.ts
import { Application, DOMAdapter, WebWorkerAdapter } from "pixi.js";

DOMAdapter.set(WebWorkerAdapter);

const app = new Application();
let ready: Promise<void> | undefined;

self.onmessage = async ({ data }: MessageEvent) => {
  if (data.type === "init") {
    ready = app.init({ canvas: data.canvas, width: data.width, height: data.height, resolution: data.dpr });
  } else if (data.type === "resize") {
    await ready; // resize dapat tiba sebelum init selesai
    app.renderer.resize(data.width, data.height, data.dpr);
  }
};
```

Kirim worker sebagai `new URL("./worker.ts", import.meta.url)`: Vite dan webpack hanya men-bundle worker yang dirujuk dengan cara itu, dan string `"worker.ts"` polos 404 dalam build produksi. WebWorkerAdapter memakai `OffscreenCanvas` alih-alih `document.createElement('canvas')` dan `@xmldom/xmldom` untuk parsing XML. Untuk mengikuti elemen alih-alih window, amati dengan `ResizeObserver` di main thread dan kirim pesan yang sama.

Tidak tersedia di dalam Web Worker:

- `DOMContainer`, sistem aksesibilitas, dan event pointer: worker tidak memuat satu pun (`app.renderer.events` undefined). Teruskan input dari main thread sendiri.
- `resizeTo`: `window` adalah ReferenceError di worker dan tidak ada elemen untuk diukur. Resize lewat pesan seperti di atas.
- `devicePixelRatio`: undefined di worker; kirim dari main thread. Mengirim `devicePixelRatio` worker yang undefined sebagai `resolution` membuat `init` melempar "Failed to set the 'width' property on 'OffscreenCanvas'".
- `autoDensity`: diabaikan pada `OffscreenCanvas`, yang tidak punya `style`. Tanpa main thread mengatur ukuran CSS canvas placeholder, ia tampil pada ukuran backing store (2x di layar 2x).
- Apa pun yang butuh `Image` atau `document`. `WebWorkerAdapter.createImage()` (dan jadi `DOMAdapter.get().createImage()`) memanggil `new Image()`, yang melempar `Image is not defined`. Itu mengecualikan `HTMLText` (tidak menggambar apa pun, error di console), `.svg` yang dimuat sebagai tekstur, `renderer.extract.image()` (gunakan `extract.base64()`, `extract.canvas()`, atau `extract.pixels()`), dan pemuatan gambar dengan `preferCreateImageBitmap: false`. SVG yang di-parse menjadi Graphics (`parseAsGraphicsContext`, `graphics.svg(svgString)`) memanggil `document` dan juga melempar error.

Yang bekerja: PNG/JPG/WebP lewat `Assets.load` (di-decode dengan `createImageBitmap`; biarkan `preferCreateImageBitmap` pada default `true`), tekstur yang dibangun dari `ImageBitmap`, `Text` canvas, filter, dan `DOMAdapter.get().createCanvas()` (`OffscreenCanvas`). Web font dimuat lewat `self.fonts` di worker yang browser-nya mengekspos `WorkerGlobalScope.fonts`.

```ts
import { Assets, Texture } from "pixi.js";

const texture = await Assets.load<Texture>("texture.png");

const blob = await (await fetch("texture.png")).blob();
const fromBlob = Texture.from(await createImageBitmap(blob));
```

## Build kustom

`skipExtensionImports: true` (alias deprecated `manageImports: false`) mengecilkan bundle dengan melewati dua hal selama `init`: dynamic import set ekstensi environment dan ekstensi loader renderer terdaftar apa pun. Set browser adalah accessibility, dom (`DOMContainer`), events, spritesheet, rendering, dan filters, tetapi entry utama `pixi.js` meng-import rendering dan spritesheet sendiri, jadi hanya accessibility, `DOMContainer`, events, dan filters yang hilang. Semua yang lain tetap mendaftarkan dirinya: meng-import `Application` mendaftarkan `ResizePlugin` dan `TickerPlugin`; `Graphics`, `Text`, `BitmapText`, `HTMLText`, `Mesh`, `TilingSprite`, `NineSliceSprite`, dan `ParticleContainer` masing-masing mendaftarkan render pipe-nya sendiri saat di-import; sprite, mask, dan pemuatan spritesheet tetap bekerja.

Yang rusak: event pointer (`renderer.events` undefined, `.on('pointerdown')` tidak pernah terpicu), filter (me-render apa pun dengan `filters` diatur melempar error), aksesibilitas, dan `DOMContainer`. Import yang Anda pakai sebelum `init`:

```ts
import "pixi.js/events";
import "pixi.js/filters";
import { Application } from "pixi.js";

const app = new Application();
await app.init({ skipExtensionImports: true });
```

Tambahkan `"pixi.js/accessibility"` dan `"pixi.js/dom"` sesuai kebutuhan, atau `import "pixi.js/browser"` untuk seluruh set browser; `"pixi.js/webworker"` adalah set worker (filter di atas entry utama; tanpa accessibility, dom, atau events, yang butuh DOM). Entry subpath ini mendaftar secara statis dan sinkron alih-alih lewat dynamic import saat init renderer. Subpath opt-in (`pixi.js/advanced-blend-modes`, `pixi.js/unsafe-eval`, `pixi.js/prepare`, `pixi.js/gif`, loader tekstur terkompresi) butuh import eksplisit dengan atau tanpa opsi ini.

`loadEnvironmentExtensions(skip)` adalah helper yang dipakai `init` (`false` memuat default, `true` melewatinya); panggil sendiri saat bootstrap environment kustom. Ia menggantikan `autoDetectEnvironment(add)` (deprecated sejak 8.1.6), yang masih ada sebagai shim yang meneruskan ke `loadEnvironmentExtensions(!add)`.

## Setup patuh CSP

PixiJS memakai `new Function()` untuk menghasilkan fungsi sinkronisasi uniform, UBO, dan resource shader serta fungsi update ParticleContainer. Di bawah Content Security Policy yang memblokir `unsafe-eval`, init renderer melempar "Current environment does not allow unsafe-eval, please use pixi.js/unsafe-eval module to enable support." (browser mungkin mencatat pelanggaran CSP-nya sendiri lebih dulu). Import polyfill sebelum init renderer apa pun:

```ts
import "pixi.js/unsafe-eval";
import { Application } from "pixi.js";
```

Namanya merujuk direktif CSP yang dielakkannya: ia tidak mengaktifkan eval, ia memasang polyfill statis untuk sinkronisasi shader, UBO, uniform, dan buffer partikel agar PixiJS tidak lagi membutuhkannya.

## Adapter kustom

Untuk Node.js, pengujian headless, atau SSR, implementasikan interface `Adapter` penuh: `createCanvas`, `createImage`, `getCanvasRenderingContext2D`, `getWebGLRenderingContext`, `getNavigator`, `getBaseUrl`, `getFontFaceSet`, `fetch`, `parseXML`. Global browser seperti `CanvasRenderingContext2D` dan `WebGLRenderingContext` tidak ada di Node, jadi kembalikan class library canvas; node-canvas tidak punya WebGL, jadi hanya renderer canvas (`preference: "canvas"`) yang dapat berjalan padanya:

```ts
import { DOMAdapter } from "pixi.js";
import type { Adapter } from "pixi.js";
import { createCanvas, Image, CanvasRenderingContext2D as NodeContext2D } from "canvas";
import { DOMParser } from "@xmldom/xmldom";

class NoWebGL {}

const HeadlessAdapter: Adapter = {
  createCanvas: (width, height) => createCanvas(width ?? 0, height ?? 0),
  createImage: () => new Image(),
  getCanvasRenderingContext2D: () => NodeContext2D as unknown as typeof CanvasRenderingContext2D,
  getWebGLRenderingContext: () => NoWebGL as unknown as typeof WebGLRenderingContext,
  getNavigator: () => ({ userAgent: "HeadlessAdapter", gpu: null }),
  getBaseUrl: () => "file://",
  getFontFaceSet: () => null,
  fetch: (url, options) => fetch(url, options),
  parseXML: (xml) => new DOMParser().parseFromString(xml, "text/xml"),
};

DOMAdapter.set(HeadlessAdapter);
```

`DOMAdapter.get()` mengembalikan adapter saat ini. Buat canvas lewat `DOMAdapter.get().createCanvas()` alih-alih `document.createElement("canvas")` dalam kode yang mungkin berjalan di worker atau di bawah adapter kustom; `createImage()`-nya tidak aman untuk worker, karena setiap adapter bawaan mengembalikan `new Image()`.

## Merutekan request asset lewat `adapter.fetch`

`fetch` adapter melihat load JSON, teks, SVG, bitmap-font, GIF, dan font HTMLText, tetapi bukan tekstur gambar secara default: itu dimuat di Web Worker yang memanggil `fetch` global worker sendiri, jadi `fetch` kustom (header auth, pencatatan, cache offline) tidak pernah berjalan untuk gambar dan tidak ada error yang muncul. Matikan worker sebelum memuat agar gambar melalui adapter:

```ts
import { Assets, BrowserAdapter, DOMAdapter, type Adapter } from "pixi.js";

const AuthAdapter: Adapter = {
  ...BrowserAdapter,
  fetch: (url, options) =>
    BrowserAdapter.fetch(url, { ...options, headers: { Authorization: "Bearer token" } }),
};

DOMAdapter.set(AuthAdapter);
Assets.setPreferences({ preferWorkers: false }); // atau Assets.init({ preferences: { preferWorkers: false } })
```

Mengatur `preferCreateImageBitmap: true` tidak membantu; ia sudah default. `preferCreateImageBitmap: false` memuat gambar lewat `createImage()` (`<img>`, jadi gagal di dalam Web Worker) dan tidak memanggil `fetch` sama sekali. Detailnya di [assets](assets.md).
