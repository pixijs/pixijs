# Fitur GPU lanjutan

API rendering level lebih rendah untuk kode draw kustom. Item bertanda hanya WebGPU diabaikan atau tidak tersedia di renderer WebGL; cabangkan pada `renderer.name === "webgpu"` sebelum mengandalkannya.

## Update buffer parsial

```ts
import { Buffer, BufferUsage } from "pixi.js";

const buffer = new Buffer({
  data: new Float32Array(4096),
  usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
});

buffer.data.set(newVertices, 256);
buffer.update(newVertices.byteLength, 256 * 4); // ukuran dan offset dalam byte
```

`update()` tanpa argumen meng-upload ulang seluruh buffer. Kirim ukuran byte dan offset byte untuk meng-upload hanya rentang yang Anda ubah. Bekerja di WebGL dan WebGPU.

## Upload tekstur parsial

```ts
import { BufferImageSource } from "pixi.js";

const data = new Float32Array(4096 * 64 * 4); // rgba32float: 4 float per texel
const source = new BufferImageSource({ resource: data, width: 4096, height: 64 });

data.fill(1, 100 * 4, 116 * 4); // ubah texel 100 sampai 115
source.update(100, 116); // upload hanya 16 texel itu
```

Texel `i` berada di `x = i % width`, `y = floor(i / width)`, dan `end` eksklusif. Rentang hanya berlaku untuk pemanggilan itu, jadi lacak texel berubah terendah dan tertinggi sendiri lalu panggil `update` sekali per frame. `update()` tanpa argumen meng-upload seluruh tekstur. Bekerja di WebGL dan WebGPU. Dalam tekstur 3D (`depth`) atau array 2D (`arrayLayerCount`), rentang berlanjut menembus slice atau layer, jadi `update(z * width * height, (z + 1) * width * height)` hanya meng-upload layer `z`. Bila layer array 2D yang berubah tidak bersebelahan, panggil `update` sekali untuk masing-masing, karena satu rentang juga meng-upload setiap layer di antaranya. Dengan `autoGenerateMipmaps`, setiap pemanggilan membangun ulang mipmap setiap layer, jadi tetap pada satu rentang.

## Jumlah vertex, jumlah indeks, winding, dan culling

```ts
const count = geometry.vertexCount; // ter-cache, dari atribut non-instanced pertama

// beberapa geometry berbagi satu index buffer berukuran batch terbesar;
// masing-masing hanya menggambar prefix yang sedang dipakainya
const quads = new Geometry({
  attributes: { aPosition: positions },
  indexBuffer: sharedIndices,
  indexCount: liveQuads * 6,
});
quads.indexCount = 12; // dibaca saat draw; tanpa re-upload

const state = new State();
state.culling = true;
state.clockwiseFrontFace = true; // atau state.cullMode = "front"
```

`geometry.getSize()` deprecated sejak 8.20.0 dan mencatat peringatan; baca `vertexCount` sebagai gantinya, yang hanya dihitung ulang bila buffer atau atribut berubah. `indexCount` sebesar `0` (default) menggambar seluruh index buffer; nilai lain menggambar indeks sebanyak itu. `size` yang dikirim ke `encoder.draw()` tetap menang. Batcher mengabaikan `indexCount` dan menggambar setiap indeks, jadi ia tidak berpengaruh pada `Mesh` tanpa shader kustom dan `MeshGeometry` 100 vertex atau kurang (`batchMode: "auto"`); atur `geometry.batchMode = "no-batch"` di sana. `Geometry` polos seperti ini, atau mesh apa pun dengan `Shader` kustom, selalu mengambil jalur langsung. `clockwiseFrontFace` memilih winding mana yang dihitung menghadap depan di kedua renderer. Saat me-render ke tekstur PixiJS membalik winding agar cocok dengan proyeksi terbalik; panggil `renderer.renderTarget.isFrontFaceInverted()` bila kode Anda sendiri butuh orientasi teresolusi, atau `isFrontFaceInverted(target, flipY)` untuk bertanya tentang `RenderTarget` sebelum mengikatnya (`renderer.renderTarget.getRenderTarget(texture)` mengembalikan satu untuk tekstur).

## Konstanta override WGSL (hanya WebGPU)

```ts
const source = /* wgsl */ `
  override BLUR_STEPS: u32 = 4u;
  // ...
