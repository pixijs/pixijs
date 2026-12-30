# transforms

Ketiga matriks transform, koordinat layar vs global, alpha kumulatif, dan skala 0. Properti transform, `pivot` vs `origin`, `toGlobal`/`toLocal`, dan kesegaran `worldTransform` ada di [scene-container](../scene-container.md#properti-transform); matematika matriks ada di [math](../math.md).

## Ketiga matriks

```ts
container.localTransform; // dari position/scale/rotation/pivot/skew node ini sendiri
container.groupTransform; // relatif terhadap render group ancestor terdekat
container.worldTransform; // relatif terhadap root scene; yang dikonsumsi renderer
```

Memindahkan root render group membiarkan `groupTransform` turunannya tak berubah, itulah yang membuat [render group](render-groups.md) murah. Ketiganya dihitung ulang selama render. Untuk nilai langsung panggil `getGlobalTransform()`, `toGlobal()`, atau `getGlobalPosition()`.

## Koordinat global, lokal, dan layar

- **Lokal**: relatif terhadap parent objek. `container.x` / `position.set()` selalu beroperasi di sini.
- **Global** (dunia): relatif terhadap root scene. `toGlobal()`, `toLocal()`, dan `getGlobalPosition()` mengonversi antara lokal dan global.
- **Layar**: relatif terhadap kiri-atas elemen canvas dalam piksel CSS.

Global dan layar berbeda bila canvas terskala CSS. Sistem event memetakan event pointer ke ruang canvas, jadi `event.global` sudah global. Untuk koordinat DOM mentah baca `event.client` (atau `event.nativeEvent`); untuk posisi pointer terakhir di luar handler baca `app.renderer.events.pointer.global`.

## Alpha kumulatif

`container.alpha` lokal; hasil kali dengan alpha setiap ancestor adalah `container.getGlobalAlpha()`, yang menelusuri parent dan selalu terkini. `getGlobalAlpha(true)` membaca nilai ter-cache saat render sebagai gantinya.

## Skala 0

`scale.set(0)` meruntuhkan matriks, jadi `toLocal` dan setiap transform inverse membagi dengan nol. Sembunyikan dengan `visible = false`, atau animasikan ke skala kecil non-nol seperti `0.01`.
