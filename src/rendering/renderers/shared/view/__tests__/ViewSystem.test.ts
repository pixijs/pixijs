import {
    cleanupAfterEach,
    createCanvas,
    describeLocalOnly,
    getWebGLRenderer,
    getWebGPURenderer,
    itLocalOnly,
    readPixel,
    trackForCleanup,
} from '@test-utils';
import { CanvasPool, RenderTexture, TexturePool, TextureSource } from '~/rendering';
import { Container, Graphics } from '~/scene';

import type { CanvasViewOptions, Renderer, RendererOptions } from '~/rendering';

type CreateRenderer = (options?: Partial<RendererOptions>) => Promise<Renderer>;

describe('ViewSystem', () =>
{
    it('should give depth to the render target, not the canvas texture', async () =>
    {
        const renderer = await getWebGLRenderer({ depth: true });
        const source = renderer.view.texture.source;

        // the renderer's depth asks for a depth buffer; on the canvas source it would make a 3D texture
        expect(source.dimension).toBe('2d');
        expect(source.depth).toBe(1);
        expect(renderer.view.renderTarget.depth).toBe(true);

        renderer.destroy();
    });

    it('should register the screen size with both pools on init', async () =>
    {
        const renderer = await getWebGLRenderer({ width: 640, height: 480, resolution: 2 });

        const texture = TexturePool.getOptimalTexture({ width: 640, height: 480, resolution: 2 });
        const { canvas } = CanvasPool.getOptimalCanvasAndContext(640, 480, 2);

        expect([texture.source.pixelWidth, texture.source.pixelHeight]).toEqual([1280, 960]);
        expect([canvas.width, canvas.height]).toEqual([1280, 960]);

        TexturePool.returnTexture(texture);
        renderer.destroy();
    });

    it('should re-register both pools when the renderer is resized', async () =>
    {
        const renderer = await getWebGLRenderer({ width: 640, height: 480, resolution: 2 });

        const before = TexturePool.getOptimalTexture({ width: 640, height: 480, resolution: 2 });

        TexturePool.returnTexture(before);

        renderer.resize(320, 240);

        // the 1280x960 bucket no longer matches a screen, so it was pruned
        expect(before.destroyed).toBe(true);

        const after = TexturePool.getOptimalTexture({ width: 320, height: 240, resolution: 2 });
        const { canvas } = CanvasPool.getOptimalCanvasAndContext(320, 240, 2);

        expect([after.source.pixelWidth, after.source.pixelHeight]).toEqual([640, 480]);
        expect([canvas.width, canvas.height]).toEqual([640, 480]);

        TexturePool.returnTexture(after);
        renderer.destroy();
    });

    it('should register the screen in physical pixels when the resolution changes', async () =>
    {
        const renderer = await getWebGLRenderer({ width: 640, height: 480, resolution: 1 });

        const before = TexturePool.getOptimalTexture({ width: 640, height: 480 });

        expect([before.source.pixelWidth, before.source.pixelHeight]).toEqual([640, 480]);
        TexturePool.returnTexture(before);

        renderer.resize(640, 480, 3);

        const after = TexturePool.getOptimalTexture({ width: 640, height: 480, resolution: 3 });
        const { canvas } = CanvasPool.getOptimalCanvasAndContext(640, 480, 3);

        expect([after.source.pixelWidth, after.source.pixelHeight]).toEqual([1920, 1440]);
        expect([canvas.width, canvas.height]).toEqual([1920, 1440]);

        TexturePool.returnTexture(after);
        renderer.destroy();
    });

    it('should register the resolution of the screen with the texture pool', async () =>
    {
        const renderer = await getWebGLRenderer({ width: 393, height: 852, resolution: 3 });

        const before = TexturePool.getOptimalTexture({ width: 393, height: 852 });

        expect([before.source.pixelWidth, before.source.pixelHeight]).toEqual([393, 852]);
        TexturePool.returnTexture(before);

        // the same 1179x2556 pixels, so only the resolution is new
        renderer.resize(1179, 2556, 1);

        const after = TexturePool.getOptimalTexture({ width: 393, height: 852 });

        expect([after.source.pixelWidth, after.source.pixelHeight]).toEqual([512, 1024]);

        TexturePool.returnTexture(after);
        renderer.destroy();
    });

    it('should remove the screen from both pools when the renderer is destroyed', async () =>
    {
        const renderer = await getWebGLRenderer({ width: 640, height: 480, resolution: 2 });

        renderer.destroy();

        const texture = TexturePool.getOptimalTexture({ width: 640, height: 480, resolution: 2 });
        const { canvas } = CanvasPool.getOptimalCanvasAndContext(640, 480, 2);

        expect([texture.source.pixelWidth, texture.source.pixelHeight]).toEqual([2048, 1024]);
        expect([canvas.width, canvas.height]).toEqual([2048, 1024]);

        TexturePool.returnTexture(texture);
    });

    itLocalOnly('should set up the WebGPU canvas in the preferred format by default', async () =>
    {
        const preferred = navigator.gpu.getPreferredCanvasFormat();
        const originalFormat = TextureSource.defaultOptions.format;

        // set the texture default to the other format, so a canvas that just took it fails the test
        TextureSource.defaultOptions.format = preferred === 'bgra8unorm' ? 'rgba8unorm' : 'bgra8unorm';

        const renderer = await getWebGPURenderer();

        try
        {
            expect(renderer.view.texture.source.format).toBe(preferred);
        }
        finally
        {
            TextureSource.defaultOptions.format = originalFormat;
            renderer.destroy();
        }
    });

    itLocalOnly('should keep an explicit WebGPU canvas format', async () =>
    {
        const renderer = await getWebGPURenderer({ format: 'rgba16float' });

        expect(renderer.view.texture.source.format).toBe('rgba16float');

        renderer.destroy();
    });
});

