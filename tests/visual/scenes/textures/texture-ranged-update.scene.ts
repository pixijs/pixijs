import { BufferImageSource, Geometry, Shader } from '~/rendering';
import { Mesh } from '~/scene';

import type { TestScene } from '../../types';
import type { Renderer, TextureShapeOptions, TextureSourceOptions } from '~/rendering';
import type { Container } from '~/scene';

// one colour per layer: red, green, blue, yellow
const layerColors = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 0],
];

/**
 * Uploads a white 4x2 texture with 4 layers, rewrites the whole buffer with one colour per layer, then
 * uploads only texels 3 to 29: a partial row, a row, two whole layers, a row and a partial row.
 * @param renderer - the renderer under test
 * @param shape - `arrayLayerCount` for a 2D array or `depth` for a 3D texture
 */
function createSource(renderer: Renderer, shape: TextureShapeOptions & TextureSourceOptions): BufferImageSource
{
    const data = new Uint8Array(4 * 2 * 4 * 4).fill(255);
    const source = new BufferImageSource({ resource: data, width: 4, height: 2, ...shape, format: 'rgba8unorm' });

    renderer.texture.initSource(source);

    for (let i = 0; i < 32; i++)
    {
        // a checkerboard, so data read from the wrong offset shows up as a wrong colour or a broken pattern. The
        // snapshot comparison can't tell blue from 0.4 blue, so the dark texels use 0.3
        const shade = (i + Math.floor(i / 4)) % 2 ? 0.3 : 1;

        data.set(layerColors[Math.floor(i / 8)].map((channel) => channel * shade), i * 4);
    }

    source.update(3, 30);

    return source;
}

export const scene: TestScene = {
    it: 'should upload only the updated texels of a 2D array and a 3D texture',
    renderers: ['webgpu', 'webgl2'],
    create: async (scene: Container, renderer: Renderer) =>
    {
        // each texel covers 8x32 pixels and each layer is a 32 pixel column: the 2D array on top, the 3D texture
        // below. The first three and last two texels of each stay white
        const wgsl = /* wgsl */`
            @group(0) @binding(0) var uArray: texture_2d_array<f32>;
            @group(0) @binding(1) var uVolume: texture_3d<f32>;

            @vertex
            fn vsMain(@location(0) aPosition: vec2<f32>) -> @builtin(position) vec4<f32> {
                return vec4<f32>(aPosition, 0.0, 1.0);
            }

            @fragment
            fn fsMain(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
                let pixel = vec2<i32>(position.xy);
                let texel = vec3<i32>((pixel.x / 8) % 4, (pixel.y / 32) % 2, pixel.x / 32);

                if (pixel.y < 64) {
                    return textureLoad(uArray, texel.xy, texel.z, 0);
                }

                return textureLoad(uVolume, texel, 0);
            }
        `;

        scene.addChild(new Mesh({
            geometry: new Geometry({
                attributes: {
                    aPosition: [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1],
                },
            }),
            shader: Shader.from({
                gl: {
                    vertex: `#version 300 es
                        in vec2 aPosition;
                        void main() {
                            gl_Position = vec4(aPosition, 0.0, 1.0);
                        }
                    `,
                    fragment: `#version 300 es
                        uniform sampler2DArray uArray;
                        uniform sampler3D uVolume;
                        out vec4 fragColor;
                        void main() {
                            ivec2 pixel = ivec2(gl_FragCoord.xy);
                            ivec3 texel = ivec3((pixel.x / 8) % 4, (pixel.y / 32) % 2, pixel.x / 32);

                            fragColor = pixel.y < 64 ? texelFetch(uArray, texel, 0) : texelFetch(uVolume, texel, 0);
                        }
                    `,
                },
                gpu: {
                    vertex: { source: wgsl, entryPoint: 'vsMain' },
                    fragment: { source: wgsl, entryPoint: 'fsMain' },
                },
                resources: {
                    uArray: createSource(renderer, { arrayLayerCount: 4 }),
                    uVolume: createSource(renderer, { depth: 4 }),
                },
            }),
        }));
    },
};
