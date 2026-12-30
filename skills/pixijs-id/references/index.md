# Indeks referensi PixiJS

Lihat di sini bila tidak ada baris router di `SKILL.md` yang cocok: setiap file topik dan sub-halaman, dengan keyword long-tail (opsi langka, nama v7, string error, gejala) yang mengirim Anda ke sana. Buka file tempat Anda mendarat dan baca.

## Dasar

### [application](application.md)
Keyword: `new Application(options)` (constructor v7), `app.view` → `app.canvas`, `app.domContainerRoot`, `releaseGlobalResources`, `removeView`, destroy sebelum init, `Assets.unload` saat teardown, `ResizePlugin`, `ResizeObserver`, `app.resize()`, `cancelResize`, event `'resize'` renderer, `renderer.view.autoDensity`, `renderer.resolution`, `devicePixelRatio`, `TickerPlugin`, `ApplicationPlugin`, `ExtensionType.Application`, prioritas ekstensi, `PixiMixins.ApplicationOptions`.

- [application/application-options.md](application/application-options.md): setiap opsi `app.init` dan default-nya. Keyword: `ApplicationOptions`, `background`/`backgroundColor`, `backgroundAlpha` (tetap setelah init), `clearBeforeRender`, `antialias`, `depth`, `transient`, `roundPixels`, `hello`, `failIfMajorPerformanceCaveat`, `bezierSmoothness`, `culler.updateTransform`, `eventMode`, `eventFeatures`, `accessibilityOptions`, `context`, `powerPreference`, `premultipliedAlpha`, `preserveDrawingBuffer` / `toDataURL`, `preferWebGLVersion`, `multiView`, `useBackBuffer`, `forceFallbackAdapter`, `tileBasedGpu`, `gpu`, `gcActive`, `gcMaxUnusedTime`, `gcFrequency`, `textureGC*`/`renderableGC*` deprecated, override per renderer `webgl`/`webgpu`/`canvasOptions`.

### [core-concepts](core-concepts.md)
Cara frame sampai ke layar; loop per frame ada di [ticker](ticker.md). Keyword: `WebGLRenderer`, `WebGPURenderer`, `CanvasRenderer`.

- [core-concepts/renderers.md](core-concepts/renderers.md): backend, opsi `renderer.render()`, render target, `generateTexture`, interop. Keyword: `preference` string vs array, `isWebGPUSupported`, `isWebGLSupported`, `renderer.name` vs `type`, `instanceof WebGPURenderer`, batas renderer Canvas (filter dilewati, `Mesh` tidak menggambar apa pun), `WebGLLoader`/`WebGPULoader`/`CanvasLoader`, code-splitting sistem renderer, `new WebGLRenderer()` + `renderer.init()`, `mipLevel`, `layer`, `flipY`, `colorAttachments`, `depthStencilAttachment`, target depth saja, `renderTarget.push`/`pop`/`bind`/`getBindState`, `copyDepthTexture`, `generateTexture` `frame`/`resolution`/`clearColor`, "copyTo is not a function", `resetState`, `webglcontextlost`, `GPUDevice.lost`, `isBundleValid`/`RenderBundle`.

### [ticker](ticker.md)
Keyword: `addOnce`, `remove(fn, context)`, callback `dt` v7 (TS2365, `NaN`), readback piksel, `elapsedMS`, `targetFPMS`, `FPS`, `onRender` saat tak terlihat, `_onRender` (TS2415, TS2425), override `updateTransform` v7 (TS2416), `Ticker.system`, `new Ticker`, `autoStart: false`, `ticker.update(time)`, render ganda, pause `visibilitychange`.

### [environments](environments.md)
Keyword: `DOMAdapter.set`/`get`, `BrowserAdapter`, `WebWorkerAdapter`, `transferControlToOffscreen`, resize/DPR worker lewat `postMessage`, bundling worker `new URL(..., import.meta.url)`, "Image is not defined", `HTMLText`/SVG/`extract.image` di worker, `createImageBitmap`, node-canvas, interface `Adapter`, `adapter.fetch`, `preferWorkers`, `preferCreateImageBitmap`, `unsafe-eval`, `manageImports`, tree-shaking, `pixi.js/browser`, `pixi.js/webworker`, `pixi.js/events`, `pixi.js/filters`, `loadEnvironmentExtensions`, `autoDetectEnvironment`, `settings.ADAPTER` v7.