function describeViews(createRenderer: CreateRenderer): void
{
    it.each<[string, Partial<RendererOptions>, Omit<CanvasViewOptions, 'canvas'>, boolean, boolean]>([
        ['the renderer', { antialias: true, backgroundAlpha: 0.5 }, {}, true, true],
        ['the view', { antialias: true, backgroundAlpha: 1 }, { antialias: false, transparent: true }, false, true],
        ['an opaque background', { backgroundAlpha: 1 }, {}, false, false],
    ])('should take antialias and transparent from %s', async (_from, options, viewOptions, antialias, transparent) =>
    {
        const renderer = await createRenderer(options);
        const view = renderer.addView({ ...viewOptions, canvas: createCanvas() });

        expect(view.antialias).toBe(antialias);
        expect(view.transparent).toBe(transparent);
    });

    it('should resolve each canvas to its own view and the main target to the main view', async () =>
    {
        const renderer = await createRenderer();
        const canvases = [createCanvas(), createCanvas(), createCanvas()];
        const views = canvases.map((canvas) => renderer.addView({ canvas }));

        canvases.forEach((canvas, i) => expect(renderer.view.viewForTarget(canvas)).toBe(views[i]));
        expect(renderer.view.viewForTarget(renderer.view.renderTarget)).toBe(renderer.views[0]);
    });

    it('should return the existing view when a canvas is added twice', async () =>
    {
        const renderer = await createRenderer();
        const canvas = createCanvas();
        const view = renderer.addView({ canvas });

        expect(renderer.addView({ canvas })).toBe(view);
        expect(renderer.views).toEqual([renderer.views[0], view]);

        renderer.removeView(view);

        expect(renderer.view.viewForTarget(canvas)).toBeNull();
    });

    it('should resolve a texture target to no view', async () =>
    {
        const renderer = await createRenderer();

        renderer.addView({ canvas: createCanvas() });

        expect(renderer.view.viewForTarget(RenderTexture.create({ width: 64, height: 64 }))).toBeNull();
    });

    it('should forget a removed view and keep resolving the others', async () =>
    {
        const renderer = await createRenderer();
        const [canvasA, canvasB, canvasC] = [createCanvas(), createCanvas(), createCanvas()];
        const viewA = renderer.addView({ canvas: canvasA });
        const viewB = renderer.addView({ canvas: canvasB });
        const viewC = renderer.addView({ canvas: canvasC });

        renderer.removeView(viewB);

        expect(renderer.views).toEqual([renderer.views[0], viewA, viewC]);
        expect(renderer.view.viewForTarget(canvasB)).toBeNull();
        expect(renderer.view.viewForTarget(canvasA)).toBe(viewA);
        expect(renderer.view.viewForTarget(canvasC)).toBe(viewC);
        expect(renderer.view.viewForTarget(renderer.view.renderTarget)).toBe(renderer.views[0]);
    });

    it('should destroy the canvas source addView created when the view is removed', async () =>
    {
        const renderer = await createRenderer();
        const view = renderer.addView({ canvas: createCanvas() });

        renderer.removeView(view);

        expect(view.source.destroyed).toBe(true);
    });

    it('should draw to a canvas added again after its view was removed', async () =>
    {
        const renderer = await createRenderer();
        const canvas = createCanvas({ width: 16, height: 16 });
        const first = renderer.addView({ canvas });

        renderer.render({ container: new Container(), target: canvas });
        renderer.removeView(first);

        const second = renderer.addView({ canvas });

        renderer.render({ container: new Container(), target: canvas, clearColor: [0, 0, 1, 1] });

        expect(renderer.view.viewForTarget(canvas)).toBe(second);
        expect(readPixel(canvas, 8, 8)).toEqual([0, 0, 255, 255]);
    });

    it('should keep the main view when asked to remove it', async () =>
    {
        const renderer = await createRenderer({ width: 16, height: 16, background: 0xff0000 });
        const main = renderer.views[0];

        renderer.removeView(main);
        renderer.render({ container: new Container() });

        expect(renderer.views).toEqual([main]);
        expect(readPixel(renderer.canvas as HTMLCanvasElement, 8, 8)).toEqual([255, 0, 0, 255]);
    });

    it('should not collect canvas source listeners when a canvas is added and removed repeatedly', async () =>
    {
        const renderer = await createRenderer();
        const canvas = createCanvas();

        // rendered to first, so the canvas source outlives each removed view
        renderer.render({ container: new Container(), target: canvas });

        const first = renderer.addView({ canvas });
        const { source } = first;

        renderer.removeView(first);

        const destroyListeners = source.listenerCount('destroy');
        const resizeListeners = source.listenerCount('resize');

        for (let i = 0; i < 10; i++)
        {
            renderer.removeView(renderer.addView({ canvas }));
        }

        expect(source.listenerCount('destroy')).toBe(destroyListeners);
        expect(source.listenerCount('resize')).toBe(resizeListeners);
    });
}

