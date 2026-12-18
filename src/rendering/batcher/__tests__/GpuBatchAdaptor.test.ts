import { BindGroup } from '../../renderers/gpu/shader/BindGroup';
import { describeLocalOnly, getTexture, getWebGPURenderer, wait } from '@test-utils';
import { Container, Sprite } from '~/scene';

import type { WebGPURenderer } from '../../renderers/gpu/WebGPURenderer';
import type { BLEND_MODES } from '../../renderers/shared/state/const';
import type { Texture } from '../../renderers/shared/texture/Texture';

let renderer: WebGPURenderer;

afterEach(() =>
{
    jest.restoreAllMocks();
    renderer?.destroy();
    renderer = null;
});

// a sprite per entry, so each change of blend mode breaks the batch
function sprites(...draws: [Texture, BLEND_MODES][]): Container
{
    const stage = new Container();

    for (const [texture, blendMode] of draws) stage.addChild(new Sprite({ texture, blendMode }));

    return stage;
}

describeLocalOnly('GpuBatchAdaptor', () =>
{
    it('should not rebind the textures of a batch that broke only on blend mode', async () =>
    {
        renderer = await getWebGPURenderer();

        const texture = getTexture();
        const stage = sprites([texture, 'normal'], [texture, 'add'], [texture, 'multiply'], [getTexture(), 'normal']);
        const setBindGroup = jest.spyOn(GPURenderPassEncoder.prototype, 'setBindGroup');
        const drawIndexed = jest.spyOn(GPURenderPassEncoder.prototype, 'drawIndexed');

        renderer.render(stage);

        expect(drawIndexed).toHaveBeenCalledTimes(4);
        // group 1 holds a batch's textures
        expect(setBindGroup.mock.calls.filter(([index]) => index === 1)).toHaveLength(2);
    });

    it('should stamp a batch\'s textures for the GC once a render however often their group is bound', async () =>
    {
        renderer = await getWebGPURenderer();

        const a = getTexture();
        const b = getTexture();
        // alternating groups miss the encoder's cache on every batch
        const stage = sprites([a, 'normal'], [b, 'add'], [a, 'normal'], [b, 'add']);
        // every group _touch ran on, one entry a call
        const stamped = jest.spyOn(BindGroup.prototype, '_touch').mock.instances as unknown as BindGroup[];
        const stampsOfA = () => stamped.filter((group) => group.resources[0] === a.source).length;

        renderer.render(stage);

        expect(stampsOfA()).toBe(1);
        expect(a.source._gcLastUsed).toBe(renderer.gc.now);

        // gc.now is performance.now() at the start of a render, so let it move
        await wait(5);
        renderer.render(stage);

        expect(stampsOfA()).toBe(2);
        expect(a.source._gcLastUsed).toBe(renderer.gc.now);
    });
});