### [create](create.md)
Keyword: `create pixi.js`, template (`bundler-vite`, `bundler-webpack`, `bundler-esbuild`, `bundler-import-map`, `creation-web`, `framework-react`, `extension-default`), `npm install pixi.js`, pemisah `--`, versi Node, "Top-level await is not available", target `es2022`, `@types/web`, "Cannot find name GPUTextureUsage" (TS2552), `moduleResolution` `node`/`bundler` (TS2882, TS5107, TS5108).

### [migration-v8](migration-v8.md)
Checklist v7 seluruh codebase; setiap entri menautkan file topik yang memiliki aturannya. Keyword: `@pixi/*`, `pixi-filters`, `beginFill`/`endFill`/`lineStyle`/`drawRect`, `beginHole`, `GraphicsGeometry`, argumen posisional `Text`, `NineSlicePlane`, `SimpleMesh`/`SimplePlane`/`SimpleRope`, `MeshGeometry`, `ParticleContainer`/`Particle`, `interactive`/`buttonMode`, `dt` ticker, `Shader.from`/`Filter`/`UniformGroup`, `BaseTexture`/`baseTexture`, `mipmap`/`autoGenerateMipmaps`, frame tekstur dinamis, `cacheAsBitmap`, `getChildByName`, `settings.RESOLUTION`/`ROUND_PIXELS`/`SCALE_MODE`/`PREFER_ENV`/`TARGET_FPMS`/`ADAPTER`, `defaultOptions`, `getBounds` mengembalikan `Bounds`, `SCALE_MODES`/`WRAP_MODES`/`DRAW_MODES`/`BLEND_MODES`, `Loader.shared`, `Assets.add` posisional, `BitmapFont.from`, `strokeThickness`/`dropShadow`, penggantian nama parser `TextFormat`.

### [scene-core-concepts](scene-core-concepts.md)
Keyword: `addChild` pada `Sprite`/`Graphics`/`Text` (peringatan deprecation), `ParticleContainer.addChild` melempar error, `DisplayObject` dihapus, ikhtisar tipe mask.

- [transforms.md](scene-core-concepts/transforms.md): `localTransform`, `groupTransform`, `worldTransform`, `getGlobalTransform`, koordinat layar vs global, canvas terskala CSS, `event.client`, `app.renderer.events.pointer.global`, `getGlobalAlpha`, `scale = 0` / pembagian nol `toLocal`.
- [render-groups.md](scene-core-concepts/render-groups.md): `isRenderGroup`, `enableRenderGroup`, menggeser atau men-zoom dunia besar, memudarkan HUD, render group vs `cacheAsTexture`, render group bersarang.
- [constructor-options.md](scene-core-concepts/constructor-options.md): `new Container({ ... })`, `children`/`parent`/`label`, `width`/`height` dalam opsi (skala tetap 1), `cacheAsTexture` dalam opsi (error tipe, kemudian melempar), `setMask`, `interactive`, `effects`, `boundsArea`, `autoGarbageCollect`.
- [layers.md](scene-core-concepts/layers.md): `RenderLayer`, `attach`/`detach`/`detachAll`, `renderLayerChildren`, y-sort, `sortFunction`, `sortRenderLayerChildren`, `layer.visible` diabaikan, reparent melepas, layer dalam render group lain, filter pada ancestor layer.
- [masking.md](scene-core-concepts/masking.md): `StencilMask`, `AlphaMask`, `ColorMask`, `ScissorMask`, channel `'alpha'` vs merah, mask inverse, `mask = null`, menghancurkan tekstur mask, "[MaskFilter] The mask texture was destroyed", mask di renderer Canvas.

## Objek scene

