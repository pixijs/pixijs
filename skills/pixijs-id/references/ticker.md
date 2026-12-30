# ticker

Logika per frame dan loop render: callback `Ticker` dan satuan waktu, prioritas, cap FPS, `onRender` per objek, dan menggerakkan frame sendiri.

```ts
import { UPDATE_PRIORITY, type Application, type Sprite } from "pixi.js";

declare const app: Application;
declare const sprite: Sprite;
declare function updatePhysics(ms: number): void;

app.ticker.add((ticker) => {
  sprite.rotation += 0.01 * ticker.deltaTime;
  sprite.x += (200 / 1000) * ticker.deltaMS; // 200 px per detik
});

app.ticker.add((ticker) => updatePhysics(ticker.deltaMS), undefined, UPDATE_PRIORITY.HIGH);
```

Callback menerima instance `Ticker`, bukan angka delta v7. Dalam TypeScript `(dt) => obj.x += dt` adalah error kompilasi (TS2365); dalam JavaScript `dt` adalah objek Ticker, `+=` menggabungkan string, dan transform menjadi `NaN`.

## Urutan frame

```
requestAnimationFrame
  └─ Ticker: compute elapsed time (minFPS/maxFPS), call listeners by priority
      ├─ INTERACTION (50) / HIGH (25) / NORMAL (0, default) listeners
      ├─ LOW (-25): app.render()
      │    ├─ cull (only with CullerPlugin)
      │    └─ renderer.render({ container: app.stage })
      │         ├─ onRender hooks of attached containers
      │         ├─ update world transforms
      │         ├─ rebuild instructions where structure changed, upload
      │         └─ draw
      └─ UTILITY (-50) listeners: post-render (pixel readback, DOM sync)
```

Callback prioritas default berjalan sebelum render frame yang sama, jadi membaca piksel kembali dari canvas di sana melihat frame sebelumnya; daftarkan readback pada `UPDATE_PRIORITY.UTILITY`. Fisika pergi di `HIGH` agar berjalan sebelum animasi `NORMAL`.

`add(fn, context, priority)` dan `addOnce(...)` (menghapus dirinya setelah satu pemanggilan) menerima konteks sebagai argumen kedua; `remove(fn, context)` harus cocok dengan `fn` dan `context`.

## Satuan waktu

| Properti | Satuan | Diskalakan `speed`? | Di-cap `minFPS`? |
| --- | --- | --- | --- |
| `deltaTime` | tak berdimensi, ~1.0 pada 60fps | ya | ya |
| `deltaMS` | milidetik | ya | ya |
| `elapsedMS` | milidetik | tidak | tidak |

`deltaTime` bukan milidetik: ia adalah `deltaMS * Ticker.targetFPMS`, di mana `targetFPMS` adalah 0.06 (1/16.67), jadi 1.0 pada 60fps dan 2.0 pada 30fps. Gunakan `deltaMS` untuk laju per detik dan `deltaTime` sebagai pengali "per frame 60fps". `ticker.speed = 0.5` membagi dua `deltaTime` dan `deltaMS`, bukan `elapsedMS`.

## Cap laju frame

`maxFPS` (tanpa cap secara default) melewati update untuk memberlakukan batas atas. `minFPS` meng-cap `deltaTime`/`deltaMS` agar penurunan frame tidak menghasilkan delta sangat besar: `minFPS` default adalah 10, jadi pada `speed` 1 `deltaMS` tidak pernah melebihi 100 dan `deltaTime` tidak pernah melebihi 6. `elapsedMS` tidak pernah di-cap: setelah tab kembali dari background ia melaporkan seluruh celah. Mengatur `maxFPS` di bawah `minFPS` menurunkan `minFPS` agar cocok; mengatur `minFPS` di atas `maxFPS` menaikkan `maxFPS` agar cocok.

`ticker.FPS` adalah `1000 / elapsedMS` frame terakhir, tak dihaluskan; rata-ratakan sendiri sebelum menampilkannya. `ticker.count` adalah jumlah listener.

## Hook onRender per objek

```ts
import { Sprite, type Application, type Texture } from "pixi.js";

declare const app: Application;

class Propeller extends Sprite {
  constructor(texture: Texture) {
    super(texture);
    this.onRender = () => this.tick(); // nama apa pun kecuali _onRender
  }

  private tick(): void {
    this.rotation += 0.01 * app.ticker.deltaTime;
  }
}
```

`onRender` menggantikan override `updateTransform()` per frame v7. v8 tidak pernah memanggil `updateTransform()` per frame; `updateTransform(opts)` kini helper yang mengatur position/scale/rotation/skew/pivot dalam satu pemanggilan, jadi override v7 gagal TypeScript (TS2416).

