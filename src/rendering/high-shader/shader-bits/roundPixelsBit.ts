/** @internal */
export const roundPixelsBit = {
    name: 'round-pixels-bit',
    vertex: {
        header: /* wgsl */`
            fn roundPixels(position: vec2<f32>, projection: mat3x3<f32>, targetSize: vec2<f32>) -> vec2<f32>
            {
                // Leave room for float error at half a device pixel with fractional resolution.
                let resolution = abs(vec2<f32>(projection[0][0], projection[1][1])) * targetSize * 0.5;
                let snapped = floor(position * resolution + 0.502) / resolution;

                return (projection * vec3<f32>(snapped, 1.0)).xy;
            }
        `
    }
};

/** @internal */
export const roundPixelsBitGl = {
    name: 'round-pixels-bit',
    vertex: {
        header: /* glsl */`
            vec2 roundPixels(vec2 position, mat3 projection, vec2 targetSize)
            {
                // Leave room for float error at half a device pixel with fractional resolution.
                vec2 resolution = abs(vec2(projection[0][0], projection[1][1])) * targetSize * 0.5;
                vec2 snapped = floor(position * resolution + 0.502) / resolution;

                return (projection * vec3(snapped, 1.0)).xy;
            }
        `
    }
};