### [scene-container](scene-container.md)
Keyword: `addChildAt`, bug rentang `removeChildren`, `replaceChild`, `removeFromParent`, `getChildByLabel`, `sortableChildren`, "contains is not a function" (`getBounds().rectangle`), `getGlobalPosition`, `getSize`, event `childAdded`/`added`/`destroyed`/`visibleChanged`, `destroy(true)`.

### [scene-sprite](scene-sprite.md)
Keyword: `skipCache`, `defaultAnchor`, `frame` tekstur readonly (TS2540), `texture.update()` vs `source.update()`, menggambar ulang canvas, `destroy(true)` pada tekstur bersama.

- [sprite.md](scene-sprite/sprite.md): `Sprite.from`, `visualBounds`, `roundPixels`, tekstur canvas dan video.
- [animated-sprite.md](scene-sprite/animated-sprite.md): fps `animationSpeed`, `autoPlay`, `autoUpdate` / `Ticker.shared`, penggantian `textures`, putar ulang sekali-jalan `gotoAndPlay`, `onComplete`, `time` `FrameObject` dalam ms, `fromFrames`/`fromImages`, `updateAnchor`, `currentFrame` di luar rentang.
- [nineslice-sprite.md](scene-sprite/nineslice-sprite.md): `NineSlicePlane` v7, `leftWidth`/`topHeight`, `defaultBorders`, nine-slice dari `generateTexture` (`frame` `Rectangle`), `originalWidth`.
- [tiling-sprite.md](scene-sprite/tiling-sprite.md): `tilePosition`, `tileScale`, `tileRotation`, `applyAnchorToTexture`, NPOT, `addressMode` `'repeat'`.

### [scene-graphics](scene-graphics.md)
Keyword: `SmoothGraphics`, `DashLineShader`, garis putus-putus, anti-aliasing tanpa MSAA, `GraphicsPath`, `FillStyle`/`StrokeStyle`, `addColorStop`, `colorStops`, `textureSpace` `global`/`local`, `repetition`/`setTransform` `FillPattern`, `poly`/`roundRect`/`star`/`regularPoly`/`roundPoly`/`roundShape`/`chamferRect`/`filletRect`, `moveTo`/`lineTo`/`bezierCurveTo`/`quadraticCurveTo`/`arc`/`arcTo`/`arcToSvg`/`closePath`/`beginPath`, lubang `cut`, `containsPoint`, `clone(true)`, `clear`, `bounds`, `setFillStyle`/`setStrokeStyle`, `defaultFillStyle`/`defaultStrokeStyle`, `rotateTransform`/`translateTransform`/`scaleTransform`/`setTransform`/`transform`/`save`/`restore`, `alignment`/`pixelLine`/`cap`/`join`/`miterLimit` stroke, `g.texture()`, `batchMode`, `customShader`, `roundPixels`, `drawCircle`/`beginHole`/`endHole`/`beginTextureFill`/`GraphicsGeometry` v7. Gejala: bentuk tidak menggambar apa pun, gradien menampilkan satu warna, bentuk terputar mendarat di tempat salah, konteks bersama dihancurkan dan render melempar error, menggambar ulang setiap frame.

- [scene-graphics/smooth-graphics.md](scene-graphics/smooth-graphics.md): `SmoothGraphics` (anti-aliasing shader), kapan memilihnya dibanding `Graphics`, `pixelLine` mempertahankan lebar, aturan dash `DashLineShader`, tanpa berbagi konteks dengan `Graphics`, biaya batching dan gerakan, sambungan.

### [scene-text](scene-text.md)
Keyword: default `TextStyle` (fill hitam), constructor posisional deprecated, aksara Arab/CJK/berbentuk.

- [text.md](scene-text/text.md): field `TextStyle`, `tagStyles`, `textureStyle` `scaleMode: 'nearest'`, stroke terpotong `padding`, teks `FillGradient`/`FillPattern`, array gradien v7, berbagi dan menghancurkan `TextStyle`.
- [bitmap-text.md](scene-text/bitmap-text.md): `BitmapFont.install`, `dynamicFill`, `chars`, `BitmapFontManager`, nama face `.fnt`, MSDF, peringatan `resolution`.
- [html-text.md](scene-text/html-text.md): `HTMLTextStyle`, `addOverride`/`cssOverrides`, tekstur async dengan lebar sinkron, font.
- [split-text.md](scene-text/split-text.md): `SplitText`, `SplitBitmapText`, `autoSplit`, `charAnchor`, `lines`/`words`/`chars`.

