# events

Input pointer, mouse, sentuh, dan wheel: `eventMode`, tipe event, propagasi, hit testing dan `hitArea`, drag, kursor, wheel, `eventFeatures`.

```ts
declare const button: Sprite;

button.eventMode = "static"; // default 'passive' tidak pernah memicu listener-nya sendiri
button.cursor = "pointer"; // buttonMode = true v7
button.on("pointertap", (e) => console.log(e.global.x, e.global.y));
```

Dengarkan dengan `.on()` / `.once()` / `.off()`, `addEventListener(type, fn, { once, capture })`, atau handler properti (`onclick = ...`). Handler properti berjalan sekali per event, di target atau saat bubbling, sebelum listener lain objek itu dalam fase yang sama; ia tidak punya bentuk capture.

## eventMode

| Nilai | Perilaku |
| --- | --- |
| `'none'` | Tanpa interaksi; seluruh subtree dilewati hit testing. |
| `'passive'` | Default. Listener-nya sendiri tidak pernah terpicu; child interaktif tetap bekerja. |
| `'auto'` | Hanya di-hit-test bila parent interaktif. |
| `'static'` | Menerima event. Gunakan untuk tombol, UI, target drag. |
| `'dynamic'` | Seperti `'static'`, plus event sintetis dari ticker saat pointer diam; hanya untuk objek yang bergerak di bawah kursor diam dan butuh update hover terus-menerus. |

Container tanpa `eventMode` sendiri memakai default global dari `app.init({ eventMode })` (`'passive'` bila dihilangkan). `app.init({ eventMode: "static" })` membuat setiap container, termasuk `app.stage`, interaktif; ia satu nilai global, jadi `init` terakhir menang. `isInteractive()` true untuk `'static'` dan `'dynamic'`. `interactive = true` legacy adalah alias `'static'`.

## Tipe event

