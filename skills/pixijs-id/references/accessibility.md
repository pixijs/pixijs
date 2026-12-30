# accessibility

Screen reader dan navigasi keyboard: overlay `AccessibilitySystem`, properti per container, kapan elemen muncul, urutan tab, dan event aktivasi.

Sistem ini menaruh overlay DOM tak terlihat di atas canvas dengan satu elemen (`<button>` secara default) per container yang accessible, agar teknologi bantu dapat menemukan dan mengaktifkannya.

```ts
const button = new Sprite(await Assets.load("button.png"));
button.accessible = true;
button.accessibleTitle = "Play game"; // tanpa title atau hint, screen reader mendengar "container 0"
button.accessibleHint = "Starts a new game session";
button.eventMode = "static"; // tabIndex diterapkan dan listener aktivasi terpicu
button.tabIndex = 0;
app.stage.addChild(button);

app.renderer.accessibility.setAccessibilityEnabled(true); // selain itu tidak ada apa pun sampai Tab ditekan

button.on("pointertap", () => startGame());
```

Sistem ini butuh main thread (tidak tersedia di Web Worker) dan hanya ada di renderer WebGL dan WebGPU: dengan `preference: "canvas"`, `app.renderer.accessibility` bernilai undefined. Dengan `skipExtensionImports: true`, tambahkan `import "pixi.js/accessibility"` atau ia juga undefined.

## Properti container

- `accessible` (boolean): memberi container ini elemen overlay; `eventMode` tidak diperlukan agar elemennya ada.
- `accessibleTitle`: atribut `title` elemen.
- `accessibleHint`: atribut `aria-label`.
- `accessibleText`: konten teks elemen (`innerText`).
- `accessibleType`: tag HTML untuk elemen, default `'button'` (mis. `'div'`).
- `tabIndex` (default `0`): hanya disalin ke elemen bila `eventMode` adalah `'static'` atau `'dynamic'`; selain itu elemen mendapat `0`.
- `accessibleChildren` (default `true`): bila `false`, container ini maupun apa pun di bawahnya tidak mendapat elemen.
- `accessiblePointerEvents`: nilai CSS `pointer-events` pada elemen.

Title, hint, text, dan `tabIndex` hanya disalin saat elemen dibuat. Mengubahnya kemudian (mengganti label skor, mengurut ulang) tidak berpengaruh sampai elemen dibuat ulang: atur `accessible = false`, render sekali, lalu atur kembali ke `true` (atau nonaktifkan lalu aktifkan lagi sistemnya).

Tanpa `accessibleTitle` maupun `accessibleHint`, title elemen adalah `"container {tabIndex}"`, memakai `tabIndex` yang Anda atur pada container (`container 3` untuk `tabIndex = 3`), walau `tabIndex` elemen sendiri direset ke `0` karena `eventMode` bukan `'static'`/`'dynamic'`. Screen reader mengumumkan label generik itu, jadi atur setidaknya `accessibleTitle`.

## Bila tidak ada elemen yang muncul

Elemen untuk container `accessible` hanya ada bila semua ini terpenuhi:

- Sistemnya aktif: Tab ditekan (atau, di mobile, fokus screen-reader mencapai hook sentuh tersembunyi, yang mengaktifkannya selama sesi), `enabledByDefault: true`, atau `setAccessibilityEnabled(true)`; dan di desktop belum dimatikan lagi oleh gerakan mouse (`deactivateOnMouseMove`, default `true`). Tes aksesibilitas otomatis tidak menemukan apa pun sampai salah satu ini terjadi.
- Container berada di scene yang terakhir di-render ke layar (biasanya `app.stage`), dan overlay sudah diperbarui sejak ia ditambahkan: itu terjadi setelah setiap render ke layar dan sekali saat sistem aktif. Me-render ke tekstur tidak memperbaruinya.
- Container maupun ancestor-nya tidak punya `visible = false` atau `accessibleChildren = false`. (`renderable = false` dan `alpha = 0` tidak menyembunyikannya.)
- Canvas terpasang ke dokumen; aktivasi menunggu sampai terpasang.

Elemen dihapus pada render berikutnya setelah salah satu syarat ini tidak lagi terpenuhi.

## Opsi sistem

```ts
await app.init({
  accessibilityOptions: {
    enabledByDefault: true, // aktifkan segera (default: false)
    debug: true, // membuat div overlay terlihat (default: false)
    activateOnTab: true, // tombol Tab mengaktifkan sistem (default: true)
    deactivateOnMouseMove: false, // tetap aktif saat mouse bergerak (default: true)
  },
});
```

Kirim dalam satu pemanggilan `init`, atau atur default statis sebelum membuat Application (`AccessibilitySystem.defaultOptions.enabledByDefault = true`). Saat runtime: `app.renderer.accessibility.setAccessibilityEnabled(true)`, dan baca `isActive` / `isMobileAccessibility`. Dengan default `deactivateOnMouseMove: true`, gerakan mouse apa pun setelah aktivasi Tab mematikan overlay, yang membuat pengujian dengan mouse membingungkan.

## Urutan tab

Aturan browser berlaku: nilai `tabIndex` positif lebih dulu dalam urutan menaik, lalu setiap elemen `0`; nilai yang sama mengikuti urutan DOM elemen (biasanya urutan pembuatannya). Setiap container dalam urutan butuh `eventMode` `'static'`/`'dynamic'`, atau elemennya mendapat `tabIndex` `0` dan urutan yang Anda atur diabaikan:

```ts
for (const [i, b] of [menuButton, playButton, settingsButton].entries()) {
  b.accessible = true;
  b.eventMode = "static";
  b.tabIndex = i + 1;
}
```

## Event aktivasi

Bila pengguna mengaktifkan elemen (Enter/Space atau klik screen-reader), sistem mengirim `click`, `pointertap`, dan `tap` ke container, lalu membubble-nya ke ancestor-nya. Fokus mengirim `mouseover`, fokus keluar mengirim `mouseout`. Listener hanya berjalan pada container dengan `eventMode` `'static'` atau `'dynamic'`, jadi container accessible yang pasif menampilkan elemen tetapi handler-nya tidak pernah terpicu.

Ini `FederatedEvent` polos, bukan event pointer: `event.global`, `button`, dan `pointerType` bernilai undefined. Handler yang dipakai bersama input mouse tidak boleh membaca field pointer tanpa penjagaan:

```ts
declare const button: Sprite;
declare function submitForm(x?: number): void;

button.on("pointertap", (e) => {
  const x = e.global?.x; // undefined untuk aktivasi keyboard / screen-reader
  submitForm(x);
});
```
