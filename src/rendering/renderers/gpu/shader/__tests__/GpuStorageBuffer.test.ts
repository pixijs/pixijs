import { Buffer } from '../../../shared/buffer/Buffer';
import { BufferUsage } from '../../../shared/buffer/const';
import { Geometry } from '../../../shared/geometry/Geometry';
import { Shader } from '../../../shared/shader/Shader';
import { RenderTexture } from '../../../shared/texture/RenderTexture';
import { describeLocalOnly, getWebGPURenderer } from '@test-utils';
import { Mesh } from '~/scene';

const source = /* wgsl */`
    struct Colors {
        data: array<vec4<f32>>,
    }

    @group(0) @binding(0) var<storage, read> uColors: Colors;
    @group(0) @binding(1) var<storage, read_write> uDrawnPixels: atomic<u32>;

    @vertex
    fn mainVert(@location(0) aPosition: vec2<f32>) -> @builtin(position) vec4<f32>
    {
        return vec4<f32>(aPosition, 0.0, 1.0);
    }

    @fragment
    fn mainFrag() -> @location(0) vec4<f32>
    {
        atomicAdd(&uDrawnPixels, 1u);

        return uColors.data[1];
    }
`;

describeLocalOnly('Storage buffers on WebGPU', () =>
{
    it('should let a fragment shader read and write storage buffers without a gpuLayout', async () =>
    {
        const renderer = await getWebGPURenderer();
        const { device } = renderer.gpu;
        const drawnPixels = new Buffer({
            data: new Uint32Array(1),
            usage: BufferUsage.STORAGE | BufferUsage.COPY_SRC | BufferUsage.COPY_DST,
        });
        const shader = Shader.from({
            gpu: {
                vertex: { source, entryPoint: 'mainVert' },
                fragment: { source, entryPoint: 'mainFrag' },
            },
            resources: {
                uColors: new Buffer({
                    data: new Float32Array([1, 0, 0, 1, 0, 1, 0, 1]),
                    usage: BufferUsage.STORAGE | BufferUsage.COPY_DST,
                }),
                uDrawnPixels: drawnPixels,
            },
        });
        // one triangle that covers all 16 pixels of the target
        const geometry = new Geometry({ attributes: { aPosition: [-1, -1, 3, -1, -1, 3] } });
        const target = RenderTexture.create({ width: 4, height: 4 });

        device.pushErrorScope('validation');
        renderer.render({ container: new Mesh({ geometry, shader }), target, clear: true });

        expect(await device.popErrorScope()).toBeNull();
        expect(Array.from(renderer.extract.pixels(target).pixels.slice(0, 4))).toEqual([0, 255, 0, 255]);

        const readBuffer = device.createBuffer({ size: 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        const encoder = device.createCommandEncoder();

        encoder.copyBufferToBuffer(renderer.buffer.getGPUBuffer(drawnPixels), 0, readBuffer, 0, 4);
        device.queue.submit([encoder.finish()]);

        await readBuffer.mapAsync(GPUMapMode.READ);

        expect(Array.from(new Uint32Array(readBuffer.getMappedRange()))).toEqual([16]);

        readBuffer.destroy();
        renderer.destroy();
    });
});