- **Klik mana yang terpicu**: `click` (dan `rightclick`) hanya untuk mouse, `tap` hanya untuk sentuh, dan tidak ada selain `pointertap` untuk pen. Gunakan `pointertap` untuk tombol. `pointertap` terpicu untuk setiap tipe pointer dan setiap tombol, termasuk tombol kanan; periksa `e.button === 0` bila klik kanan tidak boleh memicunya.
- **Klik ganda**: tidak ada event `dblclick`. Pada `pointertap` atau `click`, `e.detail` menghitung klik berurutan tombol yang sama pada target yang sama, masing-masing dalam 200 ms dari sebelumnya, jadi `e.detail === 2` adalah klik ganda.
- **Event move hanya terpicu di atas objek** di v8 (`pointermove`, `mousemove`, `touchmove`; di v7 terpicu pada gerakan canvas apa pun). `globalpointermove`, `globalmousemove`, dan `globaltouchmove` terpicu pada setiap gerakan pointer (juga di luar canvas) tanpa memedulikan apakah pointer di atas objek pendengar, tetapi hanya untuk listener yang interaktif dan terjangkau di stage yang di-render (bukan di bawah ancestor `eventMode = 'none'`, tak terlihat, atau `renderable = false`).
- **Menu konteks**: PixiJS tidak memblokir menu konteks browser; panggil `event.preventDefault()` dalam listener `contextmenu` untuk menjaganya tertutup. Membatalkan `rightdown`, `rightup`, atau `rightclick` tidak menjaganya tertutup. Di macOS, ctrl + klik juga memicu `contextmenu`, dan browser dapat melaporkannya sebagai klik kiri.
- Event **sentuh** (`touchstart`, `touchend`, `touchendoutside`, `touchmove`, `touchcancel`, `tap`) membawa `altKey`, `ctrlKey`, `metaKey`, dan `shiftKey` yang disalin dari `TouchEvent` native.
- **Nama**: `pointerdown`/`up`/`upoutside`/`move`/`over`/`out`/`enter`/`leave`/`tap`/`cancel`; `mousedown`/`up`/`upoutside`/`move`/`over`/`out`/`enter`/`leave`, `click`, `rightdown`, `rightup`, `rightupoutside`, `rightclick`, `contextmenu`, `wheel`.
- **Fase capture**: tambahkan `capture` ke nama (`pointerdowncapture`, `clickcapture`) atau kirim `{ capture: true }` ke `addEventListener`; listener capture berjalan sebelum event mencapai targetnya, dan `stopImmediatePropagation()` di sana memblokir child.
- Event siklus hidup container (`added`, `removed`, `destroyed`, `childAdded`, `childRemoved`, `visibleChanged`) tidak butuh `eventMode`; lihat [scene-container](scene-container.md#event-container).

## Propagasi

Event bubble dari target naik melalui ancestor-nya, tetapi listener hanya berjalan bila container-nya sendiri `'static'` atau `'dynamic'`: propagasi melewati listener `currentTarget` non-interaktif dan lanjut ke ancestor berikutnya, jadi container pasif di antara target dan grandparent interaktif tidak terpicu maupun memblokir. Delegasi event pada parent butuh parent itu sendiri interaktif:

```ts
declare const menu: Container, item: Sprite;
declare function select(target: Container): void;

menu.eventMode = "static"; // dibiarkan 'passive', listener menu tidak pernah terpicu
item.eventMode = "static";
menu.addChild(item);
menu.on("pointertap", (e) => select(e.target));
```

`target` event adalah objek interaktif terdalam di bawah pointer; child pasif dari parent interaktif membuat parent menjadi target. `stopPropagation()` mencegah ancestor menerimanya.

## Hit testing

PixiJS menelusuri pohon untuk objek interaktif teratas di bawah pointer:

- `eventMode = 'none'` melewati elemen itu dan seluruh subtree-nya; `interactiveChildren = false` hanya melewati child-nya (container sendiri masih dapat diuji). Keduanya juga memotong biaya hit-test pada subtree besar.
- Di bawah ancestor `'static'` atau `'dynamic'`, termasuk `app.stage` static, objek pasif juga di-hit-test. Overlay yang digambar di atas, seperti sprite kursor kustom atau label yang ditambahkan sebagai sibling di atas tombol, memblokir objek di belakangnya; ancestor interaktif terdekat menjadi target event. Beri overlay dekoratif `eventMode = 'none'`, yang juga menonaktifkan child-nya.
- Tanpa `hitArea`, ujinya adalah geometri objek sendiri (`containsPoint`): bentuk tergambar Graphics, persegi panjang tekstur Sprite. Bounds tidak dipakai.
- `Container` polos tidak punya geometri: Container interaktif hanya terkena hit di tempat salah satu child-nya berada (celah antar-child meleset). Beri `hitArea` untuk membuat ruang kosongnya dapat diklik.
- `hitArea` menggantikan uji geometri dan juga memotong subtree: child di luar `hitArea` parent tidak pernah terkena hit. Mask juga memotong hit testing.
- Objek dengan `visible = false` atau `renderable = false` (dan subtree-nya) dilewati; objek `alpha = 0` tetap terkena hit.
- Hit testing memakai transform dari render terakhir.

`app.stage` adalah Container polos dengan `eventMode = 'passive'`. Untuk menerima klik pada area canvas kosong, atur `app.stage.eventMode = "static"` dan `app.stage.hitArea = app.screen`.

`hitArea` berada dalam koordinat lokal objek dan lebih murah daripada uji geometri pada objek kompleks. Bentuk apa pun dari [math](math.md#bentuk-dan-hit-testing) bekerja, atau objek apa pun dengan `contains`:

```ts
sprite.hitArea = new Circle(50, 50, 40);
sprite.hitArea = {
  contains(x: number, y: number): boolean {
    return x >= 0 && x <= 100 && y >= 0 && y <= 100;
  },
};
```

## Drag

```ts
import { Application, FederatedPointerEvent, Graphics, Point } from "pixi.js";

declare const app: Application;

const card = new Graphics().roundRect(0, 0, 120, 80, 8).fill(0x2266aa);
card.position.set(40, 260);
card.eventMode = "static";
card.cursor = "pointer";
app.stage.addChild(card);

const grab = new Point();
let dragging = false;

card.on("pointerdown", (e: FederatedPointerEvent) => {
  const p = card.parent?.toLocal(e.global); // parent adalah Container | null: TS ketat butuh ?.
  if (!p) return;
  grab.set(card.x - p.x, card.y - p.y); // jaga offset tempat ia digenggam
  dragging = true;
});

// terpicu untuk setiap gerakan, walau pointer meninggalkan kartu atau canvas
card.on("globalpointermove", (e: FederatedPointerEvent) => {
  if (!dragging) return;
  const p = card.parent?.toLocal(e.global);
  if (p) card.position.set(p.x + grab.x, p.y + grab.y);
});

const stop = () => {
  dragging = false;
};
card.on("pointerup", stop);
card.on("pointerupoutside", stop); // dilepas di luar kartu, termasuk di luar canvas
```

- `event.global` berada dalam ruang canvas (stage); `position` dalam ruang parent. Konversi dengan `parent.toLocal(e.global)`; menetapkan `e.global` ke `position` hanya benar bila setiap ancestor punya transform identitas.
- `container.parent` adalah `Container | null`, jadi TypeScript ketat menolak `card.parent.toLocal(...)`; jaga (`?.`) atau gunakan parent yang referensi bertipenya Anda pegang.
- `pointermove` akan berhenti terpicu begitu gerakan cepat meninggalkan objek; gunakan `globalpointermove`.

## Kursor

Kursor yang ditampilkan adalah `cursor` target event (objek interaktif terdalam di bawah pointer). `parent.cursor = "pointer"` berlaku di atas child non-interaktif (pasif) parent, tetapi child interaktif tanpa `cursor` sendiri menampilkan kursor default, jadi beri setiap child interaktif `cursor`-nya sendiri. Celah antar-child hanya tertutup bila parent sendiri terkena hit di sana: beri parent child background atau `hitArea`.

Daftarkan kursor bernama yang dapat dipakai ulang pada sistem event:

```ts
app.renderer.events.cursorStyles.default = "url('bunny.png'), auto";
app.renderer.events.cursorStyles.hover = "url('bunny_saturated.png'), auto";
sprite.cursor = "hover";
```

Style kursor adalah string (nilai kursor CSS), objek (diterapkan sebagai style CSS), atau fungsi (dipanggil dengan string mode).

## Objek event

`FederatedPointerEvent` membawa `global` (ruang scene), `client` (piksel CSS relatif terhadap viewport), `target`, `currentTarget`, `pointerType` (`'mouse' | 'pen' | 'touch'`), `pointerId`, `isPrimary`, `pressure`, `button` (0 kiri, 1 tengah, 2 kanan), `buttons` (bitmask), tombol modifier, dan `nativeEvent` (`PointerEvent` / `MouseEvent` / `Touch` DOM). `offset` saat ini tidak didukung, dan `persistentDeviceId` selalu 0 (ada untuk kompatibilitas tipe `PointerEvent` DOM).

Objek event (dan titik `global`, `client`-nya) dipakai ulang untuk event berikutnya. Salin yang Anda simpan melewati handler: `start.copyFrom(e.global)` atau `e.global.clone()`, tidak pernah `start = e.global`.

## Wheel

`FederatedWheelEvent` menambahkan `deltaX`, `deltaY`, `deltaZ`, dan `deltaMode`. Event wheel terpicu pada objek ter-hit-test yang sama seperti event pointer (di atas canvas kosong hanya bila `app.stage` punya `hitArea`). PixiJS mendaftarkan listener wheel-nya sebagai pasif, jadi `e.preventDefault()` dalam handler wheel tidak dapat menghentikan halaman bergulir; tambahkan listener native untuk itu:

```ts
app.canvas.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
```

## Fitur event

Matikan kategori yang tidak Anda pakai untuk memotong pekerjaan per frame:

```ts
await app.init({
  eventFeatures: {
    move: true, // event gerak pointer/mouse/sentuh
    globalMove: true, // globalpointermove, dll.
    click: true, // event klik/tap/tekan dan contextmenu
    wheel: true,
  },
});

app.renderer.events.features.globalMove = false; // atau setelah init
```
