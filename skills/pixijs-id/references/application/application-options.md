# application-options

Setiap opsi yang diterima `app.init(options)`, beserta default dan perilaku v8 di baliknya. Opsi tanpa default tidak diatur kecuali Anda mengirimnya. Opsi-opsi itu bergabung dari `AutoDetectOptions` (renderer), `PixiMixins.ApplicationOptions` (plugin), dan opsi masing-masing sistem renderer.

## Tampilan / canvas

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `width` / `height` | `number` | `800` / `600` | Piksel CSS. |
| `canvas` | `ICanvas` | — | `HTMLCanvasElement` atau `OffscreenCanvas` yang sudah ada untuk di-render. `view` adalah aliasnya, deprecated sejak 8.0.0. |
| `resolution` | `number` | `1` | Device pixel ratio. Ubah kemudian dengan `app.renderer.resize(w, h, resolution)` atau `app.renderer.resolution = n`. |
| `autoDensity` | `boolean` | `false` | Mengatur ukuran CSS canvas agar `width`/`height` tetap dalam piksel CSS sementara backing store mengikuti `resolution`. Diabaikan pada `OffscreenCanvas`. Saat runtime ia adalah `app.renderer.view.autoDensity`; `app.renderer.autoDensity` tidak ada. |
| `antialias` | `boolean` | `false` | MSAA bila didukung. Di WebGL dengan `useBackBuffer: true` ia berlaku pada back buffer, bukan konteks. |
| `depth` | `boolean` | — | Depth buffer untuk view utama. Selalu menyala untuk WebGL. |
| `transient` | `boolean` | `false` | Hanya WebGPU, dengan `antialias`. Membuang buffer depth/stencil multisample canvas di akhir setiap pass, dan buffer warnanya pada GPU yang bukan tile-based (GPU tile-based sudah membuang warna). Hanya untuk app yang tidak pernah membuka kembali pass canvas sambil masih butuh depth atau stencil: tidak ada filter atau mask yang kembali padanya, tidak ada render dengan `clear: false`. |
| `format` | `TEXTURE_FORMATS` | — | Hanya WebGPU. Format canvas: `bgra8unorm`, `rgba8unorm`, atau `rgba16float`. Default-nya format pilihan browser, karena format 8-bit lainnya bisa memakan satu salinan layar penuh tambahan setiap frame. Gunakan `rgba16float` untuk canvas HDR. |

## Background

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `backgroundColor` | `ColorSource` | `0x000000` | Warna clear; `ColorSource` apa pun. |
| `background` | `ColorSource` | — | Alias untuk `backgroundColor`; menang bila keduanya diatur. |
| `backgroundAlpha` | `number` | `1` | **Tidak dapat diubah setelah init**: canvas dialokasikan dengan atau tanpa alpha dari nilai ini. Atur `< 1` sekarang bila Anda mungkin butuh transparansi kelak. |
| `clearBeforeRender` | `boolean` | `true` | Matikan hanya bila Anda menggambar background satu frame penuh sendiri. |

