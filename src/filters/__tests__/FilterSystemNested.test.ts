import '~/scene/graphics/init';
import '~/rendering/init';
import { AlphaFilter } from '../defaults/alpha/AlphaFilter';
import { describeLocalOnly, getWebGLRenderer, getWebGPURenderer } from '@test-utils';
import { RenderTexture, TexturePool } from '~/rendering';
import { Container, Graphics } from '~/scene';

import type { Renderer, RendererOptions } from '~/rendering';

type CreateRenderer = (options: Partial<RendererOptions>) => Promise<Renderer>;

const WIDTH = 200;
const HEIGHT = 100;
const SQUARE = 20;

/**
 * Renders a white square with a filter inside a container with a filter, and returns the alpha
 * near its left and right edges.
 * @param createRenderer - makes the renderer
 * @param targetResolution - the resolution of the texture rendered to
 * @param parentResolution - the resolution of the filter on the container
 * @param x - the horizontal position of the square
 * @param y - the vertical position of the square
 */
async function edgeAlphas(
    createRenderer: CreateRenderer,
    targetResolution: number,
    parentResolution: number,
    x: number,
    y: number,
): Promise<number[]>
{
    const renderer = await createRenderer({ width: WIDTH, height: HEIGHT });
    const target = RenderTexture.create({ width: WIDTH, height: HEIGHT, resolution: targetResolution });
    const parentFilter = new AlphaFilter({ alpha: 0.8, resolution: parentResolution });
    const childFilter = new AlphaFilter({ alpha: 0.25, resolution: 1 });
    const stage = new Container();

    try
    {
        const parent = new Container();
        const square = new Graphics().rect(x, y, SQUARE, SQUARE).fill(0xffffff);

        parent.filters = [parentFilter];
        square.filters = [childFilter];
        parent.addChild(square);
        stage.addChild(parent);
        renderer.render({ container: stage, target, clear: true });

        const { pixels, width } = renderer.extract.pixels(target);
        const row = (y + (SQUARE / 2)) * targetResolution;

        const alphaAt = (px: number) => pixels[(((row * width) + (px * targetResolution)) * 4) + 3];

        return [alphaAt(x + 4), alphaAt(x + SQUARE - 4)];
    }
    finally
    {
        stage.destroy({ children: true });
        parentFilter.destroy();
        childFilter.destroy();
        target.destroy(true);
        TexturePool.clear();
        renderer.destroy();
    }
}

/**
 * Renders a white square with a filter inside a cached container that is larger than the target and
 * scaled down to fit it, and returns the alpha in the middle of the square.
 * @param createRenderer - makes the renderer
 * @param targetResolution - the resolution of the texture rendered to
 */
async function cachedAlpha(createRenderer: CreateRenderer, targetResolution: number): Promise<number>
{
    const renderer = await createRenderer({ width: WIDTH, height: HEIGHT });
    const target = RenderTexture.create({ width: WIDTH, height: HEIGHT, resolution: targetResolution });
    const filter = new AlphaFilter({ alpha: 0.25, resolution: 1 });
    const stage = new Container();

    try
    {
        const cached = new Container({ scale: 0.5 });
        const square = new Graphics().rect(300, 20, SQUARE * 2, SQUARE * 2).fill(0xffffff);

        square.filters = [filter];
        cached.addChild(new Graphics().rect(0, 0, 10, 10).fill(0xffffff), square);
        cached.cacheAsTexture({ resolution: 1 });
        stage.addChild(cached);
        renderer.render({ container: stage, target, clear: true });

        const { pixels, width } = renderer.extract.pixels(target);

        return pixels[(((20 * width) + 160) * targetResolution * 4) + 3];
    }
    finally
    {
        stage.destroy({ children: true });
        filter.destroy();
        target.destroy(true);
        TexturePool.clear();
        renderer.destroy();
    }
}

function nestedSuite(createRenderer: CreateRenderer): void
{
    // target resolution, then parent filter resolution
    describe.each([[1, 1], [1, 2], [2, 1], [2, 4]])('a %dx target and a %dx parent filter', (target, parent) =>
    {
        // at half the size the viewport would end at 100, 50, which is through the second and the last square
        it.each([[20, 10], [90, 10], [150, 10], [20, 40]])('should filter all of a square at %d, %d', async (x, y) =>
        {
            const alphas = await edgeAlphas(createRenderer, target, parent, x, y);
            const errors = alphas.map((alpha) => Math.abs(alpha - (255 * 0.8 * 0.25)));

            expect(Math.max(...errors)).toBeLessThanOrEqual(2);
        });
    });

    it.each([1, 2])('should not clip a filter in a cached container to a %dx target', async (target) =>
    {
        const alpha = await cachedAlpha(createRenderer, target);

        expect(Math.abs(alpha - (255 * 0.25))).toBeLessThanOrEqual(2);
    });
}

describe('FilterSystem nested filters with WebGL', () =>
{
    nestedSuite((options) => getWebGLRenderer(options));
});

describeLocalOnly('FilterSystem nested filters with WebGPU', () =>
{
    nestedSuite((options) => getWebGPURenderer(options));
});
