# custom-rendering

Shader kustom pada mesh: `Shader.from`, program GLSL/WGSL, `UniformGroup`, tekstur sebagai resource, UBO.

## Mesh shader kustom

```ts
import { Mesh, MeshGeometry, Shader, UniformGroup } from "pixi.js";
import type { Application } from "pixi.js";

declare const app: Application;

const vertex = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}`;

const fragment = `
in vec2 vUV;
out vec4 finalColor;

uniform vec4 uColor;           // tint dan alpha mesh, premultiplied
uniform vec4 uWorldColorAlpha; // tint dan alpha render group
uniform float uTime;

void main() {
  finalColor = vec4(vUV, 0.5 + 0.5 * sin(uTime), 1.0) * uColor * uWorldColorAlpha;
}`;

const shader = Shader.from({
  gl: { vertex, fragment },
  resources: {
    uniforms: new UniformGroup({ uTime: { value: 0, type: "f32" } }),
  },
});

const geometry = new MeshGeometry({
  positions: new Float32Array([0, 0, 100, 0, 100, 100, 0, 100]),
  uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
});

const mesh = new Mesh({ geometry, shader });
app.stage.addChild(mesh);

app.ticker.add(() => {
  shader.resources.uniforms.uniforms.uTime = performance.now() / 1000;
});
```

`Shader.from(vertex, fragment, uniforms)` posisional v7 hilang; kirim objek opsi di atas.

`Mesh` menyediakan atribut `aPosition` dan `aUV` (dari `MeshGeometry`; `Geometry` polos memakai nama atribut apa pun yang Anda beri) dan uniform ini: `uProjectionMatrix`, `uWorldTransformMatrix`, `uWorldColorAlpha` (global) serta `uTransformMatrix`, `uColor` (per mesh). Nama v7 `projectionMatrix`, `translationMatrix`, `aVertexPosition`, dan `aTextureCoord` tidak disediakan, jadi shader v7 tidak menggambar apa pun. `mesh.tint` dan `mesh.alpha` hanya mencapai shader kustom lewat `uColor`; kalikan dengannya atau keduanya diabaikan.

Tulis warna premultiplied: blend default adalah `ONE, ONE_MINUS_SRC_ALPHA`, dan tekstur di-premultiply saat upload. `vec4(1.0, 0.0, 0.0, 0.5)` menambahkan merah penuh di atas separuh background (terlalu terang); merah setengah transparan adalah `vec4(vec3(1.0, 0.0, 0.0) * 0.5, 0.5)`.

`mesh.texture` (dan opsi `texture`) hanya memberi makan shader mesh default. Dengan `shader` kustom ia tidak pernah diikat, dan sampler membaca tekstur apa pun yang terakhir diikat ke unit 0. Kirim sebagai resource ([di bawah](#tekstur-sebagai-resource)).

`geometry.indexCount = n` menggambar prefix index buffer hanya di jalur tak ter-batch; mesh shader kustom tidak pernah di-batch, jadi ia selalu berlaku ([mesh](scene-mesh/mesh.md#menggambar-sebagian-index-buffer)).

Di WGSL nilai yang sama adalah `@group(0) @binding(0) var<uniform> globalUniforms: GlobalUniforms;` (`uProjectionMatrix`, `uWorldTransformMatrix`: `mat3x3<f32>`, `uWorldColorAlpha`: `vec4<f32>`, `uResolution`: `vec2<f32>`) dan `@group(1) @binding(0) var<uniform> localUniforms: LocalUniforms;` (`uTransformMatrix`: `mat3x3<f32>`, `uColor`: `vec4<f32>`, `uRound`: `f32`), dengan field struct itu dalam urutan tersebut. Resource Anda sendiri mulai di `@group(2)`.

## Program WebGL dan WebGPU

```ts
import { Shader } from "pixi.js";

declare const glVertex: string;
declare const glFragment: string;
declare const wgslSource: string; // satu sumber memuat kedua entry point

