# Advanced GPU features

Lower-level rendering APIs for custom draw code. Items marked WebGPU only are ignored or unavailable on the WebGL renderer; branch on `renderer.name === "webgpu"` before relying on them.

## Partial buffer updates

```ts
import { Buffer, BufferUsage } from "pixi.js";

const buffer = new Buffer({
  data: new Float32Array(4096),
  usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
});

buffer.data.set(newVertices, 256);
buffer.update(newVertices.byteLength, 256 * 4); // size and offset in bytes
```

`update()` with no arguments re-uploads the whole buffer. Pass a byte size and byte offset to upload only the range you changed. Works on WebGL and WebGPU.

## Partial texture uploads

`source.update()` uploads the whole resource again. To upload only what you changed:

- `update(start, end)` on a `BufferImageSource`: a run of values in a data texture.
- `updateFrame({ x, y, width, height, layer, depth })` on a `BufferImageSource` or `CanvasSource`: a rectangle of an image, or some layers or slices.

A run of values:

```ts
import { BufferImageSource } from "pixi.js";

const data = new Float32Array(4096 * 64 * 4); // rgba32float: 4 floats per texel
const source = new BufferImageSource({ resource: data, width: 4096, height: 64 });

data.fill(1, 100 * 4, 116 * 4); // change texels 100 to 115
source.update(100, 116); // upload only those 16 texels
```

Texel `i` sits at `x = i % width`, `y = floor(i / width)`, and `end` is exclusive. The run goes on through the slices or layers.

A rectangle:

```ts
import { BufferImageSource, CanvasSource } from "pixi.js";

declare const canvas: HTMLCanvasElement;

const atlas = new CanvasSource({ resource: canvas });

canvas.getContext("2d")!.fillRect(20, 40, 64, 32);
atlas.updateFrame({ x: 20, y: 40, width: 64, height: 32 });

const layers = new BufferImageSource({
  resource: new Uint8Array(256 * 256 * 8 * 4),
  width: 256,
  height: 256,
  arrayLayerCount: 8,
  format: "rgba8unorm",
});

layers.updateFrame({ layer: 3 }); // one whole layer (or 3D slice)
layers.updateFrame({ x: 0, y: 0, width: 16, height: 16, layer: 2, depth: 4 }); // the same square in layers 2 to 5
```

Every field is optional: `x`, `y` and `layer` default to 0, `width` and `height` run to the texture edges, and `depth` (how many layers or slices) defaults to 1. They are real pixels, while `texture.frame` is divided by the source's `resolution`. `updateFrame` exists on those two sources, not on `Texture` or `TextureSource`, so in TypeScript keep a reference to the source you made.

- The upload happens during the call on every renderer that holds the texture, so several calls before a draw all arrive. A first upload, or one after a context loss, sends the whole resource, so keep the complete image in the canvas or array.
- Arrays gain the most. A canvas that the browser keeps on the GPU costs about the same whole or in part, and in Firefox on WebGL a part of a canvas can be slower than all of it.
- WebGL1 can't read a rectangle: `updateFrame` uploads whole rows of an array there, and the whole canvas.
- Each call has a fixed cost, so one part around several small changes beats many calls. With `autoGenerateMipmaps`, each call rebuilds the mipmaps of every layer.

## Vertex count, index count, winding, and culling

```ts
const count = geometry.vertexCount; // cached, from the first non-instanced attribute

// several geometries share one index buffer sized for the biggest batch;
// each draws only the prefix it currently uses
const quads = new Geometry({
  attributes: { aPosition: positions },
  indexBuffer: sharedIndices,
  indexCount: liveQuads * 6,
});
quads.indexCount = 12; // read at draw time; no re-upload

const state = new State();
state.culling = true;
state.clockwiseFrontFace = true; // or state.cullMode = "front"
```