### [scene-mesh](scene-mesh.md)
Keyword: `topology` `triangle-strip`/`line-strip`, `indexCount`, `batchMode`, `shrinkBuffersToFit`, `aPosition`/`aUV`, `getBuffer().update()`, `State`, shader kustom pada mesh, `hitArea`/`containsPoint`, UV sub-tekstur atlas, UV di atas 1, `SimpleMesh`/`SimplePlane`/`SimpleRope`/`drawMode` v7, `onRender` yang diganti menghentikan update.

- [mesh.md](scene-mesh/mesh.md): opsi `Mesh` dasar, memperbarui buffer vertex, menggambar sebagian index buffer, shader kustom.
- [mesh-simple.md](scene-mesh/mesh-simple.md): `vertices` `MeshSimple`, `autoUpdate`.
- [mesh-plane.md](scene-mesh/mesh-plane.md): `verticesX`/`verticesY` `MeshPlane`, `autoResize`, `PlaneGeometry.build`.
- [mesh-rope.md](scene-mesh/mesh-rope.md): `points` `MeshRope`, `textureScale`, lebar rope, `RopeGeometry.update`, jejak.
- [mesh-perspective.md](scene-mesh/mesh-perspective.md): `PerspectiveMesh`, `setCorners`, `x0`..`y3`, `PerspectivePlaneOptions`.

### [scene-particle-container](scene-particle-container.md)
Keyword: `IParticle`, pengetikan `particleChildren` (TS2339 pada `tint`/`alpha`), `removeParticle`/`removeParticles`/`addParticleAt`, `dynamicProperties` `vertex`/`position`/`rotation`/`uvs`/`color`, `boundsArea` vs `hitArea`, `Particle.defaultOptions`, `ParticleShader`, child `Sprite` v7, `maxSize`, key `tint`/`alpha`/`scale`.

### [scene-dom-container](scene-dom-container.md)
Keyword: `pixi.js/dom`, `skipExtensionImports`, `DOMPipe`, overlay/input/iframe HTML, tembus klik `pointer-events`, offset wrapper berposisi, `removeFromParent` ancestor, `dom.width` menskalakan, transform CSS ditimpa, TS7016.

### [scene-gif](scene-gif.md)
Keyword: side-effect import `pixi.js/gif`, import type saja terhapus, `data.fps` dan frame tanpa waktu, `fps` `GifSprite` diabaikan, `autoUpdate` pada `Ticker.shared`, `clone`, `Assets.unload` vs `destroy(true)`, `parser: 'gif'`.

### [html-source](html-source.md)
Keyword: `HTMLSourceCanvas`, `HTMLSource.defaultOptions`, error `texElementSubImage2D`/`drawElementImageToTexture`/`texElementImage2D`/`copyElementImageToTexture`, `autoLayout`/`autoUpdate`/`autoRequestPaint`, `content="drawable"`, `layoutsubtree`, elemen di dalam canvas (constructor melempar error), `isReady`, `updateElementGeometry`/`clearElementGeometry`/`canvasTransform`, `captureElementImage`, `ElementImage`, `autoClose`, `snapshot.close()`, `Sprite.from` vs `new Sprite(source)`, prioritas deteksi `Texture.from` -10, Chrome 155/157.

## Utilitas

### [assets](assets.md)
Keyword: array `Assets.load` tidak iterable (TS2488), `Assets.get` dengan key array, `strategy` `skip`/`retry`, `retryCount`, `onError` pada setiap percobaan, `data` hanya pada load pertama, URL tak dikenal menghasilkan `null`, URL `blob:`, tanpa loader audio, `Assets.reset`, `defaultSearchParams`, `bundleIdentifier`, nama loader (`loadTextures`, `loadSvg`, `loadVideoTextures`, `loadJson`, `loadTxt`, `spritesheetAsset`), `loadParser`, `crossOrigin`, `setPreferences`.

