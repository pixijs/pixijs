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
 * @param x - the position of the square
 */
async function edgeAlphas(
    createRenderer: CreateRenderer,
    targetResolution: number,
    parentResolution: number,
    x: number,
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
        const square = new Graphics().rect(x, 10, SQUARE, SQUARE).fill(0xffffff);

        parent.filters = [parentFilter];
        square.filters = [childFilter];
        parent.addChild(square);
        stage.addChild(parent);
        renderer.render({ container: stage, target, clear: true });

        const { pixels, width } = renderer.extract.pixels(target);
        const y = (10 + (SQUARE / 2)) * targetResolution;

        const alphaAt = (px: number) => pixels[(((y * width) + (px * targetResolution)) * 4) + 3];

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

function nestedSuite(createRenderer: CreateRenderer): void
{
    // target resolution, then parent filter resolution
    describe.each([[1, 1], [1, 2], [2, 1], [2, 4]])('a %dx target and a %dx parent filter', (target, parent) =>
    {
        // at half the resolution the viewport would end at 100, which is through the second square
        it.each([20, 90, 150])('should apply both filters to all of a square at %d', async (x) =>
        {
            const alphas = await edgeAlphas(createRenderer, target, parent, x);
            const errors = alphas.map((alpha) => Math.abs(alpha - (255 * 0.8 * 0.25)));

            expect(Math.max(...errors)).toBeLessThanOrEqual(2);
        });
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
