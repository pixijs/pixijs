# Renderers: WebGPU, WebGL, and Canvas

PixiJS v8 ships three renderers: `WebGPURenderer` (fastest where available), `WebGLRenderer` (broad compatibility, WebGL2), and `CanvasRenderer` (a last-resort 2D Canvas backend). `autoDetectRenderer` (used internally by `Application.init`) picks the best available backend based on a preference list.

**Status:** `WebGLRenderer` is recommended for production. `WebGPURenderer` is feature-complete but still experimental; browser implementations have inconsistencies. `CanvasRenderer` is a fallback for environments without WebGL/WebGPU and supports a reduced feature set.

## Quick Start

```ts
const app = new Application();

await app.init({
  preference: ["webgpu", "webgl"],
  width: 800,
  height: 600,
  background: 0x222233,
  antialias: true,
});

document.body.appendChild(app.canvas);
```

`preference` can be a single string (try that first, fall back to default order) or an array (use only these, in this order; others are excluded). Default priority when `preference` is not set: `webgl`, `webgpu`, `canvas`.

## Core Patterns

### Preference forms

```ts
// Single string: try webgpu first, fall back through defaults
await app.init({ preference: "webgpu" });

// Array: only try listed backends in order
await app.init({ preference: ["webgpu", "webgl"] });

// Array acts as a blocklist; anything not listed is excluded
await app.init({ preference: ["webgl"] }); // never uses webgpu or canvas

// Force canvas (legacy-only environments)
await app.init({ preference: ["canvas"] });
```

A string form falls through to defaults if the preferred backend isn't available. An array form excludes any backend not in the list, even if the preferred one fails.

### Per-renderer options

```ts
await app.init({
  width: 800,
  height: 600,
  webgpu: { antialias: true, powerPreference: "high-performance" },
  webgl: { antialias: true, premultipliedAlpha: false },
  canvasOptions: { backgroundAlpha: 0 },
});
```

Common options live at the top level; renderer-specific options go in `webgpu`, `webgl`, or `canvasOptions`. Only the options for the selected renderer apply; the others are discarded.

### Systems and pipes

Each renderer is composed of a fixed set of `System`s (lifecycle services: textures, buffers, state, events, filters, masks) and a set of `RenderPipe`s (per-renderable instruction builders: sprite, graphics, mesh, particle, text, tiling-sprite).

- `Systems` run once per renderer lifecycle and manage GPU state.
- `RenderPipes` run every frame, one per renderable type. They batch instructions for their object class and flush them to the GPU.

Writing a custom renderable means implementing a `RenderPipe`, a `BatchableX` class, and registering both via the extensions system. See `pixijs-custom-rendering`.

### Lazy-loading backend-specific systems and pipes

Systems and pipes that only one backend needs can stay out of the main bundle. Register a renderer loader (`ExtensionType.WebGLLoader`, `ExtensionType.WebGPULoader`, or `ExtensionType.CanvasLoader`) whose `load()` dynamic-imports the module that registers them. During `init`, the renderer awaits every loader for its own backend after the environment extensions load and before it creates its systems and pipes; loaders for other backends never run.

```ts
import { extensions, ExtensionType } from "pixi.js";

extensions.add({
  extension: { type: ExtensionType.WebGLLoader, name: "my-plugin" },
  load: () => import("./gl/register"), // registers WebGL systems and pipes on import
});
```

Loader names are unique per backend; a second loader with the same name is ignored. Loaders run concurrently; registered systems and pipes are ordered by their own `priority`, not by loader completion. `skipExtensionImports: true` skips loaders too, so custom builds import backend modules directly.

### Direct renderer construction

```ts
import { WebGLRenderer } from "pixi.js";

const renderer = new WebGLRenderer();
await renderer.init({ width: 800, height: 600 });
```

Most apps use `Application.init` or `autoDetectRenderer()`, but you can instantiate a specific renderer directly when the target environment is known (tests, tooling, editor integrations).

### `renderer.render()` options

The `.render()` method accepts either a `Container` or an options object:

```ts
// shorthand: just render the stage
renderer.render(app.stage);

// options form: control clearing, transform, or a render target
renderer.render({
  container: app.stage,
  clear: true,
  transform: new Matrix(),
});

// render into a mip level, array layer, cube face or 3D slice of a texture
renderer.render({
  container: myContainer,
  target: renderTexture,
  mipLevel: 1,
  layer: 0,
});

// store the capture in screen orientation (for 3D UVs)
renderer.render({ container: scene3d, target: renderTexture, flipY: true });
```