## Preferensi renderer

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `preference` | `'webgl' \| 'webgpu' \| 'canvas' \| RendererPreference[]` | `'webgl'` | String = coba dulu, lalu fallback melalui `webgl` → `webgpu` → `canvas`. Array = coba hanya renderer yang terdaftar, menurut urutan; yang tidak terdaftar dikecualikan. Lihat [renderers](../core-concepts/renderers.md#bentuk-preferensi). |
| `webgl` / `webgpu` / `canvasOptions` | opsi renderer parsial | — | Hanya diterapkan bila renderer itu terpilih; lihat [override per renderer](#override-per-renderer). |

## Rendering bersama

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `roundPixels` | `boolean` | `false` | Membulatkan posisi vertex ke piksel utuh saat shader; gerakan sub-piksel lambat lalu melangkah satu piksel setiap kali. |
| `skipExtensionImports` | `boolean` | `false` | Melewati dynamic import ekstensi environment (events, filters, accessibility, `DOMContainer`) dan loader renderer; apa yang lalu berhenti diam-diam dan import yang memulihkannya: [environments: build kustom](../environments.md#build-kustom). |
| `hello` | `boolean` | `false` | Mencatat banner versi dan renderer saat init. |
| `failIfMajorPerformanceCaveat` | `boolean` | `false` | Menganggap WebGL tidak didukung pada GPU yang diblokir atau GPU software, jadi `autoDetectRenderer` lanjut ke renderer berikutnya dalam urutan preferensi alih-alih gagal. |
| `bezierSmoothness` | `number` | `0.5` | Tessellation kurva Graphics; lebih tinggi = lebih banyak segitiga. |

## Ticker (TickerPluginOptions)

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `autoStart` | `boolean` | `true` | `false` membiarkan `app.ticker` berhenti, tetapi `app.render` tetap terdaftar padanya, jadi `app.ticker.update()` atau `app.start()` tetap me-render. Tidak berpengaruh dengan `sharedTicker: true` (`Ticker.shared` memulai dirinya sendiri); panggil `app.stop()` setelah init sebagai gantinya. |
| `sharedTicker` | `boolean` | `false` | Gunakan `Ticker.shared` alih-alih ticker per app; menyinkronkan beberapa app, kehilangan start/stop per app. |

Loop manual dan API ticker: [ticker](../ticker.md#siklus-hidup-app-dan-rendering-manual).

## Resize (ResizePluginOptions)

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `resizeTo` | `Window \| HTMLElement` | `null` | `window` memakai viewport; elemen memakai `clientWidth`/`clientHeight`. |

Plugin hanya mendengarkan `resize` pada `window`; resize ke elemen yang berubah ukuran sendiri, dan mengatur layout saat resize: [application](../application.md#resizeplugin).

## Culler (CullerPluginOptions)

Opt-in: opsi ini tidak berpengaruh sampai `extensions.add(CullerPlugin)`.

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `culler.updateTransform` | `boolean` | `false` (secara efektif) | Harus `true` untuk memperbarui transform sebelum culling; selain itu bounds cull tertinggal satu frame untuk objek bergerak. |

```ts
import { Application, CullerPlugin, extensions } from "pixi.js";

declare const app: Application;

extensions.add(CullerPlugin);

await app.init({ culler: { updateTransform: true } });
```

## Event

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `eventMode` | `'none' \| 'passive' \| 'auto' \| 'static' \| 'dynamic'` | `'passive'` | Mode interaksi default untuk setiap container. Lihat [events](../events.md). |
| `eventFeatures.move` | `boolean` | `true` | `pointermove`/`mousemove`/`touchmove` dan `pointerover`/`pointerout`. |
| `eventFeatures.globalMove` | `boolean` | `true` | `globalpointermove`/`globalmousemove`/`globaltouchmove` tanpa memedulikan target hit. Mahal; matikan bila tidak dipakai. |
| `eventFeatures.click` | `boolean` | `true` | `pointerdown`/`pointerup`/`click`/`tap`. |
| `eventFeatures.wheel` | `boolean` | `true` | `wheel`. |

## Aksesibilitas

`accessibilityOptions` top-level; API lengkapnya ada di [accessibility](../accessibility.md).

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `accessibilityOptions.enabledByDefault` | `boolean` | `false` | Aktifkan overlay segera alih-alih menunggu Tab. |
| `accessibilityOptions.debug` | `boolean` | `false` | Tampilkan div overlay. |
| `accessibilityOptions.activateOnTab` | `boolean` | `true` | Aktifkan overlay saat Tab. |
| `accessibilityOptions.deactivateOnMouseMove` | `boolean` | `true` | Nonaktifkan overlay saat mouse bergerak. |

## Opsi khusus WebGL

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `context` | `WebGL2RenderingContext \| null` | `null` | Gunakan konteks yang sudah ada. |
| `powerPreference` | `'high-performance' \| 'low-power'` | `undefined` | Bila dihilangkan, PixiJS mengirim `'default'` ke konteks; `'default'` tidak dapat diatur dari kode pengguna. |
| `premultipliedAlpha` | `boolean` | `true` | Memberitahu compositor bahwa buffer-nya premultiplied; mengubah hitungan blending. |
| `preserveDrawingBuffer` | `boolean` | `false` | Diperlukan agar `canvas.toDataURL()` / `canvas.toBlob()` dapat menangkap frame sembarang. |
| `preferWebGLVersion` | `1 \| 2` | `2` | WebGL1 adalah fallback legacy. |
| `multiView` | `boolean` | `false` | Render ke beberapa canvas dari satu renderer. |
| `useBackBuffer` | `boolean` | `false` | Render ke tekstur perantara. Diperlukan untuk advanced blend mode dan filter yang men-sample backdrop; mengaktifkan `antialias` pada back buffer terlepas dari konteks. |

## Opsi khusus WebGPU

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `powerPreference` | `'high-performance' \| 'low-power'` | `undefined` | Hint untuk `requestAdapter()`. |
| `forceFallbackAdapter` | `boolean` | `false` | Adapter software; hanya untuk pengujian. |
| `tileBasedGpu` | `boolean` | `undefined` | Meng-override apakah PixiJS menganggap GPU sebagai tile-based untuk target ber-antialias. Bila tidak diatur, dinilai dari `adapter.info.vendor`. |
| `gpu` | `{ adapter, device }` | — | `GPUAdapter` + `GPUDevice` yang sudah dibuat, mis. dipakai bersama engine lain. |

## Garbage collection (pengumpulan sampah)

Waktu dalam milidetik.

| Opsi | Tipe | Default | Catatan |
| --- | --- | --- | --- |
| `gcActive` | `boolean` | `true` | Garbage collector renderer terpadu. |
| `gcMaxUnusedTime` | `number` | `60000` | Berapa lama resource dapat tidak dipakai sebelum dikumpulkan. |
| `gcFrequency` | `number` | `30000` | Seberapa sering sweep berjalan. |

Opsi `TextureGCSystem` / `RenderableGCSystem` yang lebih lama masih bekerja tetapi mencatat peringatan deprecation:

| Opsi | Deprecated sejak | Pengganti |
| --- | --- | --- |
| `textureGCActive` | 8.15.0 | `gcActive` |
| `textureGCMaxIdle` | 8.15.0 | `gcMaxUnusedTime` (nilai lama dalam frame; baru dalam ms) |
| `textureGCCheckCountMax` | 8.15.0 | `gcFrequency` (frame → ms) |
| `textureGCAMaxIdle` | 8.3.0 | `textureGCMaxIdle` (perbaikan typo) → kini `gcMaxUnusedTime` |
| `renderableGCActive` | 8.15.0 | `gcActive` |
| `renderableGCMaxUnusedTime` | 8.15.0 | `gcMaxUnusedTime` |
| `renderableGCFrequency` | 8.15.0 | `gcFrequency` |

## Override per renderer

`webgl`, `webgpu`, dan `canvasOptions` bergabung di atas opsi top-level setelah renderer terpilih diketahui, dan dilepas sebelum opsi mencapai renderer:

```ts
import type { Application } from "pixi.js";

declare const app: Application;

await app.init({
  antialias: false,
  webgl: { antialias: true, useBackBuffer: true },
  webgpu: { antialias: true },
});
```

Bila WebGL menang, renderer melihat `antialias: true` + `useBackBuffer: true`; bila WebGPU menang, hanya `antialias: true`.
