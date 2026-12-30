# migration-v8

Checklist v7-ke-v8 untuk mem-porting seluruh codebase: setiap pola v7, pengganti v8-nya, dan tautan ke file topik yang memiliki aturannya. Porting dalam urutan ini: import → init Application → Graphics → Text → event → shader/filter → cleanup.

## Inisialisasi

- `new Application({...})` yang dipakai sinkron → `const app = new Application(); await app.init({...})`; opsi constructor diabaikan dengan peringatan deprecation ([application](application.md)).
- `app.view` → `app.canvas` (`app.view` memberi peringatan).
- `new Application<HTMLCanvasElement>()` → `new Application<Renderer<HTMLCanvasElement>>()`.

## Import

Semua import dari package tunggal `pixi.js`. Tidak pernah memakai package inti `@pixi/*` v7 yang deprecated, pada versi berapa pun: `@pixi/accessibility`, `@pixi/app`, `@pixi/assets`, `@pixi/compressed-textures`, `@pixi/core`, `@pixi/display`, `@pixi/events`, `@pixi/extensions`, `@pixi/extract`, `@pixi/filter-alpha`, `@pixi/filter-blur`, `@pixi/filter-color-matrix`, `@pixi/filter-displacement`, `@pixi/filter-fxaa`, `@pixi/filter-noise`, `@pixi/graphics`, `@pixi/mesh`, `@pixi/mesh-extras`, `@pixi/mixin-cache-as-bitmap`, `@pixi/mixin-get-child-by-name`, `@pixi/mixin-get-global-position`, `@pixi/particle-container`, `@pixi/prepare`, `@pixi/sprite`, `@pixi/sprite-animated`, `@pixi/sprite-tiling`, `@pixi/spritesheet`, `@pixi/text`, `@pixi/text-bitmap`, `@pixi/text-html`. Package pelengkap seperti `@pixi/sound` masih valid.

