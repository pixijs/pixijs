import { CompressedSource, CubeTexture, Geometry, Shader } from '~/rendering';
import { Mesh } from '~/scene';

import type { TestScene } from '../../types';
import type { Container } from '~/scene';

const faceSize = 16;

// rg11b10ufloat has no sign bit and a bias of 15; exact for the powers of two used here
function packRg11b10(r: number, g: number, b: number): number
{
    const ufloat = (value: number, mantissaBits: number): number =>
        (value ? (Math.log2(value) + 15) << mantissaBits : 0);

    return (ufloat(r, 6) | (ufloat(g, 6) << 11) | (ufloat(b, 5) << 22)) >>> 0;
}

// a face like the ones @pixi/3d's equirectToCube builds: one rg11b10ufloat CompressedSource with its mips and light
// above 1; the smaller levels hold half the top level's light so the snapshot shows which level was sampled
function makeFace([r, g, b]: number[]): CompressedSource
{
    const levels: Uint32Array[] = [];

    for (let size = faceSize; size >= 1; size >>= 1)
    {
        const scale = size === faceSize ? 4 : 2;

        levels.push(new Uint32Array(size * size).fill(packRg11b10(r * scale, g * scale, b * scale)));
    }

    return new CompressedSource({ resource: levels, format: 'rg11b10ufloat', width: faceSize, height: faceSize });
}

const source = /* wgsl */`
    @group(0) @binding(0) var uCube : texture_cube<f32>;
    @group(0) @binding(1) var uSampler : sampler;

    struct VSOutput {
        @builtin(position) position: vec4<f32>,
        @location(0) uv: vec2<f32>,
    };

    @vertex
    fn vsMain(@location(0) aPosition: vec2<f32>, @location(1) aUV: vec2<f32>) -> VSOutput {
        var out: VSOutput;
        out.position = vec4<f32>(aPosition, 0.0, 1.0);
        out.uv = aUV;
        return out;
    }

    // a 3x2 grid, one cell per face in +X, -X, +Y, -Y, +Z, -Z order; each cell shows the top mip on its
    // left and the last mip on its right, scaled from 0..4 down to 0..1
    @fragment
    fn fsMain(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
        var directions = array<vec3<f32>, 6>(
            vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0),
            vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0),
            vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, -1.0),
        );
        let grid = uv * vec2<f32>(3.0, 2.0);
        let column = min(u32(grid.x), 2u);
        let row = select(1u, 0u, uv.y >= 0.5);
        let level = select(0.0, ${Math.log2(faceSize).toFixed(1)}, fract(grid.x) >= 0.5);
        let light = textureSampleLevel(uCube, uSampler, directions[(row * 3u) + column], level).rgb;

        return vec4<f32>(light * 0.25, 1.0);
    }
`;

export const scene: TestScene = {
    it: 'should sample an rg11b10ufloat cube of compressed sources with mips',
    renderers: ['webgpu'],
    create: async (scene: Container) =>
    {
        const [right, left, top, bottom, front, back] = [
            [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 1],
        ].map(makeFace);

        const cube = CubeTexture.from({
            faces: { right, left, top, bottom, front, back },
            mipLevelCount: right.mipLevelCount,
        });

        scene.addChild(new Mesh({
            geometry: new Geometry({
                attributes: {
                    aPosition: [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1],
                    aUV: [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1],
                },
            }),
            shader: Shader.from({
                gpu: {
                    vertex: { source, entryPoint: 'vsMain' },
                    fragment: { source, entryPoint: 'fsMain' },
                },
                resources: {
                    uCube: cube.source,
                    uSampler: cube.source.style,
                },
            }),
        }));
    },
};
