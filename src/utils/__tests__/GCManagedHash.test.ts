import { GCManagedHash } from '../data/GCManagedHash';
import { TextureSource } from '~/rendering';

import type { Renderer } from '~/rendering';

function createMockRenderer(uid: number): Renderer
{
    return {
        uid,
        gc: { now: 0, addResourceHash: jest.fn() },
    } as unknown as Renderer;
}

describe('GCManagedHash', () =>
{
    it.each(['gpu-data', 'missing-gpu-data', 'missing-item'])(
        'should remove only its own unload listener on remove() with %s',
        (scenario) =>
        {
            const departingRenderer = createMockRenderer(1001);
            const survivingRenderer = createMockRenderer(1002);
            const source = new TextureSource({ width: 1, height: 1 });
            const departingGpuData = { destroy: jest.fn() };
            const survivingGpuData = { destroy: jest.fn() };

            source._gpuData[departingRenderer.uid] = departingGpuData as any;
            source._gpuData[survivingRenderer.uid] = survivingGpuData as any;

            const departing = new GCManagedHash<TextureSource>({
                renderer: departingRenderer, type: 'resource', name: 'departing',
            });
            const surviving = new GCManagedHash<TextureSource>({
                renderer: survivingRenderer, type: 'resource', name: 'surviving',
            });
            const baseline = source.listenerCount('unload');

            departing.add(source);
            surviving.add(source);
            expect(source.listenerCount('unload')).toBe(baseline + 2);

            if (scenario === 'missing-gpu-data') delete source._gpuData[departingRenderer.uid];
            if (scenario === 'missing-item') departing.items[source.uid] = null;

            departing.remove(source);

            expect(source.listenerCount('unload')).toBe(baseline + 1);
            expect(departingGpuData.destroy).toHaveBeenCalledTimes(scenario === 'gpu-data' ? 1 : 0);
            expect(survivingGpuData.destroy).not.toHaveBeenCalled();
            expect(surviving.items[source.uid]).toBe(source);

            departing.destroy();
            surviving.destroy();

            expect(source.listenerCount('unload')).toBe(baseline);
            expect(survivingGpuData.destroy).toHaveBeenCalledTimes(1);

            source.destroy();
        }
    );
});
