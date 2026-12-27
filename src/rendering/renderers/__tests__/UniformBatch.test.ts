import { GpuUniformBatchPipe } from '../gpu/GpuUniformBatchPipe';
import { SchedulerSystem } from '../shared/SchedulerSystem';
import { SystemRunner } from '../shared/system/SystemRunner';
import { RenderableGCSystem } from '../shared/texture/RenderableGCSystem';
import { getWebGPURenderer, itLocalOnly } from '@test-utils';
import { Container, Graphics } from '~/scene';

import type { WebGPURenderer } from '../gpu/WebGPURenderer';
import type { Buffer } from '../shared/buffer/Buffer';

describe('UniformBatch', () =>
{
    it('should get a bind group correctly', () =>
    {
        const scheduler = new SchedulerSystem();

        const uniformBatchPipe = new GpuUniformBatchPipe({
            scheduler,
            renderableGC: new RenderableGCSystem({} as WebGPURenderer),
            runners: {
                destroy: new SystemRunner('destroy'),
            },
        } as WebGPURenderer);

        const bufferResource = uniformBatchPipe.getArrayBufferResource(new Float32Array(32));

        expect(bufferResource.buffer).toBe(uniformBatchPipe['_buffers'][0]);
        expect(bufferResource.offset).toBe(0);

        const bufferResource2 = uniformBatchPipe.getArrayBufferResource(new Float32Array(32));

        expect(bufferResource2.buffer).toBe(uniformBatchPipe['_buffers'][1]);
        expect(bufferResource2.offset).toBe(0);

        const bufferResource3 = uniformBatchPipe.getArrayBufferResource(new Float32Array(32));

        expect(bufferResource3.buffer).toBe(uniformBatchPipe['_buffers'][0]);
        expect(bufferResource3.offset).toBe(256);

        scheduler.destroy();
    });

    it('should continue in new buffers when a batch is full', () =>
    {
        const writeBuffer = jest.fn();
        const uniformBatchPipe = new GpuUniformBatchPipe({
            buffer: { updateBuffer: jest.fn(), getGPUBuffer: (buffer: Buffer) => buffer },
            gpu: { device: { queue: { writeBuffer } } },
        } as unknown as WebGPURenderer);

        const { maxGroups } = uniformBatchPipe['_batches'][0];
        const addGroup = (value: number) => uniformBatchPipe.getArrayBufferResource(new Float32Array(32).fill(value));

        const first = addGroup(1);

        for (let i = 1; i < maxGroups; i++) addGroup(2);

        const next = addGroup(3);
        const afterNext = addGroup(4);

        expect(next.buffer).not.toBe(first.buffer);
        expect(next.offset).toBe(0);
        expect(next.buffer.data[0]).toBe(3);
        expect(afterNext.buffer).not.toBe(next.buffer);
        expect(afterNext.offset).toBe(0);
        expect(afterNext.buffer.data[32]).toBe(4);
        expect(first.buffer.data[0]).toBe(1);

        uniformBatchPipe.renderEnd();

        expect(writeBuffer).toHaveBeenCalledTimes(2);

        // the next frame starts from the first batch again, and reuses the second one
        expect(addGroup(5)).toBe(first);

        for (let i = 1; i < maxGroups; i++) addGroup(6);

        expect(addGroup(7)).toBe(next);

        uniformBatchPipe.destroy();
    });

    itLocalOnly('should render more objects than fit in one batch', async () =>
    {
        const renderer = await getWebGPURenderer();
        const container = new Container();
        const count = 5000;

        try
        {
            for (let i = 0; i < count; i++)
            {
                const graphics = new Graphics().rect(0, 0, 1, 1).fill(i + 1);

                graphics.context.batchMode = 'no-batch';
                graphics.position.set(i % 100, Math.floor(i / 100));
                container.addChild(graphics);
            }

            const { pixels } = renderer.extract.pixels(container);
            const colors = Array.from({ length: count }, (_, i) =>
                (pixels[i * 4] << 16) | (pixels[(i * 4) + 1] << 8) | pixels[(i * 4) + 2]);

            expect(colors).toEqual(Array.from({ length: count }, (_, i) => i + 1));
        }
        finally
        {
            container.destroy({ children: true });
            renderer.destroy();
        }
    });

    itLocalOnly('should submit one command buffer per render', async () =>
    {
        const renderer = await getWebGPURenderer();
        const container = new Container();
        const spy = jest.spyOn(renderer.gpu.device.queue, 'submit');

        try
        {
            // the global uniforms take slot 0 and each no-batch graphics takes the next, so the first graphics
            // is in slot 1 and every render has to write the shifted buffer
            for (let i = 0; i < 2; i++)
            {
                const graphics = new Graphics().rect(i * 20, 0, 10, 10).fill('red');

                graphics.context.batchMode = 'no-batch';
                container.addChild(graphics);
            }

            // count the second render only, so setup that runs once on the first render can't change the count
            renderer.render(container);
            spy.mockClear();

            renderer.render(container);

            expect(spy).toHaveBeenCalledTimes(1);
        }
        finally
        {
            spy.mockRestore();
            container.destroy({ children: true });
            renderer.destroy();
        }
    });
});
