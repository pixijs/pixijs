# TilingSprite

Opsi `TilingSprite` (`tilePosition`, `tileScale`, `tileRotation`, `applyAnchorToTexture`), `from` cache saja, dan cara ia men-tile tekstur non-pangkat-dua dan atlas.

```ts
import { Application, Assets, TilingSprite, type Texture } from "pixi.js";

declare const app: Application;

const texture = await Assets.load<Texture>("grass.png");
const bg = new TilingSprite({ texture, width: app.screen.width, height: app.screen.height });
app.stage.addChild(bg);

app.ticker.add((ticker) => {
  bg.tilePosition.x -= 1 * ticker.deltaTime;
});
```

Kirim tekstur yang dimuat: default adalah `Texture.EMPTY` (dari `TilingSprite.defaultOptions`), jadi TilingSprite tanpanya tidak menggambar apa pun. `TilingSprite.from(source, options?)` menerima `Texture` atau alias ter-cache; bentuk alias hanya membaca cache Assets, jadi `await Assets.load('pattern.png')` dulu atau sprite menggambar `Texture.EMPTY`.

| Opsi                 | Default          | Catatan |
| ---------------------- | ---------------- | ----- |
| `width`, `height`      | `texture.width` / `texture.height` | Region tiling terlihat. Ubah ukuran dengan ini atau `setSize(w, h)`. |
| `tilePosition`         | `{ x: 0, y: 0 }` | Offset pola di dalam region; animasikan untuk bergulir. |
| `tileScale`            | `{ x: 1, y: 1 }` | Hanya menskalakan tile. Gunakan untuk membuat tile lebih besar; `scale` juga meregangkan region sprite. |
| `tileRotation`         | `0`              | Radian, diterapkan ke tekstur sebelum tiling; region tetap sejajar sumbu. |
| `anchor`               | `0`              | Origin region, bukan pola. |
| `applyAnchorToTexture` | `false`          | Secara default kiri-atas region selalu memetakan ke tekstur `(0, 0)`; `true` menggeser origin tekstur menurut anchor, jadi pola tetap berpusat pada anchor saat menskalakan. |
| `roundPixels`          | `false`          | Menempelkan posisi sprite, bukan pola tile. |

`TilingSprite.defaultOptions` digabungkan dengan opsi setiap constructor. `containsPoint` menguji region tiling ber-offset anchor, jadi TilingSprite bekerja sebagai background yang dapat diklik.

## Tekstur non-pangkat-dua dan atlas

Mengubah ukuran tekstur ke pangkat dua tidak perlu di v8. Tekstur non-pangkat-dua dan sub-frame spritesheet ter-tile dengan benar: `TilingSprite` mengatur `addressMode` sumber bersama ke `'repeat'` dan, di tempat wrapping hardware tidak tersedia (NPOT WebGL1, sub-frame), membungkus dalam shader-nya sendiri. Satu-satunya biaya adalah sprite seperti itu tidak lagi men-batch. Karena `addressMode` sumber diubah, sprite lain yang menggambar sumber yang sama juga men-sample dengan `repeat`.
