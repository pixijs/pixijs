# scene-gif

GIF beranimasi: import `pixi.js/gif`, memuat `GifSource` dan opsi load-nya, pemutaran `GifSprite`, berbagi, dan cleanup.

```ts
import "pixi.js/gif";
import { Application, Assets } from "pixi.js";
import { GifSprite, type GifSource } from "pixi.js/gif";

declare const app: Application;

const source = await Assets.load<GifSource>({ src: "animation.gif", data: { fps: 12, scaleMode: "nearest" } });

const gif = new GifSprite({ source, anchor: 0.5, animationSpeed: 1 });
gif.position.set(app.screen.width / 2, app.screen.height / 2);
app.stage.addChild(gif);
```

## Side-effect import

`pixi.js/gif` memanggil `extensions.add(GifAsset)`, mendaftarkan `.gif` (dan URL `data:image/gif`) ke loader asset. Tanpa itu, `Assets.load` memberi peringatan "could not be loaded" dan menghasilkan `null`. `GifSprite` dan `GifSource` diekspor dari `pixi.js/gif`, bukan `pixi.js`.

Pertahankan baris `import "pixi.js/gif";` polos. Named import hanya mendaftarkan loader bila nilai darinya bertahan dari kompilasi: TypeScript dan bundler menghapus `import { GifSource } from "pixi.js/gif"` bila `GifSource` hanya dipakai sebagai anotasi tipe, jadi loader tidak pernah terdaftar dan `source.textures` melempar error pada `null`.

## Memuat

`Assets.load` pada GIF mengembalikan `GifSource` (tekstur frame plus pewaktuan), bukan `Texture`: kirim ke `GifSprite`, atau baca `source.textures[0]` untuk frame diam. Setiap frame adalah tekstur canvas terpisah; untuk animasi panjang yang kritis performa spritesheet dengan `AnimatedSprite` memakai satu atlas dan men-batch lebih baik.

Opsi dalam `data` masuk ke `GifSource.from` (`GifBufferOptions`, yang memperluas `CanvasSourceOptions`, jadi field sumber canvas apa pun bekerja):

| Opsi                | Default    | Tujuan |
| --------------------- | ---------- | ------- |
| `fps`                 | `30`       | Mengatur delay, `1000 / fps` ms, untuk setiap frame yang tidak diberi delay oleh file. Satu-satunya tempat fallback ini dapat diatur; ia dibakar ke sumber saat load, jadi GIF yang sudah dalam cache mempertahankan pewaktuan lamanya (muat di bawah alias berbeda atau `Assets.unload` dulu) |
| `scaleMode`           | `'linear'` | `'nearest'` untuk pixel art |
| `resolution`          | `1`        | Resolusi tekstur frame ter-decode |
| `autoGenerateMipmaps` | `false`    | Mipmap untuk downscaling |

Loader mencocokkan ekstensi `.gif` dan URI `data:image/gif`. URL GIF tanpa ekstensi butuh parser dipaksa: `Assets.load({ src, parser: "gif", data: { fps: 24 } })` (lihat [assets](assets.md#memaksa-parser-dengan-parser)).

## Opsi dan pemutaran GifSprite

`new GifSprite(source)` adalah bentuk singkat `new GifSprite({ source })`. `GifSpriteOptions` memperluas `Omit<SpriteOptions, 'texture'>` (tekstur diatur dari `source.textures[0]` dan ditukar per frame), jadi `anchor`, `tint`, `roundPixels`, dan sisanya berlaku.

| Opsi           | Default    | Catatan |
| ---------------- | ---------- | ----- |
| `source`         | —          | Wajib. Dapat dipakai bersama banyak `GifSprite`, masing-masing dengan pemutaran independen. |
| `autoPlay`       | `true`     | `false` menunggu `gif.play()`. |
| `loop`           | `true`     | `false` berhenti pada frame terakhir dan memicu `onComplete`. |
| `animationSpeed` | `1`        | Pengali pada pewaktuan frame GIF (ms ticker berlalu × speed). |
| `autoUpdate`     | `true`     | Memutar di `Ticker.shared` (bukan `app.ticker`), jadi `app.ticker.stop()` tidak menjeda GIF. Dengan `false`, panggil `gif.update(ticker)` sendiri, mis. dari `app.ticker` agar menjeda app menjeda GIF. |
| `fps`            | `30`       | Tanpa pengaruh: disimpan tetapi tidak pernah dibaca. Atur frame rate fallback dengan `Assets.load({ src, data: { fps } })`. |
| `onComplete`, `onLoop`, `onFrameChange(frame)` | `null` | Akhir putaran tak berloop; setiap wrap; setiap perubahan frame tampil. |
| `scaleMode`      | `'linear'` | Deprecated sejak 8.13.0; kirim `scaleMode` dalam `data` load. |

`play()`, `stop()`; `currentFrame` berbasis nol dan dapat ditulis; `playing` (readonly), `progress` (0-1), `totalFrames`, `duration` (ms). Untuk frame diam, konstruksi dengan `autoPlay: false` (atau `stop()`) dan atur `currentFrame`.

`clone()` hanya menyalin `source`, `autoUpdate`, `loop`, `autoPlay`, `animationSpeed`, dan callback; ia mulai pada frame 0 dan tidak menyalin posisi, skala, anchor, tint, atau state Sprite lain.

## Pembersihan

```ts
import { Assets } from "pixi.js";
import type { GifSprite } from "pixi.js/gif";

declare const gif: GifSprite;

gif.destroy();
await Assets.unload("animation.gif");
```

`gif.destroy()` (atau `destroy(false)`) menghancurkan sprite tetapi mempertahankan `GifSource` dan frame ter-decode-nya. `Assets.unload("animation.gif")` menghancurkan sumber dan membuangnya dari cache; ia tidak melakukan reference counting, jadi panggil hanya setelah `GifSprite` terakhir yang memakai sumber dihancurkan. Utamakan dibanding `destroy(true)` untuk GIF yang dimuat: `destroy(true)` menghancurkan sumber bersama (merusak setiap `GifSprite` lain padanya) dan membiarkannya ter-cache, jadi `Assets.load` URL yang sama berikutnya mengembalikannya dan `new GifSprite(source)` melempar "Cannot read properties of null (reading '0')". Tidak pernah melakukan keduanya: `Assets.unload` setelah `destroy(true)` melempar error.
