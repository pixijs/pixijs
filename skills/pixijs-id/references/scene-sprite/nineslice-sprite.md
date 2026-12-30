# NineSliceSprite

Panel `NineSliceSprite`: opsi border dan fallback, mengubah ukuran dengan `width`/`height`, border yang ditentukan tekstur, dan tekstur panel yang dibakar dari `Graphics`.

```ts
import { Assets, NineSliceSprite, type Texture } from "pixi.js";

const texture = await Assets.load<Texture>("panel.png");

const panel = new NineSliceSprite({
  texture,
  leftWidth: 20,
  topHeight: 20,
  rightWidth: 20,
  bottomHeight: 20,
  width: 400,
  height: 200,
});
panel.setSize(600, 300);
```

## Opsi dan mengubah ukuran

| Opsi | Default | Catatan |
| ------ | ------- | ----- |
| `leftWidth`, `topHeight`, `rightWidth`, `bottomHeight` | `10` | Ukuran border tak terskala; fallback ke `texture.defaultBorders` bila tidak dikirim. Dapat diubah saat runtime; geometri membangun ulang pada render berikutnya. |
| `width`, `height` | `texture.width` / `texture.height` (selain itu `100`) | Ukuran panel teregang; mengubah vertex, bukan UV. |
| `anchor`, `roundPixels` | `0`, `false` | Seperti pada `Sprite`. `roundPixels` menghindari sambungan sub-piksel pada batas irisan dalam UI pixel-art. |

Ubah ukuran dengan `width`/`height` atau `setSize(w, h)`, tidak pernah `scale`: `scale` meregangkan seluruh geometri, termasuk sudut. Sudut tetap selama panel setidaknya selebar `leftWidth + rightWidth` dan setinggi `topHeight + bottomHeight`; di bawah itu, semua border menyusut proporsional.

Jaga setiap pasangan border berlawanan lebih kecil daripada dimensi tekstur. Bila `leftWidth + rightWidth >= texture.width` (atau `topHeight + bottomHeight >= texture.height`), tidak ada piksel tekstur tersisa untuk strip tengah, jadi ia diisi dengan meregangkan sambungan antara kedua border alih-alih tengah tekstur.

`originalWidth` / `originalHeight` adalah getter readonly yang mengembalikan `texture.width` / `texture.height`, mis. `panel.setSize(panel.originalWidth, panel.originalHeight)` untuk reset.

`NineSliceSprite.defaultOptions` dapat diubah, tetapi hanya field `texture`-nya yang dibaca sebagai fallback. Default border berasal dari `texture.defaultBorders` (per tekstur) atau `NineSliceGeometry.defaultOptions` (global), dan default ukuran fallback ke `texture.width` / `texture.height` atau `NineSliceGeometry.defaultOptions.width` / `.height`.

## Border yang ditentukan tekstur

```ts
import { NineSliceSprite, Texture, type TextureSource } from "pixi.js";

declare const baseSource: TextureSource;

const texture = new Texture({
  source: baseSource,
  defaultBorders: { left: 15, top: 15, right: 15, bottom: 15 },
});
const panel = new NineSliceSprite({ texture, width: 400, height: 200 });
```

`defaultBorders` adalah properti `Texture` readonly: kirim ke constructor `Texture`, atau atur `borders` pada data frame spritesheet agar `Assets.load` membakarnya. Sprite mengambilnya bila tidak ada nilai border eksplisit yang dikirim.

## Tekstur panel yang digambar dengan Graphics

```ts
import { Application, Graphics, NineSliceSprite, Rectangle } from "pixi.js";

declare const app: Application;

const shape = new Graphics()
  .roundRect(0, 0, 48, 48, 12)
  .fill(0x223344)
  .stroke({ width: 2, color: 0xffffff, alignment: 1 });
const texture = app.renderer.generateTexture({ target: shape, frame: new Rectangle(0, 0, 48, 48) });
shape.destroy();

const panel = new NineSliceSprite({
  texture,
  leftWidth: 14,
  topHeight: 14,
  rightWidth: 14,
  bottomHeight: 14,
  width: 300,
  height: 120,
});
app.stage.addChild(panel);
```

Buat border setidaknya radius sudut plus lebar stroke. `frame` harus `Rectangle`; `{ x, y, width, height }` polos melempar `copyTo is not a function`. `alignment: 1` menjaga stroke di dalam frame.