const shader = Shader.from({
  gl: { vertex: glVertex, fragment: glFragment },
  gpu: {
    vertex: { entryPoint: "mainVert", source: wgslSource }, // harus cocok dengan nama fungsi @vertex
    fragment: { entryPoint: "mainFrag", source: wgslSource },
  },
  resources: {},
});
```

Dengan hanya `gl`, shader hanya WebGL: di bawah WebGPU `Mesh` yang memakainya dilewati tanpa error (build dev memberi peringatan "Mesh shader has no gpuProgram"). Dengan hanya `gpu`, ia hanya WebGPU. Bitmask `compatibleRenderers` diatur otomatis.

**Versi GLSL.** `GlProgram` **tidak** menyuntikkan `#version 300 es` otomatis; ia memilih dialek dari sumber **fragment** saja. Bila fragment memuat `#version 300 es` (di mana pun; whitespace di awal boleh), PixiJS menghapus baris itu dari kedua stage dan menyisipkannya kembali di depan, jadi keduanya ter-compile sebagai GLSL ES 3.0; `defaultFilterVert` dan vertex shader tanpa versi lain ikut dipromosikan. Selain itu kedua stage mendapat makro kompatibilitas WebGL1 (`in` ke `attribute`/`varying`, `texture` ke `texture2D`, `finalColor` ke `gl_FragColor`) dan ter-compile sebagai GLSL ES 1.0, di mana `texelFetch`, sampler integer, `uint`, `layout`, dan output ganda gagal. Tulis `#version 300 es` sebagai baris pertama kedua shader. Bila ada di vertex shader tetapi hilang dari fragment, kompilasi gagal ("#version directive must occur before anything else").

**Presisi.** `GlProgram` selalu menyuntikkan presisi default (`highp` vertex, `mediump` fragment) dan nama program. Ia juga mendeklarasikan `highp` untuk tipe sampler yang tidak diberi default oleh GLSL ES 3.0 (`usampler2D`, `isampler2D`, `sampler2DArray`, `sampler3D`, dan lainnya), jadi Anda tidak butuh baris presisi untuknya; yang Anda tulis sendiri dipertahankan. `sampler2D` dan `samplerCube` mempertahankan default `lowp`-nya.

## Uniform

Setiap uniform butuh pasangan `{ value, type }` eksplisit: `new UniformGroup({ uTime: 1 })` adalah error tipe dan melempar `TypeError` saat konstruksi ("Cannot create property 'name' on number"). String tipe dan format nilai: [custom-rendering/uniform-types.md](custom-rendering/uniform-types.md). Objek polos dalam `resources` (`myUniforms: { uTime: { value: 0, type: "f32" } }`) otomatis dibungkus menjadi `UniformGroup`.

Perbarui lewat `shader.resources.{group}.uniforms.{name}`. Grup yang dibuat dengan `isStatic: true` hanya meng-upload bila Anda memanggil `group.update()` setelah mengubah nilai.

### Mode UBO (Uniform Buffer Object)

`ubo: true` membuat WebGL meng-upload grup sebagai uniform block (WebGL2), jadi GLSL harus mendeklarasikan `uniform Block { ... };` yang cocok; deklarasi `uniform float` polos berhenti menerima nilai. WebGPU selalu meng-upload `UniformGroup` sebagai uniform buffer, jadi grup polos bekerja di kedua renderer; Anda tidak butuh `ubo: true` untuk WebGPU.

```ts
import { UniformGroup } from "pixi.js";

const ubo = new UniformGroup(
  {
    uProjection: { value: new Float32Array(16), type: "mat4x4<f32>" },
    uAlpha: { value: 1.0, type: "f32" },
  },
  { ubo: true, isStatic: true },
);

ubo.uniforms.uAlpha = 0.5;
ubo.update();
```

- Skalar dan vektor `f32`, `i32`, dan `u32` didukung. Matriks hanya float.
- Sampler/tekstur tidak dapat masuk UBO.
- Nama UniformGroup dalam resources harus persis sama dengan nama blok UBO dalam shader.
- Struktur dan urutan harus persis sama dengan layout shader; ketidakcocokan mengacaukan rendering tanpa error.

