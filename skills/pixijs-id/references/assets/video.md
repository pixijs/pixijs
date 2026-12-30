# Tekstur video

Video lewat `Assets.load`: default `VideoSourceOptions`, autoplay dan suara, pemutaran manual, laju upload, dan CORS.

```ts
import { Assets, Sprite, type Texture, type VideoSource } from "pixi.js";

const texture = await Assets.load<Texture>({
  src: "city.mp4",
  data: { autoPlay: false, loop: true, preload: true, updateFPS: 30 },
});
const sprite = new Sprite(texture);

const video = (texture.source as VideoSource).resource;
video.play();
```

Hasilnya adalah `Texture` biasa yang membungkus `VideoSource`; sprite menampilkan frame saat ini tanpa pemanggilan `update()` apa pun. Kendalikan pemutaran (`play()`, `pause()`, `currentTime`, `paused`) pada `texture.source.resource`, yaitu `HTMLVideoElement`. Daftarkan format untuk fallback (`clip.{webm,mp4}`). URL tanpa ekstensi butuh `parser: "video"` dan `data: { mime: "video/mp4" }` ([assets](../assets.md#memaksa-parser-dengan-parser)).

`data` menerima `VideoSourceOptions`; default berasal dari `VideoSource.defaultOptions`:

| Opsi        | Default                | Tujuan |
| ------------- | ---------------------- | ------- |
| `autoLoad`    | `true`                 | Mulai mengunduh segera setelah ditetapkan |
| `autoPlay`    | `true`                 | Mulai memutar setelah `canplay` terpicu |
| `loop`        | `false`                | Ulangi di akhir |
| `muted`       | `true`                 | Diperlukan untuk autoplay di kebanyakan browser |
| `playsinline` | `true`                 | Mencegah pengambilalihan fullscreen iOS |
| `preload`     | `false`                | Tunggu `canplaythrough` sebelum selesai, agar frame pertama ter-upload sebelum `play()` |
| `updateFPS`   | `0`                    | Laju re-upload tekstur; `0` meng-upload ulang setiap frame render, `15` membatasinya pada 15 per detik untuk background yang agak statis |
| `crossorigin` | `true`                 | Mode CORS untuk URL cross-origin |
| `alphaMode`   | terdeteksi otomatis          | `'no-premultiply-alpha'` untuk alpha lurus |
| `mime`        | diturunkan dari ekstensi | Paksa tipe MIME bila URL tidak punya ekstensi |

## Suara dan autoplay

```ts
import { Assets, type Container, type Texture, type VideoSource } from "pixi.js";

declare const playButton: Container;

const texture = await Assets.load<Texture>("intro.mp4");
const video = (texture.source as VideoSource).resource;

playButton.on("pointertap", () => {
  video.muted = false;
  video.currentTime = 0;
});
```

Browser hanya meng-autoplay video bisu, dan iOS hanya video inline, itulah mengapa `muted` dan `playsinline` default-nya `true`. Dengan `data: { muted: false }`, pemanggilan `play()` autoplay diblokir sampai pengguna berinteraksi dengan halaman: promise dari `Assets.load` tetap selesai, rejection-nya tidak tertangani, dan video diam pada frame pertamanya. Jaga tetap bisu dan bunyikan (atau panggil `video.play()`) di dalam handler pointer atau key. `playsinline: false` membiarkan iOS mengambil video menjadi fullscreen.

## CORS

WebGL tidak dapat meng-upload video cross-origin kecuali server mengirim `Access-Control-Allow-Origin`; default `crossorigin: true` memintanya dalam mode CORS. `data: { crossorigin: false }` bukan jalan keluar: load selesai, tetapi setiap render melempar "texImage2D ... The video element contains cross-origin data" dan sprite tidak menggambar apa pun. Sajikan video dengan header CORS atau dari origin halaman.
