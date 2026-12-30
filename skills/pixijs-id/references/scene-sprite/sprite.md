# Sprite

Konstruksi `Sprite`, `Sprite.from`, fallback anchor, `visualBounds`, `roundPixels`, dan tekstur canvas atau video.

```ts
import { Sprite, type Texture } from "pixi.js";

declare const texture: Texture;
declare const canvas: HTMLCanvasElement;

const sprite = new Sprite({ texture, anchor: 0.5, x: 100, y: 200, tint: 0xffcc00, roundPixels: true });
const ephemeral = Sprite.from(canvas, true);
```

- `texture` default-nya `Texture.EMPTY`. `anchor` (ternormalisasi `[0, 1]`, default `0`) fallback ke `texture.defaultAnchor` bila tidak diatur. Anchor vs `pivot`: [scene-sprite](../scene-sprite.md#anchor-vs-pivot).
- `Sprite.from(source, skipCache?)` menerima `Texture` atau `TextureSourceLike` (canvas, video, key cache; string hanya pencarian cache, lihat [scene-sprite](../scene-sprite.md#memuat-sebelum-membuat)). `skipCache` menjaga tekstur efemeral di luar cache global.
- `roundPixels: true` menempelkan koordinat rendering ke integer untuk pixel art tajam. Terapkan per sprite, atau secara global lewat `TextureStyle.defaultOptions.scaleMode = 'nearest'` + `roundPixels: true` pada renderer.
- `sprite.visualBounds` (`minX`, `maxX`, `minY`, `maxY`) adalah persegi panjang yang benar-benar digambar sprite dalam ruang lokal, memperhitungkan anchor dan trim tekstur. Ia dan `getLocalBounds()` keduanya sadar anchor; keduanya hanya berbeda untuk tekstur ter-trim (`getLocalBounds()` memakai ukuran `orig` tak ter-trim).
- Mengubah region tampil (sub-tekstur, `dynamic: true`, `frame` readonly, `texture.update()`): [scene-sprite](../scene-sprite.md#sub-tekstur-dan-frame).

## Tekstur canvas dan video

Piksel yang digambar ke canvas setelah tekstur di-upload tidak muncul sampai `texture.source.update()`:

```ts
import { Sprite, Texture } from "pixi.js";

const canvas = document.createElement("canvas");
const sprite = new Sprite(Texture.from(canvas));

canvas.getContext("2d")!.fillRect(0, 0, 10, 10);
sprite.texture.source.update();
```

Video dimuat dengan `await Assets.load('clip.mp4')` dan tekstur yang dikembalikan dikirim ke `new Sprite(texture)`; di mobile, mulai pemutaran dari gestur pengguna untuk memenuhi kebijakan autoplay ([video](../assets/video.md)).
