import {
    cleanupAfterEach,
    createCanvas,
    describeLocalOnly,
    getApp,
    getWebGLRenderer,
    getWebGPURenderer,
    pointerEvent,
    readPixel,
    setupMultiViewRenderer,
    trackForCleanup,
} from '@test-utils';
import { CanvasSource } from '~/rendering';
import { Container, Graphics } from '~/scene';

import type { Renderer, RendererOptions, WebGLRenderer } from '~/rendering';

type CreateRenderer = (options?: Partial<RendererOptions>) => Promise<Renderer>;
type ResizableTarget = { target: HTMLCanvasElement | CanvasSource, source: CanvasSource };
type SetupResizableTarget = (renderer: Renderer, canvas: HTMLCanvasElement) => ResizableTarget;

// a registered view grows the WebGL multiView canvas when its source resizes; a CanvasSource target only does so when used
const resizableTargets: [string, SetupResizableTarget][] = [
    ['an added view', (renderer, canvas) => ({ target: canvas, source: renderer.addView({ canvas }).source })],
    ['a CanvasSource target', (_renderer, canvas) =>
    {
        const source = new CanvasSource({ resource: canvas });

        return { target: source, source };
    }],
];

cleanupAfterEach();

function fill(width: number, height: number, color: number): Container
{
    return new Container({ children: [new Graphics().rect(0, 0, width, height).fill(color)] });
}

function describeCanvasRendering(createRenderer: CreateRenderer): void
{
    it('should draw a different scene to each canvas', async () =>
    {
        const renderer = await createRenderer({ width: 16, height: 16, background: 0x00ff00 });
        const canvasA = createCanvas({ width: 16, height: 16 });
        const canvasB = createCanvas({ width: 16, height: 16 });

        renderer.render({ container: new Container(), target: canvasA });
        renderer.render({ container: fill(8, 16, 0xff0000), target: canvasB, clearColor: [0, 0, 1, 1] });

        expect(readPixel(canvasA, 8, 8)).toEqual([0, 255, 0, 255]);
        expect(readPixel(canvasB, 4, 8)).toEqual([255, 0, 0, 255]);
        expect(readPixel(canvasB, 12, 8)).toEqual([0, 0, 255, 255]);
    });

    it('should keep one render target per canvas across renders', async () =>
    {
        const renderer = await createRenderer();
        const canvas = createCanvas();
        const container = new Container();

        renderer.render({ container, target: canvas });

        const target = renderer.renderTarget.getRenderTarget(canvas);
        const listenerCount = target.colorTexture.source.listenerCount('resize');

        renderer.render({ container, target: canvas });
        renderer.render({ container, target: canvas });

        expect(renderer.renderTarget.getRenderTarget(canvas)).toBe(target);
        expect(target.colorTexture.source.listenerCount('resize')).toBe(listenerCount);
    });

    it.each(resizableTargets)('should draw all of %s resized larger than the main canvas', async (_name, setup) =>
    {
        const renderer = await createRenderer({ width: 16, height: 16, background: 0xff0000 });
        const canvas = createCanvas({ width: 16, height: 16 });
        const { target, source } = setup(renderer, canvas);

        renderer.render({ container: fill(16, 16, 0x0000ff), target });

        // grows the canvas past the main canvas's size between two renders
        source.resize(64, 48);
        renderer.render({ container: fill(32, 48, 0x0000ff), target });

        expect(readPixel(canvas, 16, 24)).toEqual([0, 0, 255, 255]);
        expect(readPixel(canvas, 63, 47)).toEqual([255, 0, 0, 255]);
    });
}

describe.each([false, true])('Rendering to several canvases with WebGL, useBackBuffer: %s', (useBackBuffer) =>
{
    const createRenderer: CreateRenderer = async (options) =>
        trackForCleanup(await getWebGLRenderer({ ...options, multiView: true, useBackBuffer }));

    describeCanvasRendering(createRenderer);

    it('should draw every remaining view in full after the shared canvas shrinks', async () =>
    {
        const renderer = await createRenderer({ width: 16, height: 16, background: 0xff0000 });
        const big = renderer.addView({ canvas: createCanvas({ width: 64, height: 64 }) });
        const small = renderer.addView({ canvas: createCanvas({ width: 24, height: 24 }) });
        const smallCanvas = small.canvas as HTMLCanvasElement;
        const mainCanvas = renderer.canvas as HTMLCanvasElement;

        renderer.render({ container: fill(64, 64, 0x00ff00), target: big.canvas });
        renderer.removeView(big);

        renderer.render({ container: fill(24, 24, 0x0000ff), target: smallCanvas });
        renderer.render({ container: fill(16, 16, 0x00ff00) });

        expect(readPixel(smallCanvas, 0, 0)).toEqual([0, 0, 255, 255]);
        expect(readPixel(smallCanvas, 23, 23)).toEqual([0, 0, 255, 255]);
        expect(readPixel(mainCanvas, 0, 0)).toEqual([0, 255, 0, 255]);
        expect(readPixel(mainCanvas, 15, 15)).toEqual([0, 255, 0, 255]);
    });
});