- Filter komunitas: `@pixi/filter-adjustment` → `import { AdjustmentFilter } from 'pixi-filters/adjustment'`.
- `manageImports: false` → `skipExtensionImports: true`, yang membuang events, filters, accessibility, dan `DOMContainer` sampai Anda meng-import-nya; lihat [environments: build kustom](environments.md#build-kustom).
- Tidak ter-import otomatis, walau dengan import default: `pixi.js/advanced-blend-modes`, `pixi.js/unsafe-eval`, `pixi.js/prepare`, `pixi.js/math-extras`, `pixi.js/dds`, `pixi.js/ktx`, `pixi.js/ktx2`, `pixi.js/basis`, `pixi.js/gif` (`GifSprite` tidak diekspor dari `pixi.js`), `pixi.js/html-source`.

## Graphics

Bentuk dulu, lalu beri style:

```ts
import { Graphics, GraphicsContext, Texture } from "pixi.js";

const g = new Graphics()
  .rect(0, 0, 100, 100)
  .fill({ texture: Texture.WHITE, alpha: 0.5, color: 0xff0000 })
  .stroke({ width: 2, color: "white" })
  .circle(50, 50, 20)
  .cut();

const context = new GraphicsContext().rect(0, 0, 100, 100).fill(0xff0000);
const g1 = new Graphics(context);
const g2 = new Graphics(context);
```

| v7 | v8 |
| --- | --- |
| `beginFill(c).drawRect(...).endFill()` | `rect(...).fill(c)` |
| `beginFill(color, alpha)`, `beginTextureFill({ texture, alpha, color })` | `.fill({ color, alpha, texture })` setelah bentuk |
| `lineStyle(2, 'white')`, `lineTextureStyle({ texture, width, color })` | `.stroke({ width, color, texture })` |
| `beginHole()` / `endHole()` | gambar bentuk lubang, lalu `.cut()` |
| `new Graphics(graphics.geometry)` (`GraphicsGeometry`) | `new Graphics(context)` berbagi `GraphicsContext` |

Setiap `drawX` kehilangan prefix-nya (`drawRect` → `rect`, `drawRoundedRect` → `roundRect`, `drawPolygon` → `poly`); daftar lengkap di [scene-graphics](scene-graphics.md#nama-v7--v8).

## Text

- `new Text('Hello', { fontSize: 24 })` → `new Text({ text: "Hello", style: { fontSize: 24 } })`; objek opsi yang sama untuk `BitmapText` dan `HTMLText`. Argumen posisional masih me-render tetapi mencatat peringatan deprecation.
- `Assets.load('font.fnt')` memuat bitmap font tanpa import tambahan; `style.fontFamily` harus cocok dengan nama `face` font.

## Sprite dan mesh

- `Texture.from(url)` tidak lagi memuat URL: `await Assets.load('image.png')` dulu, lalu `Texture.from('image.png')`.
- `NineSlicePlane` → `new NineSliceSprite({ texture, leftWidth, topHeight, rightWidth, bottomHeight })`.
- `SimpleMesh` → `MeshSimple`, `SimplePlane` → `MeshPlane`, `SimpleRope` → `MeshRope`; semuanya menerima objek opsi.
- `new MeshGeometry(vertices, uvs, indices)` → `new MeshGeometry({ positions: vertices, uvs, indices, topology: "triangle-list" })`.
- ParticleContainer menerima `Particle`, bukan Sprite: `container.addChild(new Sprite(texture))` → `container.addParticle(new Particle(texture))`, dengan `new ParticleContainer({ boundsArea: new Rectangle(0, 0, 800, 600) })`.

## Event dan logika per frame

- `interactive = true` → `eventMode = "static"` (alias legacy masih bekerja). `eventMode` default adalah `'passive'`, jadi listener hanya terpicu pada objek `'static'` atau `'dynamic'`, termasuk parent yang mendelegasikan event child-nya; lihat [events](events.md).
- `buttonMode = true` → `eventMode = "static"; cursor = "pointer"`.
- `app.ticker.add((dt) => ...)` → `app.ticker.add((ticker) => { bunny.rotation += ticker.deltaTime; })`: callback mendapat `Ticker`, bukan angka delta.
- Override `updateTransform()` tidak lagi berjalan per frame → `this.onRender = () => ...` diatur dalam constructor, tidak pernah method bernama `_onRender`. Aturan keduanya: [ticker](ticker.md).

## Shader dan filter

```ts
import { Filter, GlProgram, Shader, UniformGroup } from "pixi.js";

declare const vertexSrc: string;
declare const fragmentSrc: string;

const shader = Shader.from({
  gl: { vertex: vertexSrc, fragment: fragmentSrc },
  resources: {
    myUniforms: new UniformGroup({ uTime: { value: 0, type: "f32" } }),
  },
});

const filter = new Filter({
  glProgram: GlProgram.from({ fragment: fragmentSrc, vertex: vertexSrc }),
  resources: { filterUniforms: { uTime: { value: 0, type: "f32" } } },
});
```

- Menggantikan `Shader.from(vertex, fragment, uniforms)` dan `new Filter(vertex, fragment, { uTime: 0 })`.
- Setiap uniform butuh `type`: `new UniformGroup({ uTime: 1 })` → `{ uTime: { value: 1, type: 'f32' } }`.
- Tekstur adalah entri resource top-level (`texture.source`, `texture.style`), bukan uniform di dalam `UniformGroup`.

## Tekstur

- Sprite hanya mengikuti perubahan `texture.frame` pada tekstur yang dibuat dengan `dynamic: true` sebelum sprite memakainya; selain itu tetapkan `Texture` baru. Lihat [scene-sprite](scene-sprite.md#sub-tekstur-dan-frame).
- `BaseTexture.mipmap` → `autoGenerateMipmaps`. Mipmap RenderTexture tidak dihasilkan ulang setelah render; perbarui sendiri:

```ts
import { RenderTexture, type Container, type Renderer } from "pixi.js";

declare const renderer: Renderer;
declare const scene: Container;

const rt = RenderTexture.create({ width: 100, height: 100, autoGenerateMipmaps: true });
renderer.render({ target: rt, container: scene });
rt.source.updateMipmaps();
```

## API yang berganti nama dan dihapus

Berganti nama; nama lama tetap sebagai alias deprecated yang memberi peringatan:

- `container.name` → `container.label`; `getChildByName(n)` → `getChildByLabel(n)`
- `container.cacheAsBitmap = true` → `container.cacheAsTexture(true)`
- `texture.baseTexture` → `texture.source`
- `event.data.global` → `event.global`
- `renderer.render(stage, { renderTexture })` → `renderer.render({ container: stage, target: renderTexture })`

Dihapus, jadi bentuk v7 gagal di TypeScript:

| v7 | v8 |
| --- | --- |
| `class X extends DisplayObject` | `extends Container` |
| `renderer.backgroundColor = 0x000000` | `renderer.background.color = 0x000000` (atau `background` dalam `init`) |
| `BitmapFont.from("name", style, { chars })` | `BitmapFont.install({ name: "name", style, chars })` |
| `{ stroke: 0xffffff, strokeThickness: 4 }` | `{ stroke: { color: 0xffffff, width: 4 } }` |
| `{ dropShadow: true, dropShadowColor, dropShadowBlur, dropShadowDistance }` | `{ dropShadow: { color, blur, distance, angle, alpha } }` |
| `Loader.shared.add(...).load(cb)` | `await Assets.load(...)` (lihat [assets](assets.md)) |
| `Assets.add('bunny', 'bunny.png')` | `Assets.add({ alias: 'bunny', src: 'bunny.png' })` |
| `utils.isMobile`, `utils.*` apa pun | import langsung: `import { isMobile } from 'pixi.js'` |
| `utils.string2hex("#f00")`, `utils.hex2rgb(n)` | `new Color("#f00").toNumber()`, `new Color(n).toRgbArray()` (lihat [color](color.md)) |
| `BLEND_MODES.ADD` | `"add"` |
| `TextFormat` / `XMLStringFormat` / `XMLFormat` | `bitmapFontTextParser` / `bitmapFontXMLStringParser` / `bitmapFontXMLParser` |

- `Sprite`, `Graphics`, `Mesh`, dan `Text` adalah node leaf dan tidak dapat punya child; bungkus dalam `Container`.
- `renderer.plugins` hilang: gunakan `renderer.extract`, `renderer.events`, `renderer.accessibility`, `renderer.prepare` (setelah `import 'pixi.js/prepare'`). `renderer.view` kini view system; canvas adalah `renderer.canvas` (atau `app.canvas`).
- `getBounds()` mengembalikan `Bounds`: baca `.rectangle` untuk `Rectangle` (`.contains()`); lihat [scene-container](scene-container.md#bounds-dan-konversi-koordinat).
- Culling manual: `cullable = true` plus `CullerPlugin` atau `Culler.shared.cull(...)`; lihat [performance](performance.md#culling).

Konstanta enum menjadi string:

| v7 | v8 |
| --- | --- |
| `SCALE_MODES.NEAREST` / `LINEAR` | `'nearest'` / `'linear'` |
| `WRAP_MODES.CLAMP` / `REPEAT` / `MIRRORED_REPEAT` | `'clamp-to-edge'` / `'repeat'` / `'mirror-repeat'` |
| `DRAW_MODES.TRIANGLES` / `TRIANGLE_STRIP` | `'triangle-list'` / `'triangle-strip'` |
| `DRAW_MODES.LINES` / `LINE_STRIP` / `POINTS` | `'line-list'` / `'line-strip'` / `'point-list'` |

## Objek settings dihapus

Setiap pengaturan v7 kini opsi `app.init()` atau field `defaultOptions` statis:

| v7 | v8 per app (`app.init`) | default global v8 (atur sebelum `init` / pembuatan tekstur) |
| --- | --- | --- |
| `settings.RESOLUTION` | `resolution` (dengan `autoDensity: true`) | `AbstractRenderer.defaultOptions.resolution` |
| `settings.ROUND_PIXELS` | `roundPixels: true` | `AbstractRenderer.defaultOptions.roundPixels = true` |
| `settings.FAIL_IF_MAJOR_PERFORMANCE_CAVEAT` | `failIfMajorPerformanceCaveat` | `AbstractRenderer.defaultOptions.failIfMajorPerformanceCaveat` |
| `settings.PREFER_ENV` | `preference: "webgl"` | |
| `settings.ADAPTER` | | `DOMAdapter.set(adapter)` sebelum `init` (`BrowserAdapter` default, `WebWorkerAdapter`; lihat [environments](environments.md)) |
| `BaseTexture.defaultOptions.scaleMode` / `settings.SCALE_MODE` | per tekstur: `source.scaleMode` | `TextureSource.defaultOptions.scaleMode = "nearest"` |
| `settings.MIPMAP_TEXTURES` | per tekstur: `autoGenerateMipmaps` | `TextureSource.defaultOptions.autoGenerateMipmaps = true` |
| `settings.TARGET_FPMS` | | `Ticker.targetFPMS` |

```ts
import { AbstractRenderer, Application, TextureSource } from "pixi.js";

AbstractRenderer.defaultOptions.roundPixels = true;
TextureSource.defaultOptions.scaleMode = "nearest";

const app = new Application();
await app.init({ width: 320, height: 180 }); // app.renderer.roundPixels === true
```

`AbstractRenderer.defaultOptions` digabungkan ke opsi di dalam `init()`, jadi mengubahnya sesudahnya tidak berpengaruh; `renderer.roundPixels` adalah getter read-only, jadi piksel bulat tidak dapat dinyalakan setelah init. Setiap `Sprite`, `Graphics`, `Text`, `Mesh`, `TilingSprite`, `NineSliceSprite`, dan `ParticleContainer` juga menerima `roundPixels`-nya sendiri (opsi atau properti).
