# Spritesheet

Atlas tekstur dengan `Spritesheet`: field JSON yang dibaca Pixi, `meta.scale`, sheet buatan tangan dan cache, serta cleanup.

```ts
import { AnimatedSprite, Assets, Sprite, type Spritesheet } from "pixi.js";

const sheet = await Assets.load<Spritesheet>("spritesheet.json");
const hero = new Sprite(sheet.textures["hero.png"]);
const walk = new AnimatedSprite({ textures: sheet.animations["walk"], animationSpeed: 0.15, autoPlay: true });
```

`Assets.load` JSON mengambilnya, memuat gambar atlas yang disebut `meta.image` (relatif terhadap JSON), menjalankan `parse()`, meng-cache setiap nama frame, dan mengembalikan `Spritesheet`.

## Field JSON

```json
{
  "frames": {
    "hero.png": {
      "frame": { "x": 0, "y": 0, "w": 64, "h": 64 },
      "anchor": { "x": 0.5, "y": 0.5 },
      "borders": { "left": 10, "top": 10, "right": 10, "bottom": 10 }
    },
    "walk_01.png": {
      "frame": { "x": 64, "y": 0, "w": 64, "h": 64 },
      "rotated": true,
      "trimmed": true,
      "sourceSize": { "w": 80, "h": 80 },
      "spriteSourceSize": { "x": 8, "y": 8, "w": 64, "h": 64 }
    }
  },
  "animations": { "walk": ["walk_01.png", "walk_02.png"] },
  "meta": { "image": "spritesheet.png", "size": { "w": 512, "h": 256 }, "scale": "1" }
}
```

Per frame, `anchor` menjadi `defaultAnchor` tekstur dan `borders` menjadi `defaultBorders` nine-slice-nya. Frame `rotated` disimpan terputar 90 derajat (parser menukar width/height); frame `trimmed` punya `sourceSize` sebagai ukuran asli dan `spriteSourceSize` sebagai region ter-trim di dalamnya. `animations` memetakan nama ke daftar frame berurutan. Bila `meta.related_multi_packs` ada, loader memuat dan menautkan sheet terkait, yang dapat dijangkau lewat `sheet.linkedSheets`.

## `meta.scale` mengatur resolusi

Di v8, `meta.scale` langsung mengatur resolusi sumber tekstur (`"2"` berarti atlas @2x). Bila atlas yang diekspor pada @2x mengatakan `"1"`, frame me-render pada dua kali ukuran yang dimaksud. Jaga `meta.scale` sama dengan resolusi nyata gambar atlas; TexturePacker mengaturnya otomatis.

## Sheet buatan tangan

```ts
import { Assets, Sprite, Spritesheet, type SpritesheetData, type Texture } from "pixi.js";

declare const spritesheetJsonData: SpritesheetData;

const texture = await Assets.load<Texture>("atlas.png");
const sheet = new Spritesheet({ texture, data: spritesheetJsonData });
await sheet.parse();

const frame = new Sprite(sheet.textures["hero.png"]);
```

`parse()` async (sheet di atas 1000 frame di-batch melintasi frame); entri `sheet.textures` undefined sampai ia selesai. `parseSync()` ada untuk sheet yang lebih kecil.

Frame sheet buatan tangan hanya ada di `sheet.textures` dan `sheet.animations`. Hanya `Assets.load` JSON yang menambahkan nama frame ke cache, jadi setelah `parse()` manual, `Texture.from("hero.png")`, `Sprite.from("hero.png")`, dan `AnimatedSprite.fromFrames([...])` tidak menemukan apa pun ("not found in the Cache"). Opsi `cachePrefix` juga hanya memengaruhi key cache sheet yang dimuat: `Assets.load({ src: "a.json", data: { cachePrefix: "a/" } })` meng-cache frame sebagai `"a/hero.png"`, sementara `sheet.textures` mempertahankan nama tanpa prefix. Gunakan bila dua atlas yang dimuat berbagi nama frame.

Untuk memakai ulang gambar atlas yang sudah dimuat dengan Assets, kirim sebagai `data.texture`: `Assets.add({ alias: "atlas", src: "images/spritesheet.json", data: { texture: atlasTexture } })`.

## Pembersihan

```ts
import { Assets, type Spritesheet } from "pixi.js";

declare const sheet: Spritesheet;

await Assets.unload("spritesheet.json");

sheet.destroy();
await Assets.unload("atlas.png");
```

Sheet yang dimuat: `Assets.unload` JSON-nya setelah setiap sprite yang memakai frame-nya dihancurkan; itu menghancurkan frame dan atlas serta membersihkan cache. `sheet.destroy(true)` pada sheet yang dimuat membiarkan `Spritesheet` mati ter-cache, dan `Assets.load` JSON yang sama berikutnya melempar "Cannot convert undefined or null to object". Sheet buatan tangan: `sheet.destroy()` menghancurkan tekstur frame-nya, lalu unload atlas-nya (atau `sheet.destroy(true)` bila Anda membuat atlas-nya sendiri).
