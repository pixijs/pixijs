# Kerangka filter WGSL

Filter butuh program `gpu` untuk berjalan di WebGPU ([filters](../filters.md#webgpu-juga-butuh-program-wgsl)). Tidak ada vertex shader WGSL default, jadi satu sumber WGSL menyediakan kedua entry point. Ini men-desaturasi menurut `uStrength` (0 = tidak berubah, 1 = abu-abu):

```ts
import { Filter, defaultFilterVert } from "pixi.js";

declare const glFragment: string; // versi GLSL efek yang sama

const source = /* wgsl */ `
struct GlobalFilterUniforms {
  uInputSize: vec4<f32>,
  uInputPixel: vec4<f32>,
  uInputClamp: vec4<f32>,
  uOutputFrame: vec4<f32>,
  uGlobalFrame: vec4<f32>,
  uOutputTexture: vec4<f32>,
};
struct GreyUniforms { uStrength: f32 };

@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> greyUniforms: GreyUniforms;

struct VSOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn mainVertex(@location(0) aPosition: vec2<f32>) -> VSOutput {
  var position = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;
  position.x = position.x * (2.0 / gfu.uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z;
  return VSOutput(vec4(position, 0.0, 1.0), aPosition * (gfu.uOutputFrame.zw * gfu.uInputSize.zw));
}

@fragment
fn mainFragment(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let c = textureSample(uTexture, uSampler, uv);
  let luma = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  return vec4(mix(c.rgb, vec3(luma), greyUniforms.uStrength), c.a);
}`;

const grey = Filter.from({
  gl: { vertex: defaultFilterVert, fragment: glFragment },
  gpu: {
    vertex: { source, entryPoint: "mainVertex" },
    fragment: { source, entryPoint: "mainFragment" },
  },
  resources: { greyUniforms: { uStrength: { value: 1, type: "f32" } } },
});

grey.resources.greyUniforms.uniforms.uStrength = 0.5;
```

Aturan:

- Jaga `@group(0)` persis seperti ditunjukkan: sistem filter mengikat global, tekstur input, dan sampler-nya di sana. Struct harus mendaftar keenam field dalam urutan ini.
- Grup uniform Anda mulai di `@group(1)`. Setiap key resource harus sama dengan nama variabel WGSL (`greyUniforms`); key yang tidak cocok binding mana pun tidak pernah diikat.
- `uv` punya rentang yang sama dengan `vTextureCoord` GLSL: ia bukan 0..1 melintasi objek. Normalisasi dengan `uv * gfu.uInputSize.xy / gfu.uOutputFrame.zw`.
- Filter `blendRequired` membaca konten di belakangnya dari `@group(0) @binding(3) var uBackTexture: texture_2d<f32>;`.
- Tekstur tambahan adalah resource yang di-key menurut nama variabelnya, dengan sampler-nya di bawah key lain: `resources: { uMap: texture.source, uMapSampler: texture.source.style }`, dideklarasikan setelah uniform Anda dalam grup yang sama: `@group(1) @binding(1) var uMap: texture_2d<f32>; @group(1) @binding(2) var uMapSampler: sampler;`.