`;

const shader = Shader.from({
  gpu: {
    vertex: { source, entryPoint: "vsMain" },
    fragment: { source, entryPoint: "fsMain" },
  },
  resources: { uniforms },
  overrides: { BLUR_STEPS: 8 },
});
```

`overrides` menerima `Record<string, number>` polos atau instance `ShaderOverrides`. Nilai ditetapkan saat shader dibuat dan menjadi bagian key cache pipeline, jadi setiap set berbeda meng-compile pipeline-nya sendiri. Untuk mengubah nilai, buat shader baru. Di browser tanpa konstanta pipeline (Safari) PixiJS mengganti nilai ke dalam sumber WGSL; `renderer.limits.supportsOverrideConstants` memberitahu jalur mana yang aktif. WebGL mengabaikan `overrides` sepenuhnya.

## Layout bind group kustom (hanya WebGPU)

```ts
import { GpuProgram, extractStructAndGroups, generateGpuLayoutGroups } from "pixi.js";

const gpuLayout = generateGpuLayoutGroups(extractStructAndGroups(source));

// persempit satu binding tekstur ke stage fragment
gpuLayout[0][1].visibility = GPUShaderStage.FRAGMENT;

const program = new GpuProgram({
  vertex: { source, entryPoint: "vsMain" },
  fragment: { source, entryPoint: "fsMain" },
  gpuLayout,
});
```

`generateGpuLayoutGroups` adalah generator yang sama yang dijalankan `GpuProgram` bila `gpuLayout` dihilangkan, dan ia menandai setiap binding terlihat oleh kedua stage. Hasilkan default-nya, edit entri yang Anda pedulikan, dan kirim seluruh array kembali alih-alih menulis layout dengan tangan.

## Men-sample tekstur depth dengan TextureView (hanya WebGPU)

```ts
import { RenderTarget, Shader, State, TextureSource, TextureView } from "pixi.js";

const depth = new TextureSource({ width: 512, height: 512, format: "depth24plus-stencil8" });
const color = new TextureSource({ width: 512, height: 512 });

// pass 1: tulis depth
const writeTarget = new RenderTarget({
  colorAttachments: [{ texture: color, clearValue: [0, 0, 0, 1] }],
  depthStencilAttachment: { texture: depth, depthLoadOp: "clear", depthClearValue: 1 },
});

// pass 2: jaga depth yang sama terpasang read-only sambil men-sample-nya
const readTarget = new RenderTarget({
  colorAttachments: [{ texture: color, loadOp: "load" }], // menjaga warna pass 1 walau diikat dengan clear
  depthStencilAttachment: { texture: depth, depthReadOnly: true },
});

const shader = Shader.from({
  gpu: { vertex: { source, entryPoint: "vsMain" }, fragment: { source, entryPoint: "fsMain" } },
  resources: { uDepthTexture: new TextureView(depth, { aspect: "depth-only" }) },
});
```

Deklarasikan `@group(0) @binding(1) var uDepthTexture: texture_depth_2d;` di WGSL dan baca dengan `textureLoad`. Gunakan `State` dengan `depthMask = false` di pass baca. `TextureView` adalah resource bind seperti `TextureSource`; di WebGL ia mengikat sumber di bawahnya dan deskriptor diabaikan.

## Tekstur integer

```ts
import { BufferImageSource, Shader } from "pixi.js";

const ids = new BufferImageSource({
  resource: new Uint32Array([1, 2, 3, 4]), // memilih rgba32uint
  width: 1,
  height: 1,
  scaleMode: "nearest",
});

const shader = Shader.from({
  gl: { vertex: vertSrc, fragment: fragSrc },
  gpu: { vertex: { source, entryPoint: "vsMain" }, fragment: { source, entryPoint: "fsMain" } },
  resources: { uIds: ids },
});
```