- [bundles.md](assets/bundles.md): `addBundle`, key hasil `loadBundle`, `unloadBundle`, bundle tak terdaftar menghasilkan `undefined`.
- [manifests.md](assets/manifests.md): `Assets.init({ manifest })`, inline atau dari URL.
- [caching.md](assets/caching.md): `Assets.get`, `Assets.unload`, class `Cache`.
- [background.md](assets/background.md): `backgroundLoad`, `backgroundLoadBundle`.
- [progress.md](assets/progress.md): `onProgress` untuk loading bar.
- [spritesheet.md](assets/spritesheet.md): field JSON `Spritesheet`, `meta.scale`, `related_multi_packs`, `parseSync`, sheet buatan tangan, `data.texture`, cleanup.
- [fonts.md](assets/fonts.md): `loadWebFont`, deskriptor `family` dan `data`, bitmap font (`.fnt`, `.xml`).
- [video.md](assets/video.md): opsi `VideoSource`, play/unmute `resource`, autoplay dan suara, `updateFPS`, `crossorigin`.
- [svg.md](assets/svg.md): SVG sebagai tekstur atau `GraphicsContext`, `parseAsGraphicsContext` / `setPreferences`, `<style>` diabaikan.
- [compressed-textures.md](assets/compressed-textures.md): import KTX2, Basis, DDS, KTX, dan ASTC mentah, `getSupportedCompressedTextureFormats`, `srgb` ASTC.
- [resolution.md](assets/resolution.md): `@2x`, `RETINA_PREFIX`, `texturePreference`, pola format `{webp,png}`.

### [events](events.md)
Keyword: `eventMode` `none`/`passive`/`auto`/`static`/`dynamic`, `app.init({ eventMode })`, `isInteractive`, `interactive`, `buttonMode`, `e.detail`, `pointerupoutside`, `contextmenu` / klik kanan, fase capture, `stopPropagation`, delegasi parent pasif, `cursorStyles`, `persistentDeviceId`, pemakaian ulang objek event, `FederatedWheelEvent`, `preventDefault` wheel / scroll halaman.

### [math](math.md)
Keyword: `copy()` hilang, `Point.shared`/`Matrix.shared`/`Matrix.IDENTITY`, `PointData`, `PointLike`, mirror/flip/skala negatif, `setTransform`, `Rectangle` `pad`/`fit`/`enlarge`/`ceil`/`containsRect`/`intersects`/`copyFromBounds`, `Rectangle.EMPTY`, `Circle`/`Ellipse`/`Polygon`/`RoundedRectangle`/`Triangle`, `strokeContains`, `isClockwise`, `containsPolygon`, `SHAPE_PRIMITIVE`, bug out-param `rotate` math-extras, `intersection`, `union`, `lineIntersection`/`segmentIntersection` tidak diekspor.

### [color](color.md)
Keyword: `0xRRGGBBAA` melempar error, alpha tint, `toRgba` ternormalisasi, `toUint8RgbArray`, `toHexa`, `toPremultiplied`, `Color.shared`, `isColorLike`, `toBgrNumber`.

### [accessibility](accessibility.md)
Keyword: `accessibleHint`, `accessibleText`, `accessibleType`, `accessibleChildren`, `accessiblePointerEvents`, `AccessibilitySystem`, `enabledByDefault`, `debug`, `activateOnTab`, `deactivateOnMouseMove`, `setAccessibilityEnabled`, urutan tab, title "container N", mengganti label elemen, aktivasi keyboard dengan `e.global` undefined, hook sentuh mobile, `pixi.js/accessibility` dengan `skipExtensionImports`, tidak tersedia di renderer Canvas dan Web Worker.

## Efek dan rendering

### [blend-modes](blend-modes.md)
Keyword: `BLEND_MODES` v7, `none`/`min`/`max`, `inherit`, `blendMode` root `renderer.render`, pewarisan `isRenderGroup`, blend mode `cacheAsTexture`, isolasi layer erase, paint-out `RenderTexture` dengan `clear: false`, `pixi.js/advanced-blend-modes`, `color-burn`/`overlay`/`soft-light`, `useBackBuffer`, `Filter.defaultOptions.resolution`.

