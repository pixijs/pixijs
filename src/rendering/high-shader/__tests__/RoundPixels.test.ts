import '~/rendering/init';
import { describeLocalOnly, getWebGLRenderer, getWebGPURenderer } from '@test-utils';
import { RenderTexture, Texture } from '~/rendering';
import { Container, Sprite } from '~/scene';

import type { Renderer } from '~/rendering';

function roundPixelsSuite(createRenderer: () => Promise<Renderer>): void
{
    it.each([1, 2.625])('should preserve sprite width at half a device pixel (resolution %s)', async (resolution) =>
    {
        const renderer = await createRenderer();
        const target = RenderTexture.create({ width: 800, height: 32, resolution });
        const stage = new Container();
        const size = 9 / resolution;
        const positions = Array.from({ length: 60 }, (_, i) => 10 + (i * 13));

        // Both renderer suites share the default batch shader.
        renderer.limits.maxBatchableTextures = 16;

        try
        {
            for (const x of positions)
            {
                stage.addChild(new Sprite({
                    texture: Texture.WHITE,
                    x: (x + 0.5) / resolution,
                    y: 10 / resolution,
                    width: size,
                    height: size,
                    roundPixels: true,
                }));
            }

            renderer.render({ container: stage, target, clear: true });

            const { pixels, width } = renderer.extract.pixels(target);
            const spans = positions.map((x) =>
            {
                const start = (14 * width) + x;

                return Array.from({ length: 11 }, (_, i) => pixels[((start + i) * 4) + 3]);
            });
            const expected = [0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0];

            expect(spans).toEqual(positions.map(() => expected));
        }
        finally
        {
            stage.destroy({ children: true });
            target.destroy(true);
            renderer.destroy();
        }
    });
}

describe('roundPixels in WebGL', () =>
{
    roundPixelsSuite(() => getWebGLRenderer({ antialias: false }));
});

describeLocalOnly('roundPixels in WebGPU', () =>
{
    roundPixelsSuite(() => getWebGPURenderer({ antialias: false }));
});