Kode sinkronisasi uniform dihasilkan dengan `new Function`: di bawah CSP tanpa `unsafe-eval`, membuat renderer apa pun (WebGL atau WebGPU) melempar error kecuali `import "pixi.js/unsafe-eval"` berjalan lebih dulu ([environments](environments.md)).

## Tekstur sebagai resource

Tekstur adalah resource, bukan uniform (v7 menaruhnya dalam objek uniform). Kirim `source` dan `style` tekstur sebagai entri top-level terpisah:

```ts
import { Shader, UniformGroup } from "pixi.js";
import type { Texture } from "pixi.js";

declare const vertSrc: string;
declare const fragSrc: string;
declare const texture: Texture;
declare const otherTexture: Texture;

const shader = Shader.from({
  gl: { vertex: vertSrc, fragment: fragSrc },
  resources: {
    uTexture: texture.source,
    uSampler: texture.source.style,
    myUniforms: new UniformGroup({ uAlpha: { value: 1.0, type: "f32" } }),
  },
});

shader.resources.uTexture = otherTexture.source; // tukar saat runtime
```

Resource adalah map key-value datar. Di WGSL setiap key harus sama dengan nama variabel binding (`var<uniform> myUniforms`, `var uTexture`); key yang tidak cocok tidak pernah diikat. Di GLSL key tekstur harus sama dengan nama uniform sampler, key `UniformGroup` polos bebas (nama member-nya harus cocok dengan deklarasi `uniform`), dan key grup UBO harus sama dengan nama blok uniform.

## Filter kustom

Filter adalah shader yang digambar di atas output render container: `Filter.from({ gl: { vertex: defaultFilterVert, fragment }, resources })`. Jebakannya (tidak ada vertex shader default, rentang `vTextureCoord`, uniform `highp`, filter gl saja di WebGPU, warna premultiplied, men-sample backdrop dengan `blendRequired`) ada di [filters](filters.md#filter-kustom).

## Fitur GPU lanjutan

Baca [custom-rendering/advanced-gpu.md](custom-rendering/advanced-gpu.md) bila tugas butuh salah satu ini:

- **Upload parsial**: `buffer.update(sizeInBytes, offsetInBytes)`; `bufferImageSource.update(startTexel, endTexel)`.
- **Jumlah vertex/indeks, winding, culling**: `geometry.vertexCount` (menggantikan `getSize()` yang deprecated), `geometry.indexCount` dengan `batchMode`, `state.clockwiseFrontFace`, `cullMode`.
- **Konstanta override WGSL** (WebGPU): `Shader.from({ gpu, resources, overrides: { STEPS: 8 } })`.
- **Layout bind group kustom** (WebGPU): `gpuLayout` dari `generateGpuLayoutGroups(extractStructAndGroups(source))`.
- **Sampling depth** (WebGPU): `new TextureView(depth, { aspect: "depth-only" })` dengan attachment `depthReadOnly`.
- **Tekstur integer**: `rgba32uint` dll., `usampler2D`/`texelFetch`, `texture_2d<u32>`/`textureLoad`.
- **Beberapa color attachment**: `colorAttachments` dengan format campuran (`rgba16float`, `rg16float`, `r32uint`); draw hanya menulis attachment yang output `@location(n)` / `layout(location = n) out`-nya dimiliki shader, attachment integer tidak pernah blend, setiap attachment clear ke `clearValue`-nya sendiri kecuali ia mengatakan `loadOp: "load"`.
- **Tekstur 3D dan array**: `depth` / `arrayLayerCount`, `sampler3D`/`texture_3d<f32>`, `sampler2DArray`, me-render ke satu slice dengan `layer`.
- **Storage texture** (WebGPU): `storage: true`, `getGpuSource(source).createView()`.
- **Render bundle** (WebGPU): `encoder.beginBundle()` / `endBundle()` / `executeBundle()`, `isBundleValid()`.
- **Tekstur scratch pool**: `TexturePool.getOptimalTexture({ width, height, ... })`, `returnTexture()`.
- **`Batcher` kustom** dan **`InstructionPipe` kustom** (`destroyInstructionSet`) yang didaftarkan lewat ekstensi.
