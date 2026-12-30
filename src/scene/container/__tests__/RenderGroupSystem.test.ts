import { Container } from '../Container';
import '../../text/init';
import { describeLocalOnly, getWebGLRenderer, getWebGPURenderer } from '@test-utils';
import { RenderTexture, Texture } from '~/rendering';
import { Graphics, RenderContainer, Sprite, Text } from '~/scene';

import type { BLEND_MODES, Renderer } from '~/rendering';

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

    it('should use the blend mode of the container it renders', async () =>
    {
        const renderer = await getWebGLRenderer();
        const target = RenderTexture.create({ width: 8, height: 8 });
        const brush = new Graphics().rect(0, 0, 8, 8).fill(0xff0000);

        const draw = (blendMode: BLEND_MODES) =>
        {
            brush.blendMode = blendMode;
            renderer.render({ container: brush, target, clear: false });

            return Array.from(renderer.extract.pixels(target).pixels.slice(0, 4));
        };

        expect(draw('normal')).toEqual([255, 0, 0, 255]);
        expect(draw('erase')).toEqual([0, 0, 0, 0]);
        expect(draw('normal')).toEqual([255, 0, 0, 255]);

        brush.destroy();
        target.destroy(true);
        renderer.destroy();
    });

    it('should keep the blend mode a container inherits in its scene after rendering it by itself', async () =>
    {
        const renderer = await getWebGLRenderer();
        const target = RenderTexture.create({ width: 8, height: 8 });
        const brush = new Graphics().rect(0, 0, 8, 8).fill(0xff0000);
        const layer = new Container({ blendMode: 'erase', children: [brush] });
        const stage = new Container({ children: [new Graphics().rect(0, 0, 8, 8).fill(0x0000ff), layer] });

        const draw = (container: Container) =>
        {
            renderer.render({ container, target, clear: true });

            return Array.from(renderer.extract.pixels(target).pixels.slice(0, 4));
        };

        expect(draw(stage)).toEqual([0, 0, 0, 0]);

        renderer.render({ container: brush, target });

        expect(draw(stage)).toEqual([0, 0, 0, 0]);

        stage.destroy({ children: true });
        target.destroy(true);
        renderer.destroy();
    });

    it.each(['batch', 'no-batch'] as const)('should not blend the content of a cached view (%s)', async (batchMode) =>
    {
        const renderer = await getWebGLRenderer();
        const target = RenderTexture.create({ width: 8, height: 8 });
        const background = new Graphics().rect(0, 0, 8, 8).fill(0x0000ff);
        const brush = new Graphics({ blendMode: 'erase' }).rect(0, 0, 8, 8).fill(0xff0000);
        const stage = new Container({ children: [background, brush] });

        brush.context.batchMode = batchMode;
        brush.cacheAsTexture(true);

        const draw = (container: Container, clear: boolean) =>
        {
            brush.updateCacheTexture();
            renderer.render({ container, target, clear });

            return Array.from(renderer.extract.pixels(target).pixels.slice(0, 4));
        };

        expect(draw(stage, true)).toEqual([0, 0, 0, 0]);

        // the container that is rendered is drawn directly, not as its cached texture
        expect(draw(background, true)).toEqual([0, 0, 255, 255]);
        expect(draw(brush, false)).toEqual([0, 0, 0, 0]);

        brush.blendMode = 'normal';

        expect(draw(stage, true)).toEqual([255, 0, 0, 255]);

        stage.destroy({ children: true });
        target.destroy(true);
        renderer.destroy();
    });

    it.each(['build', 'draw'] as const)('should keep the blend mode of a cached view if its %s throws', async (step) =>
    {
        const renderer = await getWebGLRenderer();
        const brush = new Graphics({ blendMode: 'erase' }).rect(0, 0, 8, 8).fill(0xff0000);
        const child = new RenderContainer({});
        const stage = new Container({ children: [brush] });
        const fail = () => { throw new Error('test'); };

        brush.addChild(child);
        brush.cacheAsTexture(true);

        if (step === 'build') jest.spyOn(renderer.renderPipes.customRender, 'addRenderable').mockImplementationOnce(fail);
        else jest.spyOn(child, 'render').mockImplementationOnce(fail);

        expect(() => renderer.render(stage)).toThrow('test');
        expect(brush.groupBlendMode).toEqual('erase');

        stage.destroy({ children: true });
        renderer.destroy();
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
