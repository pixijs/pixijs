# performance

FPS, draw call, dan memori GPU: teardown, GC tekstur, `PrepareSystem`, `cacheAsTexture`, batching, culling, biaya filter, dan kemenangan GPU level rendah.

## Teardown dan memori

```ts
declare const badge: Container;

const sprite = new Sprite(await Assets.load<Texture>("character.png"));
sprite.destroy(); // mempertahankan tekstur untuk sprite lain
await Assets.unload("character.png"); // setelah tidak ada yang memakainya: membuang entri cache dan tekstur GPU

const baked = new Sprite(app.renderer.generateTexture(badge));
baked.destroy({ texture: true, textureSource: true }); // tekstur yang Anda buat dan tidak dipakai yang lain
```

Opsi destroy (`{ children: true }` vs `destroy(true)`) ada di [scene-container](scene-container.md#destroy). Objek yang Anda bangun untuk rendering kustom membersihkan dengan cara yang sama: panggil `geometry.destroy()` dan `renderTarget.destroy()` pada yang Anda buat. Menghancurkan container juga menghancurkan batcher ter-cache untuk render group-nya. Bongkar app yang akan Anda buat ulang di tab yang sama dengan `app.destroy({ releaseGlobalResources: true })`; lihat [application](application.md#siklus-hidup-construct-init-render-destroy).

Menghancurkan banyak tekstur dalam satu frame menyebabkan freeze yang terlihat; sebar melintasi frame (mis. 5 per frame dari callback ticker). Pool objek yang sering muncul (toggle `visible`, reset properti) alih-alih menghancurkan dan membuatnya ulang.

### Garbage collection tekstur

`GCSystem` otomatis mengumpulkan tekstur dan resource GPU tak terpakai (termasuk bind group WebGPU). Default, dalam milidetik: memeriksa setiap 30 000, menghapus resource yang idle selama 60 000. Atur saat init; properti `textureGC.*` deprecated sejak 8.15.0:

```ts
await app.init({ gcActive: true, gcMaxUnusedTime: 120_000, gcFrequency: 60_000 });
```

`texture.source.unload()` membebaskan memori GPU tekstur segera.

### PrepareSystem

`renderer.prepare` hanya ada setelah `import "pixi.js/prepare"`: ia tidak ada dalam bundle default, jadi selalu import secara eksplisit. Tanpa itu, tekstur ter-upload pada render pertama dan frame tersendat.

```ts
import "pixi.js/prepare";

app.stop();
await app.renderer.prepare.upload(app.stage); // Container (tekstur, teks, graphics dalam subtree) atau resource individual
app.start();
```

## Render group untuk scene besar atau menggeser

Dunia besar yang menggeser, atau layer UI yang meluncur atau memudar sebagai kesatuan, masuk ke `new Container({ isRenderGroup: true })`: memindahkan root-nya memakan satu matriks, child tetap tajam dan dapat beranimasi, tidak seperti `cacheAsTexture`. Gunakan beberapa grup besar, bukan satu per objek. Lihat [render-groups](scene-core-concepts/render-groups.md).

## cacheAsTexture untuk performa

`cacheAsTexture()` me-render subtree container ke satu tekstur (secara internal ia membuat render group), memotong draw call untuk banyak child statis, filter mahal, atau subtree besar yang jarang berubah.

```ts
panel.cacheAsTexture(true); // atau cacheAsTexture({ resolution: 2, antialias: true })
panel.updateCacheTexture(); // wajib setelah mengubah child
panel.destroy(); // membebaskan tekstur cache; tidak perlu cacheAsTexture(false) lebih dulu
```

Ia memakan memori GPU untuk tekstur. Menyalakan dan mematikannya meng-cache ulang setiap kali, dan meng-cache container jarang memberi sedikit keuntungan. Menggabungkannya dengan mask rapuh ([masking](scene-core-concepts/masking.md)). Jaga container ter-cache di bawah ukuran tekstur maksimum GPU (biasanya 4096 atau lebih besar; tekstur di atas 4096px pada sumbu mana pun gagal di beberapa GPU mobile). Tidak ada properti PixiJS yang mengekspos batasnya; tanyakan backend:

```ts
const maxTextureSize = renderer.name === "webgpu"
  ? (renderer as WebGPURenderer).gpu.device.limits.maxTextureDimension2D
  : (renderer as WebGLRenderer).gl.getParameter(WebGL2RenderingContext.MAX_TEXTURE_SIZE);
```

## Optimasi batching

Sprite, Graphics kecil, Mesh kecil (100 vertex atau kurang), Text, dan BitmapText semuanya berbagi batcher default, jadi mencampur tipe itu dalam urutan child **tidak** memecah batch di v8. Pecah batch terjadi pada:

- Sumber tekstur berbeda lebih banyak daripada batas per batch (`renderer.limits.maxBatchableTextures`, biasanya 16); frame spritesheet berbagi satu sumber.
- Perubahan blend mode: child `add / normal / add / normal` memakan 4 draw call, `normal / normal / add / add` memakan 2. Kelompokkan menurut blend mode.
- Perubahan topologi.
- Objek tak dapat di-batch: filter, mask, `ParticleContainer`, `Mesh`/`Graphics` shader kustom, Graphics atau Mesh besar, batas render group.

Namai sheet setengah resolusi dengan suffix `@0.5x` agar PixiJS menskalakannya otomatis.

String per frame milik `BitmapText`; biaya update per class teks ada di [scene-text](scene-text.md#perbandingan-biaya-update). `text.resolution = 1` menurunkan memori GPU `Text` di display high-DPI.

### Graphics

Graphics tercepat bila bentuknya tidak berubah (transform, alpha, dan tint boleh). Ia men-batch seperti Sprite selama geometri tertessellate-nya tetap di bawah 200 vertex (kurva dan stroke menambah banyak); `context.batchMode = 'batch' | 'no-batch'` memaksa salah satu cara. Baking Graphics statis kompleks menjadi tekstur:

```ts
declare const complex: Graphics;
const sprite = new Sprite(app.renderer.generateTexture(complex));
// Tekstur dipotong ke bounds lokal: pulihkan offset-nya.
const b = complex.getLocalBounds();
sprite.position.set(complex.x + b.x, complex.y + b.y);
```

Bila hanya bentuk vektor yang butuh tepi halus, `SmoothGraphics` meng-anti-alias-nya di shader dan membiarkan app mempertahankan `antialias: false`; lihat [smooth-graphics](scene-graphics/smooth-graphics.md#performa) untuk biaya batching-nya.

## Culling

Tidak ada yang di-cull secara default: `cullable = true` hanya menandai objek memenuhi syarat. Culling berjalan bila `CullerPlugin` terdaftar (ia men-cull `app.stage` sebelum setiap render) atau bila Anda memanggil `Culler.shared.cull(...)` sendiri:

```ts
declare const uiRoot: Container;
extensions.add(CullerPlugin); // sebelum Application.init
await app.init({ culler: { updateTransform: true } }); // cull dengan transform frame ini

sprite.cullable = true;
// Opsional: persegi panjang dalam ruang lokal objek sendiri (bukan view) yang diuji alih-alih
// bounds global terukurnya; menghemat perhitungan bounds per frame.
sprite.cullArea = new Rectangle(0, 0, 800, 600);

uiRoot.cullableChildren = false; // jangan rekursi ke subtree statis yang selalu terlihat

// Atau cull manual tanpa plugin; false = hitung ulang transform sekarang
Culler.shared.cull(app.stage, app.renderer.screen, false);
```

Kedua jalur memakai world transform dari render sebelumnya kecuali dikatakan lain: plugin secara default, dan `Culler.shared.cull(container, rect)` karena argumen ketiganya `skipUpdateTransform` default `true`. Culling lalu tertinggal satu frame: sebelum render pertama tidak ada di luar layar yang di-cull, dan objek yang bergerak masuk pandangan tetap ter-cull (tak terlihat) selama satu frame. Kirim `culler: { updateTransform: true }` ke `app.init` (`updateTransform: false` berperilaku seperti default), dan `false` sebagai argumen ketiga `cull` manual.

Cull bila terikat GPU; bila terikat CPU pemeriksaan bounds per objek menambah overhead.

## Filter, mask, dan hit testing

- Atur `container.filterArea = new Rectangle(x, y, w, h)` bila Anda tahu bounds-nya; selain itu PixiJS mengukur bounds setiap frame.
- Bebaskan memori filter dengan `container.filters = null`.
- Tekstur filter layar penuh di-pool pada ukuran layar, tetapi padding (default `BlurFilter`) mendorong request melewati layar dan naik ke pangkat dua berikutnya. Atur `blur.repeatEdgePixels = true` (properti, bukan opsi constructor) pada blur layar penuh untuk menjaganya seukuran layar.
- Mask Graphics/Container memakai stencil buffer, mask Sprite satu filter pass ([masking](scene-core-concepts/masking.md)); ratusan mask lambat apa pun tipenya, jadi taruh satu mask bersama pada parent alih-alih satu per child.
- `interactiveChildren = false` pada container tanpa child interaktif, dan `hitArea` pada container besar, melewati hit testing rekursif.

## Kemenangan GPU level rendah

```ts
declare const buffer: Buffer;
declare const bufferImageSource: BufferImageSource;
declare const changedBytes: number, offsetBytes: number;

// render texture ber-antialias satu pass: juga buang depth/stencil MSAA-nya di akhir pass
const rt = RenderTexture.create({ width: 1024, height: 1024, antialias: true, transient: true });

// upload hanya rentang byte berubah dari buffer besar (juga bekerja di WebGL)
buffer.update(changedBytes, offsetBytes);

// upload hanya rentang texel tekstur data (end eksklusif)
bufferImageSource.update(100, 116);
```

Di GPU WebGPU tile-based (`renderer.device.extensions.tileBased`: setiap GPU ponsel dan Apple silicon) buffer warna multisample setiap target ber-antialias sudah dibuang alih-alih ditulis kembali, dan pass yang membuka kembali target memulihkannya dari gambar teresolusi; buffer mungkin sama sekali tidak dialokasikan bila `renderer.device.extensions.transientAttachment` true. PixiJS menilai tile-based dari `adapter.info.vendor`; opsi renderer `tileBasedGpu` meng-override tebakan itu. `transient: true` tambahan membuang buffer depth/stencil multisample, dan buffer warna di GPU lain. Gunakan hanya pada tekstur yang di-render dalam satu pass dan tidak pernah dimasuki lagi dengan `clear: false` atau dibungkus filter atau mask. Untuk urutan draw kustom statis di WebGPU, rekam render bundle sekali dan putar ulang setiap frame; lihat [custom-rendering](custom-rendering.md).