describe('ViewSystem views', () =>
{
    cleanupAfterEach();

    describe('on WebGL with multiView', () =>
    {
        describeViews(async (options) => trackForCleanup(await getWebGLRenderer({ ...options, multiView: true })));
    });

    describeLocalOnly('on WebGPU', () =>
    {
        const createRenderer: CreateRenderer = async (options) => trackForCleanup(await getWebGPURenderer(options));

        describeViews(createRenderer);

        // MSAA blends the pixels a diagonal edge crosses; without it each pixel is either covered or not
        const hasBlendedEdge = (canvas: HTMLCanvasElement): boolean =>
            Array.from({ length: 16 }, (_, x) => readPixel(canvas, x, 8)[0]).some((red) => red > 0 && red < 255);

        it.each([
            ['should draw a view without antialias with hard edges', false, false, false],
            ['should antialias a view added with antialias', true, false, true],
            ['should antialias a canvas rendered to before addView with antialias', true, true, true],
        ])('%s', async (_name, antialias, renderedBefore, blended) =>
        {
            const renderer = await createRenderer({ width: 16, height: 16 });
            const canvas = createCanvas({ width: 16, height: 16 });
            const triangle = new Graphics().poly([0, 0, 16, 0, 0, 16]).fill(0xffffff);

            if (renderedBefore) renderer.render({ container: new Container(), target: canvas });

            renderer.addView({ canvas, antialias });
            renderer.render({ container: triangle, target: canvas, clearColor: [0, 0, 0, 1] });

            expect(hasBlendedEdge(canvas)).toBe(blended);
        });

        it.each([
            ['an added view', (renderer: Renderer, canvas: HTMLCanvasElement) => renderer.addView({ canvas }).source],
            ['a canvas passed as a target', (renderer: Renderer, canvas: HTMLCanvasElement) =>
                renderer.renderTarget.getRenderTarget(canvas).colorTexture],
        ])('should set up %s in the main canvas\'s format', async (_name, sourceOf) =>
        {
            const preferred = navigator.gpu.getPreferredCanvasFormat();
            const originalFormat = TextureSource.defaultOptions.format;

            // set the texture default to the other format, so a canvas that just took it fails the test
            TextureSource.defaultOptions.format = preferred === 'bgra8unorm' ? 'rgba8unorm' : 'bgra8unorm';

            try
            {
                const renderer = await createRenderer({ width: 16, height: 16 });
                const canvas = createCanvas({ width: 16, height: 16 });

                const source = sourceOf(renderer, canvas);

                renderer.render({ container: new Container(), target: canvas, clearColor: [0, 0, 1, 1] });

                expect(source.format).toBe(preferred);
                expect(readPixel(canvas, 8, 8)).toEqual([0, 0, 255, 255]);
            }
            finally
            {
                TextureSource.defaultOptions.format = originalFormat;
            }
        });

        it('should give an added view the format the renderer was created with', async () =>
        {
            const renderer = await createRenderer({ format: 'rgba16float' });

            expect(renderer.addView({ canvas: createCanvas() }).source.format).toBe('rgba16float');
        });

        it.each([false, true])('should draw a transparent view with alpha, rendered to before addView: %s',
            async (renderedBefore) =>
            {
                const renderer = await createRenderer({ width: 16, height: 16 });
                const canvas = createCanvas({ width: 16, height: 16 });

                if (renderedBefore) renderer.render({ container: new Container(), target: canvas });

                renderer.addView({ canvas, transparent: true });
                renderer.render({ container: new Container(), target: canvas, clearColor: [0, 0, 0, 0] });

                expect(readPixel(canvas, 8, 8)).toEqual([0, 0, 0, 0]);
            });
    });
});