`geometry.getSize()` is deprecated since 8.20.0 and logs a warning; read `vertexCount` instead, which is recomputed only when buffers or attributes change. `indexCount` of `0` (the default) draws the whole index buffer; any other value draws that many indices. A `size` passed to `encoder.draw()` still wins. The batcher ignores `indexCount` and draws every index, so it has no effect on a `Mesh` with no custom shader and a `MeshGeometry` of 100 vertices or fewer (`batchMode: "auto"`); set `geometry.batchMode = "no-batch"` there. A plain `Geometry` like this one, or any mesh with a custom `Shader`, always takes the direct path. `clockwiseFrontFace` selects which winding counts as front-facing on both renderers. When rendering into a texture PixiJS inverts the winding to match the flipped projection; call `renderer.renderTarget.isFrontFaceInverted()` if your own code needs the resolved orientation, or `isFrontFaceInverted(target, flipY)` to ask about a `RenderTarget` before binding it (`renderer.renderTarget.getRenderTarget(texture)` returns one for a texture).

## WGSL override constants (WebGPU only)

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

`overrides` takes a plain `Record<string, number>` or a `ShaderOverrides` instance. Values are fixed when the shader is created and become part of the pipeline cache key, so every distinct set compiles its own pipeline. To change a value, create a new shader. On browsers without pipeline constants (Safari) PixiJS substitutes the values into the WGSL source; `renderer.limits.supportsOverrideConstants` tells you which path is active. WebGL ignores `overrides` entirely.

## Custom bind group layout (WebGPU only)

```ts
import { GpuProgram, extractStructAndGroups, generateGpuLayoutGroups } from "pixi.js";

const gpuLayout = generateGpuLayoutGroups(extractStructAndGroups(source));

// narrow one texture binding to the fragment stage
gpuLayout[0][1].visibility = GPUShaderStage.FRAGMENT;

const program = new GpuProgram({
  vertex: { source, entryPoint: "vsMain" },
  fragment: { source, entryPoint: "fsMain" },
  gpuLayout,
});
```

`generateGpuLayoutGroups` is the same generator `GpuProgram` runs when `gpuLayout` is omitted, and it marks every binding visible to both stages. Generate the default, edit the entries you care about, and pass the whole array back rather than hand-writing the layout.

## Sampling a depth texture with TextureView (WebGPU only)

```ts
import { RenderTarget, Shader, State, TextureSource, TextureView } from "pixi.js";

const depth = new TextureSource({ width: 512, height: 512, format: "depth24plus-stencil8" });
const color = new TextureSource({ width: 512, height: 512 });

// pass 1: write depth
const writeTarget = new RenderTarget({
  colorAttachments: [{ texture: color, clearValue: [0, 0, 0, 1] }],
  depthStencilAttachment: { texture: depth, depthLoadOp: "clear", depthClearValue: 1 },
});

// pass 2: keep the same depth attached read-only while sampling it
const readTarget = new RenderTarget({
  colorAttachments: [{ texture: color, loadOp: "load" }], // keeps pass 1's color even when bound with clear
  depthStencilAttachment: { texture: depth, depthReadOnly: true },
});

const shader = Shader.from({
  gpu: { vertex: { source, entryPoint: "vsMain" }, fragment: { source, entryPoint: "fsMain" } },
  resources: { uDepthTexture: new TextureView(depth, { aspect: "depth-only" }) },
});
```

Declare `@group(0) @binding(1) var uDepthTexture: texture_depth_2d;` in WGSL and read it with `textureLoad`. Use a `State` with `depthMask = false` in the read pass. A `TextureView` is a bind resource like a `TextureSource`; on WebGL it binds the underlying source and the descriptor is ignored.

## Integer textures

