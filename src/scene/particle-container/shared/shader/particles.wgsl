
struct ParticleUniforms {
  uTranslationMatrix:mat3x3<f32>,
  uColor:vec4<f32>,
  uRound:f32,
  uResolution:vec2<f32>,
  uProjectionMatrix:mat3x3<f32>,
};

fn roundPixels(position: vec2<f32>, projection: mat3x3<f32>, targetSize: vec2<f32>) -> vec2<f32>
{
  // Leave room for float error at half a device pixel with fractional resolution.
  let resolution = abs(vec2<f32>(projection[0][0], projection[1][1])) * targetSize * 0.5;
  let snapped = floor(position * resolution + 0.502) / resolution;

  return (projection * vec3<f32>(snapped, 1.0)).xy;
}

@group(0) @binding(0) var<uniform> uniforms: ParticleUniforms;

@group(1) @binding(0) var uTexture: texture_2d<f32>;
@group(1) @binding(1) var uSampler : sampler;

struct VSOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv : vec2<f32>,
    @location(1) color : vec4<f32>,
  };
@vertex
fn mainVertex(
  @location(0) aVertex: vec2<f32>,
  @location(1) aPosition: vec2<f32>,
  @location(2) aUV: vec2<f32>,
  @location(3) aColor: vec4<f32>,
  @location(4) aRotation: f32,
) -> VSOutput {
  
   let v = vec2(
       aVertex.x * cos(aRotation) - aVertex.y * sin(aRotation),
       aVertex.x * sin(aRotation) + aVertex.y * cos(aRotation)
   ) + aPosition;

   var position = vec4((uniforms.uTranslationMatrix * vec3(v, 1.0)).xy, 0.0, 1.0);

   if(uniforms.uRound == 1.0) {
       let worldPosition = vec2<f32>(
           (position.x - uniforms.uProjectionMatrix[2][0]) / uniforms.uProjectionMatrix[0][0],
           (position.y - uniforms.uProjectionMatrix[2][1]) / uniforms.uProjectionMatrix[1][1]
       );

       position = vec4<f32>(roundPixels(worldPosition, uniforms.uProjectionMatrix, uniforms.uResolution), position.zw);
   }

    let vColor = vec4(aColor.rgb * aColor.a, aColor.a) * uniforms.uColor;

  return VSOutput(
   position,
   aUV,
   vColor,
  );
}

@fragment
fn mainFragment(
  @location(0) uv: vec2<f32>,
  @location(1) color: vec4<f32>,
  @builtin(position) position: vec4<f32>,
) -> @location(0) vec4<f32> {

    var sample = textureSample(uTexture, uSampler, uv) * color;
   
    return sample;
}