# filters

Filter bawaan, filter GLSL/WGSL kustom, opsi filter, dan `pixi-filters`.

`container.filters` mengembalikan array beku (atau `undefined` bila tidak pernah diatur). Tambah, hapus, atau urut ulang dengan menetapkan array baru: `c.filters = [...(c.filters ?? []), blur]`. `c.filters.push(blur)` adalah error tipe dan melempar "object is not extensible". Filter dalam array berjalan menurut urutan array.

## Filter bawaan

```ts
import { AlphaFilter, BlurFilter, ColorMatrixFilter, DisplacementFilter, NoiseFilter, Assets, Sprite } from "pixi.js";
import type { Application, Texture } from "pixi.js";

declare const app: Application;
declare const sprite: Sprite;

// transparansi seragam untuk grup, tanpa layering per child
const alpha = new AlphaFilter({ alpha: 0.5 });

// strengthX/strengthY membagi sumbu; membaca `strength` melempar error bila keduanya berbeda.
// kernelSize harus ganjil (5, 7,  9, ... 15)
const blur = new BlurFilter({ strength: 4, quality: 4, kernelSize: 5 });
blur.repeatEdgePixels = true; // hanya properti, bukan opsi constructor

const colorMatrix = new ColorMatrixFilter();
colorMatrix.brightness(1.5, false); // false mengganti matriks
colorMatrix.contrast(0.5, true); // true menggabungkan, dan matriks BARU berjalan lebih dulu: contrast, lalu brightness
colorMatrix.alpha = 0.7; // campuran antara asli dan tertransformasi

const mapTexture = await Assets.load<Texture>("displacement_map.png");
mapTexture.source.addressMode = "repeat"; // membiarkan map bergulir tanpa tepi
const map = new Sprite(mapTexture);
app.stage.addChild(map); // wajib: filter membaca world transform map
const displacement = new DisplacementFilter({ sprite: map, scale: { x: 20, y: 10 } }); // scale: angka atau PointData, default 20
displacement.scale.x = 30; // `scale` adalah Point getter saja; ubah x/y

// seed memilih pola; seed yang sama menghasilkannya lagi
const noise = new NoiseFilter({ noise: 0.5, seed: Math.random() });

sprite.filters = [blur, colorMatrix];
```

**Urutan ColorMatrixFilter.** `cm.A(..., false); cm.B(..., true);` menerapkan B ke warna lebih dulu dan A kedua. Untuk "A lalu B", panggil `cm.B(..., false); cm.A(..., true);`, atau gunakan dua filter `[a, b]`. Preset lain: `tint`, `hue`, `saturate`, `desaturate`, `greyscale`/`grayscale`, `blackAndWhite`, `negative`, `sepia`, `technicolor`, `polaroid`, `kodachrome`, `browni`, `vintage`, `colorTone`, `night`, `predator`, `lsd`, `reset`; akses mentah lewat `cm.matrix` (20 elemen).

**Map DisplacementFilter harus berada di scene.** World transform sprite map yang terlepas tidak pernah diperbarui, jadi memindahkannya (`map.x += 1` setiap tick) tidak pernah memindahkan distorsi. Filter mengatur `renderable` map ke false, jadi menambahkannya ke stage tidak menggambarnya. Animasikan dengan memindahkan sprite map. Filter hanya membaca `worldTransform` dan `texture` map, jadi map harus `Sprite`: `tilePosition` `TilingSprite` tidak pernah dibaca.

## Filter kustom

Tidak ada vertex shader default: `gl.vertex` wajib. Kirim `defaultFilterVert` yang diekspor. `Filter.from({ gl: { fragment } })` fragment saja gagal type-check dan melempar "Cannot read properties of undefined (reading 'substring')".

```ts
import { Filter, defaultFilterVert } from "pixi.js";
import type { Application, Sprite } from "pixi.js";

declare const app: Application;
declare const sprite: Sprite;

const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform highp vec4 uInputClamp;
uniform float uTime;

void main() {
  // 0..1 melintasi area terfilter (vTextureCoord tidak)
  vec2 local = vTextureCoord * uInputSize.xy / uOutputFrame.zw;
  vec2 offset = vec2(sin(local.y * 20.0 + uTime) * 4.0, 0.0) * uInputSize.zw; // goyangan 4px
  finalColor = texture(uTexture, clamp(vTextureCoord + offset, uInputClamp.xy, uInputClamp.zw));
}
`;

