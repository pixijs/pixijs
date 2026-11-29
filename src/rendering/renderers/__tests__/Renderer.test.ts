import { WebGLRenderer } from '../gl/WebGLRenderer';
import {
    cleanupAfterEach,
    describeLocalOnly,
    getWebGLRenderer,
    getWebGPURenderer,
    readPixel,
    trackForCleanup,
    withEnumerableArrayPrototypeProperty,
} from '@test-utils';
import { GlContextSystem } from '~/rendering';
import { Container } from '~/scene';

import type { Renderer, RendererOptions } from '~/rendering';

describe('Renderer', () =>
{
    it('should emit resize event', async () =>
    {
        const renderer = new WebGLRenderer();

        await renderer.init({ width: 1, height: 1 });
        const spy = jest.fn();

        renderer.on('resize', spy);
        renderer.resize(2, 4, 3);

        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith(2, 4, 3);

        renderer.destroy();
    });

    it('should remove all event listeners when destroyed', async () =>
    {
        const renderer = new WebGLRenderer();

        renderer.on('resize', jest.fn());
        renderer.on('resize', jest.fn());
        expect(renderer.listenerCount('resize')).toBe(2);

        renderer.destroy();
        expect(renderer.listenerCount('resize')).toBe(0);
    });

    it('should destroy a WebGL context system whose context was never created', () =>
    {
        const context = new GlContextSystem(new WebGLRenderer());

        expect(() => context.destroy()).not.toThrow();
    });

    it('should init when Array.prototype has an enumerable property', async () =>
    {
        const renderer = new WebGLRenderer();

        await withEnumerableArrayPrototypeProperty(() => renderer.init({ width: 1, height: 1 }));

        expect(renderer.width).toBe(1);

        renderer.destroy();
    });
});

type CreateRenderer = (options: Partial<RendererOptions>) => Promise<Renderer>;

const createRedRenderer = async (createRenderer: CreateRenderer): Promise<Renderer> =>
    trackForCleanup(await createRenderer({ width: 16, height: 16, background: 0xff0000 }));

const mainPixel = (renderer: Renderer): number[] => readPixel(renderer.canvas as HTMLCanvasElement, 8, 8);

function describeClearColorZero(createRenderer: CreateRenderer): void
{
    it.each([
        ['clear()', (renderer: Renderer): void =>
        {
            renderer.render({ container: new Container() });
            renderer.clear({ clearColor: 0 });
        }],
        ['render()', (renderer: Renderer): void => renderer.render({ container: new Container(), clearColor: 0 })],
    ])('should clear the main canvas to black when %s is given a clearColor of 0', async (_name, clear) =>
    {
        const renderer = await createRedRenderer(createRenderer);

        clear(renderer);

        expect(mainPixel(renderer)).toEqual([0, 0, 0, 255]);
    });
}

describe('Renderer clear on WebGL', () =>
{
    cleanupAfterEach();

    describeClearColorZero(getWebGLRenderer);

    it('should clear the main canvas to the background when cleared before any render', async () =>
    {
        const renderer = await createRedRenderer(getWebGLRenderer);

        renderer.clear();

        expect(mainPixel(renderer)).toEqual([255, 0, 0, 255]);
    });
});

describeLocalOnly('Renderer clear on WebGPU', () =>
{
    cleanupAfterEach();

    describeClearColorZero(getWebGPURenderer);
});
