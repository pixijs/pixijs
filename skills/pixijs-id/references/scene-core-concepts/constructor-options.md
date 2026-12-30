# constructor-options

Objek opsi yang diterima setiap subclass `Container`, dan opsi yang berperilaku buruk bila dikirim di sana.

Constructor v8 menerima satu objek opsi: utamakan `new X({ ... })` dibanding menetapkan properti baris demi baris, kecuali nilai yang dihitung setelah konstruksi (ukuran `app.screen`), properti yang perubahan runtime-nya adalah intinya, dan objek yang diterima dari tempat lain. Pola constructor v7: [migration-v8](../migration-v8.md).

```ts
const group = new Container({
  x: 100,
  y: 200,
  scale: 2, // angka atau PointData; juga pivot dan origin
  skew: { x: 0, y: 0 }, // radian; hanya PointData, seperti position
  angle: 45, // derajat; rotation adalah radian
  alpha: 0.8,
  tint: 0xff8800,
  blendMode: "add",
  label: "world",
  children: [background, player],
  isRenderGroup: true,
  zIndex: 10,
  boundsArea: new Rectangle(0, 0, 800, 600),
  filters: new BlurFilter(2), // satu filter atau array
  mask: maskGraphics,
  onRender: (renderer) => {},
});
```

Constructor menyalin setiap field objek opsi ke instance kecuali `children`, `parent`, dan `effects`, jadi properti publik apa pun adalah opsi valid. Opsi event (`eventMode`, `hitArea`, `cursor`, `interactiveChildren`, handler `on*`), opsi aksesibilitas (`accessible*`, `tabIndex`), dan opsi culling (`cullable`, `cullArea`, `cullableChildren`) juga dicampur ke `ContainerOptions`; ketiganya didokumentasikan di [events](../events.md), [accessibility](../accessibility.md), dan [performance](../performance.md).

## Opsi dengan perilaku tidak jelas

- `children`: ditambahkan dengan `addChild` setelah konstruksi. `parent`: node baru ditambahkan ke dalamnya selama konstruksi. `label` (default `null`): key untuk `getChildByLabel` / `getChildrenByLabel`.
- `width` / `height`: mengatur `scale` dari bounds yang diukur saat konstruksi. Pada `Container` polos, opsi diterapkan sebelum `children` ditambahkan, jadi `new Container({ width: 200, children: [g] })` tidak mengukur apa pun dan membiarkan skala pada 1. Hal yang sama berlaku untuk `Graphics` yang digambar setelah konstruksi. Panggil `setSize()` setelah konten ada. `Sprite` adalah pengecualian: ia menerapkan `width` / `height` setelah teksturnya diatur.
- `boundsArea`: `getBounds()` mengembalikan persegi panjang ini alih-alih mengukur setiap child.
- `sortableChildren` (default `false`) diatur otomatis bila child mendapat `zIndex` non-nol; lihat [scene-container](../scene-container.md#zindex-dan-sortablechildren).
- `visible` / `renderable` berbeda dalam yang dipertahankannya (bounds, hit testing, aksesibilitas); lihat tabel menyembunyikan di [scene-container](../scene-container.md#menyembunyikan).
- `filters` (default `null`) bekerja di WebGL/WebGPU saja. `mask` menerima `Container`, angka (`ColorMask`), atau `null`, dan memilih mask stencil/alpha/color menurut tipe.
- `onRender` dipanggil setiap render saat terpasang ke scene yang di-render, walau tak terlihat.
- `cacheAsTexture`: tidak pernah mengirimnya dalam opsi. Ia method; `cacheAsTexture: true` adalah error tipe, dan saat runtime ia menimpa method dengan boolean sehingga `container.cacheAsTexture(false)` berikutnya melempar error. Panggil `container.cacheAsTexture(true)` setelah konstruksi.
- `setMask` bertipe pada `EffectsMixinConstructor` tetapi juga method, bukan data. Gunakan `mask: ...` dalam opsi atau panggil `setMask(...)` kemudian.
- `interactive`: boolean kemudahan untuk `eventMode`; `true` mengatur `eventMode = 'static'`, `false` mengatur `eventMode = 'passive'`.
- `effects` diam-diam dibuang (constructor mengirim `effects: true` ke `assignWithIgnore`).
- `autoGarbageCollect` (lanjutan, dari `ViewContainerOptions`): biarkan pada default-nya.
