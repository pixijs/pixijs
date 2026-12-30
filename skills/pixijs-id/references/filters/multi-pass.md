# Filter multi-pass

Override `apply()` bila satu filter butuh tekstur scratch atau menggabungkan beberapa pass. Bloom ini mem-blur salinan input dan menambahkannya kembali di atas asli:

```ts
import { BlurFilter, Filter, RendererType, Texture, TexturePool, defaultFilterVert } from "pixi.js";
import type { FilterSystem, RenderSurface } from "pixi.js";

const combineFragment = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform sampler2D uBlurred;

void main() {
  finalColor = texture(uTexture, vTextureCoord) + texture(uBlurred, vTextureCoord);
}`;

class BloomFilter extends Filter {
  private readonly blur = new BlurFilter({ strength: 8 });
  private readonly combine = Filter.from({
    gl: { vertex: defaultFilterVert, fragment: combineFragment },
    resources: { uBlurred: Texture.EMPTY.source },
  });

  constructor() {
    // tidak punya program sendiri, jadi deklarasikan renderer mana yang didukung pass dalam
    super({ compatibleRenderers: RendererType.WEBGL, resources: {} });
    this.padding = this.blur.padding;
  }

  public override apply(filterManager: FilterSystem, input: Texture, output: RenderSurface, clearMode: boolean): void {
    const blurred = TexturePool.getSameSizeTexture(input);

    this.blur.apply(filterManager, input, blurred, true);
    this.combine.resources.uBlurred = blurred.source;
    this.combine.blendMode = this.blendMode;
    filterManager.applyFilter(this.combine, input, output, clearMode);

    TexturePool.returnTexture(blurred);
  }
}

// sprite.filters = [new BloomFilter()];
```

Aturan:

- **Filter tanpa program sendiri dilewati kecuali mengatur `compatibleRenderers`.** Default-nya renderer yang dicakup programnya, yang di sini tidak ada. Gunakan `RendererType.WEBGL | RendererType.WEBGPU` hanya bila setiap pass dalam punya kedua program.
- Jalankan pass dengan `innerFilter.apply(filterManager, input, output, clear)` (filter bawaan seperti `BlurFilter` menjalankan pass-nya sendiri) atau `filterManager.applyFilter(shaderFilter, input, output, clear)` untuk filter shader saja.
- Pinjam tekstur scratch dengan `TexturePool.getSameSizeTexture(input)` dan kembalikan masing-masing dengan `TexturePool.returnTexture()` dalam `apply()` yang sama. Tekstur ukuran sama berbagi `vTextureCoord` dengan `input`, jadi kirim sebagai resource (`.source`) dan sample pada `vTextureCoord`. `filterManager.getFilterTexture()` / `returnFilterTexture()` v7 tidak ada.
- Hanya `padding`, `resolution`, dan `blendMode` filter luar yang dihitung untuk container. Salin padding yang dibutuhkan pass dalam, dan beri pass terakhir `this.blendMode` agar blend mode filter dihormati; pass perantara menulis dengan `"normal"`.