describeLocalOnly('Rendering to several canvases with WebGPU', () =>
{
    const createRenderer: CreateRenderer = async (options) => trackForCleanup(await getWebGPURenderer(options));

    describeCanvasRendering(createRenderer);

    it('should give an added canvas its own events without multiView', async () =>
    {
        const renderer = await createRenderer({ width: 16, height: 16 });
        const canvas = createCanvas({ width: 16, height: 16 });
        const button = new Graphics({ eventMode: 'static' }).rect(0, 0, 16, 16).fill(0xff0000);
        const onDown = jest.fn();

        button.on('pointerdown', onDown);
        renderer.addView({ canvas });
        renderer.render({ container: button, target: canvas });

        canvas.dispatchEvent(pointerEvent('pointerdown', { clientX: 8, clientY: 8 }));

        expect(onDown).toHaveBeenCalledTimes(1);
    });
});

describe('WebGL multiView shared context canvas', () =>
{
    const sharedSize = (renderer: WebGLRenderer): number[] =>
        [renderer.context.canvas.width, renderer.context.canvas.height];

    it('should grow per axis and shrink to the largest remaining view when a view is removed', async () =>
    {
        const { renderer } = await setupMultiViewRenderer({ views: 0, options: { width: 16, height: 16 } });
        const wide = renderer.addView({ canvas: createCanvas({ width: 64, height: 8 }) });
        const tall = renderer.addView({ canvas: createCanvas({ width: 8, height: 48 }) });

        renderer.render({ container: new Container(), target: wide.canvas });
        renderer.render({ container: new Container(), target: tall.canvas });

        expect(sharedSize(renderer)).toEqual([64, 48]);

        renderer.removeView(tall);

        expect(sharedSize(renderer)).toEqual([64, 16]);

        renderer.removeView(wide);

        expect(sharedSize(renderer)).toEqual([16, 16]);
    });

    it('should shrink when a registered view or the main view gets smaller', async () =>
    {
        const { renderer } = await setupMultiViewRenderer({ views: 0, options: { width: 16, height: 16 } });
        const popout = renderer.addView({ canvas: createCanvas({ width: 64, height: 64 }) });

        renderer.render({ container: new Container(), target: popout.canvas });

        popout.source.resize(24, 20);

        expect(sharedSize(renderer)).toEqual([24, 20]);

        renderer.resize(40, 8);
        renderer.render({ container: new Container() });

        expect(sharedSize(renderer)).toEqual([40, 20]);

        renderer.resize(8, 8);

        expect(sharedSize(renderer)).toEqual([24, 20]);

        popout.source.resize(4, 4);

        expect(sharedSize(renderer)).toEqual([8, 8]);
    });
});

describe('WebGL multiView', () =>
{
    it('should treat the main canvas passed as a target as the main view', async () =>
    {
        const { renderer, canvases } = await setupMultiViewRenderer({ views: 0 });
        const container = new Container();

        renderer.render({ container, target: canvases[0] });

        expect(renderer.lastObjectRendered).toBe(container);
    });

    it('should turn multiView off and draw to the context canvas when a context is passed in', async () =>
    {
        const canvas = createCanvas({ width: 16, height: 16 });
        const renderer = trackForCleanup(await getWebGLRenderer({
            canvas,
            context: canvas.getContext('webgl2'),
            multiView: true,
            width: 16,
            height: 16,
            background: 0xff0000,
        }));

        renderer.render({ container: new Container() });

        expect(renderer.context.multiView).toBe(false);
        expect(readPixel(canvas, 8, 8)).toEqual([255, 0, 0, 255]);
    });

    it('should throw from renderer.addView without multiView and register nothing', async () =>
    {
        const renderer = trackForCleanup(await getWebGLRenderer({ width: 16, height: 16 }));

        expect(() => renderer.addView({ canvas: createCanvas() })).toThrow('multiView: true');
        expect(renderer.views.length).toBe(1);
    });

    it('should throw from app.addView without multiView and keep only the main view', async () =>
    {
        const app = trackForCleanup(await getApp({ width: 16, height: 16 }));

        expect(() => app.addView({ canvas: createCanvas() })).toThrow('multiView: true');
        expect(app.views.length).toBe(1);
        expect(app.renderer.views.length).toBe(1);
    });

    it('should destroy the canvas source it created for a canvas target when the renderer is destroyed', async () =>
    {
        const { renderer } = await setupMultiViewRenderer({ views: 0 });
        const canvas = createCanvas();

        renderer.render({ container: new Container(), target: canvas });

        const source = renderer.renderTarget.getRenderTarget(canvas).colorTexture;

        renderer.destroy();

        expect(source.destroyed).toBe(true);
    });

    it('should keep the canvas source of an added view when the renderer is destroyed', async () =>
    {
        const { renderer, views } = await setupMultiViewRenderer();
        const { source } = views[1];

        renderer.destroy();

        expect(source.destroyed).toBe(false);
    });

    it('should free a removed view\'s back buffer texture', async () =>
    {
        const { renderer } = await setupMultiViewRenderer({
            views: 0,
            options: { width: 16, height: 16, useBackBuffer: true },
        });

        // the texture system nulls a freed texture's slot rather than dropping it
        const liveTextureCount = (): number => renderer.texture.managedTextures.filter((source) => source).length;

        renderer.render({ container: new Container() });

        const texturesBefore = liveTextureCount();
        const view = renderer.addView({ canvas: createCanvas({ width: 32, height: 32 }) });

        renderer.render({ container: new Container(), target: view.canvas });

        expect(liveTextureCount()).toBeGreaterThan(texturesBefore);

        renderer.removeView(view);

        expect(liveTextureCount()).toBe(texturesBefore);
    });
});
