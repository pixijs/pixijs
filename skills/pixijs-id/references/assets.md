# assets

Singleton `Assets`: urutan init, bentuk hasil load, parser dan URL tanpa ekstensi, `LoadOptions` dan error, `data` per asset, preferensi dan perutean fetch, serta sub-halaman mana yang membahas tiap format.

## Urutan init

```ts
import { Application, Assets, Sprite, Texture } from "pixi.js";

declare const app: Application;

await Assets.init({ basePath: "/static/", manifest: "manifest.json" });

const texture = await Assets.load<Texture>("bunny.png");
app.stage.addChild(new Sprite(texture));

const loaded = await Assets.load<Texture>(["hero.png", "enemy.png"]);
const hero = loaded["hero.png"];

Assets.add({ alias: "logo", src: "logo.webp" });
await Assets.load("logo");
const logo = new Sprite(Assets.get("logo"));
```

`Assets.init()` opsional, berjalan sekali, dan harus di-await sebelum `load`, `loadBundle`, `backgroundLoad`, atau `unload` apa pun, karena pemanggilan itu memanggil `init()` sendiri bila belum berjalan. `Assets.init({...})` berikutnya hanya mencatat "AssetManager already initialized" dan membuang setiap opsi: `basePath` tidak diterapkan dan bundle manifest tidak pernah didaftarkan (`loadBundle` nama yang tidak terdaftar menghasilkan `undefined` tanpa error). Taruh `basePath`, `manifest`, dan preferensi dalam satu pemanggilan pertama itu; setelahnya ubah preferensi dengan `Assets.setPreferences` dan tambahkan bundle dengan `Assets.addBundle`.

## Hasil load dan key