`onRender` digerakkan rendering, bukan ticker. Bila container dengan `onRender` terpasang ke scene, ia terdaftar dengan render group-nya, dan setiap `renderer.render()` grup itu memanggilnya (dengan renderer sebagai argumennya, bukan delta) sebelum transform diperbarui dan instruksi gambar dibangun. Konsekuensi:

- Ia berjalan saat container punya `visible = false` atau `renderable = false`, ter-cull, atau duduk di bawah parent tak terlihat. Periksa visibilitas sendiri bila pekerjaan harus menjeda.
- Ia tidak berjalan saat container terlepas dari stage yang di-render.
- Ia tidak berjalan setelah `app.stop()`, karena tidak ada yang me-render, kecuali sesuatu memanggil `app.render()`.
- Ia berjalan sekali per render: render stage dua kali dalam satu frame dan ia berjalan dua kali. Baca `app.ticker.deltaTime` di dalamnya untuk independensi laju frame.
- Tidak pernah beri nama method subclass `_onRender`. Itu slot internal yang ditulis `onRender`, jadi TypeScript ketat menolak `private _onRender()` (TS2415), dan method berjalan setiap frame walau Anda tidak pernah mengatur `onRender`.
- Method class bernama `onRender` tidak pernah terdaftar (ia menaungi setter yang mendaftarkan hook) dan gagal tsc (TS2425). Tetapkan `this.onRender = (renderer) => { ... }` dalam constructor; atur ke `null` untuk melepas.

## Ticker.shared, Ticker.system, dan Ticker baru

| Ticker | Mulai | Catatan |
| --- | --- | --- |
| `app.ticker` | setelah `init()` kecuali `autoStart: false` | Per app secara default; `sharedTicker: true` membuatnya `Ticker.shared`. |
| `Ticker.shared` | `autoStart = true` | Singleton, terlindungi: `destroy()` tidak menghancurkannya. |
| `Ticker.system` | mulai otomatis | Terlindungi seperti `Ticker.shared`; menggerakkan pekerjaan engine (tick hover event, penjadwalan GC, upload prepare), independen dari `app.ticker`. |
| `new Ticker()` | `autoStart = false` | Milik Anda: atur `autoStart = true` untuk mulai pada `add` pertama, atau panggil `start()`; `stop()` dan `destroy()` bila selesai. |

Tanpa `sharedTicker: true`, `Ticker.shared` adalah loop terpisah: callback yang ditambahkan padanya tetap berjalan setelah `app.stop()` dan `app.destroy()`, jadi daftarkan logika game pada `app.ticker`.

## Siklus hidup app dan rendering manual

```ts
import { Application } from "pixi.js";

const app = new Application();
await app.init({ autoStart: false });

function animate(time: number) {
  app.ticker.update(time); // menjalankan setiap callback, lalu app.render() pada LOW
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
```

`app.start()` dan `app.stop()` ditambahkan oleh `TickerPlugin` dan memetakan ke `ticker.start()` / `ticker.stop()`. Plugin mendaftarkan `app.render` pada `app.ticker` apakah `autoStart` diatur atau tidak; `autoStart: false` hanya membiarkan ticker berhenti. Jadi dalam loop manual pilih satu penggerak:

- `app.ticker.update(time)` saja: menjalankan callback dan me-render. Menambah `app.render()` setelahnya menggambar dua kali dan menjalankan setiap `onRender` dua kali.
- `app.render()` saja: me-render tanpa menjalankan callback ticker.
- `app.ticker.remove(app.render, app)` sekali setelah init, lalu panggil `app.ticker.update(time)` dan `app.render()` saat Anda memilih.

Kirim timestamp `requestAnimationFrame` ke `update()`. Ticker yang tidak pernah dimulai melaporkan `deltaMS` 100 (cap `minFPS`) pada `update()` pertamanya. Dengan `sharedTicker: true`, `autoStart: false` tidak berpengaruh: `Ticker.shared` memulai dirinya begitu `app.render` ditambahkan, jadi panggil `app.stop()` setelah init (yang menghentikan `Ticker.shared` untuk setiap pemakai).

Ticker tidak menjeda pada blur atau `visibilitychange`; browser men-throttle `requestAnimationFrame` dalam tab tersembunyi, dan frame pertama kembali mendapat delta ter-cap. Untuk menjeda eksplisit, dengarkan `visibilitychange` dan panggil `app.stop()` / `app.start()`.
