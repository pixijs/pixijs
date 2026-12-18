import { Container } from '../Container';
import '../../text/init';
import {
    cleanupAfterEach,
    createCanvas,
    describeLocalOnly,
    getWebGLRenderer,
    getWebGPURenderer,
    trackForCleanup,
} from '@test-utils';
import { RenderTexture, Texture } from '~/rendering';
import { Sprite, Text } from '~/scene';

import type { Renderer, RendererOptions } from '~/rendering';

cleanupAfterEach();

function describeCachedContainerMove(createRenderer: () => Promise<Renderer>): void
{
    it('should draw a cached container at its new position after it moves', async () =>
    {
        const renderer = await createRenderer();
        const target = RenderTexture.create({ width: 32, height: 32 });
        const stage = new Container();

        // fillers so the cached container's vertices don't start at the beginning of the attribute buffer
        for (let i = 0; i < 5; i++)
        {
            stage.addChild(new Sprite({ texture: Texture.WHITE, width: 1, height: 1 }));
        }

        const cached = new Container({ x: 4, y: 4 });

        cached.addChild(new Sprite({ texture: Texture.WHITE, width: 8, height: 8, tint: 0xff0000 }));
        cached.cacheAsTexture(true);
        stage.addChild(cached);

        const render = () =>
        {
            renderer.render({ container: stage, target, clear: true });

            const { pixels, width } = renderer.extract.pixels(target);

            return (x: number, y: number) =>
            {
                const offset = ((y * width) + x) * 4;

                return Array.from(pixels.subarray(offset, offset + 4));
            };
        };

        expect(render()(8, 8)).toEqual([255, 0, 0, 255]);

        cached.position.set(20, 20);

        const pixelAt = render();

        expect(pixelAt(24, 24)).toEqual([255, 0, 0, 255]);
        expect(pixelAt(8, 8)).toEqual([0, 0, 0, 0]);

        stage.destroy({ children: true });
        target.destroy(true);
        renderer.destroy();
    });
}

function describeCacheResolution(createRenderer: (options?: Partial<RendererOptions>) => Promise<Renderer>): void
{
    function cachedText(): Container
    {
        const container = new Container();

        container.addChild(new Text({ text: 'hello world' }));
        container.cacheAsTexture(true);

        return container;
    }

    it('should cache at the resolution of the added view it renders to', async () =>
    {
        const renderer = await createRenderer({ resolution: 1 });
        const canvas = createCanvas();
        const view = renderer.addView({ canvas, resolution: 3 });
        const container = cachedText();

        renderer.render({ container, target: canvas });

        expect(view.resolution).toEqual(3);
        expect(container.renderGroup.texture.source.resolution).toEqual(3);
    });

    it('should cache a main view group at the renderer resolution and antialias', async () =>
    {
        const renderer = await createRenderer({ resolution: 2, antialias: false });
        const container = cachedText();

        renderer.render(container);

        expect(container.renderGroup.texture.source.resolution).toEqual(2);
        expect(container.renderGroup.texture.source.antialias).toEqual(false);
        expect(renderer.view.activeView).toBe(renderer.views[0]);
    });

    it('should cache at the renderer resolution when rendering to a texture', async () =>
    {
        const renderer = await createRenderer({ resolution: 1 });
        const container = cachedText();

        renderer.render({ container, target: RenderTexture.create({ width: 64, height: 64, resolution: 2 }) });

        expect(container.renderGroup.texture.source.resolution).toEqual(1);
        expect(renderer.view.activeView).toBeNull();
    });
}

describe('RenderGroupSystem', () =>
{
    it('should reset childrenRenderablesToUpdate index between renders', async () =>
    {
        const renderer = await getWebGLRenderer();

        const container = new Container({ isRenderGroup: true });
        const text = new Text({ text: 'hello world' });

        container.addChild(text);

        expect(container.renderGroup.childrenRenderablesToUpdate.index).toEqual(0);

        renderer.render(container);

        text.text = 'hello world 2';
        expect(container.renderGroup.childrenRenderablesToUpdate.index).toEqual(1);

        renderer.render(container);

        expect(container.renderGroup.childrenRenderablesToUpdate.index).toEqual(0);
    });

    it('should only call on render once for a render group after conversion', async () =>
    {
        const renderer = await getWebGLRenderer();

        const container = new Container({ isRenderGroup: false, label: 'root' });

        const child = new Container({ isRenderGroup: true, label: 'child' });

        container.addChild(child);

        child.onRender = jest.fn();

        renderer.render(container);

        expect(child.onRender).toHaveBeenCalledTimes(1);
    });

    it('should only call on render once for a render group before conversion', async () =>
    {
        const renderer = await getWebGLRenderer();

        const container = new Container({ isRenderGroup: true, label: 'root' });

        const child = new Container({ isRenderGroup: true, label: 'child' });

        container.addChild(child);

        child.onRender = jest.fn();

        renderer.render(container);

        expect(child.onRender).toHaveBeenCalledTimes(1);
    });

    it('should correctly set scaleMode for render group texture source during rendering', async () =>
    {
        const renderer = await getWebGLRenderer();
        const container = new Container();

        container.cacheAsTexture({ scaleMode: 'nearest' });
        renderer.render(container);

        expect(container.renderGroup.texture._source.scaleMode).toEqual('nearest');
    });
});

describe('RenderGroupSystem cacheAsTexture on WebGL', () =>
{
    describeCachedContainerMove(() => getWebGLRenderer());
});

// the cached container's vertices are a ranged update past offset 0, which WebGL1 uploads differently
describe('RenderGroupSystem cacheAsTexture on WebGL1', () =>
{
    describeCachedContainerMove(() => getWebGLRenderer({ preferWebGLVersion: 1 }));
});

describeLocalOnly('RenderGroupSystem cacheAsTexture on WebGPU', () =>
{
    describeCachedContainerMove(() => getWebGPURenderer());
});

describe.each([false, true])('RenderGroupSystem cacheAsTexture resolution on WebGL multiView, useBackBuffer: %s',
    (useBackBuffer) =>
    {
        describeCacheResolution(async (options) =>
            trackForCleanup(await getWebGLRenderer({ ...options, multiView: true, useBackBuffer })));
    });

describeLocalOnly('RenderGroupSystem cacheAsTexture resolution on WebGPU', () =>
{
    describeCacheResolution(async (options) => trackForCleanup(await getWebGPURenderer(options)));
});