- `Assets.load([...])` menghasilkan objek yang di-key menurut tiap URL atau alias yang diminta, tidak pernah array: `const [a, b] = await Assets.load([...])` gagal di tsc (TS2488) dan melempar "is not iterable". Baca entri menurut key, atau gunakan `Object.values(result)`.
- URL polos hanya di-cache di bawah string persis itu. Daftarkan nama pendek dengan `Assets.add({ alias: "hero", src: "hero.png" })` sebelum memuat bila Anda ingin `Assets.get("hero")`. Bentuk posisional v7 `Assets.add("bunny", "bunny.png")` dihapus; gunakan objek opsi.
- `Texture.from(url)` dan `Sprite.from(url)` tidak lagi mengambil dari jaringan di v8; keduanya membaca cache yang diisi `Assets.load` ([scene-sprite](scene-sprite.md#memuat-sebelum-membuat)).
- `Assets.load()` meng-cache sampai Anda unload. Di antara level atau layar, bebaskan dengan `Assets.unload` / `Assets.unloadBundle` ([caching](assets/caching.md)).

## Tipe file yang didukung

| Tipe                | Ekstensi                                                       | ID Parser                             | Loader | Catatan |
| ------------------- | ---------------------------------------------------------------- | ------------------------------------- | ------ | ----- |
| Tekstur            | `.png`, `.jpg`, `.jpeg`, `.webp`, `.avif`                        | `texture`                             | `loadTextures` | |
| SVG                 | `.svg`                                                           | `svg`                                 | `loadSvg` | Tekstur atau `GraphicsContext` ([svg](assets/svg.md)) |
| Tekstur video      | `.mp4`, `.m4v`, `.webm`, `.ogg`, `.ogv`, `.h264`, `.avi`, `.mov` | `video`                               | `loadVideoTextures` | [video](assets/video.md) |
| Spritesheet       | `.json` (format Spritesheet)                                     | `spritesheet`                         | `spritesheetAsset` | [spritesheet](assets/spritesheet.md) |
| Bitmap font        | `.fnt`, `.xml`                                                   | `bitmap-font`                         | `loadBitmapFont` | Terdaftar secara default ([fonts](assets/fonts.md)) |
| Web font           | `.ttf`, `.otf`, `.woff`, `.woff2`                                | `web-font`                            | `loadWebFont` | [fonts](assets/fonts.md) |
| JSON                | `.json`                                                          | `json`                                | `loadJson` | |
| Teks                | `.txt`                                                           | `text`                                | `loadTxt` | |
| Tekstur terkompresi | `.astc`, `.basis`, `.dds`, `.ktx`, `.ktx2`                       | `astc`, `basis`, `dds`, `ktx`, `ktx2` | | Masing-masing butuh side-effect import-nya ([compressed-textures](assets/compressed-textures.md)) |
| GIF beranimasi       | `.gif`                                                           | `gif`                                 | | Butuh `import 'pixi.js/gif'`; mengembalikan `GifSource` ([scene-gif](scene-gif.md)) |

Tidak ada loader audio: audio `.mp3`/`.wav`/`.ogg` menghasilkan `null` (`.ogg` dicoba sebagai video). Gunakan `@pixi/sound` atau library audio lain.

## Memaksa parser dengan `parser`

Loader memilih parser hanya dengan menguji string URL: ekstensi path sebelum `?` (`photo.png?v=3` bekerja), atau tipe MIME URL `data:`. `Content-Type` server tidak pernah dilihat. URL yang tidak dikenali parser mana pun (`https://cdn.example.com/image?id=42`, URL `blob:` apa pun dari `URL.createObjectURL`, `/api/assets/hero`, path ber-hash konten tanpa suffix) tidak diambil sama sekali: `Assets.load` mencatat `[Assets] <url> could not be loaded as we don't know how to parse it, ensure the correct parser has been added` dan menghasilkan `null`. Ia tidak melempar error dan `onError` tidak terpicu, jadi kegagalan muncul kemudian sebagai tekstur null. Atur field `parser` top-level (di samping `src` dan `data`, bukan di dalam `data`) ke ID Parser dari tabel:

```ts
import { Assets, Texture } from "pixi.js";

declare const blob: Blob;

const texture = await Assets.load<Texture>({ src: URL.createObjectURL(blob), parser: "texture" });

const config = await Assets.load({ alias: "config", src: "https://api.example.com/v1/config", parser: "json" });

const clip = await Assets.load<Texture>({
  src: "https://cdn.example.com/stream/xyz",
  parser: "video",
  data: { mime: "video/mp4" },
});
```

URL dengan ekstensi yang dikenali tidak butuh `parser`. Field `loadParser` v7 masih bekerja dengan nama loader (`loadParser: "loadTextures"`) tetapi mencatat peringatan deprecation; gunakan `parser: "texture"`.

## Opsi load dan penanganan error

Dua set opsi terpisah:

1. **`LoadOptions`**: argumen kedua `Assets.load` saja. Mengendalikan pemulihan error, retry, dan progress di seluruh pemanggilan. `Assets.loadBundle(ids, onProgress)` hanya menerima fungsi progress; mengirim objek opsi di sana melempar "onProgress is not a function". Atur strategi bundle dan retry lewat `Assets.init({ loadOptions })` atau `Loader.defaultOptions`.
2. **`data`**: field pada tiap deskriptor asset, diteruskan ke parser asset itu.

```ts
import { Assets } from "pixi.js";

declare function updateBar(p: number): void;

await Assets.load(["hero.png", "enemy.png"], {
  onProgress: (p) => updateBar(p),
  onError: (err, url) => {
    const src = typeof url === "string" ? url : url.src;
    console.warn("failed:", src, err);
  },
  strategy: "retry",
  retryCount: 3,
  retryDelay: 250,
});
```

- `onProgress(progress)`: `[0, 1]` saat asset dalam pemanggilan selesai.
- `onError(error, url)`: bertipe `string | ResolvedAsset`, tetapi loader selalu mengirim `ResolvedAsset`; guard di atas membuat TypeScript senang.
- `strategy: 'throw' | 'skip' | 'retry'`, default `'throw'`. `'skip'` memanggil `onError` sekali dan selesai tanpa asset yang gagal (`undefined` untuk URL tunggal, key hilang dari record untuk array). `'retry'` mencoba lagi yang gagal.
- `retryCount`, default `3`: retry per asset di bawah `'retry'`, jadi asset yang terus gagal dicoba `retryCount + 1` kali. `onError` terpicu setelah **setiap** percobaan gagal (bukan sekali di akhir), lalu pemanggilan reject seperti `'throw'`. Hitung kegagalan sendiri untuk melaporkan yang terakhir saja.
- `retryDelay`, default `250` ms antar-retry.

Default global berada di `Loader.defaultOptions`, atau kirim `loadOptions` ke `Assets.init()`.

### `data` per asset

| Tipe asset         | Bentuk `data` | Opsi utama |
| ------------------ | ------------ | ----------- |
| Tekstur (gambar)    | `TextureSourceOptions` | `resolution`, `scaleMode`, `alphaMode`, `autoGenerateMipmaps`, `antialias`, `addressMode` |
| SVG                | `{ parseAsGraphicsContext?, resolution? }` | Mode Graphics; raster lebih tajam |
| Video              | `VideoSourceOptions` | `autoPlay`, `loop`, `muted`, `playsinline`, `preload`, `updateFPS`, `crossorigin`, `mime` |
| Web font           | `LoadFontData` | `family`, `weights`, `style`, `display`, `unicodeRange`, `featureSettings` |
| Bitmap font        | tidak ada | Deteksi distance-field mengatur scale mode dan mipmap |
| Spritesheet        | `{ texture?, imageFilename?, ignoreMultiPack?, textureOptions?, cachePrefix? }` | `textureOptions` meneruskan `TextureSourceOptions` (mis. `scaleMode`) ke gambar atlas; `texture` melewati load gambar; `imageFilename` meng-override gambar yang dirujuk; `ignoreMultiPack` melewati lanjutan multi-pack; `cachePrefix` memberi namespace pada key frame |
| GIF                | `GifBufferOptions` | `fps`, `scaleMode`, `resolution`, `autoGenerateMipmaps` |
| Tekstur terkompresi | `TextureSourceOptions` | `scaleMode`, `addressMode`, `autoGenerateMipmaps` |
| JSON / Teks        | tidak ada | Dikembalikan apa adanya |

`data` hanya berlaku pada load pertama sebuah `src`. `Assets.load` berikutnya untuk URL yang sama, di bawah alias apa pun dan dengan `data` berbeda, mengembalikan asset cache yang dibangun dengan opsi pertama. Ubah sampling tekstur yang sudah dimuat pada hasilnya (`texture.source.scaleMode = "nearest"`), atau `await Assets.unload(src)` sebelum memuatnya dengan `data` baru. Entri manifest dan bundle membawa `data` dengan cara yang sama.

## Opsi init, preferensi, dan perutean fetch

`Assets.init(options)` menerima, di samping `basePath`, `manifest`, dan `texturePreference` ([resolution](assets/resolution.md)):

- `defaultSearchParams`: string atau `Record<string, any>` yang ditambahkan ke setiap URL hasil resolusi kecuali URL `data:` dan `blob:` (cache busting).
- `skipDetections: boolean`: melewati deteksi format browser dan menganggap setiap format terdaftar (avif, webp, ...) didukung. Atur `texturePreference.format` ke format yang benar-benar Anda kirim, atau resolver mungkin memilih avif pada browser yang tidak dapat men-decode-nya.
- `bundleIdentifier: BundleIdentifierOptions`: menyesuaikan cara key bundle diresolusi agar alias yang sama dapat hidup di beberapa bundle.
- `loadOptions: Partial<LoadOptions>`: default `strategy`, `retryCount`, `retryDelay`, dan callback untuk setiap `Assets.load` berikutnya.
- `preferences: Partial<AssetsPreferences>`: `crossOrigin`, `preferWorkers`, `preferCreateImageBitmap`, `parseAsGraphicsContext`.

Setelah init, `Assets.setPreferences({ crossOrigin: "anonymous", preferCreateImageBitmap: false })` mendorong preferensi baru ke setiap parser yang mendukungnya. `Assets.detections` mendaftar `FormatDetectionParser` yang terdaftar. `Assets.reset()` mereset resolver, loader, dan cache sepenuhnya; ia dimaksudkan untuk tes, agar `Assets.init` baru dapat berjalan.

Cara gambar (png/jpg/webp/avif) diambil bergantung pada preferensi ini:

| Preferensi | Request gambar melalui |
| --- | --- |
| default (`preferWorkers: true`, `preferCreateImageBitmap: true`) | `fetch` global milik Web Worker sendiri; `DOMAdapter.fetch`, adapter kustom, dan `window.fetch` yang di-patch tidak pernah melihatnya |
| `preferWorkers: false` | `DOMAdapter.get().fetch(url)` di main thread, lalu `createImageBitmap` |
| `preferCreateImageBitmap: false` | `<img>` dari `DOMAdapter.get().createImage()`, tanpa fetch; `crossOrigin` hanya berlaku di sini |

Untuk merutekan load gambar melalui `DOMAdapter.fetch` kustom (header auth, pencatatan request, cache offline), atur `preferWorkers: false`. Load JSON, teks, SVG, bitmap-font, dan GIF selalu memakai `DOMAdapter.get().fetch`.

## Sub-halaman

| Baca bila                                                   | Sub-halaman |
| ----------------------------------------------------------- | -------- |
| Mengelompokkan asset per level atau layar (`addBundle`, `loadBundle`, `unloadBundle`) | [bundles](assets/bundles.md) |
| Mendeklarasikan semua bundle di muka dalam `Assets.init({ manifest })` | [manifests](assets/manifests.md) |
| `Assets.get`, `Assets.unload`, `Cache`, membebaskan memori di antara level | [caching](assets/caching.md) |
| Preload level berikutnya (`backgroundLoad`, `backgroundLoadBundle`) | [background](assets/background.md) |
| Loading bar (`onProgress`)                                 | [progress](assets/progress.md) |
| Atlas tekstur, `Spritesheet`, `meta.scale`                | [spritesheet](assets/spritesheet.md) |
| Web font dan bitmap font                                  | [fonts](assets/fonts.md) |
| Tekstur video, autoplay, suara                             | [video](assets/video.md) |
| SVG sebagai tekstur atau `Graphics`                                | [svg](assets/svg.md) |
| `.ktx2`, `.basis`, `.dds`, `.ktx`, `.astc`                  | [compressed-textures](assets/compressed-textures.md) |
| File `@2x`, `texturePreference`, fallback format          | [resolution](assets/resolution.md) |
| GIF beranimasi                                               | [scene-gif](scene-gif.md) |
