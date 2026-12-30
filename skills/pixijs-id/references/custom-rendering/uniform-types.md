# Tipe uniform

Setiap string `type` yang diterima entri `UniformGroup`, dan nilai JS yang diterima masing-masing.

| Tipe PixiJS   | GLSL     | Nilai JS                      |
| ------------- | -------- | ----------------------------- |
| `f32`         | `float`  | `number`                      |
| `i32`         | `int`    | `number`                      |
| `u32`         | `uint`   | `number`                      |
| `vec2<f32>`   | `vec2`   | `Float32Array(2)` atau `[x, y]` |
| `vec3<f32>`   | `vec3`   | `Float32Array(3)`             |
| `vec4<f32>`   | `vec4`   | `Float32Array(4)`             |
| `vec2<i32>`   | `ivec2`  | `Int32Array(2)`               |
| `vec3<i32>`   | `ivec3`  | `Int32Array(3)`               |
| `vec4<i32>`   | `ivec4`  | `Int32Array(4)`               |
| `vec2<u32>`   | `uvec2`  | `Uint32Array(2)`              |
| `vec3<u32>`   | `uvec3`  | `Uint32Array(3)`              |
| `vec4<u32>`   | `uvec4`  | `Uint32Array(4)`              |
| `mat2x2<f32>` | `mat2`   | `Float32Array(4)`             |
| `mat3x3<f32>` | `mat3`   | `Float32Array(9)` atau `Matrix` |
| `mat4x4<f32>` | `mat4`   | `Float32Array(16)`            |
| `mat3x2<f32>` | `mat3x2` | `Float32Array(6)`             |
| `mat4x2<f32>` | `mat4x2` | `Float32Array(8)`             |
| `mat2x3<f32>` | `mat2x3` | `Float32Array(6)`             |
| `mat4x3<f32>` | `mat4x3` | `Float32Array(12)`            |
| `mat2x4<f32>` | `mat2x4` | `Float32Array(8)`             |
| `mat3x4<f32>` | `mat3x4` | `Float32Array(12)`            |

String tipe adalah tipe WGSL. `Matrix` PixiJS (afin 2D) memetakan ke `mat3x3<f32>`; proyeksi 3D adalah `Float32Array(16)` dengan `mat4x4<f32>`.

Matriks non-persegi (`mat3x2` dan sisanya) bekerja di WebGPU dan di dalam UBO WebGL saja. Sebagai `uniform` WebGL polos keduanya melempar error saat render ("Cannot read properties of undefined (reading 'replace')"); gunakan `mat2x2`, `mat3x3`, atau `mat4x4` di sana.

`uint` dan `uvec*` butuh GLSL ES 3.0 (`#version 300 es` sebagai baris pertama).

## Array

Gunakan properti `size`; `array<vec4<f32>, 10>` di field type melempar error yang mengarahkan Anda ke `size`.

```ts
import { UniformGroup } from "pixi.js";

const uniforms = new UniformGroup({
  uColors: { value: new Float32Array(40), type: "vec4<f32>", size: 10 },
});
```

Tipe mana yang dapat dimuat grup `{ ubo: true }` dan cara ia harus cocok dengan blok shader: [custom-rendering](../custom-rendering.md#mode-ubo-uniform-buffer-object).