const filter = Filter.from({
  gl: { vertex: defaultFilterVert, fragment },
  resources: {
    timeUniforms: { uTime: { value: 0, type: "f32" } },
  },
});

sprite.filters = [filter];

app.ticker.add((ticker) => {
  filter.resources.timeUniforms.uniforms.uTime += 0.04 * ticker.deltaTime;
});
```

`Filter.from` adalah statis milik Filter sendiri (bukan `Shader.from` warisan) dan mengembalikan `Filter`. Bentuk panjangnya adalah `new Filter({ glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment }), resources })`.

Mem-porting filter v7: `new Filter(vertex, fragment, uniforms)` menjadi objek opsi di atas, `filter.uniforms.x` menjadi `filter.resources.{group}.uniforms.x`, dan di GLSL `uSampler` menjadi `uTexture` (nama v7 tidak diikat di v8), `varying` menjadi `in`, `texture2D` menjadi `texture`, `gl_FragColor` menjadi `out vec4 finalColor`.

Aturan shader filter:

- **`uTexture` memuat warna premultiplied, dan `finalColor` dikomposit sebagai premultiplied.** Jaga `rgb` pada atau di bawah `a`: balik dengan `vec4(c.a - c.rgb, c.a)`, bukan `vec4(1.0 - c.rgb, c.a)`, yang mengubah piksel transparan di dalam area filter menjadi putih. Untuk hitungan warna lurus, gunakan `c.rgb / max(c.a, 1e-4)` dan kalikan hasilnya dengan `a` lagi sebelum menulisnya.
- **Output dipotong ke bounds objek plus `padding`** (default 0). Shader yang menggambar di luar bentuk (glow, outline, bayangan, offset wave) butuh `padding` setidaknya jangkauannya dalam piksel, atau efek berhenti di bounds.
- **`vTextureCoord` bukan 0..1 melintasi objek.** Tekstur input berasal dari pool dan lebih besar daripada area terfilter, jadi `vTextureCoord` berjalan dari 0 ke `uOutputFrame.zw / uInputSize.xy`; gradien yang digerakkannya berhenti kurang jauh dan berubah menurut ukuran objek. Untuk koordinat ternormalisasi melintasi area terfilter (bounds objek plus padding) gunakan `vTextureCoord * uInputSize.xy / uOutputFrame.zw`. Sample dengan `vTextureCoord` itu sendiri, dan clamp sample offset ke `uInputClamp` agar tidak membaca melewati area terfilter.
- **Deklarasikan `uInputSize`, `uOutputFrame`, dan `uOutputTexture` sebagai `uniform highp vec4` dalam fragment shader.** Vertex shader mendeklarasikannya highp dan GlProgram memberi stage fragment mediump secara default; ketidakcocokan gagal link ("Precisions of uniform ... differ") dan objek terfilter hilang.
- `filterVertexPosition()` dan `filterTextureCoord()` adalah fungsi di dalam `defaultFilterVert`; fragment shader tidak dapat memanggilnya.
- Uniform masuk `resources` dengan tipe eksplisit. Tekstur adalah resource-nya sendiri: `uMap: texture.source`, di-key menurut nama sampler.

Uniform filter global, semua `vec4`, diatur sistem filter untuk setiap pass:

| Uniform | Nilai |
| --- | --- |
| `uInputSize` | ukuran tekstur input `(w, h, 1/w, 1/h)`; `zw` adalah satu piksel dalam satuan UV |
| `uOutputFrame` | area terfilter `(x, y, w, h)` dalam output |
| `uInputClamp` | rentang UV valid `(minU, minV, maxU, maxV)` input |
| `uInputPixel` | ukuran input dalam piksel fisik (resolusi diterapkan) |
| `uOutputTexture` | ukuran target output, dipakai vertex shader |

Filter yang butuh tekstur scratch atau menggabungkan dua pass (bloom: blur salinan, tambahkan ke asli) meng-override `apply()` dan meminjam tekstur dari `TexturePool`; `filterManager.getFilterTexture()` v7 hilang. Baca [filters/multi-pass.md](filters/multi-pass.md) sebelum menulisnya.

### WebGPU juga butuh program WGSL

**Bila filter aktif apa pun pada container tidak punya program untuk renderer aktif, setiap filter pada container itu dilewati, tanpa error.** `Application` memilih WebGL secara default, jadi filter gl saja bekerja sampai app berjalan dengan `preference: "webgpu"`. Paksa `preference: "webgl"`, atau kirim juga `gpu: { vertex: { source, entryPoint }, fragment: { source, entryPoint } }`. Tidak ada vertex shader WGSL default: satu sumber WGSL menyediakan kedua entry point dan mendeklarasikan global filter di `@group(0)`. Salin kerangka di [filters/wgsl-filter.md](filters/wgsl-filter.md).

### Men-sample konten di belakang filter

Atur `blendRequired: true` dan deklarasikan `uniform sampler2D uBackTexture;`; PixiJS menyalin piksel tujuan ke dalamnya sebelum menjalankan filter:

```ts
import { Filter, defaultFilterVert } from "pixi.js";

