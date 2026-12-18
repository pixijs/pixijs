import {
    cleanupAfterEach,
    createCanvas,
    describeLocalOnly,
    getWebGLRenderer,
    getWebGPURenderer,
    readPixel,
    setupMultiViewApp,
    trackForCleanup,
} from '@test-utils';
import { CanvasSource, CLEAR, RenderTexture } from '~/rendering';
import { Container, Graphics, RenderContainer } from '~/scene';

import type { ApplicationOptions } from '~/app';
import type { Renderer } from '~/rendering';

type BackendOptions = Partial<ApplicationOptions>;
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

function fill(size: number, color: number): Container
{
    return new Container({ children: [new Graphics().rect(0, 0, size, size).fill(color)] });
}

function describeCanvasClears(backend: BackendOptions): void
{
    const createRenderer = async (options: BackendOptions = {}): Promise<Renderer> =>
    {
        const all = { width: 16, height: 16, ...backend, ...options };

        return trackForCleanup(backend.preference === 'webgpu'
            ? await getWebGPURenderer(all)
            : await getWebGLRenderer(all));
    };

    it.each([
        ['before any render', (_renderer: Renderer): void => undefined],
        ['after rendering the main canvas', (renderer: Renderer): void =>
            renderer.render({ container: new Container() })],
        ['after rendering to a texture', (renderer: Renderer): void =>
            renderer.render({ container: new Container(), target: RenderTexture.create({ width: 8, height: 8 }) })],
    ])('should clear another canvas %s and keep rendering the main canvas', async (_when, renderBefore) =>
    {
        const renderer = await createRenderer();
        const canvas = createCanvas({ width: 8, height: 8 });

        renderBefore(renderer);
        renderer.clear({ target: canvas, clearColor: [1, 0, 0, 1] });

        expect(readPixel(canvas, 4, 4)).toEqual([255, 0, 0, 255]);

        renderer.render({ container: new Container(), clearColor: [0, 0, 1, 1] });

        expect(readPixel(renderer.canvas as HTMLCanvasElement, 8, 8)).toEqual([0, 0, 255, 255]);
    });

    it.each(resizableTargets)('should clear all of %s resized larger than the main canvas', async (_name, setup) =>
    {
        const renderer = await createRenderer();
        const canvas = createCanvas({ width: 16, height: 16 });
        const { target, source } = setup(renderer, canvas);

        renderer.clear({ target, clearColor: [1, 0, 0, 1] });
        source.resize(64, 48);
        renderer.clear({ target, clearColor: [0, 1, 0, 1] });

        expect(readPixel(canvas, 63, 47)).toEqual([0, 255, 0, 255]);
    });

    it('should keep a canvas\'s pixels on a depth-only clear', async () =>
    {
        const renderer = await createRenderer();
        const canvasA = createCanvas({ width: 16, height: 16 });
        const canvasB = createCanvas({ width: 16, height: 16 });

        renderer.render({ container: new Container(), target: canvasB, clearColor: [0, 1, 0, 1] });
        // under WebGL multiView the shared context canvas now holds canvasA's red frame
        renderer.render({ container: new Container(), target: canvasA, clearColor: [1, 0, 0, 1] });

        renderer.clear({ target: canvasB, clear: CLEAR.DEPTH });

        expect(readPixel(canvasB, 8, 8)).toEqual([0, 255, 0, 255]);
    });

    it.each(['a texture', 'another canvas'])(
        'should clear the canvas last rendered when no target is named, after clearing %s', async (other) =>
        {
            const renderer = await createRenderer();
            const canvasA = createCanvas({ width: 16, height: 16 });
            const texture = RenderTexture.create({ width: 16, height: 16 });
            const canvasB = createCanvas({ width: 16, height: 16 });
            const target = other === 'a texture' ? texture : canvasB;

            renderer.render({ container: new Container(), target: canvasA });
            renderer.clear({ target, clearColor: [1, 0, 0, 1] });
            renderer.clear({ clearColor: [0, 0, 1, 1] });

            const otherPixel = target === texture
                ? [...renderer.extract.pixels(texture).pixels.subarray(0, 4)]
                : readPixel(canvasB, 8, 8);

            expect(readPixel(canvasA, 8, 8)).toEqual([0, 0, 255, 255]);
            expect(otherPixel).toEqual([255, 0, 0, 255]);
        }
    );

    it('should keep drawing to a canvas after a mid-render clear that names it', async () =>
    {
        const renderer = await createRenderer({ background: 0x000000 });
        const canvas = createCanvas({ width: 16, height: 16 });
        const stage = new Container();

        stage.addChild(
            new RenderContainer((r) => r.clear({ target: canvas, clearColor: [0, 1, 0, 1] })),
            new Graphics().rect(0, 0, 8, 8).fill(0xff0000),
        );

        renderer.render({ container: stage, target: canvas });

        expect(readPixel(canvas, 4, 4)).toEqual([255, 0, 0, 255]);
        expect(readPixel(canvas, 12, 12)).toEqual([0, 255, 0, 255]);
    });

    it('should clear a canvas after removing the view it last rendered', async () =>
    {
        const renderer = await createRenderer();
        const removed = renderer.addView({ canvas: createCanvas({ width: 16, height: 16 }) });
        const canvas = createCanvas({ width: 16, height: 16 });

        renderer.render({ container: new Container(), target: removed.canvas });
        renderer.removeView(removed);
        renderer.clear({ target: canvas, clearColor: [0, 0, 1, 1] });

        expect(readPixel(canvas, 8, 8)).toEqual([0, 0, 255, 255]);
    });

    it('should clear another canvas with an explicit clearColor of 0', async () =>
    {
        const renderer = await createRenderer({ background: 0xff0000 });
        const canvas = createCanvas({ width: 16, height: 16 });

        renderer.render({ container: new Container(), target: canvas, clearColor: 0x000000 });

        expect(readPixel(canvas, 8, 8)).toEqual([0, 0, 0, 255]);
    });

    describe('with clearBeforeRender: false', () =>
    {
        const options: BackendOptions = { background: 0xff0000, clearBeforeRender: false };

        it('should still clear another canvas to the background', async () =>
        {
            const renderer = await createRenderer(options);
            const canvas = createCanvas({ width: 16, height: 16 });

            renderer.render(fill(16, 0x00ff00));
            renderer.render({ container: new Container(), target: canvas });

            expect(readPixel(canvas, 8, 8)).toEqual([255, 0, 0, 255]);
        });

        it('should skip the clear when the main canvas is passed as a target', async () =>
        {
            const renderer = await createRenderer(options);
            const canvas = renderer.canvas as HTMLCanvasElement;

            renderer.render(fill(16, 0x00ff00));
            renderer.render({ container: new Container(), target: canvas });

            expect(readPixel(canvas, 8, 8)).toEqual([0, 255, 0, 255]);
        });

        it('should clear an added app view to its clearColor', async () =>
        {
            const { app, canvases, views: [, minimap] } = await setupMultiViewApp({
                options: { ...backend, ...options, width: 16, height: 16 },
                viewOptions: { clearColor: 0x0000ff },
            });

            app.stage.addChild(fill(16, 0x00ff00));
            minimap.stage.addChild(fill(4, 0xffff00));
            app.render();

            expect(readPixel(canvases[1], 2, 2)).toEqual([255, 255, 0, 255]);
            expect(readPixel(canvases[1], 12, 12)).toEqual([0, 0, 255, 255]);
        });
    });
}

describe.each([false, true])('Clearing canvases with WebGL multiView, useBackBuffer: %s', (useBackBuffer) =>
{
    describeCanvasClears({ preference: 'webgl', multiView: true, useBackBuffer });
});

describeLocalOnly('Clearing canvases with WebGPU', () =>
{
    describeCanvasClears({ preference: 'webgpu' });
});
