// `projectRoundedPixels` rounds a position to whole pixels before the projection. The position is measured in
// pixels from the edge of the target that the projection maps the smallest coordinate to, so half a pixel goes
// right and down whether or not the projection flips y. The two edges of a quad of whole width have the same
// fraction there and are rounded the same way. Rounding the projected position can't promise that: the way to
// -1..1 and back is not exact in 32-bit floats, and at half a pixel each edge's own error would pick its side.
//
// Half a pixel is not always exact in the position itself either (at a resolution of 1.25 or 2.625, say), so
// 0.502 is added rather than 0.5, to keep that error away from it.
//
// `roundPixels` takes a position that is already projected. It is kept for custom shaders that call it, and for
// projections that rotate or skew, where the axes of the position are not those of the pixels.

/** @internal */
export const roundPixelsBit = {
    name: 'round-pixels-bit',
    vertex: {
        header: /* wgsl */`
            fn roundPixels(position: vec2<f32>, targetSize: vec2<f32>) -> vec2<f32>
            {
                return (floor(((position * 0.5 + 0.5) * targetSize) + 0.502) / targetSize) * 2.0 - 1.0;
            }

            fn projectRoundedPixels(position: vec2<f32>, projection: mat3x3<f32>, targetSize: vec2<f32>) -> vec2<f32>
            {
                let scale = vec2<f32>(projection[0][0], projection[1][1]);
                let direction = sign(scale);
                let halfSize = targetSize * 0.5;
                let origin = (direction * projection[2].xy + 1.0) * halfSize;
                let pixel = floor(position * (abs(scale) * halfSize) + origin + 0.502);
                let rotated = projection[0][1] != 0.0 || projection[1][0] != 0.0 || scale.x == 0.0 || scale.y == 0.0;

                // not an early return: that broke stencil masks on WebGPU with D3D12
                return select(
                    direction * (pixel / halfSize - 1.0),
                    roundPixels((projection * vec3<f32>(position, 1.0)).xy, targetSize),
                    rotated
                );
            }
        `
    }
};

/** @internal */
export const roundPixelsBitGl = {
    name: 'round-pixels-bit',
    vertex: {
        header: /* glsl */`
            vec2 roundPixels(vec2 position, vec2 targetSize)
            {
                return (floor(((position * 0.5 + 0.5) * targetSize) + 0.502) / targetSize) * 2.0 - 1.0;
            }

            vec2 projectRoundedPixels(vec2 position, mat3 projection, vec2 targetSize)
            {
                vec2 scale = vec2(projection[0][0], projection[1][1]);
                vec2 direction = sign(scale);
                vec2 halfSize = targetSize * 0.5;
                vec2 origin = (direction * projection[2].xy + 1.0) * halfSize;
                vec2 pixel = floor(position * (abs(scale) * halfSize) + origin + 0.502);
                bool rotated = projection[0][1] != 0.0 || projection[1][0] != 0.0 || scale.x == 0.0 || scale.y == 0.0;

                return rotated
                    ? roundPixels((projection * vec3(position, 1.0)).xy, targetSize)
                    : direction * (pixel / halfSize - 1.0);
            }
        `
    }
};

