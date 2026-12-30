# application

`new Application()` dan `app.init()` async, `app.stage`/`renderer`/`canvas`/`screen`, resize dan resolusi, plugin, dan `app.destroy()`.

## Siklus hidup: construct, init, render, destroy

```ts
import { Application } from "pixi.js";

const app = new Application();

await app.init({
  resizeTo: window,
  background: "#1099bb",
  antialias: true,
  autoDensity: true,
  resolution: window.devicePixelRatio,
});

document.body.appendChild(app.canvas);

app.destroy(
  { removeView: true, releaseGlobalResources: true },
  { children: true, texture: true, textureSource: true },
);
```

- Constructor tidak menerima argumen; opsi `new Application({ ... })` v7 diabaikan dengan peringatan deprecation. Semua opsi masuk ke `app.init()` async, yang membuat renderer lewat `autoDetectRenderer`. Setiap opsi beserta default-nya: [application-options](application/application-options.md).
- `app.renderer` bernilai `undefined` sampai `init()` selesai, dan `app.canvas` / `app.screen` membaca melaluinya, jadi keduanya melempar `TypeError` sampai saat itu.
- `app.view` v7 adalah `app.canvas`; getter lama masih bekerja tetapi memberi peringatan.
- `app.screen` adalah area terlihat dalam piksel CSS. `app.domContainerRoot` adalah `<div>` yang menampung overlay `DOMContainer`; renderer memasangnya di samping `app.canvas` secara otomatis saat `DOMContainer` me-render, jadi baca hanya untuk memberi style atau memeriksanya (lihat [scene-dom-container](scene-dom-container.md)).
- `app.destroy()` melempar error bila `init()` belum selesai (plugin yang dibongkarnya belum terpasang). Dalam cleanup komponen (React StrictMode, unmount cepat) simpan promise init lalu destroy setelahnya: `initPromise.then(() => app.destroy(true))`.
- `app.destroy(rendererDestroyOptions, stageDestroyOptions)`: argumen pertama diteruskan ke `renderer.destroy()`. Kirim `true` atau `{ removeView: true }` untuk menghapus canvas dari DOM. Tambahkan `releaseGlobalResources: true` untuk menguras pool global (batch, cache tekstur) saat membongkar dan membuat ulang app di tab yang sama; tanpa itu app baru memakai ulang batch dan tekstur pool app lama, yang tampak sebagai kedipan serta tekstur rusak atau basi.
- Tekstur stage saat teardown: `texture: true, textureSource: true` membebaskan tekstur yang dibuat kode Anda (`generateTexture`, canvas). Tekstur dari `Assets.load` tetap di cache `Assets` (`releaseGlobalResources` tidak membersihkannya), jadi menghancurkannya meninggalkan entri mati yang dikembalikan `Assets.load` app berikutnya; bebaskan dengan `Assets.unload(...)`, atau lewati flag tekstur bila app berikutnya memakainya lagi.
- Tidak ada event teardown untuk di-hook: `Application` bukan event emitter, dan `app.renderer` hanya memancarkan `resize`, jadi `app.renderer.once("destroy", ...)` gagal di TypeScript (TS2345). Hentikan dan hancurkan `Ticker`, observer, dan listener DOM yang Anda buat dalam fungsi cleanup yang sama dengan yang memanggil `app.destroy()`.

## ResizePlugin

Atur `resizeTo` saat init (atau tetapkan ulang `app.resizeTo` kemudian) agar plugin memanggil `renderer.resize()` dengan ukuran target (`innerWidth`/`innerHeight` untuk `window`, `clientWidth`/`clientHeight` untuk elemen). Menetapkan `resizeTo` langsung me-resize.

Plugin hanya mendengarkan event `resize` window. Target elemen yang berubah ukuran tanpa resize window (perubahan layout, toggle sidebar, perubahan CSS) membiarkan canvas pada ukuran lamanya kecuali Anda mengamati elemennya:

```ts
import type { Application } from "pixi.js";

declare const app: Application;

const container = document.querySelector("#game-container") as HTMLElement;
app.resizeTo = container;

const observer = new ResizeObserver(() => app.queueResize());
observer.observe(container);
// sebelum app.destroy(): observer.disconnect();

app.resize(); // resize langsung ke ukuran target saat ini
app.queueResize(); // resize pada animation frame berikutnya; pemanggilan berulang menyatu
```

Resize window diterapkan pada animation frame berikutnya, jadi listener `resize` `window` Anda sendiri masih membaca `app.screen` lama. Atur layout dari event renderer, yang terpicu setelah setiap resize (plugin, `app.resize()`, atau `renderer.resize()`):

