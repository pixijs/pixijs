---
description: Create and configure a PixiJS Application with WebGL, WebGPU, or Canvas rendering, built-in plugins, and custom application plugins.
category: app
title: Overview
children:
  - ./ticker-plugin.md
  - ./resize-plugin.md
  - ./culler-plugin.md
---

# Application

The {@link Application} class is the starting point for most PixiJS projects. It sets up a renderer, creates a scene graph, and runs a frame loop so you can focus on building your game or visualization. It supports WebGL, WebGPU, and Canvas2D through async initialization.

## Creating an application

Creating an application requires two steps: constructing an instance, then initializing it with `.init()`:

```ts
import { Application } from 'pixi.js';

const app = new Application();

await app.init({
  width: 800,
  height: 600,
  backgroundColor: 0x1099bb,
});

document.body.appendChild(app.canvas);
```

## Core features

### Scene management

The application provides a root container (`stage`) where you add all your visual elements:

```ts
import { Sprite } from 'pixi.js';

const sprite = Sprite.from('image.png');
app.stage.addChild(sprite);
```

### Automatic updates

By default, the {@link TickerPlugin} handles the rendering loop:

```ts
import { Application, Ticker } from 'pixi.js';

await app.init({
  autoStart: true,
  sharedTicker: false,
});

// Start/stop the rendering loop
app.start();
app.stop();

// Access ticker properties
console.log(app.ticker.FPS);
console.log(app.ticker.deltaMS);

// Add update callbacks
app.ticker.add(() => {
  // Animation logic here
});

app.ticker.addOnce(() => {
  // Runs once after the next frame
});
```

### Responsive design

The {@link ResizePlugin} enables automatic resizing to fit different containers or the window:

```ts
// Auto-resize to window
await app.init({ resizeTo: window });

// Auto-resize to a container element
await app.init({ resizeTo: document.querySelector('#game') });

// Manual resize control
app.resize();
app.queueResize();
app.cancelResize();
```

An element is watched with a `ResizeObserver` and the renderer takes its content box. The element's size must
come from the page layout, not from the canvas inside it; give a `flex: 1` item or grid `1fr` row
`min-width: 0; min-height: 0`. See the [Resize Plugin guide](./resize-plugin.md).

### Multiple canvases (multiView)

