# layers

`RenderLayer`: menggambar objek pada tempat berbeda dalam urutan render dibanding parent scene-graph-nya, termasuk pengurutan kedalaman melintasi parent.

## Attach, jangan add

Objek mempertahankan parent logisnya (untuk transform) dan digambar pada posisi layer dalam scene alih-alih posisi parent-nya:

```ts
const world = new Container();
const hud = new RenderLayer();
app.stage.addChild(world, hud);

const player = new Sprite(playerTexture);
world.addChild(player); // parent logis: memindahkan world memindahkan player
hud.attach(player); // urutan draw: digambar di tempat hud berada, di atas world

world.x = 100; // player tetap bergerak bersama world
```

- Keanggotaan adalah `layer.attach(a, b, ...)`, `layer.detach(obj)`, `layer.detachAll()`. `RenderLayer` meng-override `addChild` / `removeChild` untuk melempar error; objek tetap butuh parent `Container` sungguhan.
- Layer dan objek yang di-attach-nya harus berada dalam render group yang sama; selain itu objek ter-attach me-render tanpa komposisi transform yang benar. Dengan `world` sebagai `new Container({ isRenderGroup: true })`, tambahkan layer ke `world`, bukan ke `app.stage`.

## Yang tidak dikendalikan layer

Objek ter-attach mengambil transform, `alpha`, `tint`, dan `visible` dari rantai parent logisnya, tidak pernah dari layer. Mengatur `visible = false`, `renderable = false`, `alpha`, `tint`, posisi, atau `filters` pada `RenderLayer` itu sendiri diam-diam tidak berpengaruh pada yang digambarnya. Untuk menyembunyikan seluruh layer, taruh di dalam `Container` polos dan toggle container itu (ancestor tak terlihat layer memang menyembunyikan objek ter-attach-nya), atau toggle objeknya sendiri:

```ts
const uiRoot = new Container();
const uiLayer = new RenderLayer();
uiRoot.addChild(uiLayer);
app.stage.addChild(uiRoot);
uiRoot.visible = false; // menyembunyikan semua yang ter-attach ke uiLayer
```

Filter pada `Container` ancestor menangkap child-nya menjadi tekstur, tetapi child ter-attach layer melewati tangkapan itu: mereka digambar pada posisi layer. Taruh filter pada objek ter-attach itu sendiri.

## Reparenting melepas

Menghapus objek dari parent scene-graph-nya (`removeChild`) membersihkan attachment layer-nya. Memindahkannya ke parent berbeda dengan `addChild` atau `reparentChild` menghapusnya dari parent lama lebih dulu, jadi ia diam-diam terlepas juga dan menggambar pada tempat barunya dalam scene graph. Menambahkannya lagi tidak meng-attach-nya lagi; panggil `layer.attach(obj)` lagi setelah setiap reparent.

## Layer terurut (kedalaman / y-sort melintasi parent)

```ts
import { Application, Container, Graphics, RenderLayer } from "pixi.js";

declare const app: Application;

const heroes = new Container();
const monsters = new Container();
const depthLayer = new RenderLayer({ sortableChildren: true });
app.stage.addChild(heroes, monsters, depthLayer);

const knight = heroes.addChild(new Graphics().rect(-20, -60, 40, 60).fill(0x3366cc));
const orc = monsters.addChild(new Graphics().rect(-25, -70, 50, 70).fill(0x669933));
knight.position.set(120, 180);
orc.position.set(140, 160);
depthLayer.attach(knight, orc);

// Y lebih besar menggambar di depan. Jalankan ulang setiap frame agar gerakan berikutnya mengurut ulang.
app.ticker.add(() => {
  for (const unit of depthLayer.renderLayerChildren) unit.zIndex = unit.y;
});
```

Ini menggantikan `sortFunction: (a, b) => a.y - b.y` yang menggoda plus `sortRenderLayerChildren()` per frame, yang tidak pernah mengurut ulang gambar:

- Pengurutan mati secara default (`sortableChildren` `RenderLayer` default `false`); tanpa itu objek ter-attach menggambar menurut urutan attach dan `zIndex`-nya diabaikan layer.
- Layer hanya mengurutkan bila render group-nya membangun ulang daftar draw. Menetapkan `zIndex` baru ke objek ter-attach memicu pembangunan ulang itu; mengubah `x` / `y` tidak. Gerakkan urutan lewat `zIndex`; `sortFunction` default membandingkan `zIndex`.
- `sortFunction` kustom hanya berjalan saat pembangunan ulang, jadi ia menjadi basi untuk objek bergerak. `sortRenderLayerChildren()` mengurut ulang `renderLayerChildren`, tetapi urutan draw hanya berubah pada pembangunan ulang berikutnya (attach/detach, tambah/hapus, perubahan `zIndex`).
- `zIndex` non-nol pada objek ter-attach (diatur sebelum atau setelah ditambahkan ke parent logisnya) juga mengatur `sortableChildren = true` pada parent itu; tidak berbahaya.
- Bila semua objek berbagi satu parent, lewati layer: `child.zIndex = child.y` pada child parent itu mengurutkannya (lihat [scene-container](../scene-container.md#zindex-dan-sortablechildren)).
