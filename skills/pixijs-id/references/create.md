# create

Scaffolding proyek PixiJS v8 dengan `create pixi.js`, menambahkan `pixi.js` ke proyek yang ada, dan pengaturan TypeScript serta Vite yang dibutuhkannya.

## Scaffolding

```bash
npm create pixi.js@latest my-game -- --template bundler-vite
cd my-game
npm install
npm run dev
```

- Tanpa argumen CLI meminta nama proyek (default `pixi-project`), kategori template, dan varian (TypeScript atau JavaScript). Ia tidak pernah menginstal dependensi; ia mencetak perintah `cd` + install + dev untuk manager yang Anda pakai menjalankannya.
- npm 7+ butuh `--` sebelum flag CLI; tanpa itu npm memakan `--template` dan CLI fallback ke prompt interaktif. `yarn create pixi.js`, `pnpm create pixi.js`, dan `bun create pixi.js` menerima flag langsung.
- `.` sebagai nama proyek melakukan scaffolding ke direktori saat ini; CLI menolak menimpa file yang bertabrakan di direktori tidak kosong kecuali Anda mengonfirmasi prompt.
- Butuh Node.js 18+ atau 20+; `creation-web` dan `framework-react` mungkin butuh Node lebih baru, dan package manager memberi peringatan ("engines") bila begitu.
- Di proyek yang ada lewati CLI: `npm install pixi.js`. Template tidak menambahkan apa pun ke library.

| Template | Yang Anda dapat |
| --- | --- |
| `bundler-vite` | Vite + TypeScript. Default yang disarankan. |
| `bundler-vite-js` | Vite + JavaScript. |
| `bundler-webpack` / `bundler-webpack-js` | Webpack + TypeScript / JavaScript. |
| `bundler-esbuild` / `bundler-esbuild-js` | esbuild + TypeScript / JavaScript. |
| `bundler-import-map` | Tanpa bundler; import map browser. |
| `creation-web` | Template web Creation Engine: scaffolding game berbasis scene, AssetPack, suara, dan UI. |
| `framework-react` / `framework-react-js` | React + PixiJS lewat `@pixi/react`, TypeScript / JavaScript. |
| `extension-default` | Starter untuk package ekstensi PixiJS yang dapat dipakai ulang. |

Jalankan CLI tanpa argumen untuk melihat menu saat ini. Di `bundler-vite`, `npm run build` menjalankan `npm run lint && tsc && vite build` ke `dist/`, jadi error lint atau tipe menggagalkan build; ia tidak punya script `preview` (gunakan `npx vite preview`). Preset lain menamai script-nya berbeda; periksa `package.json`.

## `await app.init()` top-level dalam build produksi Vite

Di Vite 6 dan sebelumnya, `await` top-level bekerja di dev tetapi `vite build` gagal dengan "Top-level await is not available in the configured target environment", karena target build default adalah es2020. Bungkus init dalam IIFE async, yang bekerja di setiap versi:

```ts
import { Application } from "pixi.js";

(async () => {
  const app = new Application();
  await app.init({ resizeTo: window });
  document.body.appendChild(app.canvas);
})();
```

Vite 7+ membangun `await` top-level apa adanya, dan di Vite lama `build: { target: "es2022" }` (atau lebih baru) juga memperbaikinya.

## Setup TypeScript

Deklarasi tipe PixiJS bergantung pada tipe WebGPU; asal keduanya bergantung versi TypeScript.

- **TypeScript 5:** tidak ada tipe WebGPU bawaan, jadi PixiJS menambahkan `@webgpu/types` untuk Anda. Tidak perlu setup.
- **TypeScript 6 dan 7:** tipe WebGPU ada di library `"dom"` bawaan, tetapi sampai TypeScript 6.0.3 dan 7.0.2 ia kekurangan konstanta flag WebGPU (`GPUBufferUsage`, `GPUColorWrite`, `GPUMapMode`, `GPUShaderStage`, `GPUTextureUsage`), jadi kode WebGPU mentah yang memakainya gagal dengan `Cannot find name 'GPUTextureUsage'` (`TS2552`). Instal `@types/web` 0.0.352 atau lebih baru, buang `"dom"` dari `lib`, dan tambahkan `"@types/web"` ke `types` di samping entri yang ada:

```bash
npm install --save-dev @types/web
```

```json
{
  "compilerOptions": {
    "lib": ["esnext"],
    "types": ["@types/web"]
  }
}
```

Di TypeScript 6 dan 7, hapus `"@webgpu/types"` dari `types` (pertahankan entri lain): ia mendeklarasikan tipe WebGPU bawaan untuk kedua kalinya, yang dengan `skipLibCheck: false` menghasilkan puluhan error deklarasi bertabrakan di dalam `lib.dom.d.ts` dan `@webgpu/types`. Menambahkannya kembali untuk konstanta flag hanya ter-compile dengan `skipLibCheck: true`.

Gunakan `"moduleResolution": "bundler"` dengan bundler (dengan `"module": "esnext"`), atau `"nodenext"` selain itu. `"node"` (juga disebut `"node10"`) mengabaikan field `exports` dalam `package.json` PixiJS, jadi `import 'pixi.js/advanced-blend-modes'` dan subpath import lain tidak teresolusi; TypeScript 6 melaporkan `TS2882` untuknya dan men-deprecate pengaturan itu (`TS5107`), dan TypeScript 7 menghapusnya (`TS5108`).
