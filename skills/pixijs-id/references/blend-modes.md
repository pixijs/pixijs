# blend-modes

Pewarisan `blendMode` dan root render, menghapus, container berfilter, dan mode lanjutan berbasis filter.

## Mode standar

`"normal"`, `"add"`, `"multiply"`, `"screen"`, `"erase"`, `"none"` (menimpa tujuan), `"min"`, `"max"`, plus `"inherit"`, yang merupakan nilai default sebenarnya. Mode ini memakai persamaan blend GPU dan tidak butuh import. `min`/`max` butuh WebGL2, WebGL1 dengan `EXT_blend_minmax`, atau WebGPU. `BLEND_MODES.ADD` v7 adalah string `"add"`: `BLEND_MODES` hanya tipe di v8, jadi meng-import-nya sebagai nilai gagal (TS2693, dan import modul ES gagal terhubung).

Setiap perubahan blend-mode memecah batch, jadi kelompokkan sibling menurut mode; lihat [performance](performance.md#optimasi-batching).

## Pewarisan dan root render

Setiap child meresolusi `"inherit"` selama update transform ke mode teresolusi parent-nya. Child container `"add"` karena itu menggambar secara aditif; atur `child.blendMode = "normal"` untuk mengeluarkan satu child.

**`blendMode` milik root render sendiri diabaikan.** Container yang dikirim ke `renderer.render({ container, target })` (dan `app.stage`) tidak pernah menerapkan `blendMode`-nya, walau ia `Graphics` atau `Sprite`: brush `"erase"` yang di-render langsung ke tekstur melukis putih alih-alih memotong lubang. Bungkus dalam `Container` polos lalu render wrapper-nya.

**Blend mode tidak mewaris melintasi batas render-group.** Child langsung root render atau container `isRenderGroup: true` meresolusi `"inherit"` ke `"normal"`, mengabaikan `blendMode` container itu dan ancestor-nya. Atur mode pada child-nya sendiri. Container `cacheAsTexture` mengomposit dengan `blendMode`-nya sendiri.

## Layer erase dan paint-out

`erase` menghapus semua yang sudah digambar dalam render target yang sama (objek di bawahnya dan warna background renderer), bukan hanya layer tempat objek penghapus berada. Untuk memotong lubang di satu layer, beri layer itu target-nya sendiri: `layer.filters = [new AlphaFilter()]`, `layer.cacheAsTexture(true)` (panggil `layer.updateCacheTexture()` setelah perubahan), atau `RenderTexture` seperti di bawah. `isRenderGroup` saja tidak mengisolasinya.

Untuk menghapus permanen dari tekstur (scratch-off, fog of war, paint-out), render brush penghapus ke `RenderTexture` dengan `clear: false`, dengan brush sebagai child container yang di-render:

```ts
import { Container, Graphics, RenderTexture, Sprite } from "pixi.js";
import type { Application } from "pixi.js";

declare const app: Application;

const fogTexture = RenderTexture.create({ width: 512, height: 384 });
app.renderer.render({ container: new Graphics().rect(0, 0, 512, 384).fill(0x101820), target: fogTexture });

const fog = new Sprite(fogTexture);
fog.position.set(64, 48);
app.stage.addChild(fog);

const brush = new Graphics().circle(0, 0, 24).fill(0xffffff);
brush.blendMode = "erase";
const brushRoot = new Container(); // blendMode root render sendiri diabaikan, jadi brush adalah child
brushRoot.addChild(brush);

function reveal(globalX: number, globalY: number): void {
  // piksel tekstur di bawah titik, apa pun posisi, skala, rotasi, atau anchor sprite
  const local = fog.toLocal({ x: globalX, y: globalY });
  brush.position.set(local.x + fog.anchor.x * fogTexture.width, local.y + fog.anchor.y * fogTexture.height);
  // render() menghapus target lebih dulu kecuali clear: false
  app.renderer.render({ container: brushRoot, target: fogTexture, clear: false });
}

fog.eventMode = "static";
fog.on("pointermove", (e) => reveal(e.global.x, e.global.y));
```

Brush menggambar dalam piksel tekstur, jadi konversi pointer dengan `toLocal`; mengurangi `fog.x` / `fog.y` meleset begitu sprite di-anchor, diskalakan, atau bersarang.

## Container berfilter

Container dengan `filters` dikomposit oleh **`blendMode` filter terakhirnya** (default `"normal"`). `container.blendMode` hanya mengubah cara child-nya menggambar ke input filter, jadi `container.blendMode = "add"` pada container berfilter tetap menutupi yang ada di belakangnya. Taruh mode pada filter:

```ts
import { BlurFilter, Container } from "pixi.js";

const glow = new Container();
glow.filters = [new BlurFilter({ strength: 8, blendMode: "add" })]; // atau blur.blendMode = "add"
```

## Advanced blend mode

`color-burn`, `color-dodge`, `darken`, `difference`, `divide`, `exclusion`, `hard-light`, `hard-mix`, `lighten`, `linear-burn`, `linear-dodge`, `linear-light`, `luminosity`, `negation`, `overlay`, `pin-light`, `saturation`, `soft-light`, `subtract`, `vivid-light`, `color`. Semuanya filter, diatur lewat properti `blendMode` yang sama, dan butuh tiga hal:

```ts
import "pixi.js/advanced-blend-modes"; // 1. mendaftarkannya
import { Application, Filter, Sprite } from "pixi.js";

declare const sprite: Sprite;

Filter.defaultOptions.resolution = "inherit"; // 3. sebelum render pertama yang memakai mode lanjutan

const app = new Application();
await app.init({ useBackBuffer: true }); // 2. hanya WebGL; WebGPU selalu punya back buffer

sprite.blendMode = "color-burn";
```

1. **Tanpa import**, mode apa pun di luar daftar standar me-render sebagai `normal` tanpa peringatan console.
2. **Tanpa `useBackBuffer: true` di WebGL**, objek me-render dengan blending normal (build dev memberi peringatan setiap frame).
3. **Resolusi.** Filter blend memakai `Filter.defaultOptions`, yang resolusinya default `1`, jadi pada target high-DPI objek ter-blend digambar pada resolusi `1` dan tampak lembut, sementara backdrop dibaca pada resolusi target. Setiap filter blend dibuat saat pemakaian pertama dan di-cache, jadi mengaturnya setelah frame itu tidak berpengaruh. Ia juga mengubah default untuk setiap filter yang dibuat sesudahnya, dengan biaya memori dan runtime lebih besar.

Setiap rentetan objek berurutan dengan advanced mode yang sama menjadi satu filter pass plus satu salinan back buffer, jadi kelompokkan sibling yang berbagi mode.