```ts
import { BufferImageSource, Shader } from "pixi.js";

const ids = new BufferImageSource({
  resource: new Uint32Array([1, 2, 3, 4]), // picks rgba32uint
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

Integer formats (`*uint`, `*sint`) hold exact integers. Use them where a float texture would lose bits, since small integers are denormal floats and GPUs may flush them to zero. They can't be filtered, so set `scaleMode: "nearest"`. `BufferImageSource` infers `rgba32float` from a `Float32Array`, `rgba32uint` from a `Uint32Array` or `Int32Array`, and `rgba16uint` from a `Uint16Array` or `Int16Array`; pass `format: "rgba32sint"` (or another signed format) explicitly for signed data. Any other array, including a `Uint8Array`, becomes `bgra8unorm`, which swaps red and blue on WebGPU; pass `format: "rgba8unorm"` for RGBA bytes. It defaults integer formats to `alphaMode: "no-premultiply-alpha"` because integer data can't be premultiplied on upload. Other 2D buffers default to `"premultiply-alpha-on-upload"`, so WebGL multiplies red, green and blue by alpha on upload while WebGPU uploads the bytes unchanged: straight color draws brighter on WebGPU, and a data texel with alpha 0 reaches a WebGL shader as zeros. Set `alphaMode` to `"no-premultiply-alpha"` for data, or `"premultiplied-alpha"` for premultiplied color, and both renderers match. Premultiply straight color yourself before you upload it, so scaled and faded objects blend correctly.

In GLSL ES 3.0, declare `uniform usampler2D uIds;` (or `isampler2D`) and read it with `texelFetch(uIds, ivec2(x, y), 0)`. GLSL ES 3.0 gives integer samplers no default precision, so PixiJS declares `highp` for them and you don't need a precision line. A precision line you write yourself is kept. In WGSL, declare `@group(0) @binding(1) var uIds: texture_2d<u32>;` (or `<i32>`) and read it with `textureLoad(uIds, vec2<i32>(x, y), 0)`; the generated bind group layout takes its `sampleType` from the `<u32>` / `<i32>` suffix. An integer texture can also be a render target's color attachment (below); it can't be antialiased.

## Several color attachments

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

Each attachment keeps its own format. A draw writes only the attachments its fragment shader has outputs for: WGSL `@location(n)` fields of the returned struct (or a single `-> @location(0)` return), GLSL ES 3.0 `layout(location = n) out` declarations. Every other attachment is left as it was, so a 2D sprite drawn into this target changes attachment 0 only. PixiJS reads the outputs from the source; a shader it can't read (an output built by a macro) writes every attachment. `GpuProgram.fragmentOutputMask` and `GlProgram.fragmentOutputMask` show what it found, one bit per location, or `null` when it couldn't read them.

Every attachment a draw writes blends with the draw's blend mode, except integer formats, which never blend. A blended draw needs a `vec4` output for each attachment it writes, as the blend reads its alpha: WebGPU reports a validation error and skips the draw, and WebGL blends with an undefined alpha. Write integer outputs as `u32` / `i32` in WGSL, and as `highp uint` / `highp int` in GLSL: a GLSL ES 3.0 fragment shader defaults integers to `mediump`, which only guarantees 16 bits on some phones. `renderer.extract` reads 8-bit color only, and throws when asked to read a float, integer or depth texture. For a 16-bit float texture, extract `new Sprite(texture)` instead. For 32-bit float, integer and depth textures, extract a `Mesh` whose shader reads the texture and outputs color.

The bind's `clear` decides whether anything clears. Each attachment clears to its own `clearValue`, or to the bind's clear color where it has none; integer attachments take the numbers as integers. An attachment with `loadOp: "load"` keeps its contents even when the bind clears, and a bind with `clear: false` never clears. WebGL1 clears all attachments or none.

## 3D and array textures

```ts
import { BufferImageSource } from "pixi.js";

const size = 64;
const noise = new BufferImageSource({
  resource: new Uint8Array(size * size * size * 4), // slice after slice, row-major
  width: size,
  height: size,
  depth: size, // or arrayLayerCount: n for a 2D array
  format: "rgba8unorm",
});
```

`depth` on a `TextureSource` or `BufferImageSource` makes a `"3d"` texture, and `arrayLayerCount > 1` makes a `"2d-array"` texture. A texture can't have both, and TypeScript rejects options that set both. Pass `viewDimension` only when the size doesn't decide it, such as `"cube"` for 6 layers. `dimensions` is deprecated; leave it out. These textures need WebGL2 or WebGPU; WebGL1 has no 3D or array textures.

The buffer holds the slices (or layers) one after another, each in row-major order, so texel `(x, y, z)` sits at index `x + y * width + z * width * height`. `resolution` doesn't scale `depth`. A 3D or array `BufferImageSource` defaults to `alphaMode: "no-premultiply-alpha"`, `updateFrame({ layer, depth })` uploads some of its layers or slices, and `update(start, end)` a texel range in that order.

In GLSL ES 3.0, declare `uniform sampler3D` or `uniform sampler2DArray`. In WGSL, declare `texture_3d<f32>` or `texture_2d_array<f32>`. PixiJS adds the precision line for `sampler3D` and `sampler2DArray`, as for integer samplers above.

`rgba32float`, the default for a `Float32Array`, needs an optional feature for linear filtering that PixiJS doesn't request on WebGPU. Use `scaleMode: "nearest"` with it, or pick `rgba8unorm`, `r8unorm` or `rgba16float` for smooth sampling.

To draw into one slice or layer, pass the source itself as `target` and pick the slice with `layer`: `renderer.render({ container, target: noise, layer: z, clear: true })`. `layer` selects an array layer, a cube face, or a 3D depth slice. `RenderTexture.create` doesn't take `depth`, so use the `TextureSource` directly. `renderer.renderTarget.push({ target, layer })` takes `layer` too.

## Storage textures (WebGPU only)

```ts
import { TextureSource } from "pixi.js";
import type { Renderer, WebGPURenderer } from "pixi.js";