### [filters](filters.md)
Keyword: array `filters` beku, "object is not extensible", `BlurFilter` `strengthX`/`strengthY`/`kernelSize`/`repeatEdgePixels`, urutan multiply dan preset `ColorMatrixFilter`, sprite map `DisplacementFilter` dan `scale` Point, `seed` `NoiseFilter`, `defaultFilterVert`, filter `GlProgram`, `vTextureCoord`, `uInputSize`, `uOutputFrame`, `uInputClamp`, `uSampler` v7, error link highp ("Precisions of uniform ... differ"), warna premultiplied / filter invert, `resolution: 'inherit'`, `antialias`, `clipToViewport`, filter layar penuh dengan `app.screen`, `uBackTexture`, filter gl saja di WebGPU, `@pixi/filter-*` (v7), `filter.uniforms` v7, `new Filter(vertex, fragment, uniforms)` v7.

- [filters/multi-pass.md](filters/multi-pass.md): `apply()` kustom, bloom, `TexturePool.getSameSizeTexture`, `applyFilter`, `compatibleRenderers`, `getFilterTexture` v7.
- [filters/wgsl-filter.md](filters/wgsl-filter.md): kerangka filter WGSL, program `gpu`, `GlobalFilterUniforms`, binding `@group(0)`.

### [custom-rendering](custom-rendering.md)
Keyword: `uWorldTransformMatrix`, `uTransformMatrix`, `uColor`, `uWorldColorAlpha`, `projectionMatrix`/`translationMatrix` v7, `mesh.texture` dengan shader kustom, output shader premultiplied, `#version 300 es`, presisi dan presisi sampler, `compatibleRenderers`, "Mesh shader has no gpuProgram", `isStatic`/`update()`, UBO / `ubo: true`, resource `uTexture`/`uSampler`/`source.style`, pencocokan key resource, CSP `unsafe-eval`.

- [custom-rendering/uniform-types.md](custom-rendering/uniform-types.md): string `type` uniform, `mat3x3<f32>` dari `Matrix`, matriks non-persegi, uniform array dengan `size`.
- [custom-rendering/advanced-gpu.md](custom-rendering/advanced-gpu.md): `Batcher` kustom (`ExtensionType.Batcher`, `batcherName`, `BatchableElement`), `InstructionPipe` dan `destroyInstructionSet`, rentang `Buffer.update`, `BufferImageSource.update`, `vertexCount`/`getSize`, `indexCount`/`batchMode`, `clockwiseFrontFace`/`cullMode`, `overrides`/`ShaderOverrides` WGSL, `gpuLayout`, sampling depth `TextureView`, tekstur integer (`usampler2D`), beberapa color attachment (`colorAttachments`, MRT, output fragment, `clearValue`/`loadOp`), tekstur 3D/array (`sampler3D`, `layer`), storage texture, render bundle, `TexturePool.getOptimalTexture`.

### [performance](performance.md)
Keyword: jank, teardown level, `releaseGlobalResources`, `gcMaxUnusedTime`/`gcFrequency`/`gcActive`, `textureGC` deprecated, `texture.source.unload()`, `pixi.js/prepare`, `prepare.upload`, destroy bertahap, `updateCacheTexture`, ukuran tekstur maksimum, `maxBatchableTextures`, `@0.5x`, `Culler`, `cullArea`, `cullableChildren`, ter-cull satu frame terlambat, `filterArea`, `repeatEdgePixels`, biaya mask, `interactiveChildren`, `RenderTexture` MSAA transient, `tileBased`, rentang `Buffer.update`, render bundle, `generateTexture` sebuah `Graphics`.

## 3D

### Skill `pixijs-3d`
PixiJS 3D (`@pixi/3d`); baris 3D di `SKILL.md` mengatakan tempat skill berada. Keyword: scene 3D, `View3D`, `Mesh3D`, `Model3D`, glTF/GLB, kamera perspektif, depth buffer, cahaya, bayangan, material PBR, animasi skinned, kontrol orbit, first person, third person, model viewer, `pixi3d`.
