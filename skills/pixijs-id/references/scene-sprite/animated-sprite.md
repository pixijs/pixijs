# AnimatedSprite

Animasi frame `AnimatedSprite`: opsi dan default-nya, satuan kecepatan, mengganti animasi, putar ulang sekali-jalan, ticker, pewaktuan per frame, dan factory cache saja.

```ts
import { AnimatedSprite, Assets, type Spritesheet } from "pixi.js";

const sheet = await Assets.load<Spritesheet>("character.json");

const walk = new AnimatedSprite({
  textures: sheet.animations["walk"],
  animationSpeed: 12 / 60,
  autoPlay: true,
  anchor: 0.5,
});
```

Muat spritesheet dulu dan ambil frame dari `sheet.animations[key]`. `Texture.from(name)` pada frame yang belum dimuat mengembalikan `undefined` (dengan peringatan "not found in the Cache") dan constructor `AnimatedSprite` melempar "Cannot read properties of undefined (reading 'texture')"; tidak seperti `Sprite`, ia tidak fallback ke `Texture.EMPTY`.

## Opsi

Dua bentuk constructor: `new AnimatedSprite(frames, autoUpdate?)` dan `new AnimatedSprite({ textures, ...options })`. Bentuk opsi juga menerima setiap field `SpriteOptions` kecuali `texture`.

| Opsi           | Default | Catatan |
| ---------------- | ------- | ----- |
| `textures`       | —       | Wajib. `Texture[]`, atau `FrameObject[]` (`{ texture, time }`, `time` dalam **milidetik**; `0.1` membalik frame hampir seketika). |
| `animationSpeed` | `1`     | Untuk `Texture[]`: frame yang dimajukan per tick 60 fps, diskalakan `ticker.deltaTime`. `1` adalah 60 frame per detik, jauh terlalu cepat untuk kebanyakan seni; N fps adalah `N / 60` (12 fps → `0.2`). Untuk `FrameObject[]`: pengali pada `time` tiap frame. Negatif membalik. |
| `autoPlay`       | `false` | Tanpa itu atau pemanggilan `play()`, hanya frame pertama yang tampil. |
| `autoUpdate`     | `true`  | Memutar di `Ticker.shared`, bukan `app.ticker`, jadi `app.ticker.stop()` tidak menjedanya. Atur `false` dan panggil `sprite.update(ticker)` dari `app.ticker`, ticker kustom, atau logika game. |
| `loop`           | `true`  | `false` untuk sekali-jalan; lalu `onComplete` terpicu di akhir. |
| `onComplete`, `onFrameChange(currentFrame)`, `onLoop` | `null` | Akhir putaran tak berloop; setiap perubahan tekstur tampil; setiap wrap putaran berloop. |
| `updateAnchor`   | `false` | Menyalin `defaultAnchor` tekstur saat ini ke anchor sprite pada setiap perubahan frame (pivot per frame, mis. menempel ke kaki), menimpa anchor apa pun yang Anda atur. |

`play()`, `stop()`, `gotoAndStop(i)`, `gotoAndPlay(i)`; `totalFrames` dan `playing` readonly. Setter `currentFrame` melempar error di luar `[0, totalFrames - 1]`, jadi frame terakhir adalah `totalFrames - 1`.

## Mengganti animasi

```ts
import { AnimatedSprite, Spritesheet } from "pixi.js";

declare const hero: AnimatedSprite;
declare const sheet: Spritesheet;

hero.textures = sheet.animations["run"];
hero.play();
```

Menetapkan `textures` menghentikan pemutaran dan melompat ke frame 0, walau `autoPlay` diatur; sprite membeku pada frame pertama animasi baru kecuali Anda memanggil `play()` setelah setiap penggantian.

## Memutar ulang sekali-jalan

Sekali-jalan yang selesai tetap pada frame terakhirnya, dan `play()` melanjutkan dari sana: ia hanya memicu ulang `onComplete` pada tick berikutnya tanpa memutar ulang. Putar ulang dengan `gotoAndPlay(0)` (`GifSprite.play()`, sebaliknya, memang memutar balik). Bila efek pool selesai, `destroy()` tanpa `true`: `destroy(true)` menghancurkan setiap tekstur frame dan atlas bersama (lihat [scene-container](../scene-container.md#destroy)).

## Pewaktuan per frame dari spritesheet

Spritesheet yang dimuat lewat `Assets.load` mengekspos nilai `duration` per frame di `sheet.data.frames[key].duration` (ekspor Aseprite membawanya; tipe `SpritesheetFrameData` tidak mendeklarasikannya). Bangun `FrameObject[]` darinya untuk pewaktuan yang sudah dibuat:

```ts
import { AnimatedSprite, Assets, Texture, type FrameObject } from "pixi.js";

const sheet = await Assets.load("0123456789.json");
const frames: FrameObject[] = [];
for (let i = 0; i < 10; i++) {
  const key = `0123456789 ${i}.ase`;
  frames.push({ texture: Texture.from(key), time: sheet.data.frames[key].duration });
}
const sprite = new AnimatedSprite(frames);
```

## Factory

- `AnimatedSprite.fromFrames(aliases)` membangun tekstur lewat `Texture.from` dari nama frame ter-cache; spritesheet harus sudah dimuat.
- `AnimatedSprite.fromImages(urls)` melakukan hal yang sama untuk URL gambar (`Texture.from(url)` per entri). Ia tidak mengambil apa pun: `await Assets.load(urls)` dulu, atau constructor melempar "Cannot read properties of undefined (reading 'texture')".
