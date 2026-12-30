# scene-dom-container

`DOMContainer`: elemen HTML di atas canvas yang digerakkan scene graph; import, yang ditimpa pipe, tembus klik, melepas, dan root bersama.

```ts
import { Application, DOMContainer } from "pixi.js";

declare const app: Application;

const input = document.createElement("input");
input.placeholder = "Enter name...";
input.style.width = "160px";

const dom = new DOMContainer({ element: input, anchor: 0.5 });
dom.position.set(app.screen.width / 2, app.screen.height / 2);
app.stage.addChild(dom);
```

`DOMContainer` EKSPERIMENTAL di v8 dan dapat berubah antar-rilis minor. Ia leaf (`allowChildren = false`): sarangkan HTML di dalam elemennya, dan taruh sibling PixiJS di sampingnya dalam `Container` polos. `element` default-nya `<div>` baru; `anchor` (default `0`, kiri-atas) relatif terhadap ukuran elemen sendiri, jadi `0.5` memusatkannya pada posisinya. Tidak tersedia di Web Worker.

## Import

Import class dari `pixi.js`; bundle browser default mendaftarkan `DOMPipe`. Tambahkan `import "pixi.js/dom";` polos hanya bila Anda mengatur `skipExtensionImports: true` (build kustom); tanpa itu di sana, `DOMContainer` tetap ter-import tetapi tidak punya pipe, jadi elemen tidak pernah muncul atau mengikuti scene graph. `import { DOMContainer } from "pixi.js/dom"` gagal di bawah TypeScript ketat (TS7016): subpath tidak mengirim deklarasi tipe.

## Yang ditulis pipe

Pipe menulis world transform ke elemen sebagai CSS `matrix(...)`, digeser menurut `anchor` relatif terhadap `offsetWidth`/`offsetHeight`-nya, dan menulis `alpha` (termasuk alpha parent warisan) ke `style.opacity`.

- Setiap render ia menimpa `transform`, `transformOrigin`, dan `opacity` inline elemen, jadi transform CSS, opacity, atau transisi yang diatur pada elemen itu hilang. Taruh pada elemen child di dalamnya.
- Atur ukuran elemen dengan CSS (`element.style.width = "160px"`). `dom.width`/`dom.height` membaca `offsetWidth`/`offsetHeight`, dan mengaturnya mengubah `dom.scale`, yang meregangkan elemen (termasuk teks dan border) alih-alih mengubah ukuran kotak layout-nya.
- `tint`, `filters`, `mask`, dan `blendMode` diterima (diwarisi dari `Container`) tetapi tidak berpengaruh: elemen hidup di luar pipeline WebGL/WebGPU. Gunakan CSS pada elemen sebagai gantinya (`dom.element.style.filter = "blur(4px)"`, `mix-blend-mode`).

## Overlay tembus klik (pointer-events)

```ts
import { Application, DOMContainer } from "pixi.js";

declare const app: Application;

const css = document.createElement("style");
css.textContent = ".click-through { pointer-events: none !important; }";
document.head.appendChild(css);

const label = document.createElement("div");
label.textContent = "Lives: 3";
label.classList.add("click-through");

const dom = new DOMContainer({ element: label });
app.stage.addChild(dom);
```

`<div>` root bersama adalah `pointer-events: none`, tetapi setiap kali pipe memasang elemen (render pertama, dan lagi setelah setiap sembunyi/tampil atau hapus/tambah) ia mengatur inline `position = "absolute"` dan `pointerEvents = "auto"` elemen. Inline `element.style.pointerEvents = "none"` (walau dengan prioritas `"important"`) yang diatur sebelumnya diam-diam diganti, dan overlay terus menelan klik yang dimaksudkan untuk canvas. Gunakan aturan stylesheet dengan `!important`, seperti di atas; ia mengalahkan nilai inline dan bertahan setelah pasang ulang.

## Melepas dan destroy

Elemen dilepas pada render berikutnya bila `DOMContainer` atau ancestor mana pun mendapat `visible = false`, bila `DOMContainer` itu sendiri dihapus dari parent-nya, atau bila ia atau ancestor dihancurkan. Memulihkan visibilitas memasangnya lagi.

Menghapus ancestor saja (`panel.removeFromParent()`) TIDAK melepasnya: elemen tetap di halaman, dan render berikutnya menambahkannya lagi walau setelah `element.remove()` manual. Untuk menutup panel yang memuat overlay DOM, panggil `panel.destroy({ children: true })`, atur `panel.visible = false`, atau hapus atau hancurkan setiap `DOMContainer` itu sendiri.

`dom.destroy()` menghapus elemen dari node parent-nya dan men-null-kan referensi internal tetapi mempertahankan elemen itu sendiri, jadi `const el = dom.element; dom.destroy(); document.body.appendChild(el);` memakainya lagi.

## Root container DOM

Setiap elemen terpasang hidup dalam satu `<div>` root bersama dengan `z-index: 1000`, diekspos sebagai `app.domContainerRoot`. Semua elemen `DOMContainer` me-render di atas konten canvas; Anda tidak dapat menyisipkannya di antara draw PixiJS.

Pada render pertama yang punya `DOMContainer` terpasang, pipe menambahkan root ke node parent canvas (kecuali root sudah punya parent). Root adalah `position: absolute; top: 0; left: 0` dan ditranslasikan menurut posisi viewport canvas (`getBoundingClientRect().left/top`), dihitung ulang hanya bila ukuran CSS canvas berubah. Bila parent canvas (atau ancestor di antaranya dan halaman) berposisi (`position: relative/absolute`) dan bergeser dari origin halaman, offset itu diterapkan dua kali dan setiap overlay salah tempat sebesar itu. Tambahkan root ke `document.body` sendiri sebelum render pertama agar ia berposisi terhadap halaman:

```ts
import { Application } from "pixi.js";

declare const app: Application;

document.getElementById("game-wrapper")!.appendChild(app.canvas);
document.body.appendChild(app.domContainerRoot);
```