Format integer (`*uint`, `*sint`) memuat integer persis. Gunakan di tempat tekstur float akan kehilangan bit, karena integer kecil adalah float denormal dan GPU mungkin membuangnya ke nol. Keduanya tidak dapat difilter, jadi atur `scaleMode: "nearest"`. `BufferImageSource` menyimpulkan `rgba32float` dari `Float32Array`, `rgba32uint` dari `Uint32Array` atau `Int32Array`, dan `rgba16uint` dari `Uint16Array` atau `Int16Array`; kirim `format: "rgba32sint"` (atau format bertanda lain) secara eksplisit untuk data bertanda. Array lain apa pun, termasuk `Uint8Array`, menjadi `bgra8unorm`, yang menukar merah dan biru di WebGPU; kirim `format: "rgba8unorm"` untuk byte RGBA. Ia men-default format integer ke `alphaMode: "no-premultiply-alpha"` karena data integer tidak dapat di-premultiply saat upload. Buffer 2D lain default-nya `"premultiply-alpha-on-upload"`, jadi WebGL mengalikan merah, hijau, dan biru dengan alpha saat upload sementara WebGPU meng-upload byte tanpa berubah: warna lurus menggambar lebih terang di WebGPU, dan texel data dengan alpha 0 mencapai shader WebGL sebagai nol. Atur `alphaMode` ke `"no-premultiply-alpha"` untuk data, atau `"premultiplied-alpha"` untuk warna premultiplied, dan kedua renderer cocok. Premultiply warna lurus sendiri sebelum meng-upload-nya, agar objek yang diskalakan dan dipudarkan blend dengan benar.

Di GLSL ES 3.0, deklarasikan `uniform usampler2D uIds;` (atau `isampler2D`) dan baca dengan `texelFetch(uIds, ivec2(x, y), 0)`. GLSL ES 3.0 tidak memberi sampler integer presisi default, jadi PixiJS mendeklarasikan `highp` untuknya dan Anda tidak butuh baris presisi. Baris presisi yang Anda tulis sendiri dipertahankan. Di WGSL, deklarasikan `@group(0) @binding(1) var uIds: texture_2d<u32>;` (atau `<i32>`) dan baca dengan `textureLoad(uIds, vec2<i32>(x, y), 0)`; layout bind group yang dihasilkan mengambil `sampleType`-nya dari suffix `<u32>` / `<i32>`. Tekstur integer juga dapat menjadi color attachment render target (di bawah); ia tidak dapat di-antialias.

## Beberapa color attachment

```ts
import { RenderTarget, TextureSource } from "pixi.js";

const target = new RenderTarget({
  colorAttachments: [
    { texture: new TextureSource({ width, height, format: "rgba16float" }) },
    { texture: new TextureSource({ width, height, format: "rg16float" }), clearValue: [0, 0, 0, 0] },
    { texture: new TextureSource({ width, height, format: "r32uint" }), clearValue: [0xffffffff, 0, 0, 0] },
  ],
});
```

Setiap attachment mempertahankan formatnya sendiri. Draw hanya menulis attachment yang output-nya dimiliki fragment shader-nya: field `@location(n)` WGSL dari struct yang dikembalikan (atau return `-> @location(0)` tunggal), deklarasi `layout(location = n) out` GLSL ES 3.0. Setiap attachment lain dibiarkan apa adanya, jadi sprite 2D yang digambar ke target ini hanya mengubah attachment 0. PixiJS membaca output dari sumber; shader yang tidak dapat dibacanya (output yang dibangun makro) menulis setiap attachment. `GpuProgram.fragmentOutputMask` dan `GlProgram.fragmentOutputMask` menunjukkan yang ditemukannya, satu bit per lokasi, atau `null` bila tidak dapat membacanya.

Setiap attachment yang ditulis draw blend dengan blend mode draw, kecuali format integer, yang tidak pernah blend. Draw yang blend butuh output `vec4` untuk setiap attachment yang ditulisnya, karena blend membaca alpha-nya: WebGPU melaporkan error validasi dan melewati draw, dan WebGL blend dengan alpha tak terdefinisi. Tulis output integer sebagai `u32` / `i32` di WGSL, dan sebagai `highp uint` / `highp int` di GLSL: fragment shader GLSL ES 3.0 men-default integer ke `mediump`, yang hanya menjamin 16 bit di beberapa ponsel. `renderer.extract` hanya membaca warna 8-bit, dan melempar error bila diminta membaca tekstur float, integer, atau depth. Untuk tekstur float 16-bit, ekstrak `new Sprite(texture)` sebagai gantinya. Untuk tekstur float 32-bit, integer, dan depth, ekstrak `Mesh` yang shader-nya membaca tekstur dan meng-output warna.