`container` is the scene root to draw. `target` is a separate destination (e.g. a `RenderTexture`). `mipLevel > 0` is useful for custom LOD systems or manual mipmap generation. `flipY` defaults to `false`; set it to store a texture render un-flipped, with winding adjusted so back-face culling still works. `layer` selects an array layer, a cube face, or a depth slice of a 3D `TextureSource` (`depth`); pass the source itself as `target`.

### Render targets

```ts
import { CLEAR, RenderTarget, Texture, TextureSource } from "pixi.js";

const depthSource = new TextureSource({ width: 512, height: 512, format: "depth24plus-stencil8" });

const target = new RenderTarget({
  colorAttachments: [{ texture: new TextureSource({ width: 512, height: 512 }), clearValue: [0, 0, 0, 1] }],
  depthStencilAttachment: { texture: depthSource, depthLoadOp: "clear" },
});

renderer.render({ container, target });

// bind directly from custom render code; always use the options object
renderer.renderTarget.push({ target, clear: CLEAR.COLOR, mipLevel: 0 });
renderer.renderTarget.pop();

const saved = renderer.renderTarget.getBindState();
renderer.renderTarget.bind(saved); // replays without clearing

// copy the depth attachment into another depth-format texture (WebGL2 and WebGPU)
const depthCopy = new Texture({
  source: new TextureSource({ width: 512, height: 512, format: "depth24plus-stencil8" }),
});
renderer.renderTarget.copyDepthTexture(target, depthCopy, { x: 0, y: 0 }, { width: 512, height: 512 });
```

- `RenderTarget` takes WebGPU-style `colorAttachments`/`depthStencilAttachment` or the older `colorTextures`/`depth`/`stencil`/`depthStencilTexture` options. `colorTextures: 0` with `depth: true` makes a depth-only target.
- A target's color attachments can each have their own format (`rgba16float`, `rg16float`, `r32uint`, ...). A draw writes only the attachments its shader has outputs for; integer attachments never blend and can't be antialiased. The bind's `clear` decides whether anything clears; an attachment with `loadOp: "load"` keeps its contents anyway, and `clear: false` never clears. See `pixijs-custom-rendering` for writing several outputs.
- Positional `bind(target, clear, ...)` and `push(...)` are deprecated since 8.20.0. `pop()` throws when the stack is empty.
- `copyDepthTexture` needs WebGL2 or WebGPU and a depth-format destination. The next render into the destination target must clear color only (`clear: CLEAR.COLOR`), or the copied depth is lost.
- Destroy a target you constructed with `target.destroy()`; the renderer releases the GPU objects it built for it. An antialiased texture you passed in keeps its multisample memory until you destroy or unload the texture.

### Multiple canvases (multiView)

```ts
// always pass multiView. WebGL's addView throws without it, and a WebGPU preference can fall back to WebGL
const renderer = await autoDetectRenderer({ multiView: true });
const view = renderer.addView({ canvas: secondCanvas });

renderer.render({ container: sceneA }); // main canvas, renderer.views[0]
renderer.render({ container: sceneB, target: secondCanvas });

view.source.resize(400, 300); // renderer.resize() only resizes the main canvas
renderer.removeView(view); // destroys the CanvasSource addView made; the canvas stays in the DOM
```

- Passing a canvas as `target` is enough to draw to it. `addView` also gives it its own events, accessibility, and DOM elements, scoped to the container last rendered to that canvas.
- A canvas target clears to the renderer's background by default, like the main canvas. `clearBeforeRender: false` only applies to the main canvas; pass `clear: false` to skip another canvas's clear. Between renders, `renderer.clear({ target: secondCanvas })` clears that canvas; during a render, `renderer.clear()` clears the target being drawn to.
- Per-view `antialias` and `transparent` only apply on WebGPU. WebGL multiView draws every canvas through one shared context, so they use the renderer's settings.
- WebGL multiView renders into one hidden canvas as large as the largest view on each axis. Every render copies all of it, and clears all of it unless `clear` is `false`, so a small view beside a much larger one costs about as much as the large one. The hidden canvas shrinks when the largest view is removed or resized smaller. WebGPU draws to each canvas directly.
- With an `Application`, use `app.addView`, which adds a `stage`, `clearColor`, `resizeTo`, and `enabled` per view. See `pixijs-application`.

