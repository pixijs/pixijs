# core-concepts

How PixiJS v8 gets pixels on screen: choosing WebGL/WebGPU/Canvas, `renderer.render()` and render targets, drawing to several canvases, baking containers into textures, and context loss. Details live in [renderers](core-concepts/renderers.md).

`app.renderer` is the `WebGLRenderer`, `WebGPURenderer`, or `CanvasRenderer` chosen by `autoDetectRenderer` inside `app.init({ preference })`; it is `undefined` until `init()` resolves ([application](application.md)). The `TickerPlugin` calls `app.render()` every frame; the frame order, priorities and manual loops are in [ticker](ticker.md).

- **Choosing between WebGL and WebGPU?** Leave `preference` unset (WebGL first) for production; WebGPU is still experimental. Preference forms, fallbacks and what the Canvas renderer skips: [renderers](core-concepts/renderers.md#preference-forms).
- **Rendering into a texture or a custom render target?** Pass `target` to `renderer.render()`, or build a `RenderTarget` with explicit color and depth attachments: [renderers](core-concepts/renderers.md#render-targets).
- **Drawing to more than one canvas?** Register each with `renderer.addView({ canvas })` and pass it as `target`; always pass `multiView: true` at init, since WebGL's `addView` throws without it and WebGPU ignores it. With an `Application`, use `app.addView` ([application](application.md#multiple-canvases-multiview)). Clearing, sizing and WebGL cost: [renderers](core-concepts/renderers.md#multiple-canvases-multiview).
- **Baking a container into a texture?** `renderer.generateTexture(container)` or `generateTexture({ target, frame: new Rectangle(...), resolution })`; its local-space capture and the `frame` rules: [renderers](core-concepts/renderers.md#generating-a-texture-from-a-container).
- **Code-splitting backend-specific systems and pipes?** Renderer loader extensions (`WebGLLoader`, `WebGPULoader`, `CanvasLoader`): [renderers](core-concepts/renderers.md#lazy-loading-backend-specific-systems-and-pipes).
- **Adding 3D to a PixiJS app?** Use `@pixi/3d` and its `pixijs-3d` skill; its `View3D` draws through the PixiJS renderer, so there is no second library to keep in step.
- **Sharing the GPU context with another library, or recovering from context loss?** [renderers](core-concepts/renderers.md#interop-with-other-gpu-libraries).
- **Running in a Web Worker, Node, or under strict CSP?** [environments](environments.md).
- **Writing a custom renderable?** Implement a `RenderPipe` and register it via extensions: [custom-rendering](custom-rendering.md).