```ts
import type { Application, Container } from "pixi.js";

declare const app: Application;
declare const title: Container;

app.renderer.on("resize", (width, height) => {
  title.position.set(width / 2, height / 2); // piksel logis (CSS), sama seperti app.screen
});
```

`resizeTo` tidak bekerja di dalam Web Worker; resize lewat pesan di sana (lihat [environments](environments.md#web-worker-dengan-offscreencanvas)). `app.cancelResize()` dideklarasikan di typings tetapi tidak ada saat runtime di 8.22 (memanggilnya melempar error); `queueResize()` sudah membatalkan permintaan yang tertunda.

## Mengubah resolusi setelah init

```ts
import type { Application } from "pixi.js";

declare const app: Application;

app.renderer.view.autoDensity = true; // flag runtime-nya berada di view system
app.renderer.resize(app.screen.width, app.screen.height, window.devicePixelRatio);
// atau: app.renderer.resolution = window.devicePixelRatio;
```

`autoDensity` adalah opsi init, tetapi `app.renderer.autoDensity` tidak ada (TS2339); baca atau toggle di `app.renderer.view.autoDensity`. `renderer.resize(w, h, resolution)` mengatur backing store ke `w * resolution` sementara `app.screen` tetap dalam piksel logis, dan memancarkan event `resize` renderer. Setter `renderer.resolution` melakukan hal yang sama tanpa memancarkan `resize`. Ukuran CSS tetap logis hanya dengan `autoDensity` menyala; tanpa itu elemen canvas tampil pada ukuran backing store (2x lebih besar pada resolusi 2). Resize `ResizePlugin` berikutnya mempertahankan resolusi baru. Atur layout dengan `app.screen`, bukan `app.canvas.width` (piksel device).

## Loop render

`TickerPlugin` membuat `app.ticker`, mendaftarkan `app.render()` padanya, dan menambahkan `app.start()` / `app.stop()`. Callback menerima `Ticker`, bukan delta. `autoStart: false` hanya membiarkan ticker berhenti, jadi loop manual memanggil `app.ticker.update(time)` atau `app.render()`, tidak pernah keduanya. Seluruhnya: [ticker](ticker.md).

## CullerPlugin (opt-in)

`extensions.add(CullerPlugin)` sebelum `app.init()` membuat setiap render men-cull `app.stage` terhadap layar; hanya objek dengan `cullable = true` yang di-cull, dan secara default dengan transform frame sebelumnya. Setup dan lag satu frame: [performance](performance.md#culling).

## Plugin Application kustom

Daftarkan class dengan `static extension = ExtensionType.Application` serta `init` / `destroy` statis. Keduanya berjalan dengan `this` terikat ke Application, jadi `this.renderer` dan `this.stage` tersedia.

```ts
import {
  Application,
  ExtensionType,
  extensions,
  type ApplicationOptions,
} from "pixi.js";

class FpsOverlay {
  public static extension = ExtensionType.Application;

  public static init(this: Application, options: Partial<ApplicationOptions>) {
    // berjalan di dalam app.init() setelah renderer ada; pasang prop/method ke `this`
  }

  public static destroy(this: Application) {
    // berjalan di dalam app.destroy(); bongkar yang dipasang init
  }
}

extensions.add(FpsOverlay);
```

Plugin berinisialisasi menurut `extension.priority` menurun (urutan pendaftaran memecah seri; bawaan memakai default) dan destroy dalam urutan terbalik. Plugin yang membungkus `this.render` harus berinisialisasi sebelum `TickerPlugin`, yang menangkap `render` saat menambahkannya ke ticker; beri prioritas positif (`static extension = { type: ExtensionType.Application, priority: 10 }`), seperti `CullerPlugin`. Opsi plugin bertipe memperluas `PixiMixins.ApplicationOptions`:

```ts
import type { Application } from "pixi.js";

declare const app: Application;

declare global {
  namespace PixiMixins {
    interface ApplicationOptions {
      fpsOverlay?: { visible?: boolean };
    }
  }
}

await app.init({ fpsOverlay: { visible: true } });
```

`ResizePlugin`, `TickerPlugin`, dan `CullerPlugin` bawaan memakai kontrak yang sama. Meng-import `Application` mendaftarkan `ResizePlugin` dan `TickerPlugin`, jadi keduanya tetap bekerja dengan `skipExtensionImports: true` (lihat [environments: build kustom](environments.md#build-kustom)).