`clear` pada bind menentukan apakah ada yang menghapus. Setiap attachment clear ke `clearValue`-nya sendiri, atau ke warna clear bind bila tidak punya; attachment integer menerima angka sebagai integer. Attachment dengan `loadOp: "load"` mempertahankan isinya walau bind menghapus, dan bind dengan `clear: false` tidak pernah menghapus. WebGL1 menghapus semua attachment atau tidak sama sekali.

## Tekstur 3D dan array

```ts
import { BufferImageSource } from "pixi.js";

const size = 64;
const noise = new BufferImageSource({
  resource: new Uint8Array(size * size * size * 4), // irisan demi irisan, row-major
  width: size,
  height: size,
  depth: size, // atau arrayLayerCount: n untuk array 2D
  format: "rgba8unorm",
});
```

`depth` pada `TextureSource` atau `BufferImageSource` membuat tekstur `"3d"`, dan `arrayLayerCount > 1` membuat tekstur `"2d-array"`. Tekstur tidak dapat punya keduanya, dan TypeScript menolak opsi yang mengatur keduanya. Kirim `viewDimension` hanya bila ukuran tidak menentukannya, seperti `"cube"` untuk 6 layer. `dimensions` deprecated; hilangkan. Tekstur ini butuh WebGL2 atau WebGPU; WebGL1 tidak punya tekstur 3D atau array.

Buffer memuat slice (atau layer) satu demi satu, masing-masing dalam urutan row-major, jadi texel `(x, y, z)` berada di indeks `x + y * width + z * width * height`. `resolution` tidak menskalakan `depth`. `BufferImageSource` 3D atau array default-nya `alphaMode: "no-premultiply-alpha"`, dan `update(start, end)` menerima rentang texel dalam urutan itu.

Di GLSL ES 3.0, deklarasikan `uniform sampler3D` atau `uniform sampler2DArray`. Di WGSL, deklarasikan `texture_3d<f32>` atau `texture_2d_array<f32>`. PixiJS menambahkan baris presisi untuk `sampler3D` dan `sampler2DArray`, seperti sampler integer di atas.

`rgba32float`, default untuk `Float32Array`, butuh fitur opsional untuk filtering linear yang tidak diminta PixiJS di WebGPU. Gunakan `scaleMode: "nearest"` dengannya, atau pilih `rgba8unorm`, `r8unorm`, atau `rgba16float` untuk sampling halus.

Untuk menggambar ke satu slice atau layer, kirim sumbernya sendiri sebagai `target` dan pilih slice dengan `layer`: `renderer.render({ container, target: noise, layer: z, clear: true })`. `layer` memilih layer array, muka cube, atau slice kedalaman 3D. `RenderTexture.create` tidak menerima `depth`, jadi gunakan `TextureSource` langsung. `renderer.renderTarget.push({ target, layer })` juga menerima `layer`.

## Storage texture (hanya WebGPU)

```ts
import { TextureSource } from "pixi.js";
import type { Renderer, WebGPURenderer } from "pixi.js";

declare const renderer: Renderer;

const volume = new TextureSource({ width: 64, height: 64, depth: 64, format: "rgba8unorm", storage: true });

// ikat view ini ke texture_storage_3d<rgba8unorm, write> dalam compute pass Anda sendiri
const view = (renderer as WebGPURenderer).texture.getGpuSource(volume).createView();
```

`storage: true` menambahkan `GPUTextureUsage.STORAGE_BINDING`, jadi compute pass Anda sendiri dapat menulis tekstur lewat `getGpuSource(source).createView()`, yang hanya ada di sistem tekstur WebGPU (cast renderer ke `WebGPURenderer`). PixiJS tetap men-sample-nya seperti tekstur lain. WebGL mengabaikan opsi ini.

Setiap device menerima `rgba8unorm`, `rgba16float`, `r32float`, `rg32float`, `rgba32float`, dan format integer yang cocok sebagai storage texture. `bgra8unorm` butuh fitur `bgra8unorm-storage`, dan format seperti `r8unorm` atau `r16float` butuh `texture-formats-tier1`. PixiJS mengaktifkan kedua fitur bila GPU memilikinya. WebGPU menolak format lain apa pun saat tekstur dibuat.

`autoGenerateMipmaps` pada tekstur 3D memakai `gl.generateMipmap` di WebGL. WebGPU menulis mip dengan compute shader, jadi tekstur butuh `storage: true` dan format `rgba8unorm` atau `rgba16float`.