### Resizing, texture generation, and interop

```ts
renderer.resize(window.innerWidth, window.innerHeight);

const texture = renderer.generateTexture(displayObject);

// Mixing PixiJS with Three.js (or any other WebGL/WebGPU library)
threeRenderer.resetState();
threeRenderer.render(scene, camera);

pixiRenderer.resetState();
pixiRenderer.render({ container: stage });
```

Call `resetState()` before each library renders. Both libraries leave GPU state (bound textures, blend modes, active shaders) that conflicts with the other; without `resetState()`, objects can disappear or blend incorrectly.

### Destroying a renderer

```ts
renderer.destroy();
```

Releases GPU resources, systems, pipes, and event listeners. A destroyed renderer cannot be used for further rendering.

### Manual rendering

```ts
await app.init({ autoStart: false, width: 800, height: 600 });

function frame() {
  app.renderer.render(app.stage);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

Disable the automatic ticker plugin with `autoStart: false`, then call `app.renderer.render(app.stage)` yourself. Useful for integrating with an external game loop.

### Renderer selection at runtime

```ts
console.log(app.renderer.name); // 'webgl', 'webgpu', or 'canvas'
```

After `init`, `app.renderer` is the concrete class. Use `app.renderer.name` (a string) to branch on backend; `app.renderer.type` exists but is a numeric id meant for internal dispatch — prefer `name` in user code.

### Supports check

```ts
if (await isWebGPUSupported()) {
  // ok to prefer webgpu
}

if (isWebGLSupported()) {
  // ok to prefer webgl
}

// after init, WebGPU-only capability flags
if (renderer.name === "webgpu") {
  renderer.device.extensions.transientAttachment; // PixiJS uses GPUTextureUsage.TRANSIENT_ATTACHMENT
  renderer.limits.supportsOverrideConstants; // pipeline constants vs. source-baked overrides
}
```

Both helpers are exported from `pixi.js`. Useful if you want to tell the user which backend is about to be used before calling `app.init`.

### Context and device loss

```ts
// both renderers recover on their own; only render bundles need re-recording
if (!renderer.encoder.isBundleValid(bundle)) {
  bundle = record();
}
```

The WebGL renderer restores itself after `webglcontextrestored`. The WebGPU renderer requests a new device when the browser reports `GPUDevice.lost` and rebuilds its GPU resources on the next render. A device you pass through the WebGPU `gpu` option is neither restored nor destroyed by PixiJS. A render bundle recorded on a lost device fails `isBundleValid` and must be re-recorded.

## Common Mistakes

### [HIGH] Expecting WebGPU everywhere

Wrong:

```ts
await app.init({ preference: ["webgpu"] });
```

Correct:

```ts
await app.init({ preference: ["webgpu", "webgl"] });
```

WebGPU is not yet available on all browsers. An array-form preference of only `['webgpu']` will fail init on unsupported browsers (no fallback). Always include `'webgl'` as a fallback unless you've verified WebGPU support upstream.


### [MEDIUM] Assuming CanvasRenderer supports everything

CanvasRenderer does not support filters, masks beyond basic clipping, compressed textures, or custom shaders. It's intended as a last-resort for environments that can't run WebGL. If you need full feature parity, target WebGL or WebGPU.


### [MEDIUM] Calling render before init

Wrong:

```ts
const app = new Application();
app.renderer.render(app.stage);
await app.init();
```

Correct:

```ts
const app = new Application();
await app.init();
app.renderer.render(app.stage);
```

`app.renderer` is populated only after `init()` resolves. Any access before that is `undefined`.


## API Reference

- [autoDetectRenderer](https://pixijs.download/release/docs/rendering.autoDetectRenderer.html.md)
- [AbstractRenderer](https://pixijs.download/release/docs/rendering.AbstractRenderer.html.md)
- [WebGLRenderer](https://pixijs.download/release/docs/rendering.WebGLRenderer.html.md)
- [WebGPURenderer](https://pixijs.download/release/docs/rendering.WebGPURenderer.html.md)
- [CanvasRenderer](https://pixijs.download/release/docs/rendering.CanvasRenderer.html.md)
- [RenderTarget](https://pixijs.download/release/docs/rendering.RenderTarget.html.md)
- [RenderTargetSystem](https://pixijs.download/release/docs/rendering.RenderTargetSystem.html.md)