declare const renderer: Renderer;

const volume = new TextureSource({ width: 64, height: 64, depth: 64, format: "rgba8unorm", storage: true });

// bind this view to a texture_storage_3d<rgba8unorm, write> in your own compute pass
const view = (renderer as WebGPURenderer).texture.getGpuSource(volume).createView();
```

`storage: true` adds `GPUTextureUsage.STORAGE_BINDING`, so your own compute pass can write the texture through `getGpuSource(source).createView()`, which exists only on the WebGPU texture system (cast the renderer to `WebGPURenderer`). PixiJS still samples it like any other texture. WebGL ignores the option.

Every device accepts `rgba8unorm`, `rgba16float`, `r32float`, `rg32float`, `rgba32float` and the matching integer formats as storage textures. `bgra8unorm` needs the `bgra8unorm-storage` feature, and formats such as `r8unorm` or `r16float` need `texture-formats-tier1`. PixiJS enables both features when the GPU has them. WebGPU rejects any other format when the texture is created.

`autoGenerateMipmaps` on a 3D texture uses `gl.generateMipmap` on WebGL. WebGPU writes the mips with a compute shader, so the texture needs `storage: true` and the `rgba8unorm` or `rgba16float` format.

## Render bundles (WebGPU only)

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

A bundle records draw calls once and replays them on later frames. It bakes the render target it was recorded in (formats, sample count, winding) and the device, so `isBundleValid` returns `false` after the target changes (a filter wrapping the container, `flipY` flipping) or after a device loss. Re-record when it does; otherwise WebGPU rejects the frame or draws inside out. Pass an array to `executeBundle` to replay several bundles in one call. The optional label names the bundle in GPU captures.

## Pooled scratch textures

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

`getOptimalTexture` takes one request object: `width` and `height` are the minimum frame size; `resolution`, `antialias`, `autoGenerateMipmaps`, `format`, and `scaleMode` are optional, and each combination has its own bucket, so ask for a float or depth format directly instead of restyling a returned texture. Each axis is rounded up to the next power of two or the renderer's screen size, whichever is smaller. `getOptimalSize` reports that backing size without taking a texture, and `getSameSizeTexture(texture)` matches an existing texture's frame and resolution. The positional `getOptimalTexture(width, height, resolution, antialias)` form, `TexturePool.textureStyle`, and `enableFullScreen` are deprecated since 8.21.0.

## Custom Batcher (extension-based)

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
  protected vertexSize = 6; // floats per vertex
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

Elements reference the batcher by `batcherName`. The `BatchableElement` interface requires: `batcherName`, `texture`, `blendMode`, `indexSize`, `attributeSize`, `topology`, and `packAsQuad`.

## Custom InstructionPipe cleanup

A custom `InstructionPipe` that caches state per `InstructionSet` (the way `BatcherPipe` keeps its batchers) should implement `destroyInstructionSet(instructionSet)`. The renderer calls it when the owning render group is destroyed, so the cached GPU objects are released with it instead of leaking.

```ts
public destroyInstructionSet(instructionSet: InstructionSet): void {
  this._cache[instructionSet.uid]?.destroy();
  delete this._cache[instructionSet.uid];
}
```
