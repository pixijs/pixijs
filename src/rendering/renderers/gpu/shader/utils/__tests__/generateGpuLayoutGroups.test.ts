import { ShaderStage } from '../../../../shared/shader/const';
import { extractStructAndGroups } from '../extractStructAndGroups';
import { generateGpuLayoutGroups } from '../generateGpuLayoutGroups';

describe('generateGpuLayoutGroups', () =>
{
    it('should derive the texture sample type from the WGSL texel type', () =>
    {
        const [group] = generateGpuLayoutGroups(extractStructAndGroups(`
            @group(0) @binding(0) var uFloat: texture_2d<f32>;
            @group(0) @binding(1) var uUint: texture_2d<u32>;
            @group(0) @binding(2) var uSint: texture_2d<i32>;
            @group(0) @binding(3) var uUintArray: texture_2d_array<u32>;
            @group(0) @binding(4) var uSintCube: texture_cube<i32>;
        `));

        expect(group.map((entry) => entry.texture.sampleType)).toEqual([
            'float',
            'uint',
            'sint',
            'uint',
            'sint',
        ]);
    });

    it('should give a texture_3d binding a 3d view dimension', () =>
    {
        const [group] = generateGpuLayoutGroups(extractStructAndGroups(`
            @group(0) @binding(0) var uVolume: texture_3d<f32>;
            @group(0) @binding(1) var uVolumeIds: texture_3d<u32>;
        `));

        expect(group.map((entry) => entry.texture)).toEqual([
            { sampleType: 'float', viewDimension: '3d', multisampled: false },
            { sampleType: 'uint', viewDimension: '3d', multisampled: false },
        ]);
    });

    it('should give read_write storage buffers the storage type and only fragment visibility', () =>
    {
        const layout = generateGpuLayoutGroups(extractStructAndGroups(`
            struct DataBuffer {
                data: array<vec4<f32>>,
            }

            @group(0) @binding(0) var<storage> uDefault: array<vec4<f32>>;
            @group(0) @binding(1) var<storage, read_write> uCounts: array<atomic<u32>>;
            @group(2) @binding(0) var<storage, read> uData: DataBuffer;
            @group(2) @binding(3) var<storage,read_write> uOutput: DataBuffer;
        `));

        const readOnly = {
            visibility: ShaderStage.VERTEX | ShaderStage.FRAGMENT,
            buffer: { type: 'read-only-storage' },
        };
        const readWrite = {
            visibility: ShaderStage.FRAGMENT,
            buffer: { type: 'storage' },
        };

        expect(layout).toEqual([
            [{ binding: 0, ...readOnly }, { binding: 1, ...readWrite }],
            [],
            [{ binding: 0, ...readOnly }, { binding: 3, ...readWrite }],
        ]);
    });
});
