# render-groups

Yang dihemat `isRenderGroup`, kapan memakainya, dan bedanya dari `cacheAsTexture`.

Render group adalah `Container` yang subtree-nya punya set instruksi sendiri, dengan transform child disimpan relatif terhadap grup. Transform, alpha, dan tint grup sendiri diterapkan sebagai satu matriks/warna, jadi memindahkan, menskalakan, atau memudarkan root grup tidak menghitung ulang turunan mana pun.

```ts
const world = new Container({ isRenderGroup: true }); // ribuan entitas
const hud = new Container({ isRenderGroup: true });
app.stage.addChild(world, hud);

world.x = 100; // memperbarui satu matriks grup; child tidak dihitung ulang
```

Tandai container dengan `isRenderGroup: true` saat konstruksi, atau panggil `enableRenderGroup()` saat runtime. Container root yang dikirim ke `renderer.render()` (`app.stage`) sudah merupakan render group.

## Yang dihematnya

v8 hanya menghitung ulang transform untuk container yang berubah dan turunannya, dengan atau tanpa render group; subtree tak berubah tidak memakan apa pun per frame, jadi subtree statis tidak mendapat keuntungan dari grup. Kemenangannya adalah subtree besar yang root-nya bergerak sebagai kesatuan: tanpa grup, memindahkan container menghitung ulang setiap turunan; dengan grup, hanya matriks grup yang berubah (lihat [transforms](transforms.md#ketiga-matriks)).

Cocok: dunia game dengan ribuan entitas yang bergulir atau zoom, HUD atau menu yang meluncur, menskalakan, atau memudar sebagai satuan, strip parallax.

Tidak cocok:

- Subtree kecil (belasan child): overhead melebihi penghematan.
- Struktur yang berubah setiap frame (child ditambah atau dihapus): setiap perubahan struktural membangun ulang daftar instruksi grup. Child yang menganimasikan transform-nya sendiri boleh.
- Satu grup per entitas, atau grup bersarang beberapa level dalam: setiap grup menggambar terpisah dan tidak dapat batch dengan objek di luarnya. Gunakan satu grup per subsistem (dunia, HUD) dan jaga child sebagai container polos.

Kebanyakan scene tidak butuh grup eksplisit selain root; tambahkan bila memindahkan subtree besar muncul dalam profil CPU.

## Render group vs cacheAsTexture

- `cacheAsTexture()` merasterisasi subtree sekali dan menggambar tekstur itu; untuk subtree yang statis secara visual ([performance](../performance.md#cacheastexture-untuk-performa)).
- `isRenderGroup` mempertahankan gambar normal, jadi child tetap tajam dan dapat beranimasi; untuk subtree yang strukturnya stabil tetapi root-nya bergerak.
