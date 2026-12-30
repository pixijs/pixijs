# HTMLText

`HTMLText`: yang dibuang dan ditambahkan `HTMLTextStyle`, font yang dapat dilihatnya, dan tekstur async-nya dengan ukuran sinkron.

```ts
import { Application, HTMLText } from "pixi.js";

declare const app: Application;

const rich = new HTMLText({
  text: "<b>Bold</b>, <i>italic</i> and <warning>Low power</warning>",
  style: {
    fontSize: 24,
    fill: 0xffffff,
    wordWrap: true,
    wordWrapWidth: 400,
    tagStyles: { warning: { fill: 0xff3333, fontWeight: "bold" } },
  },
});
rich.x = (app.screen.width - rich.width) / 2;
app.stage.addChild(rich);

rich.style.addOverride("text-decoration: underline");
```

- `HTMLTextStyle` adalah `TextStyle` minus `leading`, `textBaseline`, `trim`, dan `filters` (tidak didukung jalur SVG). Ia menambahkan `cssOverrides`, diatur dengan `style.addOverride("css-property: value")`, untuk CSS tanpa padanan `TextStyle` (`text-decoration`, `text-transform`, `text-shadow`, apa pun yang didukung di dalam SVG `<foreignObject>`).
- `tagStyles` memetakan nama tag kustom atau standar ke override style; tag bersarang mewarisi dari yang luar. `<b>`, `<i>`, `<u>`, `<br>` standar bekerja seperti di HTML. Wrapping dilakukan layout browser, jadi hyphenation CSS, justifikasi, dan RTL bekerja bila font dan CSS mendukungnya.
- Opsi adalah opsi [Text](text.md), termasuk `resolution`, `textureStyle` (hanya scale mode), dan `autoGenerateMipmaps`. Dua terakhir juga properti instance, tetapi hanya dibaca saat tekstur baru dihasilkan (perubahan teks, style, atau resolusi); `onViewUpdate()` saja tidak menghasilkannya ulang.

## Ukuran sekarang, piksel kemudian

`width`/`height` diukur sinkron dari HTML, jadi kode layout dapat memakainya tepat setelah konstruksi; menunggu satu tick sebelum memosisikan tidak memberi keuntungan. Hanya pikselnya yang async: HTMLText me-render ke gambar SVG, lalu tekstur, dan pekerjaan itu mulai saat pertama objek di-render saat terlihat; tekstur muncul beberapa frame kemudian. HTMLText `visible = false` tidak pernah memulainya, jadi menyembunyikannya dan menampilkan pada tick berikutnya hanya menunda teks lebih jauh. Untuk memudarkannya masuk, jaga terlihat dengan `alpha = 0`.

## Font harus melalui Assets

HTMLText digambar sebagai gambar SVG, yang tidak dapat melihat font halaman. Ia hanya menyematkan font yang dimuat dengan `Assets.load` (diambil dan di-inline sebagai `@font-face` base64). Font dari aturan `@font-face` CSS atau `<link>` Google Fonts me-render dalam `Text` tetapi fallback ke font default dalam HTMLText. Muat dengan `await Assets.load({ src: "fonts/Hero.woff2", data: { family: "Hero" } })` dan gunakan `fontFamily: "Hero"`. File font cross-origin juga butuh header CORS (`Access-Control-Allow-Origin`), atau penyematan gagal.