## Render bundle (hanya WebGPU)

```ts
import { RenderContainer } from "pixi.js";
import type { RenderBundle, WebGPURenderer } from "pixi.js";

let bundle: RenderBundle | null = null;

const props = new RenderContainer({
  render: (renderer) => {
    const encoder = (renderer as WebGPURenderer).encoder;

    if (!bundle || !encoder.isBundleValid(bundle)) {
      encoder.beginBundle("static-props");
      encoder.draw({ geometry, shader, state });
      bundle = encoder.endBundle();
    }

    encoder.executeBundle(bundle);
  },
});
```

Bundle merekam draw call sekali dan memutarnya ulang pada frame berikutnya. Ia membakar render target tempat ia direkam (format, jumlah sample, winding) dan device, jadi `isBundleValid` mengembalikan `false` setelah target berubah (filter yang membungkus container, `flipY` membalik) atau setelah kehilangan device. Rekam ulang bila begitu; selain itu WebGPU menolak frame atau menggambar terbalik. Kirim array ke `executeBundle` untuk memutar ulang beberapa bundle dalam satu pemanggilan. Label opsional menamai bundle dalam capture GPU.

## Tekstur scratch pool

```ts
import { TexturePool } from "pixi.js";

const scratch = TexturePool.getOptimalTexture({
  width: bounds.width,
  height: bounds.height,
  resolution: renderer.resolution,
  antialias: true,
  scaleMode: "nearest",
});

const { width, height } = TexturePool.getOptimalSize(bounds.width, bounds.height, renderer.resolution);

TexturePool.returnTexture(scratch);
```

`getOptimalTexture` menerima satu objek request: `width` dan `height` adalah ukuran frame minimum; `resolution`, `antialias`, `autoGenerateMipmaps`, `format`, dan `scaleMode` opsional, dan setiap kombinasi punya bucket-nya sendiri, jadi minta format float atau depth langsung alih-alih men-style ulang tekstur yang dikembalikan. Setiap sumbu dibulatkan ke atas ke pangkat dua berikutnya atau ukuran layar renderer, mana yang lebih kecil. `getOptimalSize` melaporkan ukuran backing itu tanpa mengambil tekstur, dan `getSameSizeTexture(texture)` mencocokkan frame dan resolusi tekstur yang ada. Bentuk posisional `getOptimalTexture(width, height, resolution, antialias)`, `TexturePool.textureStyle`, dan `enableFullScreen` deprecated sejak 8.21.0.

## Batcher kustom (berbasis ekstensi)

```ts
import { BatchGeometry, Batcher, extensions, ExtensionType } from "pixi.js";
import type { BatchableMeshElement, BatchableQuadElement, Shader } from "pixi.js";

declare const myBatchShader: Shader;

class MyBatcher extends Batcher {
  public static extension = {
    type: [ExtensionType.Batcher],
    name: "my-batcher",
  };

  public name = "my-batcher";
  protected vertexSize = 6; // float per vertex
  public geometry = new BatchGeometry();
  public shader: Shader = myBatchShader;

  public packAttributes(
    element: BatchableMeshElement,
    float32View: Float32Array,
    uint32View: Uint32Array,
    index: number,
    textureId: number,
  ): void {}

  public packQuadAttributes(
    element: BatchableQuadElement,
    float32View: Float32Array,
    uint32View: Uint32Array,
    index: number,
    textureId: number,
  ): void {}
}

extensions.add(MyBatcher);
```

Elemen merujuk batcher menurut `batcherName`. Interface `BatchableElement` membutuhkan: `batcherName`, `texture`, `blendMode`, `indexSize`, `attributeSize`, `topology`, dan `packAsQuad`.

## Cleanup InstructionPipe kustom

`InstructionPipe` kustom yang meng-cache state per `InstructionSet` (cara `BatcherPipe` menyimpan batcher-nya) harus mengimplementasikan `destroyInstructionSet(instructionSet)`. Renderer memanggilnya saat render group pemilik dihancurkan, jadi objek GPU ter-cache dibebaskan bersamanya alih-alih bocor.

```ts
public destroyInstructionSet(instructionSet: InstructionSet): void {
  this._cache[instructionSet.uid]?.destroy();
  delete this._cache[instructionSet.uid];
}
```