const multiplyBehind = Filter.from({
  gl: {
    vertex: defaultFilterVert,
    fragment: `
      in vec2 vTextureCoord;
      out vec4 finalColor;
      uniform sampler2D uTexture;
      uniform sampler2D uBackTexture;

      void main() {
        finalColor = texture(uTexture, vTextureCoord) * texture(uBackTexture, vTextureCoord);
      }
    `,
  },
  resources: {},
  blendRequired: true,
});
```

Di WebGL ini butuh `await app.init({ useBackBuffer: true })`; tanpa itu PixiJS melewati **setiap** filter pada container itu, termasuk filter lain dalam array (build dev memberi peringatan setiap frame). WebGPU selalu punya back buffer. `blendRequired` memakan satu salinan GPU tambahan setiap frame, jadi aktifkan hanya bila shader membaca `uBackTexture`. Filter komunitas yang mengaturnya butuh opsi init yang sama.

## Opsi filter

Array `filters` me-render setiap pass pada resolusi **terendah** di antara filter aktifnya (`'inherit'` dihitung sebagai resolusi target), jadi satu filter yang dibiarkan pada default `1` membuat seluruh rantai low-res di layar high-DPI. Padding bertambah melintasi daftar.

```ts
import { Filter, GlProgram, Rectangle, defaultFilterVert } from "pixi.js";
import type { Application, Container, Sprite } from "pixi.js";

declare const fragment: string;
declare const app: Application;
declare const container: Container;
declare const sprite1: Sprite;
declare const sprite2: Sprite;

const filter = new Filter({
  glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment }),
  resources: {},
  resolution: "inherit", // default 1, walau pada renderer resolusi-2; 'inherit' cocok dengan target
  padding: 10, // default 0
  antialias: "off", // default 'off'. 'on' | 'off' | 'inherit'
  blendMode: "normal", // container terfilter mengomposit dengan blendMode filter TERAKHIRnya
  blendRequired: false, // default false
  clipToViewport: true, // default true
});

// melewati pengukuran bounds per frame; koordinat lokal container, konten di luar dipotong
container.filterArea = new Rectangle(0, 0, 800, 600);

// filter hanya mencakup bounds container-nya (plus padding), jadi efek layar penuh pada stage butuh ini
app.stage.filterArea = app.screen;

filter.enabled = false; // toggle tanpa membangun ulang array

// satu instance dapat dipakai bersama
sprite1.filters = [filter];
sprite2.filters = [filter];
```

`container.blendMode` pada container berfilter hanya mengubah cara child-nya menggambar ke input filter; glow aditif adalah `new BlurFilter({ strength: 8, blendMode: "add" })`. Lihat [blend-modes](blend-modes.md#container-berfilter).

## Filter komunitas (pixi-filters)

v8 meng-import filter komunitas dari `pixi-filters/{name}`; package `@pixi/filter-*` hanya v7.

```ts
import { AdjustmentFilter } from "pixi-filters/adjustment";
import { GlowFilter } from "pixi-filters/glow";
import type { Sprite } from "pixi.js";

declare const sprite: Sprite;

sprite.filters = [new AdjustmentFilter({ brightness: 1.2, contrast: 1.1 }), new GlowFilter({ distance: 15, outerStrength: 2 })];
```

Advanced blend mode (`color-burn`, `overlay`, ...) juga berjalan sebagai filter: [blend-modes](blend-modes.md#advanced-blend-mode).
