# core-concepts

Cara PixiJS v8 menampilkan piksel di layar: memilih WebGL/WebGPU/Canvas, `renderer.render()` dan render target, baking container menjadi tekstur, dan kehilangan konteks. Detailnya ada di [renderers](core-concepts/renderers.md).

`app.renderer` adalah `WebGLRenderer`, `WebGPURenderer`, atau `CanvasRenderer` yang dipilih `autoDetectRenderer` di dalam `app.init({ preference })`; ia `undefined` sampai `init()` selesai ([application](application.md)). `TickerPlugin` memanggil `app.render()` setiap frame; urutan frame, prioritas, dan loop manual ada di [ticker](ticker.md).

- **Memilih antara WebGL dan WebGPU?** Biarkan `preference` tidak diatur (WebGL lebih dulu) untuk produksi; WebGPU masih eksperimental. Bentuk preferensi, fallback, dan yang dilewati renderer Canvas: [renderers](core-concepts/renderers.md#bentuk-preferensi).
- **Me-render ke tekstur atau render target kustom?** Kirim `target` ke `renderer.render()`, atau bangun `RenderTarget` dengan attachment warna dan depth eksplisit: [renderers](core-concepts/renderers.md#render-target).
- **Baking container menjadi tekstur?** `renderer.generateTexture(container)` atau `generateTexture({ target, frame: new Rectangle(...), resolution })`; capture ruang lokalnya dan aturan `frame`: [renderers](core-concepts/renderers.md#menghasilkan-tekstur-dari-container).
- **Code-splitting sistem dan pipe khusus backend?** Ekstensi loader renderer (`WebGLLoader`, `WebGPULoader`, `CanvasLoader`): [renderers](core-concepts/renderers.md#lazy-load-sistem-dan-pipe-khusus-backend).
- **Menambahkan 3D ke app PixiJS?** Gunakan `@pixi/3d` dan skill `pixijs-3d`-nya; `View3D`-nya menggambar melalui renderer PixiJS, jadi tidak ada library kedua yang harus dijaga selaras.
- **Berbagi konteks GPU dengan library lain, atau pulih dari kehilangan konteks?** [renderers](core-concepts/renderers.md#interop-dengan-library-gpu-lain).
- **Berjalan di Web Worker, Node, atau di bawah CSP ketat?** [environments](environments.md).
- **Menulis renderable kustom?** Implementasikan `RenderPipe` dan daftarkan lewat ekstensi: [custom-rendering](custom-rendering.md).