One {@link Application} can draw to several canvases with a single renderer and ticker. Initialize with
`multiView: true`, then call {@link Application#addView} once per extra canvas. The option can't be turned
on later, and on WebGL `addView` throws without it. WebGPU ignores the option, but an app that prefers
WebGPU falls back to WebGL where WebGPU isn't available. Each {@link RenderView}
has its own `stage`, and `app.render()` draws every enabled view each frame. Events, accessibility and
`DOMContainer` elements work on each canvas separately.

The main canvas is {@link Application#mainView}, always `app.views[0]`. Its stage is `app.stage`.

```ts
const app = new Application();

await app.init({ multiView: true });
document.body.appendChild(app.canvas); // the main view draws app.stage here

const minimap = app.addView({
  canvas: document.querySelector<HTMLCanvasElement>('#minimap'),
  clearColor: 0x222222,
  resizeTo: document.querySelector<HTMLElement>('#minimap-panel'),
});

minimap.stage.addChild(mapSprite);

minimap.enabled = false; // pause it
app.removeView(minimap); // or minimap.destroy(); the main view can't be removed
```

Removing a view releases its canvas, so a panel that mounts and unmounts doesn't keep old canvases alive.
A canvas you passed in stays in the DOM and can be added again; a canvas the view created is removed.

If you omit `canvas`, the view creates one but doesn't attach it; append `view.canvas` to the page before
events, accessibility or DOM elements can work on it.

Each added view clears to its `clearColor`, or the renderer's background, before it renders. The app's
`clearBeforeRender: false` applies only to the main view; pass `clear: false` to `addView` to skip a view's clear.

Limits:

- `antialias` and `transparent` can be set per view on WebGPU only. WebGL multiView draws every canvas through
  one shared context, so its views use the renderer's settings.
- Don't rely on `clear: false` to keep an added view's previous frame. WebGL multiView copies each frame from a
  shared context canvas, and on WebGPU it depends on antialias and the GPU.
- On WebGL, views render into one shared canvas as large as the largest view on each axis. Every render copies
  all of it, and clears all of it unless `clear` is `false`, so a small view beside a much larger one costs
  about as much as the large one. Removing or shrinking the largest view shrinks the shared canvas. WebGPU
  draws to each canvas directly.

Without an `Application`, register extra canvases with {@link AbstractRenderer#addView | renderer.addView} and
draw each one with `renderer.render({ container, target: canvas })`.

---

## ApplicationOptions reference

The `.init()` method accepts a `Partial<ApplicationOptions>` object:

| Option                   | Type                                | Default     | Description                                                                                                        |
| ------------------------ | ----------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------ |
| `autoStart`              | `boolean`                           | `true`      | Start rendering after initialization. Setting to `false` won't stop the shared ticker if it's running. |
| `resizeTo`               | `Window \| HTMLElement`             | -           | Window or element to auto-resize the renderer to match. An element is watched with a `ResizeObserver` and measured by its content box. |
| `sharedTicker`           | `boolean`                           | `false`     | Use the shared ticker instance if `true`; otherwise a private ticker is created.                                   |
| `preference`             | `RendererPreference \| RendererPreference[]` | `webgl` | Preferred renderer type(s). Pass an array to restrict to specific renderers.                                        |
| `useBackBuffer`          | `boolean`                           | `false`     | _(WebGL only)_ Use the back buffer when required.                                                                  |
| `forceFallbackAdapter`   | `boolean`                           | `false`     | _(WebGPU only)_ Force usage of fallback adapter.                                                                   |
| `canvasOptions`          | `Partial<CanvasOptions>`            | -           | Options passed only to the Canvas renderer.                                                                        |
| `powerPreference`        | `'high-performance' \| 'low-power'` | `undefined` | Hint for GPU power preference (WebGL and WebGPU).                                                                  |
| `antialias`              | `boolean`                           | -           | Enable anti-aliasing. May impact performance.                                                                      |
| `autoDensity`            | `boolean`                           | -           | Adjust canvas size based on `resolution`. Applies only to `HTMLCanvasElement`.                                     |
| `background`             | `ColorSource`                       | -           | Alias for `backgroundColor`.                                                                                       |
| `backgroundAlpha`        | `number`                            | `1`         | Alpha transparency for background (0 = transparent, 1 = opaque).                                                  |
| `backgroundColor`        | `ColorSource`                       | `'black'`   | Color used to clear the canvas. Accepts hex, CSS color, or array.                                                  |
| `canvas`                 | `ICanvas`                           | -           | A custom canvas instance.                                                                                          |
| `clearBeforeRender`      | `boolean`                           | `true`      | Clear the main canvas each frame before rendering.                                                                 |
| `context`                | `WebGL2RenderingContext \| null`    | `null`      | User-supplied rendering context (WebGL).                                                                           |
| `depth`                  | `boolean`                           | -           | Enable a depth buffer in the main view. Always `true` for WebGL.                                                   |
| `transient`              | `boolean`                           | `false`     | _(WebGPU only, with `antialias`)_ Discard the canvas's multisample depth/stencil buffer at the end of each pass, and its colour buffer on GPUs that aren't tile-based (tile-based GPUs already discard colour). Only for apps that never reopen the canvas pass while still needing depth or stencil: no filters or masks popping back onto it, no render with `clear: false`. |
| `tileBasedGpu`           | `boolean`                           | `undefined` | _(WebGPU only)_ Overrides whether PixiJS treats the GPU as tile-based for antialiased targets. Unset, it's judged from `adapter.info.vendor`. |
| `format`                 | `TEXTURE_FORMATS`                   | -           | _(WebGPU only)_ Canvas format: `bgra8unorm`, `rgba8unorm` or `rgba16float`. Defaults to the browser's preferred format, as the other 8-bit format can cost an extra full-screen copy every frame. Use `rgba16float` for an HDR canvas. |
| `height`                 | `number`                            | `600`       | Height of the renderer in pixels.                                                                                  |
| `width`                  | `number`                            | `800`       | Width of the renderer in pixels.                                                                                   |
| `hello`                  | `boolean`                           | `false`     | Log renderer info and version to the console.                                                                      |
| `multiView`              | `boolean`                           | `false`     | Let one renderer draw to several canvases, such as {@link Application#addView} views. Pass it whenever you use `addView`; WebGL throws without it and WebGPU ignores it. |
| `premultipliedAlpha`     | `boolean`                           | `true`      | Assume alpha is premultiplied in color buffers.                                                                    |
| `preserveDrawingBuffer`  | `boolean`                           | `false`     | Preserve buffer between frames. Needed for `toDataURL`.                                                            |
| `resolution`             | `number`                            | `1`         | Pixel ratio for rendering. Set to `window.devicePixelRatio` for crisp output on high-DPI screens. Use with `autoDensity: true`. |
| `skipExtensionImports`   | `boolean`                           | `false`     | Prevent automatic import of default PixiJS extensions. Renderer loader extensions (`WebGLLoader`, `WebGPULoader`, `CanvasLoader`) are skipped too. |
| `textureGCActive`        | `boolean`                           | `true`      | _(Deprecated)_ Enable garbage collection for GPU textures. Use `gcActive`.                                         |
| `textureGCCheckCountMax` | `number`                            | `600`       | _(Deprecated)_ Frame interval between GC runs. Use `gcFrequency`.                                                 |
| `textureGCMaxIdle`       | `number`                            | `3600`      | _(Deprecated)_ Max idle frames before destroying a texture. Use `gcMaxUnusedTime`.                                 |
| `webgl`                  | `Partial<WebGLOptions>`             | -           | Override options applied only when using the WebGL renderer.                                                        |
| `webgpu`                 | `Partial<WebGPUOptions>`            | -           | Override options applied only when using the WebGPU renderer.                                                       |

### Customizing options per renderer type

You can override properties per renderer using the `webgl`, `webgpu`, or `canvasOptions` keys:

```ts
const app = new Application();
await app.init({
  width: 800,
  height: 600,
  backgroundColor: 0x1099bb,
  webgl: {
    antialias: true,
  },
  webgpu: {
    antialias: false,
  },
  canvasOptions: {
    // Canvas2D-specific options
  },
});
document.body.appendChild(app.canvas);
```

### Using the Canvas2D renderer

Set `preference` to `'canvas'` to use the HTML Canvas 2D context instead of WebGL or WebGPU:

```ts
const app = new Application();
await app.init({
  width: 800,
  height: 600,
  preference: 'canvas',
});
```

The Canvas renderer is a fallback for environments where neither WebGL nor WebGPU is available. If you don't set a `preference`, PixiJS tries WebGL first, then WebGPU, then Canvas.

> [!NOTE]
> The Canvas renderer supports a subset of PixiJS features. Filters, advanced blend modes, and some shader-based effects are unavailable.

---

## Cleanup

When you're done with the application, clean up resources:

```ts
// Basic cleanup
app.destroy();

// Full cleanup with options
app.destroy(
  { removeView: true },    // removes the canvas element from the DOM
  {
    children: true,        // destroy all children in the stage
    texture: true,         // destroy textures used by children
    textureSource: true,   // destroy the underlying GPU texture sources
  },
);
```

---

## Built-in plugins

PixiJS includes these plugins:

- **Ticker Plugin** - Updates every frame. [Guide](./ticker-plugin.md)
- **Resize Plugin** - Resizes renderer/canvas. [Guide](./resize-plugin.md)
- **Culler Plugin** (optional) - Culls offscreen objects. [Guide](./culler-plugin.md)

---

## Creating a custom application plugin

Custom plugins for `Application` must be classes with static `init()` and `destroy()` methods, plus a static `extension` property set to `ExtensionType.Application`.

Both methods are called with `this` set to the `Application` instance, so `this.renderer` and `this.stage` are available.

```ts
import { ExtensionType, extensions } from 'pixi.js';
import type { ApplicationOptions } from 'pixi.js';

class MyPlugin {
    public static extension = ExtensionType.Application;

    public static init(options: Partial<ApplicationOptions>) {
        console.log('Custom plugin init:', this, options);
    }

    public static destroy() {
        console.log('Custom plugin destroy');
    }
}

extensions.add(MyPlugin);
```

### Adding types

If you're using TypeScript or providing a plugin for others, extend the `ApplicationOptions` interface to include your plugin's options:

```ts
declare global {
  namespace PixiMixins {
    interface ApplicationOptions {
      myPlugin?: import('./myPlugin').PluginOptions | null;
    }
  }
}

await app.init({
  myPlugin: {
    customOption: true,
  },
});
```

---

## API reference

- {@link Application}
- {@link ApplicationOptions}
  - {@link AutoDetectOptions}
  - {@link WebGLOptions}
  - {@link WebGPUOptions}
  - {@link CanvasOptions}
  - {@link SharedRendererOptions}
- {@link RenderView}
  - {@link RenderViewOptions}
- {@link TickerPlugin}
- {@link ResizePlugin}
- {@link CullerPlugin}
